import { useEffect, useState } from 'react';
import { store } from './store';
import { Board } from './ui/Board';
import { NewsFeed } from './ui/NewsFeed';
import { Intro, Toasts } from './ui/Overlays';
import { Portfolio } from './ui/Portfolio';
import { StockPanel } from './ui/StockPanel';
import { TopBar } from './ui/TopBar';

const VIEWS = ['Board', 'Stock', 'Wire', 'Account'] as const;
type View = (typeof VIEWS)[number];

export function App() {
  // On small screens only one panel shows at a time.
  const [view, setView] = useState<View>('Stock');
  const toStock = () => setView('Stock');

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement;
      if (e.code !== 'Space' || el.closest('input, button, textarea, select, [role=tab]')) return;
      e.preventDefault();
      store.setSpeed(store.speed === 0 ? 1 : 0);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app" data-view={view}>
      <TopBar />
      <main className="floor">
        <div className="col col-board"><Board onPick={toStock} /></div>
        <div className="col col-main">
          <div className="pane-stock"><StockPanel /></div>
          <div className="pane-account"><Portfolio onPick={toStock} /></div>
        </div>
        <div className="col col-news"><NewsFeed onPick={toStock} /></div>
      </main>
      <nav className="mobile-nav" aria-label="Sections">
        {VIEWS.map((v) => (
          <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>
        ))}
      </nav>
      <Toasts />
      <Intro />
    </div>
  );
}
