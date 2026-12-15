/**
 * KitKoin ($KIT), the king of the crypto world. A parody of the coin that
 * started it all: a fixed supply of 21 million, a creator nobody has ever
 * met, halvings that cut new supply in half, and holders who never sell.
 *
 * It is built to dominate. It is worth more than every listed company
 * combined, it trades on a deep exchange (no bonding curve, so your order
 * doesn't move the price), and the whole meme coin scene follows its lead:
 * when KitKoin pumps the bros get greedy, and when it dumps they panic.
 *
 * Its price runs on a halving cycle. A run-up after each halving, a blow-off
 * top, then a long "crypto winter", with a slow rise in the floor under it
 * all. Big news (a country adopting it, an exchange hack) lands on top.
 *
 * KitKoin has its own random stream, so it never changes stocks or meme coins
 * except through the crypto mood it pushes around.
 */
import { chance, createRng, normal, pick, pickWeighted, randInt, uniform, type Rng } from './rng';
import type { CoinPost } from './crypto';
import type { Drift, GameState } from './types';

export const KIT_TICKER = 'KIT';
export const KIT_NAME = 'KitKoin';
export const KIT_MAX_SUPPLY = 21_000_000;
/** Mined before the player arrives. */
export const KIT_START_SUPPLY = 19_700_000;
export const KIT_START_PRICE = 42_069;
/** Exchange fee on every buy and sell. */
export const KIT_FEE = 0.005;
/** Trading days between halvings. */
export const KIT_HALVING_EVERY = 210;
/** How hard KitKoin's daily move pushes the meme coin mood. */
export const KIT_MOOD_PULL = 0.9;

const TRADING_DAYS = 252;
const VOL = 0.62;
/** Slow rise of the floor: about 30% a year. */
const FLOOR_GROWTH = 0.0011;
const REVERSION = 0.006;
/** Extra daily pull back up when the price sinks below its floor. */
const FLOOR_SUPPORT = 0.03;
const PREHISTORY = 252;
const KIT_CREATOR = '@kitoshi_nakamoto';
const MAXIS = ['@laser_eyes_larry', '@kit_maxi', '@hodl_harriet', '@21m_or_bust', '@stack_kits', '@whisker_whale', '@purrfect_hands'];
const DOOMERS = ['@nocoiner_nate', '@tulip_truther', '@bubble_watch'];

export interface KitTrade {
  id: number;
  day: number;
  side: 'buy' | 'sell';
  kits: number;
  usd: number;
  price: number;
  realized?: number;
  realizedPct?: number;
}

export interface KitKoinState {
  rng: number;
  price: number;
  prevClose: number;
  /** Daily closes. The last one is today. */
  history: number[];
  drifts: Drift[];
  volMult: number;
  /** Kits mined so far, and per trading day. */
  supply: number;
  reward: number;
  lastHalving: number;
  nextHalving: number;
  halvings: number;
  ath: number;
  athDay: number;
  /** Day the floor trend starts from, and the log price it starts at. */
  baseDay: number;
  baseLog: number;
  /** What the player holds. */
  kits: number;
  cost: number;
  trades: KitTrade[];
  /** Today's log move, for the crypto mood. */
  lastMove: number;
  nextId: number;
}

export type KitResult = { ok: true; kits: number; usd: number; message: string } | { ok: false; error: string };

// ---------- Numbers ----------

export function kitMcap(k: KitKoinState): number {
  return k.price * k.supply;
}

export function kitValue(state: GameState): number {
  const k = state.kitkoin;
  return k ? k.kits * k.price * (1 - KIT_FEE) : 0;
}

export function kitChange(k: KitKoinState): number {
  return k.prevClose ? k.price / k.prevClose - 1 : 0;
}

/** Where we are in the halving cycle, 0 right after one and 1 just before the next. */
export function cyclePhase(k: KitKoinState, day: number): number {
  return Math.min(1, Math.max(0, (day - k.lastHalving) / KIT_HALVING_EVERY));
}

export function cycleLabel(k: KitKoinState, day: number): string {
  const p = cyclePhase(k, day);
  if (p < 0.12) return 'Halving hangover';
  if (p < 0.42) return 'Bull run';
  if (p < 0.55) return 'Euphoria';
  if (p < 0.85) return 'Crypto winter';
  return 'Pre-halving hopium';
}

/**
 * Extra drift from the halving cycle. It sums to zero over a cycle, so the
 * floor growth carries the long-run trend and the cycle makes it swing.
 */
function cycleDrift(phase: number): number {
  return 0.0042 * Math.sin(2 * Math.PI * (phase - 0.05));
}

/** Share of the whole crypto market that is KitKoin. */
export function kitDominance(state: GameState): number {
  const k = state.kitkoin;
  const kit = kitMcap(k);
  let memes = 0;
  for (const c of state.crypto?.coins ?? []) {
    if (c.status === 'live') memes += (c.v / c.t) * 1_000_000_000;
  }
  return kit / (kit + memes);
}

// ---------- Setup ----------

function post(state: GameState, out: CoinPost[], author: string, text: string, tone: CoinPost['tone']) {
  const cs = state.crypto;
  if (!cs) return;
  const p: CoinPost = { id: cs.nextId++, day: state.day, author, text, tone, ticker: KIT_TICKER };
  cs.posts.push(p);
  out.push(p);
}

export function newKitKoin(seed: number, day: number): KitKoinState {
  const start = day - PREHISTORY;
  const k: KitKoinState = {
    rng: createRng((seed ^ 0x4b17_c0de) >>> 0).state,
    price: KIT_START_PRICE,
    prevClose: KIT_START_PRICE,
    history: [KIT_START_PRICE],
    drifts: [],
    volMult: 1,
    supply: KIT_START_SUPPLY - 450 * PREHISTORY,
    reward: 900,
    // A year ago we were just past the last halving.
    lastHalving: start - 30,
    nextHalving: start - 30 + KIT_HALVING_EVERY,
    halvings: 4,
    ath: KIT_START_PRICE,
    athDay: start,
    baseDay: start,
    baseLog: Math.log(KIT_START_PRICE * 0.8),
    kits: 0,
    cost: 0,
    trades: [],
    lastMove: 0,
    nextId: 1,
  };
  // Run a year of history so the chart has something on day one.
  const scratch = { day: start, kitkoin: k, market: { regime: 'bull' } } as unknown as GameState;
  for (let i = 0; i < PREHISTORY; i++) {
    scratch.day += 1;
    stepKitKoin(scratch);
  }
  return k;
}

/** Saves from before KitKoin existed get it added. */
export function ensureKitKoin(state: GameState): void {
  if (!state.kitkoin) state.kitkoin = newKitKoin(state.seed, state.day);
}

// ---------- Daily step ----------

interface KitEvent {
  weight: number;
  move: [number, number];
  days: [number, number];
  /** 'doomer' picks one of the nocoiners. */
  author: string;
  text: string;
}

const EVENTS: KitEvent[] = [
  { weight: 2, move: [0.08, 0.16], days: [3, 6], author: '@kitkoin_news', text: 'a small island nation just made KitKoin legal tender. ministers posing with laser eyes' },
  { weight: 2, move: [0.06, 0.12], days: [3, 5], author: '@kitkoin_news', text: 'regulators approve the first KitKoin fund. your grandma can buy $KIT in her retirement account now' },
  { weight: 2, move: [0.05, 0.1], days: [2, 4], author: '@kitkoin_news', text: 'a listed company just put its whole cash pile into $KIT. the CEO says he "never sells"' },
  { weight: 2, move: [-0.14, -0.07], days: [2, 4], author: '@kitkoin_news', text: 'major exchange hacked, 40,000 KIT stolen. withdrawals paused "out of caution"' },
  { weight: 2, move: [-0.12, -0.06], days: [3, 5], author: 'doomer', text: 'a big economy just banned KitKoin mining. again. for the ninth time' },
  { weight: 1, move: [-0.1, -0.05], days: [1, 3], author: '@chainsleuth', text: 'coins from a wallet linked to kitoshi just moved for the first time in years 👀' },
  { weight: 2, move: [0.04, 0.08], days: [1, 3], author: '@laser_eyes_larry', text: 'laser eyes are trending again. everyone with a cat avatar is buying $KIT' },
  { weight: 1, move: [-0.08, -0.04], days: [1, 2], author: '@whisker_whale', text: 'a whale just dumped 5,000 KIT on the market in one go. who is this' },
];

/** Advance KitKoin one trading day. */
export function stepKitKoin(state: GameState, out: CoinPost[] = []): number {
  const k = state.kitkoin;
  const rng: Rng = { state: k.rng };
  const day = state.day;
  k.prevClose = k.price;

  // Halving.
  if (day >= k.nextHalving) {
    k.halvings += 1;
    k.lastHalving = day;
    k.nextHalving = day + KIT_HALVING_EVERY;
    k.reward /= 2;
    post(state, out, KIT_CREATOR, `halving #${k.halvings} is done. new kits per day cut in half to ${k.reward.toFixed(0)}. you know what happens next`, 'good');
  } else if (k.nextHalving - day === 10) {
    post(state, out, pick(rng, MAXIS), `10 days to the $KIT halving. supply shock incoming. stack while you can 🐱`, 'good');
  }
  k.supply = Math.min(KIT_MAX_SUPPLY, k.supply + k.reward);

  // News.
  let shock = 0;
  if (chance(rng, 0.03)) {
    const ev = pickWeighted(rng, EVENTS, (e) => e.weight)!;
    const move = uniform(rng, ev.move[0], ev.move[1]);
    const days = randInt(rng, ev.days[0], ev.days[1]);
    // Most of the move lands today, the rest drifts in over the next few days.
    shock = move * 0.6;
    k.drifts.push({ perDay: (move * 0.4) / days, days });
    k.volMult = Math.max(k.volMult, 1.6);
    post(state, out, ev.author === 'doomer' ? pick(rng, DOOMERS) : ev.author, ev.text, move > 0 ? 'good' : 'bad');
  }

  let drift = 0;
  for (const d of k.drifts) { drift += d.perDay; d.days -= 1; }
  k.drifts = k.drifts.filter((d) => d.days > 0);

  const phase = cyclePhase(k, day);
  const floor = k.baseLog + FLOOR_GROWTH * (day - k.baseDay);
  const bear = state.market?.regime === 'bear' ? -0.0012 : 0;
  const sigma = (VOL / Math.sqrt(TRADING_DAYS)) * k.volMult;
  // Above the floor the pull back toward the trend is weak, so the cycle and news can carry it a long way.
  // Below it, the diamond hands buy every dip, so it never stays cheap for long.
  const logP = Math.log(k.price);
  const pull = logP < floor ? FLOOR_SUPPORT * (floor - logP) : 0;
  const r = cycleDrift(phase) + FLOOR_GROWTH + bear + drift + shock + pull
    + REVERSION * (floor + 0.25 - logP)
    + sigma * normal(rng);
  k.price = Math.max(100, Math.round(k.price * Math.exp(r) * 100) / 100);
  k.history.push(k.price);
  k.volMult = 1 + (k.volMult - 1) * 0.9;
  k.lastMove = Math.log(k.price / k.prevClose);

  if (k.price > k.ath) {
    if (day - k.athDay > 20) post(state, out, pick(rng, MAXIS), `$KIT just hit a new all-time high at $${Math.round(k.price).toLocaleString('en-US')}. have fun staying poor`, 'good');
    k.ath = k.price;
    k.athDay = day;
  }
  if (k.lastMove < -0.08) {
    post(state, out, pick(rng, DOOMERS), `$KIT down ${Math.round(-k.lastMove * 100)}% today. told you it was a bubble`, 'bad');
  } else if (k.lastMove > 0.08) {
    post(state, out, pick(rng, MAXIS), `$KIT up ${Math.round(k.lastMove * 100)}% today. the orange cat wins again`, 'good');
  }

  k.rng = rng.state;
  return k.lastMove;
}

// ---------- Player actions ----------

function record(k: KitKoinState, day: number, t: Omit<KitTrade, 'id' | 'day'>) {
  k.trades.push({ id: k.nextId++, day, ...t });
  if (k.trades.length > 300) k.trades.splice(0, k.trades.length - 300);
}

export function formatKits(n: number): string {
  if (n >= 100) return n.toLocaleString('en-US', { maximumFractionDigits: 1 });
  if (n >= 1) return n.toFixed(3);
  return n.toFixed(5);
}

export function buyKit(state: GameState, usd: number): KitResult {
  const k = state.kitkoin;
  if (!(usd >= 1)) return { ok: false, error: 'Spend at least $1.' };
  if (usd > state.cash + 1e-9) return { ok: false, error: 'Not enough cash.' };
  const kits = (usd * (1 - KIT_FEE)) / k.price;
  state.cash -= usd;
  k.kits += kits;
  k.cost += usd;
  record(k, state.day, { side: 'buy', kits, usd, price: k.price });
  return { ok: true, kits, usd, message: `Bought ${formatKits(kits)} KIT for $${usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}.` };
}

export function sellKit(state: GameState, kits: number): KitResult {
  const k = state.kitkoin;
  if (k.kits <= 0) return { ok: false, error: "You don't hold any KitKoin." };
  if (!(kits > 0)) return { ok: false, error: 'Pick how much to sell.' };
  kits = Math.min(kits, k.kits);
  const usd = kits * k.price * (1 - KIT_FEE);
  const costSold = (k.cost / k.kits) * kits;
  state.cash += usd;
  k.kits -= kits;
  k.cost -= costSold;
  if (k.kits < 1e-9) { k.kits = 0; k.cost = 0; }
  const realized = usd - costSold;
  record(k, state.day, { side: 'sell', kits, usd, price: k.price, realized, realizedPct: costSold > 0 ? usd / costSold - 1 : 0 });
  return { ok: true, kits, usd, message: `Sold ${formatKits(kits)} KIT for $${usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}.` };
}
