import { useEffect, useState } from 'react';
import { store, useGame } from './store';
import { Board } from './ui/Board';
import { BizAccount, BizList, BizLog, BizPanel } from './ui/Business';
import { Chatter, CoinAccount, CoinList, CoinPanel } from './ui/Coins';
import { JobsPage } from './ui/Jobs';
import { LarpagramPage } from './ui/Larpagram';
import { LifestylePage } from './ui/Lifestyle';
import { NewsFeed } from './ui/NewsFeed';
import { Toasts } from './ui/Overlays';
import { CreateCharacter, LoadGame, MainMenu } from './ui/Menu';
import { Tutorial } from './ui/Tutorial';
import { Portfolio } from './ui/Portfolio';
import { StockPanel } from './ui/StockPanel';
import { TopBar } from './ui/TopBar';
import type { Mode } from './store';

const VIEWS = ['Board', 'Stock', 'Wire', 'Account'] as const;
type View = (typeof VIEWS)[number];
/** Phone tab names in each mode. The layout behind them is the same. */
/** Jobs, lifestyle and Larpagram are single full-width pages, with no phone tabs. */
type PanelMode = Exclude<Mode, 'jobs' | 'lifestyle' | 'larpagram'>;
const FULL_PAGE: Mode[] = ['jobs', 'lifestyle', 'larpagram'];
const LABELS: Record<PanelMode, Record<View, string>> = {
  stocks: { Board: 'Board', Stock: 'Stock', Wire: 'Wire', Account: 'Account' },
  coins: { Board: 'Coins', Stock: 'Coin', Wire: 'Chatter', Account: 'Bags' },
  business: { Board: 'Businesses', Stock: 'Business', Wire: 'Log', Account: 'Stakes' },
};

export function App() {
  const g = useGame();
  if (g.screen === 'menu') return <MainMenu />;
  if (g.screen === 'create') return <CreateCharacter />;
  if (g.screen === 'load') return <LoadGame />;
  return <Game />;
}

function Game() {
  const g = useGame();
  // On small screens only one panel shows at a time.
  const [view, setView] = useState<View>('Stock');
  const toStock = () => setView('Stock');
  const coins = g.mode === 'coins';
  const biz = g.mode === 'business';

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
    <div className="app" data-view={view} data-mode={g.mode} data-tutorial={g.tutorial ? '' : undefined}>
      <TopBar />
      {g.mode === 'jobs' ? (
        <main className="floor floor-jobs"><JobsPage /></main>
      ) : g.mode === 'lifestyle' ? (
        <main className="floor floor-jobs"><LifestylePage /></main>
      ) : g.mode === 'larpagram' ? (
        <main className="floor floor-jobs"><LarpagramPage /></main>
      ) : (
        <main className="floor">
          <div className="col col-board">{biz ? <BizList onPick={toStock} /> : coins ? <CoinList onPick={toStock} /> : <Board onPick={toStock} />}</div>
          <div className="col col-main">
            <div className="pane-stock">{biz ? <BizPanel /> : coins ? <CoinPanel /> : <StockPanel />}</div>
            <div className="pane-account">{biz ? <BizAccount onPick={toStock} /> : coins ? <CoinAccount onPick={toStock} /> : <Portfolio onPick={toStock} />}</div>
          </div>
          <div className="col col-news">{biz ? <BizLog onPick={toStock} /> : coins ? <Chatter onPick={toStock} /> : <NewsFeed onPick={toStock} />}</div>
        </main>
      )}
      {!FULL_PAGE.includes(g.mode) && (
        <nav className="mobile-nav" aria-label="Sections">
          {VIEWS.map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{LABELS[g.mode as PanelMode][v]}</button>
          ))}
        </nav>
      )}
      <Toasts />
      <Tutorial />
    </div>
  );
}
