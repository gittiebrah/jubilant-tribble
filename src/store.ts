import { useSyncExternalStore } from 'react';
import { COMPANIES, GOALS, KIT_TICKER, CONTACT_BY_ID, newGame, netWorth, setDayNumbersOnly, tick, type GameState, type Player, type TickResult } from './engine';
import { listSaves, loadSlot, newId, read, saveSlot, write, deleteSlot, type SaveMeta } from './saves';
import { TUTORIAL_DONE_KEY, TUTORIAL_STEPS, snap, type Snap } from './tutorial';

const BOARD_KEY = 'open-outcry.leaderboard.v1';

/** Milliseconds per trading day at each speed. 0 means paused. */
export const SPEEDS = [
  { label: 'Pause', ms: 0 },
  { label: '1×', ms: 1600 },
  { label: '3×', ms: 550 },
  { label: '10×', ms: 160 },
] as const;

export type Mode = 'stocks' | 'coins' | 'jobs' | 'business' | 'lifestyle' | 'larpagram';

/** The three hubs in the top bar. Each one holds two screens, picked with a small switch beside it. */
export type Hub = 'markets' | 'hustle' | 'life';

export const HUBS: { id: Hub; name: string; modes: { mode: Mode; name: string }[] }[] = [
  { id: 'markets', name: 'Markets', modes: [{ mode: 'stocks', name: 'Stocks' }, { mode: 'coins', name: 'Crypto' }] },
  { id: 'hustle', name: 'Hustle', modes: [{ mode: 'jobs', name: 'Job' }, { mode: 'business', name: 'Business' }] },
  { id: 'life', name: 'Life', modes: [{ mode: 'lifestyle', name: 'Lifestyle' }, { mode: 'larpagram', name: 'Larpagram' }] },
];

export function hubOf(mode: Mode): Hub {
  return HUBS.find((h) => h.modes.some((m) => m.mode === mode))!.id;
}

/** What a screen is called on its own, as in "Take me to Crypto". */
export function modeName(mode: Mode): string {
  for (const h of HUBS) for (const m of h.modes) if (m.mode === mode) return m.name;
  return mode;
}

/** Which screen is up: the main menu and its pages, or the game itself. */
export type Screen = 'menu' | 'create' | 'load' | 'game';

/** Where the player is in the Kitoshi tutorial. */
export interface TutorialProgress {
  step: number;
  /** Counts when the step began. */
  at: Snap;
  /** steps: doing things. story: it all goes wrong. launch: the last $100. end: KitKoin. */
  phase: 'steps' | 'story' | 'launch' | 'end';
}

export type Toast = { id: number; tone: 'good' | 'bad' | 'neutral' | 'goal'; title: string; detail?: string };

export interface RunRecord {
  endedAt: string;
  days: number;
  netWorth: number;
  returnPct: number;
  goals: number;
}

export function loadLeaderboard(): RunRecord[] {
  try {
    return JSON.parse(read(BOARD_KEY) ?? '[]') as RunRecord[];
  } catch {
    return [];
  }
}

class GameStore {
  screen: Screen = 'menu';
  /** The game being played. Only read while screen is 'game'. */
  state: GameState = null as unknown as GameState;
  /** Save slot of the game being played. null in the tutorial. */
  slotId: string | null = null;
  tutorial: TutorialProgress | null = null;
  tutorialDone = read(TUTORIAL_DONE_KEY) === '1';
  saves: SaveMeta[] = listSaves();
  selected: string = COMPANIES[0].ticker;
  mode: Mode = 'stocks';
  /** The screen each hub opens on: the one you last used there. */
  lastInHub: Record<Hub, Mode> = { markets: 'stocks', hustle: 'jobs', life: 'lifestyle' };
  /** Coin on screen in coin mode. null shows the launch form. */
  selectedCoin: string | null = KIT_TICKER;
  /** Business on screen in business mode. null shows the start form. */
  selectedBiz: string | null = null;
  speed = 0;
  toasts: Toast[] = [];
  leaderboard: RunRecord[] = loadLeaderboard();
  /** Bumped on every change so React knows to redraw. */
  version = 0;
  private listeners = new Set<() => void>();
  private timer: number | undefined;
  private toastId = 1;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = () => this.version;

  /** Call after mutating state. */
  changed() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  select(ticker: string) {
    this.selected = ticker;
    this.changed();
  }

  setMode(mode: Mode) {
    this.mode = mode;
    this.lastInHub[hubOf(mode)] = mode;
    this.changed();
  }

  /** Open a hub on the screen you last used in it. */
  setHub(hub: Hub) {
    this.setMode(hubOf(this.mode) === hub ? this.mode : this.lastInHub[hub]);
  }

  selectCoin(ticker: string | null) {
    this.selectedCoin = ticker;
    this.changed();
  }

  selectBiz(ticker: string | null) {
    this.selectedBiz = ticker;
    this.changed();
  }

  setSpeed(i: number) {
    this.speed = i;
    window.clearInterval(this.timer);
    this.timer = undefined;
    if (SPEEDS[i].ms > 0) this.timer = window.setInterval(() => this.step(), SPEEDS[i].ms);
    this.changed();
  }

  step() {
    const res = tick(this.state);
    this.announce(res);
    if (this.state.day % 5 === 0) this.save();
    this.changed();
  }

  private announce(res: TickResult) {
    for (const t of res.fills) {
      this.toast({
        tone: t.side === 'buy' ? 'good' : 'neutral',
        title: `Limit order filled`,
        detail: `${t.side === 'buy' ? 'Bought' : 'Sold'} ${t.shares} ${t.ticker} at $${t.price.toFixed(2)}`,
      });
    }
    for (const c of res.cancelled) {
      this.toast({ tone: 'bad', title: `Order for ${c.order.ticker} cancelled`, detail: c.reason });
    }
    if (res.dividends > 0) {
      this.toast({ tone: 'good', title: 'Dividend paid', detail: `$${res.dividends.toFixed(2)} added to your cash` });
    }
    for (const id of res.goals) {
      const g = GOALS.find((x) => x.id === id);
      if (g) this.toast({ tone: 'goal', title: `Goal reached: ${g.title}`, detail: g.description });
    }
    for (const t of res.ruggedOnYou) {
      this.toast({ tone: 'bad', title: `$${t} got rugged`, detail: 'The dev pulled the money out. Your bag is worth nothing now.' });
    }
    for (const e of res.jobEvents) this.toast({ tone: e.tone, title: e.title, detail: e.detail });
    for (const t of res.newTips) {
      this.toast({ tone: 'neutral', title: `Tip from ${CONTACT_BY_ID[t.contactId]?.name ?? 'a contact'}`, detail: t.text });
    }
    // Free tips that fizzled with nothing at stake are logged on the Tips tab, not toasted.
    for (const e of res.insiderEvents) if (e.tone !== 'neutral') this.toast({ tone: e.tone, title: e.title, detail: e.detail });
    for (const e of res.lifestyleEvents) this.toast({ tone: e.tone, title: e.title, detail: e.detail });
    for (const e of res.socialEvents) this.toast({ tone: e.tone, title: `Larpagram: ${e.title}`, detail: e.detail });
    // Mining news only matters if you own rigs.
    if (this.state.mining.rigs.length) for (const e of res.miningEvents) this.toast({ tone: e.tone, title: e.title, detail: e.detail });
    // Bro chatter about coins you launched or hold.
    for (const p of res.coinPosts) {
      if (!p.ticker || p.tone === 'neutral' || res.ruggedOnYou.includes(p.ticker)) continue;
      const mine = this.state.crypto.coins.find((c) => c.ticker === p.ticker)?.mine;
      if (mine || this.state.crypto.bags[p.ticker]) this.toast({ tone: p.tone, title: `${p.author} on $${p.ticker}`, detail: p.text });
    }
    // Your businesses: fads, reviews and trouble get a nudge. Paydays get one toast for all of them.
    for (const n of res.bizNews) {
      if (n.tone !== 'neutral' && !n.text.startsWith('Payday')) {
        this.toast({ tone: n.tone, title: res.bizBankrupt.includes(n.ticker) ? `${n.ticker} went bankrupt` : `${n.ticker} news`, detail: n.text });
      }
    }
    if (res.bizPaid >= 1) {
      this.toast({ tone: 'good', title: 'Payday', detail: `Your businesses paid you $${res.bizPaid.toLocaleString('en-US', { maximumFractionDigits: 0 })} this week.` });
    }
    // Headlines about stocks you own deserve a nudge.
    for (const n of res.news) {
      if (n.tickers.some((t) => this.state.holdings[t]) && n.tone !== 'neutral') {
        this.toast({ tone: n.tone, title: n.tickers.join(', ') + ' in the news', detail: n.headline });
      }
    }
  }

  toast(t: Omit<Toast, 'id'>) {
    const toast = { ...t, id: this.toastId++ };
    this.toasts = [...this.toasts.slice(-3), toast];
    window.setTimeout(() => this.dismiss(toast.id), 5200);
  }

  dismiss(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.changed();
  }

  save() {
    if (this.screen !== 'game' || !this.slotId || this.state.tutorial) return;
    saveSlot(this.slotId, this.state);
  }

  // ---------- Menu ----------

  go(screen: Exclude<Screen, 'game'>) {
    if (this.screen === 'game') this.toMenu();
    this.screen = screen;
    if (screen === 'load') this.saves = listSaves();
    this.changed();
  }

  /** Start a fresh game as a new character. */
  newGame(player: Player) {
    const s = newGame();
    s.player = player;
    this.slotId = newId();
    this.enter(s, null);
    this.save();
    this.saves = listSaves();
    this.setSpeed(1);
  }

  loadGame(id: string): boolean {
    const s = loadSlot(id);
    if (!s) return false;
    this.slotId = id;
    this.enter(s, null);
    return true;
  }

  deleteSave(id: string) {
    deleteSlot(id);
    this.saves = listSaves();
    this.changed();
  }

  /** Save, stop the clock and go back to the main menu. */
  toMenu() {
    this.save();
    this.setSpeed(0);
    this.slotId = null;
    this.tutorial = null;
    setDayNumbersOnly(false);
    this.toasts = [];
    this.saves = listSaves();
    this.screen = 'menu';
    this.changed();
  }

  private enter(s: GameState, tutorial: TutorialProgress | null) {
    this.setSpeed(0);
    this.state = s;
    this.tutorial = tutorial;
    setDayNumbersOnly(!!s.tutorial);
    this.selected = Object.keys(s.holdings)[0] ?? COMPANIES[0].ticker;
    this.mode = 'stocks';
    this.lastInHub = { markets: 'stocks', hustle: 'jobs', life: 'lifestyle' };
    // KitKoin doesn't exist yet in the tutorial. Kitoshi hasn't made it.
    this.selectedCoin = s.tutorial ? null : KIT_TICKER;
    this.selectedBiz = s.business.list.find((b) => b.status === 'open')?.ticker ?? null;
    this.toasts = [];
    this.screen = 'game';
    this.changed();
  }

  // ---------- Tutorial ----------

  startTutorial() {
    const s = newGame();
    s.tutorial = true;
    s.player = { name: 'Kitoshi Nakamoto', handle: '@kitoshi' };
    this.slotId = null;
    this.enter(s, { step: 0, at: snap(s), phase: 'steps' });
  }

  /** Move to the next tutorial step, or into the story after the last one. */
  nextTutorialStep() {
    const t = this.tutorial;
    if (!t) return;
    if (t.phase === 'steps' && t.step + 1 < TUTORIAL_STEPS.length) {
      this.tutorial = { step: t.step + 1, at: snap(this.state), phase: 'steps' };
    } else if (t.phase === 'steps') {
      this.setSpeed(0);
      this.tutorial = { ...t, phase: 'story' };
    } else if (t.phase === 'story') {
      this.tutorial = { ...t, phase: 'launch' };
    } else if (t.phase === 'launch') {
      this.tutorial = { ...t, phase: 'end' };
      this.tutorialDone = true;
      write(TUTORIAL_DONE_KEY, '1');
    }
    this.changed();
  }

  /** Record this run on the leaderboard and start fresh. */
  retire() {
    const s = this.state;
    const nw = netWorth(s);
    const record: RunRecord = {
      endedAt: new Date().toISOString(),
      days: s.day,
      netWorth: nw,
      returnPct: nw / s.startingCash - 1,
      goals: Object.keys(s.goals).length,
    };
    this.leaderboard = [...this.leaderboard, record].sort((a, b) => b.returnPct - a.returnPct).slice(0, 10);
    write(BOARD_KEY, JSON.stringify(this.leaderboard));
    this.setSpeed(0);
    const player = s.player;
    this.state = newGame();
    this.state.player = player;
    this.selected = COMPANIES[0].ticker;
    this.mode = 'stocks';
    this.lastInHub = { markets: 'stocks', hustle: 'jobs', life: 'lifestyle' };
    this.selectedCoin = KIT_TICKER;
    this.selectedBiz = null;
    this.toasts = [];
    this.save();
    this.toast({ tone: 'goal', title: 'Run recorded', detail: `Finished at $${Math.round(nw).toLocaleString('en-US')}. New market, fresh $100,000.` });
    this.changed();
    return record;
  }
}

export const store = new GameStore();

window.addEventListener('beforeunload', () => store.save());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) store.save();
});

/** Re-render whenever the game changes. */
export function useGame() {
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store;
}
