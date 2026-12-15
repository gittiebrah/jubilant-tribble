import { COMPANIES, SECTORS, SECTOR_IDS, dayChange } from '../engine';
import { useGame } from '../store';
import { Sparkline } from './Chart';
import { dir, pct } from './format';

export function Board({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const s = g.state;
  return (
    <nav className="board" aria-label="Listed companies">
      <h2 className="panel-title">The board</h2>
      {SECTOR_IDS.map((sector) => (
        <section key={sector} className="board-sector">
          <h3 className="board-sector-name" style={{ ['--sector' as string]: SECTORS[sector].color }}>{SECTORS[sector].name}</h3>
          <ul>
            {COMPANIES.filter((c) => c.sector === sector).map((def) => {
              const c = s.companies[def.ticker];
              const ch = dayChange(s, def.ticker);
              const owned = s.holdings[def.ticker]?.shares;
              return (
                <li key={def.ticker}>
                  <button
                    className="board-row"
                    aria-current={g.selected === def.ticker ? 'true' : undefined}
                    onClick={() => { g.select(def.ticker); onPick?.(); }}
                  >
                    <span className="board-ticker">{def.ticker}</span>
                    <span className="board-name">{def.name}{owned ? <span className="owned-dot" title={`You own ${owned} shares`}> ●</span> : null}</span>
                    <Sparkline values={c.history.slice(-22)} />
                    <span className="board-price">{c.price.toFixed(2)}</span>
                    <span className={`board-change ${dir(ch)}`}>{pct(ch)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}
