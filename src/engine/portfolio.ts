import { businessValue } from './business';
import { coinsValue } from './crypto';
import { kitValue } from './kitkoin';
import { lifestyleValue } from './lifestyle';
import { miningValue } from './mining';
import type { GameState, LimitOrder, Side, Trade } from './types';

/** Half the bid-ask spread. Buyers pay a little above the last price, sellers get a little below. */
export const HALF_SPREAD = 0.0005;
export const MAX_TRADES_KEPT = 500;

export type OrderResult = { ok: true; trade?: Trade; order?: LimitOrder } | { ok: false; error: string };

export function holdingsValue(state: GameState): number {
  let total = 0;
  for (const [ticker, h] of Object.entries(state.holdings)) total += h.shares * state.companies[ticker].price;
  return total;
}

export function netWorth(state: GameState): number {
  return state.cash + holdingsValue(state) + coinsValue(state) + kitValue(state) + businessValue(state) + lifestyleValue(state) + miningValue(state);
}

/** Cash promised to open buy orders. */
export function reservedCash(state: GameState): number {
  return state.orders.filter((o) => o.side === 'buy').reduce((sum, o) => sum + o.shares * o.limit, 0);
}

/** Shares promised to open sell orders. */
export function reservedShares(state: GameState, ticker: string): number {
  return state.orders.filter((o) => o.side === 'sell' && o.ticker === ticker).reduce((sum, o) => sum + o.shares, 0);
}

export function buyPrice(state: GameState, ticker: string): number {
  return round2(state.companies[ticker].price * (1 + HALF_SPREAD));
}

export function sellPrice(state: GameState, ticker: string): number {
  return round2(state.companies[ticker].price * (1 - HALF_SPREAD));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function recordTrade(state: GameState, trade: Omit<Trade, 'id' | 'day'>): Trade {
  const full: Trade = { id: state.nextId++, day: state.day, ...trade };
  state.trades.push(full);
  if (state.trades.length > MAX_TRADES_KEPT) state.trades.splice(0, state.trades.length - MAX_TRADES_KEPT);
  return full;
}

function fill(state: GameState, ticker: string, side: Side, shares: number, price: number, viaLimit: boolean): OrderResult {
  if (side === 'buy') {
    const cost = shares * price;
    if (cost > state.cash + 1e-9) return { ok: false, error: 'Not enough cash for this order.' };
    state.cash -= cost;
    const h = state.holdings[ticker] ?? { shares: 0, cost: 0 };
    h.shares += shares;
    h.cost += cost;
    state.holdings[ticker] = h;
    return { ok: true, trade: recordTrade(state, { ticker, side, shares, price, viaLimit }) };
  }
  const h = state.holdings[ticker];
  if (!h || h.shares < shares) return { ok: false, error: `You only own ${h?.shares ?? 0} shares.` };
  const avg = h.cost / h.shares;
  const realized = (price - avg) * shares;
  state.cash += shares * price;
  h.shares -= shares;
  h.cost -= avg * shares;
  if (h.shares === 0) delete state.holdings[ticker];
  return { ok: true, trade: recordTrade(state, { ticker, side, shares, price, viaLimit, realized, realizedPct: price / avg - 1 }) };
}

const BAN_MSG = 'The SEC has barred you from buying stocks for now. You can still sell.';

/** Checked here rather than imported from insider.ts to keep the import graph simple. */
function banned(state: GameState): boolean {
  return (state.insider?.banUntil ?? 0) > state.day;
}

function validShares(shares: number): string | null {
  if (!Number.isInteger(shares) || shares <= 0) return 'Enter a whole number of shares.';
  return null;
}

/** Buy or sell right now at the current price plus spread. */
export function marketOrder(state: GameState, ticker: string, side: Side, shares: number): OrderResult {
  const bad = validShares(shares);
  if (bad) return { ok: false, error: bad };
  if (side === 'buy') {
    if (banned(state)) return { ok: false, error: BAN_MSG };
    const price = buyPrice(state, ticker);
    if (shares * price > state.cash - reservedCash(state) + 1e-9) {
      return { ok: false, error: 'Not enough free cash. Some may be set aside for open buy orders.' };
    }
    return fill(state, ticker, 'buy', shares, price, false);
  }
  const free = (state.holdings[ticker]?.shares ?? 0) - reservedShares(state, ticker);
  if (shares > free) return { ok: false, error: `You have ${Math.max(0, free)} shares free to sell.` };
  return fill(state, ticker, 'sell', shares, sellPrice(state, ticker), false);
}

/** Wait for a better price. Checked at each day's close until filled or cancelled. */
export function placeLimitOrder(state: GameState, ticker: string, side: Side, shares: number, limit: number): OrderResult {
  const bad = validShares(shares);
  if (bad) return { ok: false, error: bad };
  if (!(limit > 0)) return { ok: false, error: 'Enter a limit price above zero.' };
  limit = round2(limit);
  if (side === 'buy' && banned(state)) return { ok: false, error: BAN_MSG };
  if (side === 'buy' && shares * limit > state.cash - reservedCash(state) + 1e-9) {
    return { ok: false, error: 'Not enough free cash to cover this order at your limit price.' };
  }
  if (side === 'sell') {
    const free = (state.holdings[ticker]?.shares ?? 0) - reservedShares(state, ticker);
    if (shares > free) return { ok: false, error: `You have ${Math.max(0, free)} shares free to sell.` };
  }
  const order: LimitOrder = { id: state.nextId++, ticker, side, shares, limit, placedDay: state.day };
  state.orders.push(order);
  return { ok: true, order };
}

export function cancelOrder(state: GameState, id: number): void {
  state.orders = state.orders.filter((o) => o.id !== id);
}

/** Fill any limit orders the new closing prices have reached. */
export function processLimitOrders(state: GameState): { fills: Trade[]; cancelled: { order: LimitOrder; reason: string }[] } {
  const fills: Trade[] = [];
  const cancelled: { order: LimitOrder; reason: string }[] = [];
  const remaining: LimitOrder[] = [];
  for (const o of state.orders) {
    const price = state.companies[o.ticker].price;
    const reached = o.side === 'buy' ? price <= o.limit : price >= o.limit;
    if (!reached) {
      remaining.push(o);
      continue;
    }
    const fillPrice = o.side === 'buy' ? Math.min(o.limit, round2(price * (1 + HALF_SPREAD))) : Math.max(o.limit, round2(price * (1 - HALF_SPREAD)));
    const res = fill(state, o.ticker, o.side, o.shares, fillPrice, true);
    if (res.ok && res.trade) fills.push(res.trade);
    else if (!res.ok) cancelled.push({ order: o, reason: res.error });
  }
  state.orders = remaining;
  return { fills, cancelled };
}

export interface WorthPart {
  id: 'cash' | 'stocks' | 'kit' | 'coins' | 'rigs' | 'business' | 'stuff';
  name: string;
  value: number;
  /** The screen where it lives. */
  mode: 'stocks' | 'coins' | 'business' | 'lifestyle';
}

/** Net worth, split by where it sits. The parts add up to netWorth(). */
export function worthBreakdown(state: GameState): WorthPart[] {
  return [
    { id: 'cash', name: 'Cash', value: state.cash, mode: 'stocks' },
    { id: 'stocks', name: 'Stocks', value: holdingsValue(state), mode: 'stocks' },
    { id: 'kit', name: 'KitKoin', value: kitValue(state), mode: 'coins' },
    { id: 'coins', name: 'Meme coins', value: coinsValue(state), mode: 'coins' },
    { id: 'rigs', name: 'Mining rigs', value: miningValue(state), mode: 'coins' },
    { id: 'business', name: 'Businesses', value: businessValue(state), mode: 'business' },
    { id: 'stuff', name: 'Cars, homes and toys', value: lifestyleValue(state), mode: 'lifestyle' },
  ];
}
