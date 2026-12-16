import { useEffect, useState } from 'react';
import { buyPrice, marketOrder, placeLimitOrder, reservedCash, reservedShares, sellPrice, type Side } from '../engine';
import { useGame } from '../store';
import { money } from './format';

export function TradeTicket({ ticker }: { ticker: string }) {
  const g = useGame();
  const s = g.state;
  const [side, setSide] = useState<Side>('buy');
  const [type, setType] = useState<'market' | 'limit'>('market');
  const [shares, setShares] = useState('10');
  const [limit, setLimit] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const price = s.companies[ticker].price;
  useEffect(() => {
    setLimit(price.toFixed(2));
    setMsg(null);
    // Only reset when switching stocks, not on every price tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker]);

  const n = Number(shares);
  const lim = Number(limit);
  const each = type === 'limit' ? lim : side === 'buy' ? buyPrice(s, ticker) : sellPrice(s, ticker);
  const freeCash = s.cash - reservedCash(s);
  const owned = s.holdings[ticker]?.shares ?? 0;
  const freeShares = owned - reservedShares(s, ticker);
  const maxShares = side === 'buy' ? Math.max(0, Math.floor(freeCash / (each || price))) : Math.max(0, freeShares);
  const total = Number.isFinite(n) && n > 0 ? n * each : 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = type === 'market' ? marketOrder(s, ticker, side, n) : placeLimitOrder(s, ticker, side, n, lim);
    if (!res.ok) {
      setMsg({ ok: false, text: res.error });
    } else if (res.trade) {
      const t = res.trade;
      setMsg({ ok: true, text: `${t.side === 'buy' ? 'Bought' : 'Sold'} ${t.shares} ${ticker} at ${money(t.price)}.` });
    } else if (res.order) {
      setMsg({ ok: true, text: `Order placed. It fills at the end of any day ${ticker} closes ${side === 'buy' ? 'at or below' : 'at or above'} ${money(res.order.limit)}.` });
    }
    g.changed();
  }

  const verb = side === 'buy' ? 'Buy' : 'Sell';
  return (
    <form className={`ticket ${side}`} data-tut="ticket" onSubmit={submit} aria-label={`Trade ${ticker}`}>
      <div className="seg" role="group" aria-label="Buy or sell">
        <button type="button" aria-pressed={side === 'buy'} onClick={() => { setSide('buy'); setMsg(null); }}>Buy</button>
        <button type="button" aria-pressed={side === 'sell'} onClick={() => { setSide('sell'); setMsg(null); }}>Sell</button>
      </div>
      <div className="seg small" role="group" aria-label="Order type">
        <button type="button" aria-pressed={type === 'market'} onClick={() => setType('market')}>Now</button>
        <button type="button" aria-pressed={type === 'limit'} onClick={() => setType('limit')}>At my price</button>
      </div>

      <label className="field">
        <span>Shares</span>
        <span className="field-row">
          <input inputMode="numeric" value={shares} onChange={(e) => setShares(e.target.value.replace(/[^0-9]/g, ''))} />
          <button type="button" className="link-btn" onClick={() => setShares(String(maxShares))}>Max {maxShares.toLocaleString('en-US')}</button>
        </span>
      </label>

      {type === 'limit' && (
        <label className="field">
          <span>{side === 'buy' ? 'Buy if price falls to' : 'Sell if price rises to'}</span>
          <input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^0-9.]/g, ''))} />
        </label>
      )}

      <div className="ticket-sum">
        <span>{type === 'market' ? (side === 'buy' ? 'You pay about' : 'You get about') : side === 'buy' ? 'Sets aside up to' : 'You get at least'}</span>
        <strong>{money(total)}</strong>
      </div>
      <p className="ticket-note">
        {side === 'buy' ? `${money(freeCash)} cash free` : `${freeShares.toLocaleString('en-US')} shares free to sell`}
        {type === 'market' ? `. Price includes a small ${side === 'buy' ? 'ask' : 'bid'} spread.` : '. Waits until filled or cancelled.'}
      </p>

      <button className="ticket-go" type="submit" disabled={!(n > 0)}>
        {verb} {n > 0 ? n.toLocaleString('en-US') : ''} {ticker}
      </button>
      {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    </form>
  );
}
