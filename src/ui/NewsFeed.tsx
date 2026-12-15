import { useState } from 'react';
import { SECTORS, formatDate } from '../engine';
import { useGame } from '../store';

export function NewsFeed({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const s = g.state;
  const [mine, setMine] = useState(false);
  const owned = new Set(Object.keys(s.holdings));
  const items = s.news
    .filter((n) => !mine || n.tickers.some((t) => owned.has(t)) || n.scope === 'market')
    .slice(-60)
    .reverse();

  return (
    <aside className="news" aria-label="News">
      <div className="news-head">
        <h2 className="panel-title">The wire</h2>
        <div className="seg small" role="group" aria-label="Filter news">
          <button aria-pressed={!mine} onClick={() => setMine(false)}>Everything</button>
          <button aria-pressed={mine} onClick={() => setMine(true)}>My stocks</button>
        </div>
      </div>
      {items.length === 0 && (
        <p className="empty">No news about your stocks yet. Buy something, or switch to everything.</p>
      )}
      <ol className="news-list" aria-live="polite">
        {items.map((n) => (
          <li key={n.id} className={`news-item ${n.tone} ${n.day === s.day ? 'fresh' : ''}`}>
            <div className="news-meta">
              <time>{n.day === s.day ? 'Today' : formatDate(n.day, { month: 'short', day: 'numeric' })}</time>
              {n.scope === 'market' && <span>Whole market</span>}
              {n.scope === 'sector' && <span>{n.sectors.map((x) => SECTORS[x].name).join(', ')}</span>}
              {n.tickers.map((t) => (
                <button key={t} className="chip" onClick={() => { g.select(t); onPick?.(); }}>{t}</button>
              ))}
            </div>
            <h3 className="news-headline">{n.headline}</h3>
            <p className="news-body">{n.body}</p>
          </li>
        ))}
      </ol>
    </aside>
  );
}
