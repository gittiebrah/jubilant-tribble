import { businessValue, coinsValue, dayLabel, formatDate, kitValue, lifestyleValue, netWorth } from '../engine';
import { KitQuote } from './KitKoin';
import { SPEEDS, useGame } from '../store';
import { useEffect, useRef, useState } from 'react';
import { THEMES, setTheme, useTheme } from '../theme';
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
        <button data-tut="stocks" aria-pressed={g.mode === 'stocks'} onClick={() => g.setMode('stocks')}>Stocks</button>
        <button data-tut="coins" aria-pressed={g.mode === 'coins'} onClick={() => g.setMode('coins')}>Meme coins</button>
        <button data-tut="jobs" aria-pressed={g.mode === 'jobs'} onClick={() => g.setMode('jobs')}>Jobs</button>
        <button data-tut="business" aria-pressed={g.mode === 'business'} onClick={() => g.setMode('business')}>Business</button>
        <button data-tut="lifestyle" aria-pressed={g.mode === 'lifestyle'} onClick={() => g.setMode('lifestyle')}>Lifestyle</button>
        <button data-tut="larpagram" className="mode-larp" aria-pressed={g.mode === 'larpagram'} onClick={() => g.setMode('larpagram')}>Larpagram</button>
      </div>

      <div className="clock">
        {s.tutorial ? (
          <div className="clock-date">{dayLabel(s.day)}</div>
        ) : (
          <div className="clock-date">{formatDate(s.day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
        )}
        <div className="clock-sub">{!s.tutorial && <span>Day {s.day}</span>}{g.mode === 'coins' ? <KitQuote /> : (
            <>
              <span>Outcry 14 index {idx[idx.length - 1].toFixed(1)} <span className={dir(idxChange)}>{pct(idxChange)}</span></span>
              <KitQuote extra />
            </>
          )}</div>
      </div>

      <div className="controls">
        <div className="speed" role="group" aria-label="Game speed" data-tut="speed">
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
          <button className="speed-btn step" data-tut="next" onClick={() => g.step()} disabled={g.speed !== 0} title="Advance one trading day">
            Next day
          </button>
        </div>
        <ThemePicker />
        <button className="theme-btn menu-open" onClick={() => g.toMenu()} aria-label="Save and go to the main menu" title={s.tutorial ? 'Leave the tutorial' : 'Save and go to the main menu'}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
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

function ThemePicker() {
  const choice = useTheme();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        wrap.current?.querySelector<HTMLButtonElement>('.theme-btn')?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    wrap.current?.querySelector<HTMLButtonElement>('.theme-opt[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="theme-picker" ref={wrap}>
      <button
        className="theme-btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Change theme"
        title="Change theme"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-.6-.3-1-.6-1.4-.3-.4-.6-.8-.6-1.4 0-1.1.9-1.7 2-1.7H17a4 4 0 0 0 4-4c0-4.1-4-7.5-9-7.5z" />
          <circle cx="7.5" cy="11" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="10.5" cy="7" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      </button>
      {open && (
        <div className="theme-menu" role="radiogroup" aria-label="Theme">
          <div className="theme-menu-title">Theme</div>
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={choice === t.id}
              className={`theme-opt${t.special ? ' special' : ''}`}
              onClick={() => setTheme(t.id)}
            >
              <span className="theme-swatch" aria-hidden="true">
                {t.swatch.map((c, i) => (
                  <span key={i} style={{ background: c }} />
                ))}
              </span>
              <span className="theme-opt-text">
                <strong>
                  {t.name}
                  {t.special && <em>Special</em>}
                </strong>
                <span>{t.blurb}</span>
              </span>
              <span className="theme-check" aria-hidden="true">{choice === t.id ? '✓' : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
