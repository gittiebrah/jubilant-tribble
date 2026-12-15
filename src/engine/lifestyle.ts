/**
 * Lifestyle: spend your winnings on cars, homes, yachts, a jet and
 * collectibles. Everything costs upkeep every trading day, most of it loses
 * value, and selling costs a fee. In return each thing gives status and
 * perks that reach into the rest of the game: your meme coin posts land
 * harder, influencers charge you less, interviews and reviews go better, and
 * your businesses draw more customers. Own a party venue and you can throw a
 * party for a burst of buzz. If you can't cover upkeep, the bank repossesses
 * things at a steep discount. Lifestyle runs on its own random stream, so it
 * never changes the stock market.
 */
import { chance, createRng, normal, pick, uniform } from './rng';
import type { GameState } from './types';

export const TRADING_DAYS = 252;
/** Trading days between parties. */
export const PARTY_COOLDOWN = 20;
/** Share of buzz left after each day. */
export const BUZZ_DECAY = 0.93;
/** Repossessed things sell for this share of their value. */
export const REPO_HAIRCUT = 0.7;
export const MAX_LIFESTYLE_LOG = 60;

export type LuxCategory = 'car' | 'home' | 'yacht' | 'jet' | 'collectible';

export const CATEGORIES: { id: LuxCategory; name: string }[] = [
  { id: 'car', name: 'Cars' },
  { id: 'home', name: 'Homes' },
  { id: 'yacht', name: 'Boats' },
  { id: 'jet', name: 'Aircraft' },
  { id: 'collectible', name: 'Collectibles' },
];

/** What owning things does for the rest of the game. */
export interface Perks {
  /** Extra hype on your own meme coins: their baseline and your posts (0.2 = +20%). */
  coinHype: number;
  /** Discount on paid influencers. */
  kolDiscount: number;
  /** Added chance a job interview turns into an offer. */
  hireOdds: number;
  /** Nudge toward a good quarterly review (in review-score units). */
  review: number;
  /** Extra customers at your businesses (0.05 = +5%). */
  bizDemand: number;
}

export const PERK_CAPS: Perks = { coinHype: 0.6, kolDiscount: 0.5, hireOdds: 0.15, review: 0.4, bizDemand: 0.2 };

export interface LuxItemDef {
  id: string;
  name: string;
  category: LuxCategory;
  blurb: string;
  price: number;
  /** Insurance, fuel, crew, tax and repairs per year. */
  upkeepYear: number;
  /** Expected yearly change in value. Negative means it depreciates. */
  drift: number;
  /** Yearly volatility of its value. */
  vol: number;
  /** Share of the value lost to dealers, agents or auction houses on a sale. */
  sellFee: number;
  status: number;
  perks: Partial<Perks>;
  /** You can throw parties here. */
  venue?: boolean;
}

export const LUX_ITEMS: LuxItemDef[] = [
  {
    id: 'hatchback', name: 'Used hatchback', category: 'car', price: 14_000, upkeepYear: 2_400, drift: -0.12, vol: 0.03, sellFee: 0.1, status: 1,
    perks: { hireOdds: 0.03 }, blurb: 'Gets you to interviews on time. Nobody is impressed, but nobody has to be.',
  },
  {
    id: 'ev-sedan', name: 'Electric sedan', category: 'car', price: 58_000, upkeepYear: 3_600, drift: -0.15, vol: 0.04, sellFee: 0.1, status: 4,
    perks: { hireOdds: 0.04, review: 0.08 }, blurb: 'Quiet, quick, and it parks in the good spot at work.',
  },
  {
    id: 'supercar', name: 'Italian supercar', category: 'car', price: 340_000, upkeepYear: 18_000, drift: -0.08, vol: 0.05, sellFee: 0.1, status: 14,
    perks: { coinHype: 0.15 }, blurb: 'Crypto bros love a flex. Your coin posts get far more attention from the driver’s seat.',
  },
  {
    id: 'hypercar', name: 'Limited hypercar', category: 'car', price: 3_100_000, upkeepYear: 90_000, drift: 0.02, vol: 0.12, sellFee: 0.08, status: 30,
    perks: { coinHype: 0.25, kolDiscount: 0.15 }, blurb: 'One of 99 ever made. Collectors bid it up, and influencers want a ride.',
  },
  {
    id: 'condo', name: 'City condo', category: 'home', price: 480_000, upkeepYear: 14_000, drift: 0.03, vol: 0.06, sellFee: 0.06, status: 5,
    perks: { review: 0.1 }, blurb: 'A short walk to the office. You show up rested, and your manager notices.',
  },
  {
    id: 'penthouse', name: 'Skyline penthouse', category: 'home', price: 3_800_000, upkeepYear: 95_000, drift: 0.035, vol: 0.08, sellFee: 0.06, status: 20,
    perks: { hireOdds: 0.05, bizDemand: 0.04 }, venue: true, blurb: 'Rooftop terrace for forty. Good for parties and better for networking.',
  },
  {
    id: 'mansion', name: 'Hillside mansion', category: 'home', price: 12_000_000, upkeepYear: 380_000, drift: 0.03, vol: 0.08, sellFee: 0.06, status: 35,
    perks: { review: 0.15, bizDemand: 0.07 }, venue: true, blurb: 'Pool, guest house, staff. People want to be invited, and they talk about your brands.',
  },
  {
    id: 'island', name: 'Private island', category: 'home', price: 65_000_000, upkeepYear: 2_600_000, drift: 0.02, vol: 0.1, sellFee: 0.08, status: 70,
    perks: { coinHype: 0.2, bizDemand: 0.08 }, venue: true, blurb: 'The ultimate flex. Photos from here go viral on their own.',
  },
  {
    id: 'cruiser', name: 'Day cruiser', category: 'yacht', price: 220_000, upkeepYear: 22_000, drift: -0.1, vol: 0.04, sellFee: 0.12, status: 6,
    perks: { coinHype: 0.05 }, blurb: 'Weekends on the water. Good content, bad investment.',
  },
  {
    id: 'superyacht', name: 'Superyacht', category: 'yacht', price: 28_000_000, upkeepYear: 2_800_000, drift: -0.07, vol: 0.05, sellFee: 0.12, status: 55,
    perks: { coinHype: 0.2, kolDiscount: 0.3 }, venue: true, blurb: 'A crew of 20 and a helipad. Influencers will shill for you just to get aboard.',
  },
  {
    id: 'jet', name: 'Private jet', category: 'jet', price: 14_000_000, upkeepYear: 1_400_000, drift: -0.08, vol: 0.04, sellFee: 0.1, status: 40,
    perks: { review: 0.12, hireOdds: 0.06, bizDemand: 0.06 }, blurb: 'Visit every store in a day and never miss a meeting.',
  },
  {
    id: 'watch', name: 'Swiss watch', category: 'collectible', price: 42_000, upkeepYear: 600, drift: 0.04, vol: 0.12, sellFee: 0.12, status: 3,
    perks: { hireOdds: 0.03 }, blurb: 'Interviewers glance at your wrist. Can hold its value if you pick well.',
  },
  {
    id: 'art', name: 'Blue-chip painting', category: 'collectible', price: 2_200_000, upkeepYear: 30_000, drift: 0.06, vol: 0.22, sellFee: 0.15, status: 18,
    perks: { coinHype: 0.05, bizDemand: 0.03 }, blurb: 'Might double, might halve. Auction houses take a big cut when you sell.',
  },
];

export function findLux(id: string): LuxItemDef | undefined {
  return LUX_ITEMS.find((d) => d.id === id);
}

export interface OwnedLux {
  id: string;
  boughtDay: number;
  paid: number;
  /** Market value today, before any selling fee. */
  value: number;
  upkeepPaid: number;
}

export type LifestyleEventKind = 'buy' | 'sell' | 'repo' | 'party' | 'viral' | 'repair';

export interface LifestyleEvent {
  id: number;
  day: number;
  kind: LifestyleEventKind;
  tone: 'good' | 'bad' | 'neutral';
  title: string;
  detail: string;
}

export interface LifestyleState {
  rng: number;
  nextId: number;
  owned: OwnedLux[];
  /** Short-lived excitement from parties and viral moments, 0 to about 1.5. */
  buzz: number;
  lastPartyDay: number | null;
  spent: number;
  upkeepPaid: number;
  parties: number;
  log: LifestyleEvent[];
}

export function newLifestyle(seed: number): LifestyleState {
  return {
    rng: createRng((seed ^ 0x11f_e57e) >>> 0).state,
    nextId: 1,
    owned: [],
    buzz: 0,
    lastPartyDay: null,
    spent: 0,
    upkeepPaid: 0,
    parties: 0,
    log: [],
  };
}

/** Saves from before lifestyle existed start with nothing. */
export function ensureLifestyle(state: GameState): void {
  if (!state.lifestyle) state.lifestyle = newLifestyle(state.seed);
}

function logEvent(ls: LifestyleState, day: number, e: Omit<LifestyleEvent, 'id' | 'day'>, out: LifestyleEvent[]): LifestyleEvent {
  const full: LifestyleEvent = { id: ls.nextId++, day, ...e };
  ls.log.push(full);
  if (ls.log.length > MAX_LIFESTYLE_LOG) ls.log.splice(0, ls.log.length - MAX_LIFESTYLE_LOG);
  out.push(full);
  return full;
}

const fmt = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

// ---------- Reading ----------

export function owns(state: GameState, id: string): boolean {
  return !!state.lifestyle?.owned.some((o) => o.id === id);
}

/** What you'd get for it after the dealer, agent or auction house takes a cut. */
export function resaleValue(o: OwnedLux): number {
  const def = findLux(o.id);
  return o.value * (1 - (def?.sellFee ?? 0));
}

/** Counted in net worth at what you could sell it all for. */
export function lifestyleValue(state: GameState): number {
  if (!state.lifestyle) return 0;
  return state.lifestyle.owned.reduce((sum, o) => sum + resaleValue(o), 0);
}

export function dailyUpkeep(state: GameState): number {
  if (!state.lifestyle) return 0;
  return state.lifestyle.owned.reduce((sum, o) => sum + (findLux(o.id)?.upkeepYear ?? 0) / TRADING_DAYS, 0);
}

export function statusPoints(state: GameState): number {
  if (!state.lifestyle) return 0;
  return state.lifestyle.owned.reduce((sum, o) => sum + (findLux(o.id)?.status ?? 0), 0);
}

export const STATUS_TIERS = [
  { min: 0, name: 'Nobody' },
  { min: 4, name: 'Comfortable' },
  { min: 15, name: 'Baller' },
  { min: 45, name: 'High roller' },
  { min: 100, name: 'Mogul' },
  { min: 200, name: 'Icon' },
] as const;

export function statusTier(points: number): { name: string; index: number; next?: { name: string; min: number } } {
  let index = 0;
  for (let i = 0; i < STATUS_TIERS.length; i++) if (points >= STATUS_TIERS[i].min) index = i;
  const next = STATUS_TIERS[index + 1];
  return { name: STATUS_TIERS[index].name, index, next: next ? { name: next.name, min: next.min } : undefined };
}

/** Everything you own plus buzz from parties, each perk capped. Safe to call on any state. */
export function lifestylePerks(state: GameState): Perks {
  const p: Perks = { coinHype: 0, kolDiscount: 0, hireOdds: 0, review: 0, bizDemand: 0 };
  const ls = state.lifestyle;
  if (!ls) return p;
  for (const o of ls.owned) {
    const def = findLux(o.id);
    if (!def) continue;
    for (const k of Object.keys(def.perks) as (keyof Perks)[]) p[k] += def.perks[k] ?? 0;
  }
  // Buzz from a party wears off over a few weeks.
  p.coinHype += 0.35 * ls.buzz;
  p.bizDemand += 0.08 * ls.buzz;
  p.review += 0.15 * ls.buzz;
  for (const k of Object.keys(p) as (keyof Perks)[]) p[k] = Math.min(PERK_CAPS[k], p[k]);
  return p;
}

// ---------- Buying and selling ----------

export type LifestyleResult = { ok: true; message: string; event?: LifestyleEvent } | { ok: false; error: string };

export function buyLux(state: GameState, id: string): LifestyleResult {
  ensureLifestyle(state);
  const ls = state.lifestyle;
  const def = findLux(id);
  if (!def) return { ok: false, error: 'Nothing like that for sale.' };
  if (owns(state, id)) return { ok: false, error: `You already own a ${def.name.toLowerCase()}.` };
  if (def.price > state.cash + 1e-9) return { ok: false, error: `You need ${fmt(def.price)} in cash.` };
  state.cash -= def.price;
  ls.spent += def.price;
  ls.owned.push({ id, boughtDay: state.day, paid: def.price, value: def.price, upkeepPaid: 0 });
  const loss = def.price * def.sellFee;
  const event = logEvent(ls, state.day, {
    kind: 'buy', tone: 'neutral', title: `Bought a ${def.name.toLowerCase()}`,
    detail: `${fmt(def.price)} paid. Upkeep runs ${fmt(def.upkeepYear)} a year, and it's worth ${fmt(loss)} less the moment you'd try to sell.`,
  }, []);
  return { ok: true, message: `It's yours. Upkeep is ${fmt(def.upkeepYear / TRADING_DAYS)} a trading day.`, event };
}

export function sellLux(state: GameState, id: string): LifestyleResult {
  ensureLifestyle(state);
  const ls = state.lifestyle;
  const i = ls.owned.findIndex((o) => o.id === id);
  if (i < 0) return { ok: false, error: "You don't own that." };
  const o = ls.owned[i];
  const def = findLux(id)!;
  const got = resaleValue(o);
  state.cash += got;
  ls.owned.splice(i, 1);
  const change = got - o.paid;
  const event = logEvent(ls, state.day, {
    kind: 'sell', tone: change >= 0 ? 'good' : 'neutral', title: `Sold your ${def.name.toLowerCase()}`,
    detail: `Got ${fmt(got)} after fees, ${change >= 0 ? `${fmt(change)} more` : `${fmt(-change)} less`} than you paid. Upkeep along the way: ${fmt(o.upkeepPaid)}.`,
  }, []);
  return { ok: true, message: `Sold for ${fmt(got)}.`, event };
}

/** Venues you own, best first. */
export function partyVenues(state: GameState): LuxItemDef[] {
  if (!state.lifestyle) return [];
  return state.lifestyle.owned.map((o) => findLux(o.id)!).filter((d) => d?.venue).sort((a, b) => b.status - a.status);
}

export function partyCost(venue: LuxItemDef): number {
  return Math.round(Math.max(25_000, venue.price * 0.004));
}

/** How much buzz a party at this venue creates. Bigger venues, bigger buzz. */
export function partyBuzz(venue: LuxItemDef): number {
  return 0.5 + venue.status / 100;
}

export function daysUntilParty(state: GameState): number {
  const last = state.lifestyle?.lastPartyDay;
  if (last === null || last === undefined) return 0;
  return Math.max(0, last + PARTY_COOLDOWN - state.day);
}

/** Throw a party at your best venue. Your coins, businesses and career all feel it. */
export function throwParty(state: GameState): LifestyleResult {
  ensureLifestyle(state);
  const ls = state.lifestyle;
  const venue = partyVenues(state)[0];
  if (!venue) return { ok: false, error: 'You need a penthouse, mansion, island or superyacht to host.' };
  const wait = daysUntilParty(state);
  if (wait > 0) return { ok: false, error: `Your last party was too recent. Wait ${wait} more trading ${wait === 1 ? 'day' : 'days'}.` };
  const cost = partyCost(venue);
  if (cost > state.cash) return { ok: false, error: `A party here costs ${fmt(cost)}.` };
  const rng = { state: ls.rng };
  state.cash -= cost;
  ls.spent += cost;
  ls.lastPartyDay = state.day;
  ls.parties += 1;
  const boost = partyBuzz(venue) * uniform(rng, 0.8, 1.2);
  ls.buzz = Math.min(1.5, ls.buzz + boost);

  // Guests post about it right away.
  const coins = state.crypto?.coins.filter((c) => c.mine && c.status === 'live') ?? [];
  for (const c of coins) c.hype += 0.4 * boost;
  const bizs = state.business?.list.filter((b) => b.status === 'open') ?? [];
  for (const b of bizs) b.awareness += 0.05 * boost;

  const guest = pick(rng, ['a reality TV star', 'two pro athletes', 'a famous DJ', 'half the crypto influencers in town', 'a senator', 'a pop star with an entourage']);
  const reach = [coins.length && `your coin${coins.length > 1 ? 's' : ''}`, bizs.length && `your business${bizs.length > 1 ? 'es' : ''}`].filter(Boolean).join(' and ');
  ls.rng = rng.state;
  const event = logEvent(ls, state.day, {
    kind: 'party', tone: 'good', title: `Party at your ${venue.name.toLowerCase()}`,
    detail: `${fmt(cost)} well spent: ${guest} showed up.${reach ? ` Everyone's talking about ${reach}.` : ''} The buzz fades over a few weeks.`,
  }, []);
  return { ok: true, message: `Party thrown. ${guest[0].toUpperCase()}${guest.slice(1)} showed up.`, event };
}

// ---------- The daily step ----------

export interface LifestyleStepResult {
  events: LifestyleEvent[];
  upkeep: number;
}

/** One trading day: values move, upkeep is paid, buzz fades, and sometimes something happens. */
export function stepLifestyle(state: GameState): LifestyleStepResult {
  ensureLifestyle(state);
  const ls = state.lifestyle;
  const out: LifestyleEvent[] = [];
  if (ls.owned.length === 0 && ls.buzz < 0.001) {
    ls.buzz = 0;
    return { events: out, upkeep: 0 };
  }
  const rng = { state: ls.rng };
  const day = state.day;
  let upkeep = 0;

  for (const o of ls.owned) {
    const def = findLux(o.id);
    if (!def) continue;
    const sd = def.vol / Math.sqrt(TRADING_DAYS);
    o.value *= Math.exp(def.drift / TRADING_DAYS - (sd * sd) / 2 + sd * normal(rng));
    const cost = def.upkeepYear / TRADING_DAYS;
    o.upkeepPaid += cost;
    upkeep += cost;
  }
  state.cash -= upkeep;
  ls.upkeepPaid += upkeep;
  ls.buzz *= BUZZ_DECAY;

  // Now and then, something happens.
  if (ls.owned.length > 0 && chance(rng, 0.02)) {
    const flashy = ls.owned.map((o) => findLux(o.id)!).filter((d) => d && d.status >= 14);
    const breakable = ls.owned.filter((o) => ['car', 'yacht', 'jet'].includes(findLux(o.id)?.category ?? ''));
    if (flashy.length && (breakable.length === 0 || chance(rng, 0.55))) {
      const d = pick(rng, flashy);
      ls.buzz = Math.min(1.5, ls.buzz + uniform(rng, 0.25, 0.5));
      logEvent(ls, day, {
        kind: 'viral', tone: 'good', title: 'You went viral',
        detail: `A photo of you with your ${d.name.toLowerCase()} is everywhere. Your coins and businesses get a bump while it lasts.`,
      }, out);
    } else if (breakable.length) {
      const o = pick(rng, breakable);
      const d = findLux(o.id)!;
      const bill = Math.round(d.price * uniform(rng, 0.008, 0.025));
      state.cash -= bill;
      o.upkeepPaid += bill;
      ls.upkeepPaid += bill;
      upkeep += bill;
      logEvent(ls, day, {
        kind: 'repair', tone: 'bad', title: `Your ${d.name.toLowerCase()} needs repairs`,
        detail: `${pick(rng, ['Something expensive broke.', 'The parts had to be flown in.', 'Insurance only covered part of it.'])} The bill came to ${fmt(bill)}.`,
      }, out);
    }
  }

  // Can't pay? The bank takes the costliest thing to keep and sells it cheap.
  while (state.cash < 0 && ls.owned.length > 0) {
    const o = ls.owned.reduce((a, b) => ((findLux(a.id)?.upkeepYear ?? 0) >= (findLux(b.id)?.upkeepYear ?? 0) ? a : b));
    const d = findLux(o.id)!;
    const got = o.value * REPO_HAIRCUT;
    state.cash += got;
    ls.owned.splice(ls.owned.indexOf(o), 1);
    logEvent(ls, day, {
      kind: 'repo', tone: 'bad', title: `Your ${d.name.toLowerCase()} was repossessed`,
      detail: `You couldn't cover upkeep, so the bank took it and sold it for ${fmt(got)}, well under its ${fmt(o.value)} value.`,
    }, out);
  }

  ls.rng = rng.state;
  return { events: out, upkeep };
}
