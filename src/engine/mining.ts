/**
 * KitKoin mining. Buy a rig, plug it in, and it turns electricity into KIT.
 *
 * Like real mining it is a gamble. What you earn each day depends on:
 * - your rigs' hashrate, which slips as they wear out,
 * - the block reward, which halves with every KitKoin halving,
 * - the network difficulty, which chases the price (when KIT pumps, more
 *   miners plug in and your share shrinks, a few weeks later) and creeps
 *   up as new hardware arrives,
 * - plain luck: most days land near the average, some are poor, and now
 *   and then your pool finds a lucky block worth a week or two of mining.
 * Mining news nudges it all: heat waves raise power bills and fry rigs,
 * crackdowns elsewhere send rival miners offline, new chips make your
 * hardware worth less on the used market.
 *
 * Power is paid in cash every trading day. Mined kits land in your KitKoin
 * wallet, where you sell them like any other KIT. Mining has its own random
 * stream, so it never changes stocks, meme coins or the KitKoin price.
 */
import { KIT_START_PRICE } from './kitkoin';
import { chance, createRng, normal, pickWeighted, randInt, uniform, type Rng } from './rng';
import type { CoinPost } from './crypto';
import type { GameState } from './types';

export const MAX_RIGS = 24;
export const MAX_MINING_LOG = 60;
/** Block reward the yields below are tuned for. A halving cuts what you mine in half. */
const REF_REWARD = 450;
/** Kits one unit of hashrate mines per day at difficulty 1 and the reference reward: about $6.50 at the starting price. */
const BASE_YIELD = 6.5 / KIT_START_PRICE;
/** Daily creep in difficulty as new hardware joins the network, about 10% a year. */
const DIFFICULTY_CREEP = 0.0004;
/** How fast difficulty catches up with the price each day. */
const DIFFICULTY_CHASE = 0.03;
/** How strongly difficulty follows the price. Below 1, so a higher price still pays more in dollars. */
const PRICE_ELASTICITY = 0.75;
/** Used rigs sell for this share of what you paid, before wear and newer chips. */
const RESALE = 0.6;

export interface RigDef {
  id: string;
  name: string;
  blurb: string;
  price: number;
  /** Units of hashrate (TH/s, for flavor). */
  hash: number;
  /** Electricity per trading day, in dollars. */
  power: number;
  /** Chance it breaks on a given day when new. Rises as it wears. */
  fragility: number;
}

export const RIGS: RigDef[] = [
  { id: 'basement', name: 'Basement Box', price: 1_000, hash: 1, power: 2.5, fragility: 0.006,
    blurb: 'An old office PC with a secondhand graphics card zip-tied in. Loud, warm, and better than nothing.' },
  { id: 'tower', name: 'Gamer Tower', price: 2_000, hash: 2.2, power: 4, fragility: 0.005,
    blurb: 'RGB lights, two fans, one very good card. Games on the weekend, mines the rest of the time.' },
  { id: 'twin-gpu', name: 'Twin-GPU Beast', price: 5_000, hash: 6, power: 8.5, fragility: 0.005,
    blurb: 'Two top-end cards on an open frame. Your room is now ten degrees warmer.' },
  { id: 'asic', name: 'KitMiner K9 ASIC', price: 12_000, hash: 16, power: 22, fragility: 0.004,
    blurb: 'Built to do one thing: hash KitKoin. Sounds like a jet engine and is worth nothing for anything else.' },
  { id: 'rack', name: 'Liquid-cooled rack', price: 40_000, hash: 58, power: 80, fragility: 0.0035,
    blurb: 'Six ASICs sitting in coolant in a garage cabinet. Quieter, cooler, and it lasts longer.' },
  { id: 'container', name: 'Container farm', price: 150_000, hash: 230, power: 330, fragility: 0.003,
    blurb: 'A shipping container of miners parked next to a cheap hydro dam. This is a real mining operation.' },
];

export const RIG_BY_ID: Record<string, RigDef> = Object.fromEntries(RIGS.map((r) => [r.id, r]));

export type RigStatus = 'running' | 'off' | 'broken';

export interface OwnedRig {
  id: number;
  model: string;
  boughtDay: number;
  paid: number;
  /** 1 when new, wears down to 0. Lower means less hashrate and more breakdowns. */
  condition: number;
  status: RigStatus;
  /** What a repair costs while it is broken. */
  repairCost: number;
  /** Kits this rig has mined, and their value when mined. */
  mined: number;
  minedUsd: number;
  powerPaid: number;
}

export interface MiningEvent {
  id: number;
  day: number;
  tone: 'good' | 'bad' | 'neutral';
  title: string;
  detail: string;
}

export interface MiningDay {
  day: number;
  kits: number;
  usd: number;
  power: number;
  /** Today's output against what was expected: 1 is an average day. */
  luck: number;
}

export interface MiningState {
  rng: number;
  rigs: OwnedRig[];
  difficulty: number;
  /** Multiplies power bills while a heat wave or a cheap power deal lasts. */
  powerMult: number;
  powerDays: number;
  /** Multiplies breakdown odds while a heat wave lasts. */
  heat: number;
  heatDays: number;
  /** Used rigs lose value each time a new generation of chips comes out. */
  chipFactor: number;
  totalKits: number;
  totalUsd: number;
  powerPaid: number;
  spent: number;
  repairsPaid: number;
  /** The last few days, newest last, for the output chart. */
  days: MiningDay[];
  log: MiningEvent[];
  nextId: number;
}

export interface MiningTick {
  events: MiningEvent[];
  kits: number;
  power: number;
}

export type MiningResult = { ok: true; message: string } | { ok: false; error: string };

// ---------- Setup ----------

function difficultyTarget(price: number, day: number): number {
  return Math.pow(price / KIT_START_PRICE, PRICE_ELASTICITY) * Math.exp(DIFFICULTY_CREEP * Math.max(0, day));
}

export function newMining(seed: number, state: GameState): MiningState {
  return {
    rng: createRng((seed ^ 0x6d1e_bead) >>> 0).state,
    rigs: [],
    difficulty: difficultyTarget(state.kitkoin.price, state.day),
    powerMult: 1,
    powerDays: 0,
    heat: 1,
    heatDays: 0,
    chipFactor: 1,
    totalKits: 0,
    totalUsd: 0,
    powerPaid: 0,
    spent: 0,
    repairsPaid: 0,
    days: [],
    log: [],
    nextId: 1,
  };
}

/** Saves from before mining existed get it added. Needs KitKoin first. */
export function ensureMining(state: GameState): void {
  if (!state.mining) state.mining = newMining(state.seed, state);
}

// ---------- Numbers ----------

/** A rig's hashrate today. Worn rigs lose up to 30%. */
export function rigHash(r: OwnedRig): number {
  return RIG_BY_ID[r.model].hash * (0.7 + 0.3 * r.condition);
}

export function rigPower(m: MiningState, r: OwnedRig): number {
  return RIG_BY_ID[r.model].power * m.powerMult;
}

export function runningHash(m: MiningState): number {
  return m.rigs.reduce((sum, r) => sum + (r.status === 'running' ? rigHash(r) : 0), 0);
}

/** Kits per day one unit of hashrate mines on an average day right now. */
export function kitsPerHash(state: GameState): number {
  return (BASE_YIELD * (state.kitkoin.reward / REF_REWARD)) / state.mining.difficulty;
}

/** Expected dollars per day for a rig, before power, at today's price. */
export function rigRevenue(state: GameState, r: OwnedRig | RigDef): number {
  const hash = 'model' in r ? rigHash(r) : r.hash;
  return hash * kitsPerHash(state) * state.kitkoin.price;
}

/** Expected profit per day for a rig at today's price, difficulty and power bill. */
export function rigProfit(state: GameState, r: OwnedRig | RigDef): number {
  const power = 'model' in r ? rigPower(state.mining, r) : r.power * state.mining.powerMult;
  return rigRevenue(state, r) - power;
}

/** Trading days for a new rig to pay for itself if nothing changed. Infinity if it loses money. */
export function paybackDays(state: GameState, def: RigDef): number {
  const p = rigProfit(state, def);
  return p > 0 ? def.price / p : Infinity;
}

export function rigResale(m: MiningState, r: OwnedRig): number {
  return r.paid * RESALE * r.condition * m.chipFactor * (r.status === 'broken' ? 0.5 : 1);
}

export function miningValue(state: GameState): number {
  const m = state.mining;
  return m ? m.rigs.reduce((sum, r) => sum + rigResale(m, r), 0) : 0;
}

export function dailyPower(m: MiningState): number {
  return m.rigs.reduce((sum, r) => sum + (r.status === 'running' ? rigPower(m, r) : 0), 0);
}

// ---------- Daily step ----------

function logEvent(m: MiningState, day: number, out: MiningEvent[], tone: MiningEvent['tone'], title: string, detail: string) {
  const e: MiningEvent = { id: m.nextId++, day, tone, title, detail };
  m.log.push(e);
  if (m.log.length > MAX_MINING_LOG) m.log.splice(0, m.log.length - MAX_MINING_LOG);
  out.push(e);
}

interface MiningNews {
  weight: number;
  apply: (m: MiningState, rng: Rng) => void;
  tone: MiningEvent['tone'];
  title: string;
  detail: string;
}

const NEWS: MiningNews[] = [
  { weight: 3, tone: 'bad', title: 'Heat wave', detail: 'Power prices spike and rigs run hot. Bills are up and breakdowns are more likely for the next week or so.',
    apply: (m, rng) => { m.powerMult = 1.5; m.powerDays = randInt(rng, 5, 9); m.heat = 3; m.heatDays = m.powerDays; } },
  { weight: 2, tone: 'good', title: 'Cheap power deal', detail: 'Your utility is selling off surplus power at night. Mining bills drop 40% for a few weeks.',
    apply: (m, rng) => { m.powerMult = 0.6; m.powerDays = randInt(rng, 10, 20); m.heat = 1; m.heatDays = 0; } },
  { weight: 2, tone: 'bad', title: 'New chips announced', detail: 'A faster generation of ASICs is shipping. Big farms are upgrading, difficulty jumps and used rigs are worth less.',
    apply: (m) => { m.difficulty *= 1.08; m.chipFactor = Math.max(0.35, m.chipFactor * 0.88); } },
  { weight: 2, tone: 'good', title: 'Miners go dark', detail: 'A crackdown abroad knocked big farms offline. Difficulty drops, so your rigs win a bigger share of each block.',
    apply: (m) => { m.difficulty *= 0.88; } },
  { weight: 2, tone: 'bad', title: 'Mega farm goes live', detail: 'A listed company switched on 50,000 miners in one go. Everyone else\'s share of the blocks just shrank.',
    apply: (m) => { m.difficulty *= 1.06; } },
  { weight: 1, tone: 'good', title: 'Hydro season', detail: 'Rainy season means cheap hydro power. Bills down 25% for a while.',
    apply: (m, rng) => { m.powerMult = 0.75; m.powerDays = randInt(rng, 15, 30); } },
];

/** Advance mining one trading day. Run after KitKoin has moved; `kitPosts` are today's KitKoin headlines. */
export function stepMining(state: GameState, kitPosts: CoinPost[] = []): MiningTick {
  const m = state.mining;
  const k = state.kitkoin;
  const rng: Rng = { state: m.rng };
  const day = state.day;
  const events: MiningEvent[] = [];

  // The weather and the news.
  if (m.powerDays > 0 && --m.powerDays === 0) m.powerMult = 1;
  if (m.heatDays > 0 && --m.heatDays === 0) m.heat = 1;
  if (chance(rng, 0.025)) {
    const n = pickWeighted(rng, NEWS, (x) => x.weight)!;
    n.apply(m, rng);
    logEvent(m, day, events, n.tone, n.title, n.detail);
  }
  // KitKoin headlines about mining bans send rival miners offline.
  if (kitPosts.some((p) => /banned KitKoin mining/i.test(p.text))) {
    m.difficulty *= 0.9;
    logEvent(m, day, events, 'good', 'Rival miners unplug', 'After the mining ban, a chunk of the network went offline. Your share of each block goes up.');
  }

  // Difficulty chases the price with a lag, plus a little noise.
  const target = difficultyTarget(k.price, day);
  m.difficulty = Math.max(0.05, m.difficulty + DIFFICULTY_CHASE * (target - m.difficulty)) * Math.exp(0.01 * normal(rng));

  // Rigs wear and sometimes break.
  for (const r of m.rigs) {
    if (r.status !== 'running') continue;
    const def = RIG_BY_ID[r.model];
    r.condition = Math.max(0, r.condition - uniform(rng, 0.0006, 0.0014) * (m.heat > 1 ? 1.5 : 1));
    const p = def.fragility * (1 + 3 * (1 - r.condition)) * m.heat;
    if (chance(rng, p)) {
      r.status = 'broken';
      r.repairCost = Math.round(def.price * uniform(rng, 0.06, 0.18));
      logEvent(m, day, events, 'bad', `${def.name} broke down`, `${breakReason(rng)} It's offline until you pay ${'$' + r.repairCost.toLocaleString('en-US')} to fix it, or you can scrap it.`);
    }
  }

  // Can't pay for power? The utility cuts you off.
  const bill = dailyPower(m);
  if (bill > 0 && state.cash < bill) {
    for (const r of m.rigs) if (r.status === 'running') r.status = 'off';
    logEvent(m, day, events, 'bad', 'Power cut off', 'You couldn\'t cover the electric bill, so the utility shut off your rigs. Turn them back on when you have cash.');
    m.days.push({ day, kits: 0, usd: 0, power: 0, luck: 0 });
    if (m.days.length > 60) m.days.shift();
    m.rng = rng.state;
    return { events, kits: 0, power: 0 };
  }

  // Mine. Pool luck is shared across all your rigs.
  const hash = runningHash(m);
  let kits = 0;
  let luck = 0;
  if (hash > 0) {
    const expected = hash * kitsPerHash(state);
    luck = Math.exp(0.32 * normal(rng) - 0.05);
    if (chance(rng, 0.02)) {
      luck *= 0.25;
      logEvent(m, day, events, 'bad', 'Orphaned block', 'Your pool found a block, but another one beat it to the network. Today\'s haul is tiny.');
    } else if (chance(rng, 0.012)) {
      const bonus = uniform(rng, 4, 15);
      luck += bonus;
      logEvent(m, day, events, 'good', 'Lucky block!', `Your pool hit a block way ahead of schedule. Today you mined about ${Math.round(bonus + 1)} days' worth of KIT.`);
    }
    kits = expected * luck;
    for (const r of m.rigs) {
      if (r.status !== 'running') continue;
      const share = rigHash(r) / hash;
      r.mined += kits * share;
      r.minedUsd += kits * share * k.price;
      r.powerPaid += rigPower(m, r);
    }
    // Mined kits count at their value today, like income.
    k.kits += kits;
    k.cost += kits * k.price;
    m.totalKits += kits;
    m.totalUsd += kits * k.price;
  }
  state.cash -= bill;
  m.powerPaid += bill;
  if (hash > 0 || bill > 0) {
    m.days.push({ day, kits, usd: kits * k.price, power: bill, luck });
    if (m.days.length > 60) m.days.shift();
  }

  m.rng = rng.state;
  return { events, kits, power: bill };
}

const BREAKS = [
  'The fan seized and it cooked itself.',
  'A power surge popped the supply.',
  'One of the boards just stopped answering.',
  'The cat knocked it over. Again.',
  'It started smelling like burnt toast, so you pulled the plug.',
];

function breakReason(rng: Rng): string {
  return BREAKS[Math.floor(uniform(rng, 0, BREAKS.length - 1e-9))];
}

// ---------- Player actions ----------

export function buyRig(state: GameState, model: string): MiningResult {
  const m = state.mining;
  const def = RIG_BY_ID[model];
  if (!def) return { ok: false, error: 'No such rig.' };
  if (m.rigs.length >= MAX_RIGS) return { ok: false, error: `You have no room for more than ${MAX_RIGS} rigs.` };
  if (def.price > state.cash + 1e-9) return { ok: false, error: `You need ${'$' + def.price.toLocaleString('en-US')} in cash.` };
  state.cash -= def.price;
  m.spent += def.price;
  m.rigs.push({ id: m.nextId++, model, boughtDay: state.day, paid: def.price, condition: 1, status: 'running', repairCost: 0, mined: 0, minedUsd: 0, powerPaid: 0 });
  return { ok: true, message: `Bought a ${def.name}. It starts mining at the next close.` };
}

function findRig(state: GameState, id: number): OwnedRig | undefined {
  return state.mining.rigs.find((r) => r.id === id);
}

/** Switch a rig on or off. Off rigs don't mine, don't use power and don't wear. */
export function toggleRig(state: GameState, id: number): MiningResult {
  const r = findRig(state, id);
  if (!r) return { ok: false, error: 'No such rig.' };
  if (r.status === 'broken') return { ok: false, error: 'It\'s broken. Repair it first.' };
  r.status = r.status === 'running' ? 'off' : 'running';
  return { ok: true, message: `${RIG_BY_ID[r.model].name} ${r.status === 'running' ? 'switched on' : 'switched off'}.` };
}

export function repairRig(state: GameState, id: number): MiningResult {
  const r = findRig(state, id);
  if (!r) return { ok: false, error: 'No such rig.' };
  if (r.status !== 'broken') return { ok: false, error: 'It isn\'t broken.' };
  if (r.repairCost > state.cash + 1e-9) return { ok: false, error: 'Not enough cash for the repair.' };
  state.cash -= r.repairCost;
  state.mining.repairsPaid += r.repairCost;
  r.status = 'running';
  // New parts bring some of its life back.
  r.condition = Math.min(1, r.condition + 0.1);
  r.repairCost = 0;
  return { ok: true, message: `${RIG_BY_ID[r.model].name} is fixed and mining again.` };
}

export function sellRig(state: GameState, id: number): MiningResult {
  const m = state.mining;
  const r = findRig(state, id);
  if (!r) return { ok: false, error: 'No such rig.' };
  const usd = rigResale(m, r);
  state.cash += usd;
  m.rigs = m.rigs.filter((x) => x !== r);
  return { ok: true, message: `Sold your ${RIG_BY_ID[r.model].name} for ${'$' + Math.round(usd).toLocaleString('en-US')}.` };
}
