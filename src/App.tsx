import { useEffect, useState } from 'react';
import { store, useGame } from './store';
import { Board } from './ui/Board';
import { Chatter, CoinAccount, CoinList, CoinPanel } from './ui/Coins';
import { JobsPage } from './ui/Jobs';
import { NewsFeed } from './ui/NewsFeed';
import { Intro, Toasts } from './ui/Overlays';
import { Portfolio } from './ui/Portfolio';
import { StockPanel } from './ui/StockPanel';
import { TopBar } from './ui/TopBar';

const VIEWS = ['Board', 'Stock', 'Wire', 'Account'] as const;
type View = (typeof VIEWS)[number];
/** Phone tab names in each mode. The layout behind them is the same. */
const LABELS: Record<'stocks' | 'coins', Record<View, string>> = {
  stocks: { Board: 'Board', Stock: 'Stock', Wire: 'Wire', Account: 'Account' },
  coins: { Board: 'Coins', Stock: 'Coin', Wire: 'Chatter', Account: 'Bags' },
};

export function App() {
  const g = useGame();
  // On small screens only one panel shows at a time.
  const [view, setView] = useState<View>('Stock');
  const toStock = () => setView('Stock');
  const coins = g.mode === 'coins';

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
    <div className="app" data-view={view} data-mode={g.mode}>
      <TopBar />
      {g.mode === 'jobs' ? (
        <main className="floor floor-jobs"><JobsPage /></main>
      ) : (
        <main className="floor">
          <div className="col col-board">{coins ? <CoinList onPick={toStock} /> : <Board onPick={toStock} />}</div>
          <div className="col col-main">
            <div className="pane-stock">{coins ? <CoinPanel /> : <StockPanel />}</div>
            <div className="pane-account">{coins ? <CoinAccount onPick={toStock} /> : <Portfolio onPick={toStock} />}</div>
          </div>
          <div className="col col-news">{coins ? <Chatter onPick={toStock} /> : <NewsFeed onPick={toStock} />}</div>
        </main>
      )}
      {g.mode !== 'jobs' && (
        <nav className="mobile-nav" aria-label="Sections">
          {VIEWS.map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{LABELS[g.mode === 'coins' ? 'coins' : 'stocks'][v]}</button>
          ))}
        </nav>
      )}
      <Toasts />
      <Intro />
    </div>
  );
}
