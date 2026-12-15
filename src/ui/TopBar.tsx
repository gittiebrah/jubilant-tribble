import { businessValue, coinsValue, formatDate, kitValue, lifestyleValue, netWorth } from '../engine';
import { KitQuote } from './KitKoin';
import { SPEEDS, useGame } from '../store';
import { setTheme, useTheme } from '../theme';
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

      <div className="mode" role="group" aria-label="Market">
        <button aria-pressed={g.mode === 'stocks'} onClick={() => g.setMode('stocks')}>Stocks</button>
        <button aria-pressed={g.mode === 'coins'} onClick={() => g.setMode('coins')}>Meme coins</button>
        <button aria-pressed={g.mode === 'jobs'} onClick={() => g.setMode('jobs')}>Jobs</button>
        <button aria-pressed={g.mode === 'business'} onClick={() => g.setMode('business')}>Business</button>
        <button aria-pressed={g.mode === 'lifestyle'} onClick={() => g.setMode('lifestyle')}>Lifestyle</button>
      </div>

      <div className="clock">
        <div className="clock-date">{formatDate(s.day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
        <div className="clock-sub"><span>Day {s.day}</span>{g.mode === 'coins' ? <KitQuote /> : (
            <>
              <span>Outcry 14 index {idx[idx.length - 1].toFixed(1)} <span className={dir(idxChange)}>{pct(idxChange)}</span></span>
              <KitQuote extra />
            </>
          )}</div>
      </div>

      <div className="controls">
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
        <ThemeToggle />
      </div>

      <dl className="worth">
        <div>
          <dt>Net worth</dt>
          <dd className="worth-main">{money0(nw)}</dd>
          <dd className={`worth-change ${dir(total)}`}>{pct(total)} all time, <span className={dir(today)}>{pct(today)} today</span></dd>
        </div>
        {coinsValue(s) + kitValue(s) > 0.5 && (
          <div className="worth-coins">
            <dt>In coins</dt>
            <dd className="worth-cash">{money0(coinsValue(s) + kitValue(s))}</dd>
          </div>
        )}
        {businessValue(s) > 0.5 && (
          <div className="worth-coins">
            <dt>In business</dt>
            <dd className="worth-cash">{money0(businessValue(s))}</dd>
          </div>
        )}
        {lifestyleValue(s) > 0.5 && (
          <div className="worth-coins">
            <dt>In stuff</dt>
            <dd className="worth-cash">{money0(lifestyleValue(s))}</dd>
          </div>
        )}
        <div>
          <dt>Cash</dt>
          <dd className="worth-cash">{money(s.cash)}</dd>
        </div>
      </dl>
    </header>
  );
}

function ThemeToggle() {
  const theme = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      className="theme-btn"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      {theme === 'dark' ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
        </svg>
      )}
    </button>
  );
}
