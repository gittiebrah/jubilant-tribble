import { useState } from 'react';
import { COMPANY_BY_TICKER, SECTORS, dayChange, dividendYield, formatDate, marketCap, peRatio } from '../engine';
import { useGame } from '../store';
import { Chart } from './Chart';
import { bigMoney, dir, money, pct, signedMoney } from './format';
import { TipNote } from './Tips';
import { TradeTicket } from './TradeTicket';

const RANGES = [
  { label: '1M', days: 21 },
  { label: '3M', days: 63 },
  { label: '1Y', days: 252 },
  { label: 'All', days: Infinity },
];

export function StockPanel() {
  const g = useGame();
  const s = g.state;
  const def = COMPANY_BY_TICKER[g.selected];
  const c = s.companies[def.ticker];
  const [range, setRange] = useState(1);

  const days = Math.min(RANGES[range].days, c.history.length);
  const values = c.history.slice(-days);
  const startDay = s.day - values.length + 1;
  const ch = dayChange(s, def.ticker);
  const holding = s.holdings[def.ticker];
  const avg = holding ? holding.cost / holding.shares : undefined;
  const year = c.history.slice(-252);
  const pe = peRatio(s, def.ticker);
  const untilEarnings = c.nextEarningsDay - s.day;
  const markers = s.news
    .filter((n) => n.tickers.includes(def.ticker) && n.day >= startDay)
    .map((n) => ({ day: n.day, tone: n.tone, headline: n.headline }));

  return (
    <article className="stock" aria-labelledby="stock-title">
      <header className="stock-head">
        <div className="badge" style={{ ['--sector' as string]: SECTORS[def.sector].color }}>
          <span className="badge-ticker" id="stock-title">{def.ticker}</span>
        </div>
        <div className="stock-id">
          <div className="stock-name">{def.name}</div>
          <div className="stock-sector">{SECTORS[def.sector].name}</div>
        </div>
        <div className="stock-quote">
          <div className="stock-price">{money(c.price)}</div>
          <div className={`stock-change ${dir(ch)}`}>
            {signedMoney(c.price - c.prevClose)} ({pct(ch)}) today
          </div>
        </div>
      </header>

      <div className="range" role="group" aria-label="Chart range">
        {RANGES.map((r, i) => (
          <button key={r.label} aria-pressed={range === i} onClick={() => setRange(i)}>{r.label}</button>
        ))}
        <span className="range-change">
          <span className={dir(values[values.length - 1] / values[0] - 1)}>{pct(values[values.length - 1] / values[0] - 1)}</span> over this range
        </span>
      </div>

      <Chart
        key={def.ticker}
        label={`${def.name} share price`}
        values={values}
        startDay={startDay}
        markers={markers}
        refLine={avg ? { value: avg, label: `Your average cost ${money(avg)}` } : undefined}
      />
      <p className="chart-hint">Dots mark days with news about {def.name}. Hover or use arrow keys to read them.</p>

      <div className="stock-body">
        <section className="facts" aria-label="Key numbers">
          <dl>
            <div><dt>Market value</dt><dd>{bigMoney(marketCap(s, def.ticker))}</dd></div>
            <div><dt>Price / earnings</dt><dd>{pe ? pe.toFixed(1) : 'Loss-making'}</dd></div>
            <div><dt>Earnings per share</dt><dd>{money(c.eps)}</dd></div>
            <div><dt>Dividend yield</dt><dd>{def.payout > 0 ? pct(dividendYield(s, def.ticker), 1).replace('+', '') : 'None'}</dd></div>
            <div><dt>1-year range</dt><dd>{money(Math.min(...year))} to {money(Math.max(...year))}</dd></div>
            <div>
              <dt>Next earnings</dt>
              <dd>{formatDate(c.nextEarningsDay, { month: 'short', day: 'numeric' })} <span className="muted">in {untilEarnings} {untilEarnings === 1 ? 'day' : 'days'}</span></dd>
            </div>
          </dl>
          <p className="blurb">{def.blurb}</p>
          <TipNote ticker={def.ticker} />
          {holding && avg && (
            <p className="position">
              You own <strong>{holding.shares.toLocaleString('en-US')}</strong> shares worth <strong>{money(holding.shares * c.price)}</strong>,{' '}
              <span className={dir(c.price - avg)}>{signedMoney((c.price - avg) * holding.shares)} ({pct(c.price / avg - 1)})</span> since you bought.
            </p>
          )}
        </section>
        <TradeTicket ticker={def.ticker} />
      </div>
    </article>
  );
}
