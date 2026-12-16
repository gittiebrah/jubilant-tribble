import { useEffect, useState } from 'react';
import {
  COMPANIES, KIT_FEE, KIT_HALVING_EVERY, KIT_MAX_SUPPLY, KIT_NAME, KIT_TICKER, buyKit, cyclePhase, cycleLabel, formatKits, kitChange,
  kitDominance, kitMcap, marketCap, sellKit,
} from '../engine';
import { useGame } from '../store';
import { Chart, Sparkline } from './Chart';
import { MiningPanel } from './Mining';
import { bigMoney, compactMoney, dir, money, money0, pct, signedMoney } from './format';

type Msg = { ok: boolean; text: string } | null;

function dominanceText(d: number): string {
  return d > 0.9999 ? 'Over 99.99%' : pct(d, 2).replace('+', '');
}

/** The pinned KitKoin row at the top of the coin list. */
export function KitRow({ onPick }: { onPick: (t: string) => void }) {
  const g = useGame();
  // KitKoin doesn't exist yet in the tutorial.
  if (g.state.tutorial) return null;
  const k = g.state.kitkoin;
  const ch = kitChange(k);
  return (
    <section className="board-sector">
      <h3 className="board-sector-name kit-group" style={{ ['--sector' as string]: 'var(--kit)' }}>The king 👑</h3>
      <ul>
        <li>
          <button className="board-row coin-row kit-row" aria-current={g.selectedCoin === KIT_TICKER ? 'true' : undefined} onClick={() => onPick(KIT_TICKER)}>
            <span className="board-ticker">${KIT_TICKER}{k.kits > 0 ? <span className="owned-dot" title="You hold this"> ●</span> : null}</span>
            <span className="board-name">{KIT_NAME}</span>
            <Sparkline values={k.history.slice(-22)} />
            <span className="board-price">{bigMoney(kitMcap(k))}</span>
            <span className={`board-change ${dir(ch)}`}>{pct(ch, 1)}</span>
          </button>
        </li>
      </ul>
    </section>
  );
}

/** Small KitKoin quote for the top bar. Jumps to KitKoin when clicked. */
/** `extra` marks the copy shown beside the stock index, which hides when the bar gets tight. */
export function KitQuote({ extra = false }: { extra?: boolean }) {
  const g = useGame();
  // KitKoin doesn't exist yet in the tutorial.
  if (g.state.tutorial) return null;
  const k = g.state.kitkoin;
  const ch = kitChange(k);
  return (
    <button className={`kit-quote${extra ? ' extra' : ''}`} onClick={() => { g.setMode('coins'); g.selectCoin(KIT_TICKER); }} title="Open KitKoin">
      KIT {compactMoney(k.price)} <span className={dir(ch)}>{pct(ch)}</span>
    </button>
  );
}

const RANGES = [
  { label: '3M', days: 63 },
  { label: '1Y', days: 252 },
  { label: 'All', days: Infinity },
] as const;

export function KitPanel() {
  const g = useGame();
  const s = g.state;
  const k = s.kitkoin;
  const [range, setRange] = useState<(typeof RANGES)[number]['label']>('1Y');
  const days = RANGES.find((r) => r.label === range)!.days;
  const values = days === Infinity ? k.history : k.history.slice(-days);
  const startDay = s.day - values.length + 1;
  const ch = kitChange(k);
  const rangeCh = values[values.length - 1] / values[0] - 1;
  const stocks = COMPANIES.reduce((sum, d) => sum + marketCap(s, d.ticker), 0);
  const times = kitMcap(k) / stocks;
  const markers = s.crypto.posts
    .filter((p) => p.ticker === KIT_TICKER && p.tone !== 'neutral' && p.day >= startDay)
    .map((p) => ({ day: p.day, tone: p.tone, headline: `${p.author}: ${p.text}` }));
  const avg = k.kits > 0 ? k.cost / k.kits : 0;
  const worth = k.kits * k.price * (1 - KIT_FEE);
  const toHalving = k.nextHalving - s.day;
  const phase = cyclePhase(k, s.day);

  return (
    <article className="stock coin kit" aria-labelledby="kit-title">
      <header className="stock-head">
        <div className="badge" style={{ ['--sector' as string]: 'var(--kit)' }}>
          <span className="badge-ticker" id="kit-title">${KIT_TICKER}</span>
        </div>
        <div className="stock-id">
          <div className="stock-name">{KIT_NAME} <span className="kit-crown" aria-hidden="true">👑</span></div>
          <div className="stock-sector">The biggest coin there is. Created by the mysterious @kitoshi_nakamoto.</div>
        </div>
        <div className="stock-quote">
          <div className="stock-price">{money0(k.price)}</div>
          <div className={`stock-change ${dir(ch)}`}>{pct(ch)} today</div>
        </div>
      </header>

      <div className="range" role="group" aria-label="Chart range">
        {RANGES.map((r) => (
          <button key={r.label} aria-pressed={range === r.label} onClick={() => setRange(r.label)}>{r.label}</button>
        ))}
        <span className="range-change">Over this range <span className={dir(rangeCh)}>{pct(rangeCh, 1)}</span></span>
      </div>
      <Chart
        label="KitKoin price"
        values={values}
        startDay={startDay}
        markers={markers}
        format={money0}
        refLine={avg ? { value: avg, label: `You bought in at ${money0(avg)}` } : undefined}
      />

      <div className="stock-body">
        <section className="facts" aria-label="KitKoin numbers">
          <dl>
            <div><dt>Market value</dt><dd>{bigMoney(kitMcap(k))}</dd></div>
            <div><dt>Share of all crypto</dt><dd>{dominanceText(kitDominance(s))}</dd></div>
            <div><dt>Vs. all 14 stocks</dt><dd className={times >= 1 ? 'up' : ''}>{times.toFixed(1)}× bigger</dd></div>
            <div><dt>All-time high</dt><dd>{money0(k.ath)}</dd></div>
            <div><dt>Kits mined</dt><dd>{(k.supply / 1e6).toFixed(2)}M of {KIT_MAX_SUPPLY / 1e6}M</dd></div>
            <div><dt>Next halving</dt><dd>{toHalving <= 0 ? 'Today' : `${toHalving} ${toHalving === 1 ? 'day' : 'days'}`}</dd></div>
          </dl>
          <div className="hype">
            <span className="hype-label">Halving cycle: <strong>{cycleLabel(k, s.day)}</strong></span>
            <span className="hype-bar kit-cycle" aria-hidden="true"><span style={{ width: `${Math.round(phase * 100)}%` }} /></span>
          </div>
          <p className="blurb">
            Only 21 million will ever exist. Every {KIT_HALVING_EVERY} trading days the number of new kits gets cut in half, and the price has
            tended to run up after each halving, peak, then sink into a long crypto winter. The whole meme coin scene follows KitKoin: when it
            pumps, the bros get greedy, and when it dumps, they panic. It trades on a deep exchange, so your orders don't move the price.
          </p>
          {k.kits > 0 && (
            <p className="position">
              You hold <strong>{formatKits(k.kits)} KIT</strong>, worth about <strong>{money(worth)}</strong> after fees,{' '}
              <span className={dir(worth - k.cost)}>{signedMoney(worth - k.cost)}</span> on the {money(k.cost)} you put in.
            </p>
          )}
        </section>
        <div className="coin-side">
          <KitTicket />
        </div>
      </div>
      <MiningPanel />
    </article>
  );
}

function KitTicket() {
  const g = useGame();
  const s = g.state;
  const k = s.kitkoin;
  const held = k.kits > 0;
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [usd, setUsd] = useState('1000');
  const [share, setShare] = useState(1);
  const [msg, setMsg] = useState<Msg>(null);

  useEffect(() => {
    if (!held && side === 'sell') setSide('buy');
  }, [held, side]);

  const amount = Number(usd);
  const kitsOut = amount > 0 ? (amount * (1 - KIT_FEE)) / k.price : 0;
  const sellKits = k.kits * share;
  const sellUsd = sellKits * k.price * (1 - KIT_FEE);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = side === 'buy' ? buyKit(s, amount) : sellKit(s, sellKits);
    setMsg({ ok: r.ok, text: r.ok ? r.message : r.error });
    g.changed();
  }

  return (
    <form className={`ticket ${side}`} onSubmit={submit} aria-label="Trade KitKoin">
      <div className="seg" role="group" aria-label="Buy or sell">
        <button type="button" aria-pressed={side === 'buy'} onClick={() => { setSide('buy'); setMsg(null); }}>Buy</button>
        <button type="button" aria-pressed={side === 'sell'} disabled={!held} onClick={() => { setSide('sell'); setMsg(null); }}>Sell</button>
      </div>
      {side === 'buy' ? (
        <>
          <label className="field">
            <span>Spend</span>
            <input inputMode="decimal" value={usd} onChange={(e) => setUsd(e.target.value.replace(/[^0-9.]/g, ''))} />
          </label>
          <div className="quick" role="group" aria-label="Quick amounts">
            {[1000, 10000, 50000].map((n) => <button type="button" key={n} onClick={() => setUsd(String(n))}>{compactMoney(n)}</button>)}
            <button type="button" onClick={() => setUsd(String(Math.floor(s.cash)))}>All cash</button>
          </div>
          <div className="ticket-sum"><span>You get</span><strong>{formatKits(kitsOut)} KIT</strong></div>
          <p className="ticket-note">You can buy a slice of a kit. {KIT_FEE * 100}% exchange fee.</p>
          <button className="ticket-go" disabled={!(amount > 0)}>Buy ${KIT_TICKER}</button>
        </>
      ) : (
        <>
          <div className="quick" role="group" aria-label="How much to sell">
            {[0.25, 0.5, 1].map((f) => (
              <button type="button" key={f} aria-pressed={share === f} onClick={() => setShare(f)}>{f === 1 ? 'All' : `${f * 100}%`}</button>
            ))}
          </div>
          <div className="ticket-sum"><span>Sell {formatKits(sellKits)} KIT for</span><strong>{money(sellUsd)}</strong></div>
          <p className="ticket-note">The maxis will call you paper hands. {KIT_FEE * 100}% exchange fee.</p>
          <button className="ticket-go" disabled={!held}>Sell ${KIT_TICKER}</button>
        </>
      )}
      {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    </form>
  );
}
