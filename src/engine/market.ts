import { COMPANIES, COMPANY_BY_TICKER } from './companies';
import { emptyShocks, reportEarnings, rollEvents } from './news';
import { chance, normal, type Rng } from './rng';
import { SECTOR_IDS, type Drift, type GameState, type NewsItem, type Regime } from './types';

const TRADING_DAYS = 252;
/** Daily pull of a price back toward fair value. Half-life of about 46 days. */
const REVERSION = 0.015;
/** Daily fade of news-driven mood. */
const SENTIMENT_DECAY = 0.99;
/** Daily calming of volatility spikes. */
const VOL_DECAY = 0.93;
const EARNINGS_EVERY = 63;
const MIN_PRICE = 0.5;

/** Daily drift and volatility of the whole market in each mood. */
export const REGIMES: Record<Regime, { mu: number; sigma: number; leaveP: number }> = {
  bull: { mu: 0.0001, sigma: 0.007, leaveP: 0.004 },
  bear: { mu: -0.0008, sigma: 0.013, leaveP: 0.012 },
};

function consumeDrifts(drifts: Drift[]): number {
  let total = 0;
  for (const d of drifts) {
    total += d.perDay;
    d.days -= 1;
  }
  for (let i = drifts.length - 1; i >= 0; i--) if (drifts[i].days <= 0) drifts.splice(i, 1);
  return total;
}

/** Fair P/E for each company, fixed from its listing price. */
function fairPe(ticker: string): number {
  const def = COMPANY_BY_TICKER[ticker];
  return def.startPrice / def.eps;
}

export function marketCap(state: GameState, ticker: string): number {
  return state.companies[ticker].price * COMPANY_BY_TICKER[ticker].sharesM * 1e6;
}

/** Cap-weighted index of every listed company, based at 1000. */
export const INDEX_BASE = COMPANIES.reduce((sum, d) => sum + d.startPrice * d.sharesM, 0);

export function indexValue(state: GameState): number {
  const total = COMPANIES.reduce((sum, d) => sum + state.companies[d.ticker].price * d.sharesM, 0);
  return (total / INDEX_BASE) * 1000;
}

export interface MarketStepResult {
  news: NewsItem[];
  /** Dividend per share paid today, by ticker. */
  dividends: Record<string, number>;
}

/** Advance the economy by one trading day. Does not touch the player's account. */
export function stepMarket(state: GameState, rng: Rng): MarketStepResult {
  state.day += 1;
  const mk = state.market;

  if (chance(rng, REGIMES[mk.regime].leaveP)) mk.regime = mk.regime === 'bull' ? 'bear' : 'bull';

  const shocks = emptyShocks();
  const news = rollEvents(state, rng, shocks);
  const dividends: Record<string, number> = {};

  for (const def of COMPANIES) {
    const c = state.companies[def.ticker];
    if (c.nextEarningsDay === state.day) {
      news.push(reportEarnings(state, rng, def.ticker, shocks));
      c.nextEarningsDay += EARNINGS_EVERY;
      if (def.payout > 0 && c.eps > 0) dividends[def.ticker] = (c.eps * def.payout) / 4;
    }
  }

  // Market-wide move.
  const reg = REGIMES[mk.regime];
  const m = reg.mu + reg.sigma * mk.volMult * normal(rng) + shocks.market + consumeDrifts(mk.drifts) - 0.0015 * mk.level;
  mk.level += m;
  mk.volMult = 1 + (mk.volMult - 1) * VOL_DECAY;

  // Sector moves.
  const sectorMove = {} as Record<string, number>;
  for (const id of SECTOR_IDS) {
    const s = state.sectors[id];
    const move = 0.005 * normal(rng) + shocks.sectors[id] + consumeDrifts(s.drifts) - 0.004 * s.level;
    s.level += move;
    sectorMove[id] = move;
  }

  // Each company.
  for (const def of COMPANIES) {
    const c = state.companies[def.ticker];
    const sector = state.sectors[def.sector];
    c.eps *= Math.exp(c.growth / TRADING_DAYS + 0.001 * normal(rng));

    const logP = Math.log(c.price);
    const target = Math.log(Math.max(c.eps, 0.01) * fairPe(def.ticker)) + c.sentiment + def.beta * mk.level + def.sectorBeta * sector.level;
    const drift = consumeDrifts(c.drifts);
    c.sentiment = c.sentiment * SENTIMENT_DECAY + drift;
    const sigma = def.vol / Math.sqrt(TRADING_DAYS);
    const r = REVERSION * (target - logP)
      + def.beta * m
      + def.sectorBeta * sectorMove[def.sector]
      + (shocks.companies[def.ticker] ?? 0)
      + drift
      + sigma * c.volMult * normal(rng);

    c.prevClose = c.price;
    let price = c.price * Math.exp(r);
    const div = dividends[def.ticker];
    if (div) {
      // Shares drop by the dividend when it is paid out.
      price -= div;
      c.lastDividend = div;
    }
    c.price = Math.max(MIN_PRICE, Math.round(price * 100) / 100);
    c.history.push(c.price);
    c.volMult = 1 + (c.volMult - 1) * VOL_DECAY;
  }

  mk.index.push(Math.round(indexValue(state) * 100) / 100);
  return { news, dividends };
}

export function dayChange(state: GameState, ticker: string): number {
  const c = state.companies[ticker];
  return c.prevClose ? c.price / c.prevClose - 1 : 0;
}

/** Trailing price-to-earnings ratio. */
export function peRatio(state: GameState, ticker: string): number | null {
  const c = state.companies[ticker];
  return c.eps > 0 ? c.price / c.eps : null;
}

export function dividendYield(state: GameState, ticker: string): number {
  const def = COMPANY_BY_TICKER[ticker];
  const c = state.companies[ticker];
  return c.eps > 0 ? (c.eps * def.payout) / c.price : 0;
}
