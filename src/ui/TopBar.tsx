import { formatDate, netWorth } from '../engine';
import { SPEEDS, useGame } from '../store';
import { dir, money, money0, pct } from './format';

export function TopBar() {
  const g = useGame();
  const s = g.state;
  const nw = netWorth(s);
  const total = nw / s.startingCash - 1;
  const prevNw = s.netWorthHistory[s.netWorthHistory.length - 2] ?? s.startingCash;
  const today = nw / prevNw - 1;
  const idx = s.market.index;
  const idxChange = idx[idx.length - 1] / idx[idx.length - 2] - 1;

  return (
    <header className="topbar">
      <div className="wordmark" aria-label="Open Outcry">
        <span>Open</span>
        <span>Outcry</span>
      </div>

      <div className="clock">
        <div className="clock-date">{formatDate(s.day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
        <div className="clock-sub"><span>Day {s.day}</span><span>Outcry 14 index {idx[idx.length - 1].toFixed(1)} <span className={dir(idxChange)}>{pct(idxChange)}</span></span></div>
      </div>

      <div className="speed" role="group" aria-label="Game speed">
        {SPEEDS.map((sp, i) => (
          <button
            key={sp.label}
            className="speed-btn"
            aria-pressed={g.speed === i}
            onClick={() => g.setSpeed(i)}
          >
            {sp.label}
          </button>
        ))}
        <button className="speed-btn step" onClick={() => g.step()} disabled={g.speed !== 0} title="Advance one trading day">
          Next day
        </button>
      </div>

      <dl className="worth">
        <div>
          <dt>Net worth</dt>
          <dd className="worth-main">{money0(nw)}</dd>
          <dd className={`worth-change ${dir(total)}`}>{pct(total)} all time, <span className={dir(today)}>{pct(today)} today</span></dd>
        </div>
        <div>
          <dt>Cash</dt>
          <dd className="worth-cash">{money(s.cash)}</dd>
        </div>
      </dl>
    </header>
  );
}
