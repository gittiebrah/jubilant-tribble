/**
 * Running your own business. The player picks a kind of business, the
 * products it sells, what to charge, how good to make it and how much to
 * spend on ads. Every trading day customers show up (or don't), and the
 * business makes or loses money.
 *
 * Each business is a company with shares. The founder starts with all of
 * them. Selling some to outside investors puts cash in the founder's pocket
 * and lists the company, after which its share price moves every day with
 * its profits and investor mood. Every Friday the business pays out cash it
 * doesn't need, split by who owns the shares.
 *
 * Businesses run on their own random stream so they never change the stock
 * market or the meme coins.
 */
import { lifestylePerks } from './lifestyle';
import { chance, createRng, normal, pick, randInt, uniform, type Rng } from './rng';
import type { GameState } from './types';

export const BIZ_SHARES = 10_000;
/** Founders must keep at least this much of their company. */
export const MIN_FOUNDER_STAKE = 0.1;
export const MAX_BUSINESSES = 3;
export const MAX_LOCATIONS = 8;
/** A new location costs this share of the starting cost. */
export const LOCATION_COST_SHARE = 0.8;
/** Share of the starting cost that goes into fittings and gear. The rest is working cash. */
const ASSET_SHARE = 0.6;
/** What gear sells for if the business closes. */
const SALVAGE = 0.5;
/** The bank lets the business run this far below zero (as a share of its gear) before it goes under. */
const CREDIT_SHARE = 0.75;
const OVERDRAFT_RATE = 0.0008;
/** Days of fixed costs the business keeps before paying anything out. */
const RESERVE_DAYS = 10;
/** Investors pay a little under the share price, and want a little over it to sell back. */
export const INVESTOR_DISCOUNT = 0.04;
export const BUYBACK_PREMIUM = 0.03;
/** What it costs per day to keep a product line going (stock, shelf space, waste). */
const LINE_COST_SHARE = 0.002;
const MAX_LOG_KEPT = 150;
/** Company value is this many years of profit on top of what it owns. */
const PROFIT_MULTIPLE = 2.5;
/** Overall pull of customers. Tunes how easy it is to make money. */
const DEMAND_SCALE = 0.95;
/** Days of results before investors fully believe the profits. */
export const TRACK_RECORD_DAYS = 120;

export type QualityId = 'budget' | 'standard' | 'premium';

export const QUALITY: Record<QualityId, { name: string; blurb: string; unitCost: number; staff: number; appeal: number; rating: number }> = {
  budget: { name: 'Budget', blurb: 'Cheap ingredients and a skeleton crew. Low costs, grumpier reviews.', unitCost: 0.65, staff: 0.7, appeal: 0.95, rating: 3.5 },
  standard: { name: 'Standard', blurb: 'Decent stuff, decent service.', unitCost: 1, staff: 1, appeal: 1, rating: 3.9 },
  premium: { name: 'Premium', blurb: 'The good stuff and more staff. Costs more, earns glowing reviews.', unitCost: 1.4, staff: 1.35, appeal: 1.0, rating: 4.45 },
};
export const QUALITY_IDS = Object.keys(QUALITY) as QualityId[];

export const AD_LEVELS = [0, 100, 250, 600, 1500] as const;

export interface ProductDef {
  id: string;
  name: string;
  unitCost: number;
  basePrice: number;
  /** Units a day for one location at the usual price with average buzz. */
  demand: number;
  /** How much customers react to price. Higher means a price rise loses more of them. */
  elasticity: number;
  /** How wild the product's fads run (daily). */
  fad: number;
}

export interface BizTypeDef {
  id: string;
  name: string;
  blurb: string;
  /** What it costs to open the first location. */
  startCost: number;
  /** Rent and staff per location per day, at standard quality. */
  rent: number;
  staff: number;
  /** Most units one location can sell in a day. */
  capacity: number;
  products: ProductDef[];
}

const p = (id: string, name: string, unitCost: number, basePrice: number, demand: number, elasticity: number, fad = 0.03): ProductDef =>
  ({ id, name, unitCost, basePrice, demand, elasticity, fad });

export const BIZ_TYPES: BizTypeDef[] = [
  {
    id: 'coffee', name: 'Coffee shop', blurb: 'Steady crowds every morning. Thin margins on food, fat ones on coffee.',
    startCost: 30_000, rent: 170, staff: 300, capacity: 520,
    products: [
      p('drip', 'Drip coffee', 0.45, 2.75, 145, 1.3),
      p('latte', 'Lattes', 0.95, 4.75, 109, 1.1),
      p('coldbrew', 'Cold brew', 0.7, 4.25, 60, 1.2, 0.05),
      p('pastry', 'Pastries', 1.2, 3.5, 85, 1.4),
      p('sandwich', 'Breakfast sandwiches', 2.3, 6.5, 48, 1.5),
    ],
  },
  {
    id: 'foodtruck', name: 'Food truck', blurb: 'Cheap to start and quick to win a lunch crowd, but one truck only feeds so many.',
    startCost: 18_000, rent: 60, staff: 210, capacity: 260,
    products: [
      p('tacos', 'Tacos', 1.2, 4, 86, 1.2),
      p('burgers', 'Smash burgers', 2.8, 9, 43, 1.3),
      p('fries', 'Loaded fries', 0.9, 6, 38, 1.2, 0.05),
      p('lemonade', 'Lemonade', 0.3, 3.5, 57, 1.6, 0.06),
    ],
  },
  {
    id: 'bakery', name: 'Bakery', blurb: 'Bread pays the rent. Custom cakes are where the money is, when people order them.',
    startCost: 24_000, rent: 140, staff: 260, capacity: 330,
    products: [
      p('sourdough', 'Sourdough loaves', 1.6, 7, 63, 1.1),
      p('croissant', 'Croissants', 0.6, 3.5, 119, 1.3),
      p('cupcake', 'Cupcakes', 0.7, 4, 77, 1.4, 0.05),
      p('cake', 'Custom cakes', 14, 55, 5.6, 0.9, 0.06),
    ],
  },
  {
    id: 'streetwear', name: 'Streetwear brand', blurb: 'Big markups and wild fads. A hot drop can make your month. A cold one sits on the rack.',
    startCost: 45_000, rent: 220, staff: 280, capacity: 80,
    products: [
      p('tees', 'T-shirts', 8, 32, 19, 1.1, 0.05),
      p('hoodies', 'Hoodies', 18, 70, 10, 1.0, 0.05),
      p('caps', 'Caps', 5, 26, 10, 1.2, 0.05),
      p('sneakers', 'Sneakers', 48, 150, 4.2, 0.9, 0.06),
      p('drop', 'Limited drops', 25, 120, 2.5, 0.6, 0.1),
    ],
  },
  {
    id: 'gadgets', name: 'Gadget store', blurb: 'Expensive stock and choosy shoppers. Few sales a day, but each one is big.',
    startCost: 60_000, rent: 260, staff: 340, capacity: 110,
    products: [
      p('cases', 'Phone cases', 3, 22, 31, 1.4),
      p('earbuds', 'Earbuds', 16, 59, 13, 1.3, 0.04),
      p('chargers', 'Chargers', 4, 21, 20, 1.5),
      p('watches', 'Smartwatches', 85, 229, 3.1, 1.1, 0.05),
      p('drones', 'Drones', 170, 449, 1.1, 1.0, 0.07),
    ],
  },
  {
    id: 'games', name: 'Indie game studio', blurb: 'No shelves to fill, just salaries. Most games flop. A hit sells to everyone.',
    startCost: 50_000, rent: 90, staff: 560, capacity: 100_000,
    products: [
      p('mobile', 'Mobile game', 0.6, 2.99, 207, 1.3, 0.12),
      p('pc', 'PC game', 3, 19.99, 41, 1.0, 0.1),
      p('dlc', 'DLC packs', 0.5, 6.99, 32, 1.1, 0.08),
      p('merch', 'Merch', 9, 28, 9.2, 1.2, 0.05),
    ],
  },
];

export function bizType(id: string): BizTypeDef {
  return BIZ_TYPES.find((t) => t.id === id) ?? BIZ_TYPES[0];
}

/** Badge colors the player can pick. They read on light and dark paper. */
export const BIZ_COLORS = ['#e8590c', '#0c8599', '#c2255c', '#2f9e44', '#3b5bdb', '#9c36b5', '#c9a000', '#495057'];

export interface ProductLine {
  on: boolean;
  /** Price as a multiple of the usual price for that product. */
  priceMult: number;
  /** Log fad level. Positive means it's in fashion. */
  trend: number;
  /** Yesterday's numbers, for the table. */
  sold: number;
  revenue: number;
  profit: number;
}

export type BizStatus = 'open' | 'closed' | 'bankrupt';

export interface Business {
  ticker: string;
  name: string;
  color: string;
  type: string;
  quality: QualityId;
  adBudget: number;
  locations: number;
  products: Record<string, ProductLine>;
  /** How many people know about it. Ads raise it; it fades without them. */
  awareness: number;
  /** Customer rating, 1 to 5 stars. */
  rating: number;
  /** The business's own bank account. Can dip below zero up to the credit line. */
  treasury: number;
  /** Value of the fittings and gear. */
  assets: number;
  totalShares: number;
  playerShares: number;
  /** True once outside investors own shares. */
  listed: boolean;
  /** Investor mood about the stock, as a log premium. */
  sentiment: number;
  /** Daily company value (share price times all shares), from opening day. */
  history: number[];
  /** Daily profit, most recent last (kept for 60 days). */
  profits: number[];
  revenueToday: number;
  profitToday: number;
  /** Customers turned away today because the place was full. */
  turnedAway: number;
  costShock: { mult: number; days: number };
  status: BizStatus;
  startDay: number;
  endedDay?: number;
  /** Money that has gone from the player into this business, and come back out. */
  putIn: number;
  takenOut: number;
  /** All payouts to every shareholder. */
  paidOut: number;
  lifetimeProfit: number;
}

export interface BizNews {
  id: number;
  day: number;
  ticker: string;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface BusinessState {
  rng: number;
  list: Business[];
  log: BizNews[];
  started: number;
  /** All payouts the player has had from their businesses. */
  paidToYou: number;
  sharesSold: number;
  nextId: number;
}

export interface BizStepResult {
  news: BizNews[];
  /** Cash paid to the player today. */
  paid: number;
  bankrupt: string[];
}

export type BizResult = { ok: true; message: string; usd?: number } | { ok: false; error: string };

export function newBusinessState(seed: number): BusinessState {
  return { rng: createRng((seed ^ 0xb12_5e1f) >>> 0).state, list: [], log: [], started: 0, paidToYou: 0, sharesSold: 0, nextId: 1 };
}

/** Saves from before businesses existed get an empty business state. */
export function ensureBusiness(state: GameState): void {
  if (!state.business) state.business = newBusinessState(state.seed);
}

export function findBiz(state: GameState, ticker: string): Business | undefined {
  return state.business?.list.find((b) => b.ticker === ticker);
}

// ---------- Money math ----------

export function fixedCosts(b: Business): number {
  const t = bizType(b.type);
  const q = QUALITY[b.quality];
  const lines = t.products.filter((d) => b.products[d.id]?.on).length;
  return b.locations * (t.rent + t.staff * q.staff + lines * lineCost(t)) + b.adBudget;
}

/** Daily cost of keeping one product line going at one location. */
export function lineCost(t: BizTypeDef): number {
  return Math.round(t.startCost * LINE_COST_SHARE);
}

export function creditLine(b: Business): number {
  return b.assets * CREDIT_SHARE;
}

/** Average daily profit over the last four weeks. */
export function recentProfit(b: Business, days = 20): number {
  const xs = b.profits.slice(-days);
  return xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : 0;
}

/** What the whole company is worth on paper, before investor mood. */
export function fundamentalValue(b: Business): number {
  if (b.status !== 'open') return 0;
  const yearly = recentProfit(b, 60) * 252;
  // Profits earn a multiple; losses count against the company, but less harshly.
  // Investors trust a track record, so a young business is valued mostly on what it owns.
  const trust = Math.min(1, b.profits.length / TRACK_RECORD_DAYS);
  const earnings = (yearly >= 0 ? yearly * PROFIT_MULTIPLE : yearly * 0.5) * trust;
  return Math.max(b.assets * 0.15, b.treasury + b.assets + earnings);
}

export function sharePrice(b: Business): number {
  if (b.status !== 'open') return 0;
  return (fundamentalValue(b) * Math.exp(b.listed ? b.sentiment : 0)) / b.totalShares;
}

export function companyValue(b: Business): number {
  return sharePrice(b) * b.totalShares;
}

export function playerStake(b: Business): number {
  return b.totalShares > 0 ? b.playerShares / b.totalShares : 0;
}

/** What the player's shares in all their businesses are worth. */
export function businessValue(state: GameState): number {
  if (!state.business) return 0;
  return state.business.list.reduce((sum, b) => sum + (b.status === 'open' ? b.playerShares * sharePrice(b) : 0), 0);
}

/** How many customers a product gets for each unit of demand, from price alone. */
export function priceEffect(d: ProductDef, priceMult: number): number {
  return Math.exp(-d.elasticity * (priceMult - 1));
}

function awarenessTarget(b: Business): number {
  // Ads build awareness with diminishing returns; good reviews spread by word of mouth.
  const ads = 0.85 * (1 - Math.exp(-b.adBudget / (220 * b.locations)));
  return 0.22 + ads + 0.12 * (b.rating - 3);
}

function ratingTarget(b: Business): number {
  const t = bizType(b.type);
  const lines = t.products.filter((d) => b.products[d.id]?.on);
  const avgPrice = lines.length ? lines.reduce((s, d) => s + b.products[d.id].priceMult, 0) / lines.length : 1;
  // Charging well over the usual price annoys people. Bargains please them a little.
  const pricePenalty = avgPrice > 1 ? (avgPrice - 1) * 1.1 : (avgPrice - 1) * 0.5;
  const crowding = b.turnedAway > 0 ? Math.min(0.6, b.turnedAway / (t.capacity * b.locations)) : 0;
  return Math.max(1, Math.min(5, QUALITY[b.quality].rating - pricePenalty - crowding));
}

export interface DayEstimate {
  revenue: number;
  costOfGoods: number;
  fixed: number;
  profit: number;
  turnedAway: number;
  lines: Record<string, { sold: number; revenue: number; profit: number }>;
}

/**
 * The day's sales with no luck either way. The UI uses this for its
 * "expected" numbers; the daily step multiplies in fads and noise.
 */
export function estimateDay(b: Business, economy = 1, noise?: (id: string) => number): DayEstimate {
  const t = bizType(b.type);
  const q = QUALITY[b.quality];
  const appeal = q.appeal * (b.rating / 3.9);
  const wanted: Record<string, number> = {};
  let total = 0;
  for (const d of t.products) {
    const line = b.products[d.id];
    if (!line?.on) continue;
    const units = DEMAND_SCALE * d.demand * b.locations * b.awareness * appeal * priceEffect(d, line.priceMult) * Math.exp(line.trend) * economy * (noise?.(d.id) ?? 1);
    wanted[d.id] = Math.max(0, units);
    total += wanted[d.id];
  }
  const cap = t.capacity * b.locations;
  const fill = total > cap ? cap / total : 1;
  const lines: DayEstimate['lines'] = {};
  let revenue = 0;
  let cogs = 0;
  const shock = b.costShock.days > 0 ? b.costShock.mult : 1;
  const perLine = lineCost(t) * b.locations;
  for (const d of t.products) {
    if (!(d.id in wanted)) continue;
    const sold = Math.floor(wanted[d.id] * fill);
    const price = d.basePrice * b.products[d.id].priceMult;
    const unitCost = d.unitCost * q.unitCost * shock;
    lines[d.id] = { sold, revenue: sold * price, profit: sold * (price - unitCost) - perLine };
    revenue += sold * price;
    cogs += sold * unitCost;
  }
  const interest = b.treasury < 0 ? -b.treasury * OVERDRAFT_RATE : 0;
  const fixed = fixedCosts(b) + interest;
  return { revenue, costOfGoods: cogs, fixed, profit: revenue - cogs - fixed, turnedAway: Math.max(0, total - cap), lines };
}

/** Shoppers spend less in a bear market, and more when the owner is famous. */
export function economyFactor(state: GameState): number {
  // A famous owner draws a crowd: lifestyle perks add customers.
  return (state.market?.regime === 'bear' ? 0.88 : 1) * (1 + lifestylePerks(state).bizDemand);
}

// ---------- Starting and running ----------

export interface StartInput {
  name: string;
  ticker: string;
  color: string;
  type: string;
  quality: QualityId;
  products: string[];
}

export function startCost(type: string): number {
  return bizType(type).startCost;
}

export function validateStart(state: GameState, input: StartInput): string | null {
  const name = input.name.trim();
  const ticker = input.ticker.trim().toUpperCase();
  if (name.length < 2) return 'Give your business a name.';
  if (!/^[A-Z]{2,5}$/.test(ticker)) return 'The ticker needs 2 to 5 letters.';
  const bs = state.business;
  if (bs.list.some((b) => b.ticker === ticker) || state.companies[ticker]) return `${ticker} is taken. Pick another ticker.`;
  if (bs.list.filter((b) => b.status === 'open').length >= MAX_BUSINESSES) return `You can run ${MAX_BUSINESSES} businesses at once. Sell or close one first.`;
  if (input.products.length === 0) return 'Pick at least one product to sell.';
  if (startCost(input.type) > state.cash + 1e-9) return `You need ${formatUsd(startCost(input.type))} in cash to open this.`;
  return null;
}

export function startBusiness(state: GameState, input: StartInput): BizResult {
  ensureBusiness(state);
  const problem = validateStart(state, input);
  if (problem) return { ok: false, error: problem };
  const bs = state.business;
  const t = bizType(input.type);
  const ticker = input.ticker.trim().toUpperCase();
  const products: Record<string, ProductLine> = {};
  for (const d of t.products) products[d.id] = { on: input.products.includes(d.id), priceMult: 1, trend: 0, sold: 0, revenue: 0, profit: 0 };
  const b: Business = {
    ticker,
    name: input.name.trim(),
    color: input.color,
    type: t.id,
    quality: input.quality,
    adBudget: AD_LEVELS[2],
    locations: 1,
    products,
    awareness: 0.3,
    rating: QUALITY[input.quality].rating,
    treasury: t.startCost * (1 - ASSET_SHARE),
    assets: t.startCost * ASSET_SHARE,
    totalShares: BIZ_SHARES,
    playerShares: BIZ_SHARES,
    listed: false,
    sentiment: 0,
    history: [],
    profits: [],
    revenueToday: 0,
    profitToday: 0,
    turnedAway: 0,
    costShock: { mult: 1, days: 0 },
    status: 'open',
    startDay: state.day,
    putIn: t.startCost,
    takenOut: 0,
    paidOut: 0,
    lifetimeProfit: 0,
  };
  b.history.push(companyValue(b));
  state.cash -= t.startCost;
  bs.list.push(b);
  bs.started += 1;
  log(bs, [], state.day, ticker, `${b.name} opened its doors. ${t.name}, ${QUALITY[b.quality].name.toLowerCase()} quality.`, 'neutral');
  return { ok: true, message: `${b.name} is open for business.`, usd: t.startCost };
}

/** Change how the business runs. Prices, products, quality and ads take effect at the next close. */
export function setProduct(state: GameState, ticker: string, productId: string, change: { on?: boolean; priceMult?: number }): BizResult {
  const b = findBiz(state, ticker);
  if (!b || b.status !== 'open') return { ok: false, error: 'That business is closed.' };
  const line = b.products[productId];
  if (!line) return { ok: false, error: 'Unknown product.' };
  if (change.on === false && Object.values(b.products).filter((l) => l.on).length <= 1) return { ok: false, error: 'You need at least one product on sale.' };
  if (change.on !== undefined) line.on = change.on;
  if (change.priceMult !== undefined) line.priceMult = Math.min(2.5, Math.max(0.5, Math.round(change.priceMult * 100) / 100));
  return { ok: true, message: 'Saved.' };
}

export function setQuality(state: GameState, ticker: string, quality: QualityId): BizResult {
  const b = findBiz(state, ticker);
  if (!b || b.status !== 'open') return { ok: false, error: 'That business is closed.' };
  b.quality = quality;
  return { ok: true, message: `Switched to ${QUALITY[quality].name.toLowerCase()} quality.` };
}

export function setAdBudget(state: GameState, ticker: string, perDay: number): BizResult {
  const b = findBiz(state, ticker);
  if (!b || b.status !== 'open') return { ok: false, error: 'That business is closed.' };
  b.adBudget = Math.max(0, Math.round(perDay));
  return { ok: true, message: perDay > 0 ? `Ads set to ${formatUsd(perDay)} a day.` : 'Ads switched off.' };
}

export function locationCost(b: Business): number {
  return Math.round(bizType(b.type).startCost * LOCATION_COST_SHARE);
}

/** Open another location. The business pays from its own account if it can, and the player covers the rest. */
export function openLocation(state: GameState, ticker: string): BizResult {
  const b = findBiz(state, ticker);
  if (!b || b.status !== 'open') return { ok: false, error: 'That business is closed.' };
  if (b.locations >= MAX_LOCATIONS) return { ok: false, error: `${MAX_LOCATIONS} locations is the most one business can run.` };
  const cost = locationCost(b);
  const fromBiz = Math.max(0, Math.min(cost, b.treasury - fixedCosts(b) * RESERVE_DAYS));
  const fromYou = cost - fromBiz;
  if (fromYou > state.cash + 1e-9) return { ok: false, error: `It costs ${formatUsd(cost)}. The business can cover ${formatUsd(fromBiz)}; you need the other ${formatUsd(fromYou)} in cash.` };
  if (fromYou > 0) {
    // The founder's money buys new shares at today's price, so investors don't get it for free.
    state.cash -= fromYou;
    issueShares(b, fromYou, true);
    b.putIn += fromYou;
  }
  // Part of the cost becomes fittings and gear, the rest stays as working cash.
  b.treasury -= cost * ASSET_SHARE;
  b.assets += cost * ASSET_SHARE;
  b.locations += 1;
  log(state.business, [], state.day, b.ticker, `${b.name} opened location number ${b.locations}.`, 'good');
  return { ok: true, message: `Location ${b.locations} is open.${fromYou > 0 ? ` You put in ${formatUsd(fromYou)}.` : ''}`, usd: cost };
}

/** New shares at today's price. Money goes into the business. */
function issueShares(b: Business, usd: number, toPlayer: boolean, price = Math.max(sharePrice(b), 0.01)): number {
  const shares = Math.floor(usd / price);
  b.totalShares += shares;
  if (toPlayer) b.playerShares += shares;
  b.treasury += usd;
  return shares;
}

/** Put the player's cash into the business account, for new shares. */
export function investInBiz(state: GameState, ticker: string, usd: number): BizResult {
  const b = findBiz(state, ticker);
  if (!b || b.status !== 'open') return { ok: false, error: 'That business is closed.' };
  if (!(usd >= 1)) return { ok: false, error: 'Enter an amount.' };
  if (usd > state.cash + 1e-9) return { ok: false, error: 'Not enough cash.' };
  state.cash -= usd;
  const shares = issueShares(b, usd, true);
  b.putIn += usd;
  return { ok: true, message: `Put ${formatUsd(usd)} into ${b.name} for ${shares.toLocaleString('en-US')} new shares.`, usd };
}

/** Most of the company the founder can sell right now. */
export function maxSellable(b: Business): number {
  return Math.max(0, b.playerShares - Math.ceil(b.totalShares * MIN_FOUNDER_STAKE));
}

/** Before a company is public, investors only buy into one that's making money (or brand new). */
export function investorsWilling(b: Business): boolean {
  return b.listed || b.profits.length < 5 || recentProfit(b, 10) > 0;
}

/** Sell some of the player's shares to outside investors. Lists the company the first time. */
export function sellBizShares(state: GameState, ticker: string, shares: number): BizResult {
  const b = findBiz(state, ticker);
  if (!b || b.status !== 'open') return { ok: false, error: 'That business is closed.' };
  shares = Math.floor(shares);
  if (shares <= 0) return { ok: false, error: 'Pick how much to sell.' };
  if (shares > maxSellable(b)) return { ok: false, error: `Founders keep at least ${MIN_FOUNDER_STAKE * 100}% of their company.` };
  if (!investorsWilling(b)) {
    return { ok: false, error: 'Investors want to see profits before they buy in. Get it making money first.' };
  }
  const price = sharePrice(b) * (1 - INVESTOR_DISCOUNT);
  const usd = shares * price;
  state.cash += usd;
  b.playerShares -= shares;
  b.takenOut += usd;
  state.business.sharesSold += 1;
  const first = !b.listed;
  if (first) {
    b.listed = true;
    b.sentiment = 0;
  }
  const pctSold = ((shares / b.totalShares) * 100).toFixed(1);
  log(state.business, [], state.day, b.ticker, first
    ? `${b.name} went public. Investors bought ${pctSold}% for ${formatUsd(usd)}. ${b.ticker} now trades every day.`
    : `The founder sold ${pctSold}% of ${b.name} to investors for ${formatUsd(usd)}.`, first ? 'good' : 'neutral');
  return { ok: true, message: `Sold ${shares.toLocaleString('en-US')} shares for ${formatUsd(usd)}.`, usd };
}

/** Buy shares back from outside investors. */
export function buyBackShares(state: GameState, ticker: string, shares: number): BizResult {
  const b = findBiz(state, ticker);
  if (!b || b.status !== 'open') return { ok: false, error: 'That business is closed.' };
  shares = Math.floor(Math.min(shares, b.totalShares - b.playerShares));
  if (shares <= 0) return { ok: false, error: 'Investors own none of it.' };
  const usd = shares * sharePrice(b) * (1 + BUYBACK_PREMIUM);
  if (usd > state.cash + 1e-9) return { ok: false, error: `That costs ${formatUsd(usd)}. Not enough cash.` };
  state.cash -= usd;
  b.playerShares += shares;
  b.putIn += usd;
  return { ok: true, message: `Bought back ${shares.toLocaleString('en-US')} shares for ${formatUsd(usd)}.`, usd };
}

/** What closing would pay the player: their share of the cash and the gear sold off. */
export function closeValue(b: Business): number {
  const pot = b.treasury + b.assets * SALVAGE;
  return Math.max(0, pot) * playerStake(b);
}

export function closeBusiness(state: GameState, ticker: string): BizResult {
  const b = findBiz(state, ticker);
  if (!b || b.status !== 'open') return { ok: false, error: 'That business is already closed.' };
  const usd = closeValue(b);
  state.cash += usd;
  b.takenOut += usd;
  b.status = 'closed';
  b.endedDay = state.day;
  b.treasury = 0;
  b.assets = 0;
  log(state.business, [], state.day, b.ticker, `${b.name} closed for good. The founder walked away with ${formatUsd(usd)}.`, 'neutral');
  return { ok: true, message: `Closed ${b.name}. You got ${formatUsd(usd)}.`, usd };
}

// ---------- Daily step ----------

function log(bs: BusinessState, out: BizNews[], day: number, ticker: string, text: string, tone: BizNews['tone']) {
  const n: BizNews = { id: bs.nextId++, day, ticker, text, tone };
  bs.log.push(n);
  out.push(n);
  if (bs.log.length > MAX_LOG_KEPT) bs.log.splice(0, bs.log.length - MAX_LOG_KEPT);
}

function lognormal(rng: Rng, sd: number): number {
  return Math.exp(sd * normal(rng) - (sd * sd) / 2);
}

/** Something happens to a business: a fad, a review, a supplier problem. */
function randomEvent(rng: Rng, state: GameState, b: Business, out: BizNews[]) {
  const t = bizType(b.type);
  const bs = state.business;
  const onLines = t.products.filter((d) => b.products[d.id].on);
  const d = pick(rng, onLines);
  const kinds = ['fad', 'flop', 'goodReview', 'badReview', 'supplier', 'competitor', 'influencer'] as const;
  const kind = pick(rng, kinds);
  switch (kind) {
    case 'fad': {
      b.products[d.id].trend += uniform(rng, 0.35, 0.8) * (d.fad > 0.07 ? 1.6 : 1);
      log(bs, out, state.day, b.ticker, pick(rng, [
        `${d.name} are suddenly everywhere. ${b.name} can't keep up.`,
        `A video of ${b.name}'s ${d.name.toLowerCase()} went viral. Orders are pouring in.`,
        `Everyone wants ${d.name.toLowerCase()} this week, and ${b.name} has them.`,
      ]), 'good');
      return;
    }
    case 'flop': {
      b.products[d.id].trend -= uniform(rng, 0.3, 0.7);
      log(bs, out, state.day, b.ticker, pick(rng, [
        `${d.name} are out of fashion. Sales at ${b.name} are drying up.`,
        `A rival undercut ${b.name} on ${d.name.toLowerCase()}. Shoppers are walking past.`,
      ]), 'bad');
      return;
    }
    case 'goodReview': {
      if (b.quality === 'budget' && chance(rng, 0.6)) return;
      b.rating = Math.min(5, b.rating + uniform(rng, 0.2, 0.45));
      b.awareness += 0.12;
      log(bs, out, state.day, b.ticker, `A food and lifestyle blog gave ${b.name} a rave review.`, 'good');
      return;
    }
    case 'badReview': {
      if (b.quality === 'premium' && chance(rng, 0.6)) return;
      b.rating = Math.max(1, b.rating - uniform(rng, 0.3, 0.6));
      log(bs, out, state.day, b.ticker, pick(rng, [
        `A one-star review of ${b.name} is going around. "Never again."`,
        `${b.name} failed a spot inspection. It's fixed, but people talked.`,
      ]), 'bad');
      return;
    }
    case 'supplier': {
      b.costShock = { mult: uniform(rng, 1.2, 1.5), days: randInt(rng, 8, 20) };
      log(bs, out, state.day, b.ticker, `${b.name}'s supplier raised prices ${Math.round((b.costShock.mult - 1) * 100)}% for the next few weeks.`, 'bad');
      return;
    }
    case 'competitor': {
      b.awareness = Math.max(0.05, b.awareness - uniform(rng, 0.1, 0.2));
      log(bs, out, state.day, b.ticker, `A new ${t.name.toLowerCase()} opened near ${b.name} and is stealing customers.`, 'bad');
      return;
    }
    case 'influencer': {
      b.awareness += uniform(rng, 0.2, 0.4);
      log(bs, out, state.day, b.ticker, `A big influencer tagged ${b.name}. Lots of new faces today.`, 'good');
      return;
    }
  }
}

/** Run every open business for one day. Uses its own random stream. */
export function stepBusiness(state: GameState): BizStepResult {
  ensureBusiness(state);
  const bs = state.business;
  const rng = { state: bs.rng };
  const out: BizNews[] = [];
  const bankrupt: string[] = [];
  let paid = 0;
  const economy = economyFactor(state);
  const payday = state.day % 5 === 4;

  for (const b of bs.list) {
    if (b.status !== 'open') continue;
    const t = bizType(b.type);

    // Fads drift and fade back toward normal.
    for (const d of t.products) {
      const line = b.products[d.id];
      line.trend += d.fad * normal(rng) - 0.03 * line.trend;
    }
    b.awareness += 0.08 * (awarenessTarget(b) - b.awareness);
    b.rating += 0.04 * (ratingTarget(b) - b.rating) + 0.02 * normal(rng);
    b.rating = Math.min(5, Math.max(1, b.rating));
    if (chance(rng, 0.035)) randomEvent(rng, state, b, out);

    const noise: Record<string, number> = {};
    for (const d of t.products) noise[d.id] = lognormal(rng, 0.14);
    const day = estimateDay(b, economy, (id) => noise[id]);
    if (b.costShock.days > 0) b.costShock.days -= 1;

    for (const d of t.products) {
      const line = b.products[d.id];
      const l = day.lines[d.id];
      line.sold = l?.sold ?? 0;
      line.revenue = l?.revenue ?? 0;
      line.profit = l?.profit ?? 0;
    }
    b.revenueToday = day.revenue;
    b.profitToday = day.profit;
    b.turnedAway = day.turnedAway;
    b.treasury += day.profit;
    b.lifetimeProfit += day.profit;
    b.profits.push(day.profit);
    if (b.profits.length > 60) b.profits.shift();

    if (b.turnedAway > t.capacity * b.locations * 0.15 && chance(rng, 0.15)) {
      log(bs, out, state.day, b.ticker, `Lines out the door at ${b.name}. About ${Math.round(b.turnedAway)} customers gave up and left. Raise prices or open another location.`, 'neutral');
    }

    // Out of money and past the credit line: the bank pulls the plug.
    if (b.treasury < -creditLine(b)) {
      b.status = 'bankrupt';
      b.endedDay = state.day;
      b.history.push(0);
      bankrupt.push(b.ticker);
      log(bs, out, state.day, b.ticker, `${b.name} ran out of money and went bankrupt. The shares are worth nothing.`, 'bad');
      continue;
    }
    if (b.treasury < 0 && b.profits.length % 5 === 0) {
      log(bs, out, state.day, b.ticker, `${b.name} is running on the bank's money (${formatUsd(-b.treasury)} overdrawn). Put cash in or cut costs before the bank pulls the plug at ${formatUsd(creditLine(b))}.`, 'bad');
    }

    // Investor mood wanders and reacts to how the business is doing.
    if (b.listed) {
      const trend = recentProfit(b, 5) - recentProfit(b, 20);
      const surprise = Math.max(-0.05, Math.min(0.05, trend / Math.max(200, Math.abs(recentProfit(b, 20)) * 4)));
      b.sentiment += 0.03 * normal(rng) - 0.05 * b.sentiment + surprise * 0.3;
    }

    // Friday payday: cash above the safety reserve goes to shareholders.
    if (payday) {
      const reserve = fixedCosts(b) * RESERVE_DAYS;
      const extra = b.treasury - reserve;
      if (extra > 1) {
        b.treasury -= extra;
        b.paidOut += extra;
        const mine = extra * playerStake(b);
        paid += mine;
        b.takenOut += mine;
        if (mine >= 1) log(bs, out, state.day, b.ticker, `Payday at ${b.name}: ${formatUsd(extra)} paid out. Your ${(playerStake(b) * 100).toFixed(0)}% share is ${formatUsd(mine)}.`, 'good');
      }
    }
    b.history.push(companyValue(b));
    if (b.history.length > 600) b.history.shift();
  }

  state.cash += paid;
  bs.paidToYou += paid;
  bs.rng = rng.state;
  return { news: out, paid, bankrupt };
}

function formatUsd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}
