import type { BizNews, BusinessState } from './business';
import type { CoinPost, CryptoState } from './crypto';
import type { InsiderEvent, InsiderState, Tip } from './insider';
import type { JobEvent, JobsState } from './jobs';
import type { KitKoinState } from './kitkoin';
import type { MiningEvent, MiningState } from './mining';
import type { LifestyleEvent, LifestyleState } from './lifestyle';
import type { SocialEvent, SocialState } from './social';

export type SectorId = 'tech' | 'energy' | 'consumer' | 'health' | 'finance' | 'industrials';

export const SECTORS: Record<SectorId, { name: string; color: string }> = {
  tech: { name: 'Technology', color: '#3b5bdb' },
  energy: { name: 'Energy', color: '#e8590c' },
  consumer: { name: 'Consumer', color: '#c2255c' },
  health: { name: 'Healthcare', color: '#0c8599' },
  finance: { name: 'Finance', color: '#5f3dc4' },
  industrials: { name: 'Industrials', color: '#7c6a0a' },
};

export const SECTOR_IDS = Object.keys(SECTORS) as SectorId[];

/** Fixed facts about a fictional company. */
export interface CompanyDef {
  ticker: string;
  name: string;
  sector: SectorId;
  blurb: string;
  startPrice: number;
  /** Shares outstanding, in millions. */
  sharesM: number;
  /** Trailing annual earnings per share at the start. */
  eps: number;
  /** Long-run annual earnings growth (0.08 = 8%). */
  growth: number;
  /** Annualized company-specific volatility. */
  vol: number;
  /** Sensitivity to the whole market. */
  beta: number;
  /** Sensitivity to its own sector. */
  sectorBeta: number;
  /** Share of earnings paid out as dividends. */
  payout: number;
  /** How headline-prone the company is (1 = average). */
  eventRisk: number;
  /** How wide earnings surprises run (0.06 = typical 6%). */
  surpriseSd: number;
}

/** A price move that keeps going for a few days after a headline. */
export interface Drift {
  perDay: number;
  days: number;
}

export interface CompanyState {
  ticker: string;
  price: number;
  prevClose: number;
  eps: number;
  growth: number;
  /** Log premium over fair value from news and mood. Fades over time. */
  sentiment: number;
  /** Multiplier on daily volatility. Spikes after news, then calms. */
  volMult: number;
  drifts: Drift[];
  /** Daily closing prices. history[history.length - 1] is today. */
  history: number[];
  nextEarningsDay: number;
  lastDividend: number;
}

export type Tone = 'good' | 'bad' | 'neutral';

export interface NewsItem {
  id: number;
  day: number;
  headline: string;
  body: string;
  scope: 'company' | 'sector' | 'market';
  tickers: string[];
  sectors: SectorId[];
  tone: Tone;
  kind: string;
}

export interface Holding {
  shares: number;
  /** Total cost paid for the shares held now. */
  cost: number;
}

export type Side = 'buy' | 'sell';

export interface LimitOrder {
  id: number;
  ticker: string;
  side: Side;
  shares: number;
  limit: number;
  placedDay: number;
}

export interface Trade {
  id: number;
  day: number;
  ticker: string;
  side: Side;
  shares: number;
  price: number;
  /** Profit or loss on a sale, against average cost. */
  realized?: number;
  realizedPct?: number;
  viaLimit?: boolean;
}

export type Regime = 'bull' | 'bear';

export interface MarketState {
  /** Log valuation level of the whole market. Mean-reverts slowly. */
  level: number;
  regime: Regime;
  volMult: number;
  drifts: Drift[];
  /** Index value (starts at 1000), for display. */
  index: number[];
}

export interface SectorState {
  level: number;
  drifts: Drift[];
}

export interface GameState {
  version: 1;
  seed: number;
  rng: number;
  day: number;
  cash: number;
  startingCash: number;
  companies: Record<string, CompanyState>;
  market: MarketState;
  sectors: Record<SectorId, SectorState>;
  news: NewsItem[];
  holdings: Record<string, Holding>;
  orders: LimitOrder[];
  trades: Trade[];
  netWorthHistory: number[];
  dividendsReceived: number;
  /** Goal id to the day it was reached. */
  goals: Record<string, number>;
  /** Number of days of history generated before day 0. */
  prehistory: number;
  nextId: number;
  /** Meme coins. Missing on saves from before they existed until ensureCrypto runs. */
  crypto: CryptoState;
  /** The player's own businesses. Missing on older saves until ensureBusiness runs. */
  business: BusinessState;
  /** Jobs. Missing on saves from before they existed until ensureJobs runs. */
  jobs: JobsState;
  /** KitKoin. Missing on saves from before it existed until ensureKitKoin runs. */
  kitkoin: KitKoinState;
  /** Insider tips and the SEC. Missing on older saves until ensureInsider runs. */
  insider: InsiderState;
  /** Cars, homes, yachts and the rest. Missing on older saves until ensureLifestyle runs. */
  lifestyle: LifestyleState;
  /** KitKoin mining rigs. Missing on older saves until ensureMining runs. */
  mining: MiningState;
  /** Larpagram. Missing on older saves until ensureSocial runs. */
  social: SocialState;
  /** Who you play as. Missing on saves from before characters existed. */
  player?: Player;
  /** True for the Kitoshi tutorial. Interviews always succeed and nothing is saved. */
  tutorial?: boolean;
}

export interface Player {
  name: string;
  /** Social media handle, with the leading @. */
  handle: string;
}

export interface TickResult {
  news: NewsItem[];
  fills: Trade[];
  cancelled: { order: LimitOrder; reason: string }[];
  dividends: number;
  goals: string[];
  coinPosts: CoinPost[];
  ruggedOnYou: string[];
  coinFees: number;
  bizNews: BizNews[];
  /** Business payouts to the player today. */
  bizPaid: number;
  bizBankrupt: string[];
  jobEvents: JobEvent[];
  insiderEvents: InsiderEvent[];
  /** Tips that arrived on their own today. */
  newTips: Tip[];
  lifestyleEvents: LifestyleEvent[];
  /** Upkeep and repairs paid today. */
  upkeep: number;
  miningEvents: MiningEvent[];
  /** Kits mined today. */
  mined: number;
  socialEvents: SocialEvent[];
  /** Larpagram creator payout today. */
  socialPaid: number;
}
