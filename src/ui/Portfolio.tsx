import { useState } from 'react';
import { GOALS, businessValue, cancelOrder, coinsValue, dayChange, formatDate, holdingsValue, netWorth } from '../engine';
import { useGame } from '../store';
import { Chart } from './Chart';
import { dir, money, money0, pct, signedMoney } from './format';
import { Tips } from './Tips';

const TABS = ['Holdings', 'Orders', 'Trades', 'Tips', 'Goals'] as const;

export function Portfolio({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Holdings');
  const s = g.state;
  const reached = Object.keys(s.goals).length;
  const openTips = s.insider.tips.filter((t) => t.status === 'open').length;

  return (
    <section className="portfolio" aria-label="Your account">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} data-tut={t === 'Tips' ? 'tips' : undefined} onClick={() => setTab(t)}>
            {t}
            {t === 'Orders' && s.orders.length > 0 && <span className="count">{s.orders.length}</span>}
            {t === 'Tips' && openTips > 0 && <span className="count">{openTips}</span>}
            {t === 'Tips' && s.insider.case && <span className="sec-dot" title="Under SEC investigation" />}
            {t === 'Goals' && <span className="count">{reached}/{GOALS.length}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="tabpanel">
        {tab === 'Holdings' && <Holdings onPick={onPick} />}
        {tab === 'Orders' && <Orders />}
        {tab === 'Trades' && <Trades />}
        {tab === 'Tips' && <Tips onPick={onPick} />}
        {tab === 'Goals' && <Goals />}
      </div>
    </section>
  );
}

function Holdings({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const s = g.state;
  const rows = Object.entries(s.holdings).sort((a, b) => b[1].shares * s.companies[b[0]].price - a[1].shares * s.companies[a[0]].price);
  const nw = netWorth(s);
  const invested = holdingsValue(s);
  const hist = s.netWorthHistory;

  return (
    <div className="holdings">
      <div className="nw-chart">
        {hist.length > 1 ? (
          <Chart label="Your net worth" values={hist.slice()} startDay={0} height={170} format={money0} />
        ) : (
          <p className="empty">Your net worth chart starts once the first day closes.</p>
        )}
        <p className="split">
          {money0(invested)} in stocks{coinsValue(s) > 0.5 && <>, {money0(coinsValue(s))} in meme coins</>}{businessValue(s) > 0.5 && <>, {money0(businessValue(s))} in your businesses</>} and {money0(s.cash)} in cash. {pct(invested / nw, 0).replace('+', '')} in stocks.
          {s.dividendsReceived > 0 && <> {money(s.dividendsReceived)} earned from dividends.</>}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="empty">You don't own anything yet. Pick a company on the board and buy a few shares.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Stock</th><th>Shares</th><th>Avg cost</th><th>Price</th><th>Today</th><th>Value</th><th>Gain</th></tr>
            </thead>
            <tbody>
              {rows.map(([t, h]) => {
                const c = s.companies[t];
                const avg = h.cost / h.shares;
                const value = h.shares * c.price;
                const gain = value - h.cost;
                return (
                  <tr key={t}>
                    <td><button className="row-link" onClick={() => { g.select(t); onPick?.(); }}>{t}</button></td>
                    <td>{h.shares.toLocaleString('en-US')}</td>
                    <td>{money(avg)}</td>
                    <td>{money(c.price)}</td>
                    <td className={dir(dayChange(s, t))}>{pct(dayChange(s, t))}</td>
                    <td>{money(value)}</td>
                    <td className={dir(gain)}>{signedMoney(gain)} <small>{pct(gain / h.cost)}</small></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Orders() {
  const g = useGame();
  const s = g.state;
  if (s.orders.length === 0) {
    return <p className="empty">No open orders. Choose "At my price" on the trade ticket to wait for a better price.</p>;
  }
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Stock</th><th>Order</th><th>Price now</th><th>Placed</th><th /></tr></thead>
        <tbody>
          {s.orders.map((o) => (
            <tr key={o.id}>
              <td>{o.ticker}</td>
              <td>{o.side === 'buy' ? 'Buy' : 'Sell'} {o.shares.toLocaleString('en-US')} at {o.side === 'buy' ? 'or below' : 'or above'} {money(o.limit)}</td>
              <td>{money(s.companies[o.ticker].price)}</td>
              <td>{formatDate(o.placedDay, { month: 'short', day: 'numeric' })}</td>
              <td><button className="link-btn" onClick={() => { cancelOrder(s, o.id); g.changed(); }}>Cancel order</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Trades() {
  const g = useGame();
  const s = g.state;
  if (s.trades.length === 0) return <p className="empty">Trades you make will be listed here.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Date</th><th>Trade</th><th>Price</th><th>Total</th><th>Profit</th></tr></thead>
        <tbody>
          {s.trades.slice(-100).reverse().map((t) => (
            <tr key={t.id}>
              <td>{formatDate(t.day, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
              <td>{t.side === 'buy' ? 'Bought' : 'Sold'} {t.shares.toLocaleString('en-US')} {t.ticker}{t.viaLimit ? ' (limit)' : ''}</td>
              <td>{money(t.price)}</td>
              <td>{money(t.price * t.shares)}</td>
              <td className={t.realized !== undefined ? dir(t.realized) : ''}>
                {t.realized !== undefined ? <>{signedMoney(t.realized)} <small>{pct(t.realizedPct ?? 0)}</small></> : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Goals() {
  const g = useGame();
  const s = g.state;
  const [confirming, setConfirming] = useState(false);
  const nw = netWorth(s);
  return (
    <div className="goals">
      <ul className="goal-list">
        {GOALS.map((goal) => {
          const day = s.goals[goal.id];
          return (
            <li key={goal.id} className={day !== undefined ? 'done' : ''}>
              <span className="goal-mark" aria-hidden="true">{day !== undefined ? '✓' : ''}</span>
              <span className="goal-text">
                <strong>{goal.title}</strong>
                <span>{goal.description}</span>
              </span>
              {day !== undefined && <span className="goal-day">Day {day}</span>}
            </li>
          );
        })}
      </ul>

      <div className="runs">
        <h3>Your best runs</h3>
        {g.leaderboard.length === 0 ? (
          <p className="empty">No finished runs yet. When you retire, your result is saved here and a new market opens.</p>
        ) : (
          <ol className="run-list">
            {g.leaderboard.map((r, i) => (
              <li key={r.endedAt}>
                <span className="run-rank">{i + 1}</span>
                <span className={`run-return ${dir(r.returnPct)}`}>{pct(r.returnPct, 1)}</span>
                <span>{money0(r.netWorth)}</span>
                <span className="muted">{r.days} days, {r.goals} goals</span>
              </li>
            ))}
          </ol>
        )}
        {s.tutorial ? null : !confirming ? (
          <button className="retire" onClick={() => setConfirming(true)}>Retire and record this run</button>
        ) : (
          <div className="confirm" role="alertdialog" aria-labelledby="retire-q">
            <p id="retire-q">
              Retire at {money0(nw)} ({pct(nw / s.startingCash - 1, 1)}) after {s.day} days? This run ends and a brand new market starts with $100,000.
            </p>
            <button className="retire" onClick={() => { g.retire(); setConfirming(false); }}>Retire now</button>
            <button className="link-btn" onClick={() => setConfirming(false)}>Keep trading</button>
          </div>
        )}
      </div>
    </div>
  );
}
