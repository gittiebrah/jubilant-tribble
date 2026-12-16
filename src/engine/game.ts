import { ensureBusiness, newBusinessState, stepBusiness } from './business';
import { COMPANIES } from './companies';
import { ensureCrypto, newCrypto, stepCrypto, type CoinPost } from './crypto';
import { checkGoals } from './goals';
import { ensureInsider, newInsider, stepInsider } from './insider';
import { ensureJobs, newJobs, stepJobs } from './jobs';
import { ensureLifestyle, newLifestyle, stepLifestyle } from './lifestyle';
import { KIT_MOOD_PULL, ensureKitKoin, newKitKoin, stepKitKoin } from './kitkoin';
import { stepMarket } from './market';
import { ensureMining, newMining, stepMining } from './mining';
import { netWorth, processLimitOrders } from './portfolio';
import { createRng } from './rng';
import { ensureSocial, newSocial, stepSocial } from './social';
import { SECTOR_IDS, type GameState, type SectorId, type SectorState, type TickResult } from './types';

export const STARTING_CASH = 100_000;
/** One year of price history exists before the player arrives. */
export const PREHISTORY = 252;
export const MAX_NEWS_KEPT = 300;

export function newGame(seed = Math.floor(Math.random() * 2 ** 31)): GameState {
  const state: GameState = {
    version: 1,
    seed,
    rng: createRng(seed).state,
    day: -PREHISTORY,
    cash: STARTING_CASH,
    startingCash: STARTING_CASH,
    companies: {},
    market: { level: 0, regime: 'bull', volMult: 1, drifts: [], index: [1000] },
    sectors: Object.fromEntries(SECTOR_IDS.map((id): [SectorId, SectorState] => [id, { level: 0, drifts: [] }])) as Record<SectorId, SectorState>,
    news: [],
    holdings: {},
    orders: [],
    trades: [],
    netWorthHistory: [],
    dividendsReceived: 0,
    goals: {},
    prehistory: PREHISTORY,
    nextId: 1,
    crypto: undefined as unknown as GameState['crypto'],
    business: newBusinessState(seed),
    jobs: newJobs(seed),
    kitkoin: undefined as unknown as GameState['kitkoin'],
    insider: newInsider(seed),
    lifestyle: newLifestyle(seed),
    mining: undefined as unknown as GameState['mining'],
    social: newSocial(seed),
  };
  COMPANIES.forEach((def, i) => {
    state.companies[def.ticker] = {
      ticker: def.ticker,
      price: def.startPrice,
      prevClose: def.startPrice,
      eps: def.eps,
      growth: def.growth,
      sentiment: 0,
      volMult: 1,
      drifts: [],
      history: [def.startPrice],
      nextEarningsDay: -PREHISTORY + 3 + ((i * 9) % 58),
      lastDividend: 0,
    };
  });

  const rng = { state: state.rng };
  while (state.day < 0) {
    const { news } = stepMarket(state, rng);
    state.news.push(...news);
  }
  state.rng = rng.state;
  // Keep about two months of old headlines so the feed isn't empty on day one.
  state.news = state.news.filter((n) => n.day > -40);
  state.crypto = newCrypto(seed, state.day);
  state.kitkoin = newKitKoin(seed, state.day);
  state.mining = newMining(seed, state);
  state.netWorthHistory.push(netWorth(state));
  return state;
}

/** Advance one trading day: move the market, then settle the player's account. */
export function tick(state: GameState): TickResult {
  ensureCrypto(state);
  ensureBusiness(state);
  ensureJobs(state);
  ensureKitKoin(state);
  ensureInsider(state);
  ensureLifestyle(state);
  ensureMining(state);
  ensureSocial(state);
  const rng = { state: state.rng };
  const { news, dividends } = stepMarket(state, rng);
  state.rng = rng.state;
  // KitKoin moves first and the meme coins follow its lead.
  const kitPosts: CoinPost[] = [];
  const kitMove = stepKitKoin(state, kitPosts);
  state.crypto.mood += KIT_MOOD_PULL * kitMove;
  const crypto = stepCrypto(state);
  const biz = stepBusiness(state);
  const jobs = stepJobs(state);
  // Rigs mine at today's KitKoin price and pay the power bill.
  const mining = stepMining(state, kitPosts);
  // Tips that come true hit their stocks after the close, before limit orders are checked.
  const insider = stepInsider(state, news);
  // Upkeep is paid last, after the day's income, so a payday can cover it.
  const life = stepLifestyle(state);
  // Larpagram runs after the coins and businesses moved, so promos and rugs from today count.
  const social = stepSocial(state);

  let paid = 0;
  for (const [ticker, perShare] of Object.entries(dividends)) {
    const h = state.holdings[ticker];
    if (h) paid += h.shares * perShare;
  }
  state.cash += paid;
  state.dividendsReceived += paid;

  const { fills, cancelled } = processLimitOrders(state);

  state.news.push(...news);
  if (state.news.length > MAX_NEWS_KEPT) state.news.splice(0, state.news.length - MAX_NEWS_KEPT);
  state.netWorthHistory.push(netWorth(state));

  const goals = checkGoals(state);
  return { news, fills, cancelled, dividends: paid, goals, coinPosts: [...kitPosts, ...crypto.posts], ruggedOnYou: crypto.ruggedOnYou, coinFees: crypto.fees, bizNews: biz.news, bizPaid: biz.paid, bizBankrupt: biz.bankrupt, jobEvents: jobs.events, insiderEvents: insider.events, newTips: insider.tips, lifestyleEvents: life.events, upkeep: life.upkeep, miningEvents: mining.events, mined: mining.kits, socialEvents: social.events, socialPaid: social.paid };
}

/** Price history index for a given day. */
export function historyIndex(state: GameState, day: number): number {
  return day + state.prehistory;
}
