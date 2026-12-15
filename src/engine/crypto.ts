/**
 * The meme coin corner of the game. Coins trade on a bonding curve, the way
 * launchpads do it: a constant-product pool with some made-up ("virtual")
 * dollars in it at the start, so a brand new coin has a price from its first
 * second. Every buy pushes the price up the curve and every sell pushes it
 * down, so big orders move small coins a lot.
 *
 * Crypto bros launch coins, hype them and (often) rug them. The player can
 * buy into those, or launch a coin of their own, shill it, and decide
 * whether to play it straight or pull the rug.
 *
 * Crypto runs on its own random stream so it never changes the stock market.
 */
import { lifestylePerks } from './lifestyle';
import { chance, createRng, normal, pick, randInt, uniform, type Rng } from './rng';
import type { GameState } from './types';

/** Every coin has one billion tokens. */
export const SUPPLY = 1_000_000_000;
/** Made-up dollars in a new curve. Sets the launch price at $0.00003 (a $30K market value). */
export const VIRTUAL_USD = 30_000;
/** Trading fee on every buy and sell. It goes to whoever launched the coin. */
export const COIN_FEE = 0.01;
export const LAUNCH_FEE = 500;
export const MAX_DEV_BUY = 20_000;
export const MAX_LIVE_OWN_COINS = 3;
/** What a paid influencer post costs, before the share of market value. */
export const KOL_BASE_COST = 1_500;
const MAX_POSTS_KEPT = 200;
const TARGET_BRO_COINS = 7;

export type CoinStatus = 'live' | 'rugged' | 'dead';
export type CoinFate = 'rug' | 'fade' | 'moon';

export interface MemeCoin {
  ticker: string;
  name: string;
  /** The launcher's handle. "you" for the player's own coins. */
  dev: string;
  mine: boolean;
  launchDay: number;
  /** Curve reserves: dollars (virtual plus real) and tokens left to sell. */
  v: number;
  t: number;
  /** Tokens the launcher bought at launch and still holds (bros only; the player's bag lives in bags). */
  devTokens: number;
  /** Share of supply the launcher bought at launch. Shown to everyone. */
  devPct: number;
  /** How much attention the coin is getting. 1 is break-even: more buyers than sellers above it. */
  hype: number;
  status: CoinStatus;
  /** Hidden script for bro coins. */
  fate: CoinFate;
  peakAge: number;
  peakHype: number;
  fadeDays: number;
  rugDay: number;
  /** Daily closing prices from launch. */
  history: number[];
  prevClose: number;
  /** Dollar volume traded today. */
  volume: number;
  /** Creator fees the player has collected from this coin. */
  feesEarned: number;
  athMcap: number;
  /** Day the player last posted about it, for the once-a-day free post. */
  lastPostDay: number;
  endedDay?: number;
}

export interface Bag {
  tokens: number;
  /** Dollars paid for the tokens held now. */
  cost: number;
}

export interface CoinPost {
  id: number;
  day: number;
  author: string;
  text: string;
  ticker?: string;
  tone: 'good' | 'bad' | 'neutral';
}

export interface CoinTrade {
  id: number;
  day: number;
  ticker: string;
  side: 'buy' | 'sell' | 'rug' | 'launch';
  tokens: number;
  usd: number;
  realized?: number;
  realizedPct?: number;
}

export interface CryptoState {
  rng: number;
  /** Overall crypto mood, as a log level. Positive is euphoric. */
  mood: number;
  coins: MemeCoin[];
  bags: Record<string, Bag>;
  posts: CoinPost[];
  trades: CoinTrade[];
  /** Past rugs per bro handle, so serial ruggers get a track record. */
  devRugs: Record<string, number>;
  /** −3 to +3. Rugs lower it, coins that make it big while you hold raise it. */
  reputation: number;
  launches: number;
  rugs: number;
  rugProceeds: number;
  feesEarned: number;
  /** Dollars lost to frozen rug money. */
  seized: number;
  nextId: number;
}

export interface CryptoStepResult {
  posts: CoinPost[];
  /** Coins the player holds that were rugged today. */
  ruggedOnYou: string[];
  /** Fees paid to the player today. */
  fees: number;
}

export type CoinResult = { ok: true; usd: number; tokens: number; message: string } | { ok: false; error: string };

// ---------- Curve math ----------

export function coinPrice(c: MemeCoin): number {
  return c.status === 'rugged' ? 0 : c.v / c.t;
}

export function coinMcap(c: MemeCoin): number {
  return coinPrice(c) * SUPPLY;
}

/** Real dollars sitting in the curve (everything above the made-up starting dollars). */
export function realReserve(c: MemeCoin): number {
  return c.status === 'rugged' ? 0 : Math.max(0, c.v - VIRTUAL_USD);
}

/** Tokens you would get for spending this many dollars, after the fee. */
export function quoteBuy(c: MemeCoin, usd: number): number {
  if (c.status !== 'live' || usd <= 0) return 0;
  const net = usd * (1 - COIN_FEE);
  return c.t - (c.v * c.t) / (c.v + net);
}

/** Dollars you would get for selling these tokens, after the fee. */
export function quoteSell(c: MemeCoin, tokens: number): number {
  if (c.status === 'rugged' || tokens <= 0) return 0;
  const gross = c.v - (c.v * c.t) / (c.t + tokens);
  return Math.min(gross, realReserve(c)) * (1 - COIN_FEE);
}

/** Tokens held by everyone except the launcher and the player. */
function crowdTokens(cs: CryptoState, c: MemeCoin): number {
  return Math.max(0, SUPPLY - c.t - c.devTokens - (cs.bags[c.ticker]?.tokens ?? 0));
}

function curveBuy(c: MemeCoin, usdNet: number): number {
  const out = c.t - (c.v * c.t) / (c.v + usdNet);
  c.v += usdNet;
  c.t -= out;
  return out;
}

function curveSell(c: MemeCoin, tokens: number): number {
  const gross = Math.min(c.v - (c.v * c.t) / (c.t + tokens), realReserve(c));
  c.v -= gross;
  c.t += tokens;
  return gross;
}

export function findCoin(state: GameState, ticker: string): MemeCoin | undefined {
  return state.crypto.coins.find((c) => c.ticker === ticker);
}

/** What all the player's coins would sell for right now, slippage included. */
export function coinsValue(state: GameState): number {
  const cs = state.crypto;
  if (!cs) return 0;
  let total = 0;
  for (const [ticker, bag] of Object.entries(cs.bags)) {
    const c = cs.coins.find((x) => x.ticker === ticker);
    if (c) total += quoteSell(c, bag.tokens);
  }
  return total;
}

// ---------- Names ----------

const PREFIXES = ['Baby', 'Based', 'Turbo', 'Sad', 'Chad', 'Giga', 'Smol', 'Rich', 'Angry', 'Sleepy', 'Cosmic', 'Lil', 'Mega', 'Frozen', 'Spicy', 'Feral', 'Soggy', 'Royal', 'Laser', 'Crying'];
const NOUNS = ['Otter', 'Toad', 'Goose', 'Hamster', 'Pigeon', 'Llama', 'Walrus', 'Raccoon', 'Capybara', 'Ferret', 'Moth', 'Clam', 'Possum', 'Gecko', 'Yak', 'Badger', 'Narwhal', 'Shrimp', 'Puffin', 'Wombat'];
const SUFFIXES = ['', '', '', ' Coin', ' Inu', ' Classic', ' 2.0', ' Army'];
const HANDLE_A = ['moon', 'degen', 'alpha', 'based', 'wagmi', 'ape', 'chad', 'ser', 'gm', 'pump', 'giga', 'anon', 'whale', 'rekt', 'diamond'];
const HANDLE_B = ['boy', 'lord', 'king', 'guy', 'maxi', 'szn', 'dao', 'labs', 'hands', 'capital', 'calls', 'wizard'];
const BROS = ['@0xjeet', '@ser_pump', '@gmgm_anon', '@100x_or_bust', '@lambo_szn', '@cope_capital', '@ngmi_nick', '@bagholder_bob', '@degen_dana', '@rugradar', '@chainsleuth', '@pumpwatcher'];

function makeTicker(cs: CryptoState, prefix: string, noun: string): string {
  const base = (prefix[0] + noun.replace(/[^A-Za-z]/g, '')).toUpperCase().slice(0, 5);
  let t = base;
  for (let i = 2; cs.coins.some((c) => c.ticker === t); i++) t = base.slice(0, 4) + i;
  return t;
}

function newHandle(rng: Rng): string {
  return `@${pick(rng, HANDLE_A)}${pick(rng, HANDLE_B)}${randInt(rng, 1, 99)}`;
}

// ---------- Setup ----------

export function newCrypto(seed: number, day: number): CryptoState {
  const cs: CryptoState = {
    rng: createRng((seed ^ 0x5eed_c01) >>> 0).state,
    mood: 0,
    coins: [],
    bags: {},
    posts: [],
    trades: [],
    devRugs: {},
    reputation: 0,
    launches: 0,
    rugs: 0,
    rugProceeds: 0,
    feesEarned: 0,
    seized: 0,
    nextId: 1,
  };
  // Run the scene for a month so there are coins at every stage on day one.
  const scratch = { day: day - 25, crypto: cs, market: { regime: 'bull' } } as unknown as GameState;
  for (let i = 0; i < 25; i++) {
    scratch.day += 1;
    stepCrypto(scratch);
  }
  cs.posts = cs.posts.slice(-40);
  return cs;
}

/** Saves from before meme coins existed get a fresh crypto scene. */
export function ensureCrypto(state: GameState): void {
  if (!state.crypto) state.crypto = newCrypto(state.seed, state.day);
}

function post(cs: CryptoState, out: CoinPost[], day: number, author: string, text: string, tone: CoinPost['tone'], ticker?: string) {
  const p: CoinPost = { id: cs.nextId++, day, author, text, tone, ticker };
  cs.posts.push(p);
  out.push(p);
}

function launchBroCoin(state: GameState, rng: Rng, out: CoinPost[]) {
  const cs = state.crypto;
  const prefix = pick(rng, PREFIXES);
  const noun = pick(rng, NOUNS);
  const name = `${prefix} ${noun}${pick(rng, SUFFIXES)}`;
  const ticker = makeTicker(cs, prefix, noun);
  // Serial launchers come back. Their record follows them.
  const known = Object.keys(cs.devRugs);
  const dev = known.length > 0 && chance(rng, 0.4) ? pick(rng, known) : newHandle(rng);
  cs.devRugs[dev] ??= 0;
  const devPct = Math.min(0.35, Math.max(0.01, Math.exp(uniform(rng, Math.log(0.015), Math.log(0.32)))));

  const pastRugs = cs.devRugs[dev];
  const pRug = Math.min(0.9, 0.18 + devPct * 1.3 + pastRugs * 0.15);
  const fate: CoinFate = chance(rng, pRug) ? 'rug' : chance(rng, 0.22) ? 'moon' : 'fade';
  const peakAge = fate === 'moon' ? randInt(rng, 6, 16) : randInt(rng, 2, 9);
  const peakHype = fate === 'moon' ? uniform(rng, 2.3, 3.4) : fate === 'rug' ? uniform(rng, 1.5, 2.4) : uniform(rng, 1.2, 2.2);
  const c: MemeCoin = {
    ticker,
    name,
    dev,
    mine: false,
    launchDay: state.day,
    v: VIRTUAL_USD,
    t: SUPPLY,
    devTokens: 0,
    devPct,
    hype: uniform(rng, 1.0, 1.4),
    status: 'live',
    fate,
    peakAge,
    peakHype,
    fadeDays: fate === 'moon' ? uniform(rng, 18, 40) : uniform(rng, 5, 14),
    rugDay: state.day + Math.max(2, peakAge + randInt(rng, -2, 4)),
    history: [],
    prevClose: 0,
    volume: 0,
    feesEarned: 0,
    athMcap: 0,
    lastPostDay: -1e9,
  };
  // The dev buys first, at the cheapest price there will ever be.
  c.devTokens = SUPPLY * devPct;
  c.t -= c.devTokens;
  c.v = (VIRTUAL_USD * SUPPLY) / c.t;
  c.prevClose = coinPrice(c);
  c.history.push(c.prevClose);
  c.athMcap = coinMcap(c);
  cs.coins.push(c);

  post(cs, out, state.day, dev, pick(rng, [
    `just launched $${ticker}. ${name} is the next 100x, not financial advice 🚀`,
    `$${ticker} is live. early is early. you know what to do`,
    `fair launch, no presale, $${ticker} for the culture 🫡`,
    `${name} ($${ticker}) just dropped. the chart only goes one way`,
  ]), 'neutral', ticker);
  if (devPct > 0.18) {
    post(cs, out, state.day, pick(rng, ['@rugradar', '@chainsleuth', '@pumpwatcher']),
      `heads up: the dev of $${ticker} bought ${(devPct * 100).toFixed(0)}% of supply in the first block. careful`, 'bad', ticker);
  }
  if (pastRugs > 0) {
    post(cs, out, state.day, pick(rng, ['@rugradar', '@chainsleuth']),
      `${dev} has rugged ${pastRugs} coin${pastRugs > 1 ? 's' : ''} before. now they launched $${ticker}. you've been warned`, 'bad', ticker);
  }
}

// ---------- Daily step ----------

function broHypeTarget(c: MemeCoin, age: number): number {
  if (age <= c.peakAge) return 1.05 + (c.peakHype - 1.05) * (age / Math.max(1, c.peakAge));
  return 0.15 + (c.peakHype - 0.15) * Math.exp(-(age - c.peakAge) / c.fadeDays);
}

function ownHypeBaseline(age: number): number {
  return 0.25 + 0.65 * Math.exp(-age / 45);
}

/** Advance the crypto scene one day. Uses its own random stream. */
export function stepCrypto(state: GameState): CryptoStepResult {
  const cs = state.crypto;
  const rng = { state: cs.rng };
  const out: CoinPost[] = [];
  const ruggedOnYou: string[] = [];
  let fees = 0;
  const day = state.day;

  // Crypto mood wanders, and a bear stock market drags on it.
  const pull = state.market?.regime === 'bear' ? -0.006 : 0.002;
  cs.mood += 0.05 * normal(rng) - 0.06 * cs.mood + pull;
  const mood = Math.exp(cs.mood);
  // Flashy cars, yachts and parties keep people talking about your coins.
  const flex = 1 + lifestylePerks(state).coinHype;

  for (const c of cs.coins) {
    if (c.status !== 'live') {
      c.prevClose = coinPrice(c);
      c.history.push(coinPrice(c));
      c.volume = 0;
      continue;
    }
    const age = day - c.launchDay;
    c.prevClose = coinPrice(c);

    // Bro devs pull the rug on their own schedule.
    if (!c.mine && c.fate === 'rug' && day >= c.rugDay) {
      const take = realReserve(c);
      c.status = 'rugged';
      c.endedDay = day;
      c.hype = 0;
      c.devTokens = 0;
      cs.devRugs[c.dev] = (cs.devRugs[c.dev] ?? 0) + 1;
      c.history.push(0);
      c.volume = take;
      post(cs, out, day, pick(rng, ['@rugradar', '@chainsleuth', '@pumpwatcher']),
        `🚨 $${c.ticker} just got rugged. ${c.dev} pulled ${formatK(take)} out of the pool. it's over`, 'bad', c.ticker);
      if (cs.bags[c.ticker]) ruggedOnYou.push(c.ticker);
      continue;
    }

    // Hype.
    if (c.mine) {
      const base = ownHypeBaseline(age) * (1 + 0.12 * cs.reputation) * flex;
      c.hype = base + (c.hype - base) * 0.78;
      if (chance(rng, 0.025 + 0.01 * Math.max(0, cs.reputation))) {
        c.hype += uniform(rng, 0.6, 1.4);
        post(cs, out, day, pick(rng, BROS), pick(rng, [
          `ok $${c.ticker} memes are actually funny. aping a little`,
          `a big account just quote-posted $${c.ticker}. it's going viral`,
          `$${c.ticker} community is cooking, chart looks healthy`,
        ]), 'good', c.ticker);
      }
    } else {
      const target = broHypeTarget(c, age);
      c.hype = c.hype * 0.55 + target * 0.45;
    }
    c.hype = Math.max(0, c.hype * Math.exp(0.18 * normal(rng)));

    // Crowd money flows in above hype 1 and out below it.
    const h = c.hype * (c.mine ? 1 : mood);
    // Bigger coins need more hype to keep climbing. That's what stops every coin going to the moon.
    const need = 1 + 0.4 * Math.log(Math.max(1, coinMcap(c) / 80_000));
    const frac = 0.065 * (h - need) + 0.1 * Math.sqrt(Math.min(2.5, h + 0.15)) * normal(rng);
    let flowVolume = 0;
    if (frac > 0) {
      const usd = c.v * Math.min(frac, 0.6);
      curveBuy(c, usd);
      flowVolume = usd;
    } else if (frac < 0) {
      const want = c.v * Math.min(-frac, 0.5);
      const holders = crowdTokens(cs, c);
      // Tokens needed to raise `want` dollars, capped at what the crowd is willing to dump today.
      const need = want < c.v - VIRTUAL_USD ? (c.v * c.t) / (c.v - want) - c.t : holders;
      flowVolume = curveSell(c, Math.min(need, holders * 0.5));
    }
    // Plenty of trading back and forth on top of the net flow.
    c.volume = flowVolume + c.v * 0.12 * Math.min(3, h);
    if (c.mine) {
      const fee = c.volume * COIN_FEE;
      state.cash += fee;
      c.feesEarned += fee;
      cs.feesEarned += fee;
      fees += fee;
    }

    const price = coinPrice(c);
    c.history.push(price);
    const mcap = coinMcap(c);
    if (mcap > c.athMcap) {
      if (!c.mine && c.athMcap < 1_000_000 && mcap >= 1_000_000) {
        post(cs, out, day, pick(rng, BROS), `$${c.ticker} just crossed a $1M market cap. told you all 🚀🚀`, 'good', c.ticker);
      }
      if (c.mine && c.athMcap < 1_000_000 && mcap >= 1_000_000 && (cs.bags[c.ticker]?.tokens ?? 0) > 0) {
        cs.reputation = Math.min(3, cs.reputation + 1);
        post(cs, out, day, pick(rng, BROS), `respect to the $${c.ticker} dev. $1M and still holding. a real one`, 'good', c.ticker);
      }
      c.athMcap = mcap;
    }

    // Bro chatter on big days.
    const move = price / c.prevClose - 1;
    if (!c.mine && move > 0.5 && chance(rng, 0.6)) {
      post(cs, out, day, pick(rng, BROS), pick(rng, [
        `$${c.ticker} up ${Math.round(move * 100)}% today. imagine not owning this`,
        `$${c.ticker} is sending it. wagmi`,
        `just aped my rent into $${c.ticker} 🫡`,
      ]), 'good', c.ticker);
    } else if (move < -0.3 && chance(rng, 0.5)) {
      post(cs, out, day, pick(rng, BROS), pick(rng, [
        `$${c.ticker} bleeding hard. who's still holding`,
        `selling my $${c.ticker}. it was fun while it lasted`,
        `$${c.ticker} down ${Math.round(-move * 100)}%. buy the dip or is it dead?`,
      ]), 'bad', c.ticker);
    }

    // Coins nobody cares about any more go quiet.
    if (!c.mine && age > c.peakAge + 15 && c.hype < 0.3 && realReserve(c) < 3_000) {
      c.status = 'dead';
      c.endedDay = day;
      post(cs, out, day, pick(rng, BROS), `$${c.ticker} is officially dead. rip`, 'neutral', c.ticker);
    }
  }

  // Clear out old dead coins nobody holds.
  cs.coins = cs.coins.filter((c) => c.status === 'live' || c.mine || cs.bags[c.ticker] || day - (c.endedDay ?? day) < 15);

  // New launches.
  const liveBros = cs.coins.filter((c) => !c.mine && c.status === 'live').length;
  if (liveBros < 3 || (liveBros < TARGET_BRO_COINS + 3 && chance(rng, 0.3 * mood))) launchBroCoin(state, rng, out);

  if (cs.posts.length > MAX_POSTS_KEPT) cs.posts.splice(0, cs.posts.length - MAX_POSTS_KEPT);
  cs.rng = rng.state;
  return { posts: out, ruggedOnYou, fees };
}

function formatK(n: number): string {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

// ---------- Player actions ----------

function recordCoinTrade(cs: CryptoState, day: number, t: Omit<CoinTrade, 'id' | 'day'>): CoinTrade {
  const full: CoinTrade = { id: cs.nextId++, day, ...t };
  cs.trades.push(full);
  if (cs.trades.length > 300) cs.trades.splice(0, cs.trades.length - 300);
  return full;
}

export function buyCoin(state: GameState, ticker: string, usd: number): CoinResult {
  const cs = state.crypto;
  const c = findCoin(state, ticker);
  if (!c) return { ok: false, error: 'That coin is gone.' };
  if (c.status !== 'live') return { ok: false, error: `$${ticker} is ${c.status}. Nobody is buying.` };
  if (!(usd >= 1)) return { ok: false, error: 'Spend at least $1.' };
  if (usd > state.cash + 1e-9) return { ok: false, error: 'Not enough cash.' };
  const fee = usd * COIN_FEE;
  state.cash -= usd;
  const tokens = curveBuy(c, usd - fee);
  if (c.mine) {
    state.cash += fee;
    c.feesEarned += fee;
    cs.feesEarned += fee;
  }
  const bag = cs.bags[ticker] ?? { tokens: 0, cost: 0 };
  bag.tokens += tokens;
  bag.cost += usd;
  cs.bags[ticker] = bag;
  recordCoinTrade(cs, state.day, { ticker, side: 'buy', tokens, usd });
  return { ok: true, usd, tokens, message: `Bought ${formatTokens(tokens)} $${ticker} for ${formatK(usd)}.` };
}

export function sellCoin(state: GameState, ticker: string, tokens: number): CoinResult {
  const cs = state.crypto;
  const c = findCoin(state, ticker);
  const bag = cs.bags[ticker];
  if (!c || !bag) return { ok: false, error: `You don't hold any $${ticker}.` };
  if (c.status === 'rugged') {
    // Nothing left to sell into. Clear the bag and book the loss.
    delete cs.bags[ticker];
    recordCoinTrade(cs, state.day, { ticker, side: 'sell', tokens: bag.tokens, usd: 0, realized: -bag.cost, realizedPct: -1 });
    return { ok: true, usd: 0, tokens: bag.tokens, message: `Wrote off your $${ticker}. Lost ${formatK(bag.cost)}.` };
  }
  if (!(tokens > 0)) return { ok: false, error: 'Pick how much to sell.' };
  tokens = Math.min(tokens, bag.tokens);
  const gross = curveSell(c, tokens);
  const fee = gross * COIN_FEE;
  const usd = gross - fee;
  state.cash += usd;
  if (c.mine) {
    state.cash += fee;
    c.feesEarned += fee;
    cs.feesEarned += fee;
    // Bros watch the dev wallet. Selling a chunk of your own coin spooks them.
    const soldPct = tokens / SUPPLY;
    c.hype *= Math.max(0.2, 1 - soldPct * 4);
    if (soldPct > 0.01) {
      const rng = { state: cs.rng };
      post(cs, [], state.day, pick(rng, BROS), `the $${ticker} dev just sold ${(soldPct * 100).toFixed(1)}% of supply 👀`, 'bad', ticker);
      cs.rng = rng.state;
    }
  }
  const avg = bag.cost / bag.tokens;
  const costSold = avg * tokens;
  bag.tokens -= tokens;
  bag.cost -= costSold;
  if (bag.tokens < 1) delete cs.bags[ticker];
  const realized = usd - costSold;
  recordCoinTrade(cs, state.day, { ticker, side: 'sell', tokens, usd, realized, realizedPct: costSold > 0 ? usd / costSold - 1 : 0 });
  return { ok: true, usd, tokens, message: `Sold ${formatTokens(tokens)} $${ticker} for ${formatK(usd)}.` };
}

export interface LaunchInput {
  name: string;
  ticker: string;
  /** Dollars the player spends buying their own coin first. */
  devBuy: number;
}

export function validateLaunch(state: GameState, input: LaunchInput): string | null {
  const cs = state.crypto;
  const name = input.name.trim();
  const ticker = input.ticker.trim().toUpperCase().replace(/^\$/, '');
  if (name.length < 2 || name.length > 28) return 'Give your coin a name of 2 to 28 characters.';
  if (!/^[A-Z0-9]{2,6}$/.test(ticker)) return 'Tickers are 2 to 6 letters or numbers.';
  if (cs.coins.some((c) => c.ticker === ticker)) return `$${ticker} is taken. Pick another ticker.`;
  if (state.companies[ticker]) return `${ticker} is a stock on the exchange. Pick another ticker.`;
  if (cs.coins.filter((c) => c.mine && c.status === 'live').length >= MAX_LIVE_OWN_COINS) {
    return `You can run ${MAX_LIVE_OWN_COINS} coins at once. Rug one or let one die first.`;
  }
  if (!(input.devBuy >= 0) || input.devBuy > MAX_DEV_BUY) return `Your first buy can be up to ${formatK(MAX_DEV_BUY)}.`;
  if (LAUNCH_FEE + input.devBuy > state.cash + 1e-9) return 'Not enough cash for the launch fee and your first buy.';
  return null;
}

export function launchCoin(state: GameState, input: LaunchInput): CoinResult {
  const bad = validateLaunch(state, input);
  if (bad) return { ok: false, error: bad };
  const cs = state.crypto;
  const rng = { state: cs.rng };
  const ticker = input.ticker.trim().toUpperCase().replace(/^\$/, '');
  state.cash -= LAUNCH_FEE;
  const c: MemeCoin = {
    ticker,
    name: input.name.trim(),
    dev: 'you',
    mine: true,
    launchDay: state.day,
    v: VIRTUAL_USD,
    t: SUPPLY,
    devTokens: 0,
    devPct: 0,
    hype: 0,
    status: 'live',
    fate: 'fade',
    peakAge: 0,
    peakHype: 0,
    fadeDays: 0,
    rugDay: 1e9,
    history: [],
    prevClose: 0,
    volume: 0,
    feesEarned: 0,
    athMcap: 0,
    lastPostDay: -1e9,
  };
  cs.coins.push(c);
  let tokens = 0;
  if (input.devBuy > 0) {
    // Fee on your own buy comes straight back to you.
    tokens = curveBuy(c, input.devBuy);
    state.cash -= input.devBuy;
    cs.bags[ticker] = { tokens, cost: input.devBuy };
  }
  c.devPct = tokens / SUPPLY;
  // Bros like a fair launch and a dev with a clean record.
  c.hype = (1.15 + 0.2 * cs.reputation + uniform(rng, 0, 0.4)) * (1 - c.devPct * 1.2);
  c.prevClose = coinPrice(c);
  c.history.push(c.prevClose);
  c.athMcap = coinMcap(c);
  cs.launches += 1;
  recordCoinTrade(cs, state.day, { ticker, side: 'launch', tokens, usd: input.devBuy + LAUNCH_FEE });
  post(cs, [], state.day, pick(rng, BROS),
    cs.reputation < 0
      ? `the dev who rugged last time just launched $${ticker}. lol. lmao even`
      : `new coin alert: ${c.name} ($${ticker}). dev bought ${(c.devPct * 100).toFixed(1)}% of supply`,
    cs.reputation < 0 ? 'bad' : 'neutral', ticker);
  cs.rng = rng.state;
  return { ok: true, usd: input.devBuy, tokens, message: `$${ticker} is live. Now get people talking about it.` };
}

/** What an influencer charges. Your lifestyle can get you a discount (0.2 = 20% off). */
export function kolCost(c: MemeCoin, discount = 0): number {
  return Math.round((KOL_BASE_COST + coinMcap(c) * 0.01) * (1 - discount));
}

export function canPostToday(state: GameState, c: MemeCoin): boolean {
  return c.lastPostDay !== state.day;
}

/** Hype up your own coin. A free post once a day, or a paid influencer. */
export function shillCoin(state: GameState, ticker: string, kind: 'post' | 'kol'): CoinResult {
  const cs = state.crypto;
  const c = findCoin(state, ticker);
  if (!c || !c.mine) return { ok: false, error: 'You can only shill your own coins.' };
  if (c.status !== 'live') return { ok: false, error: `$${ticker} is ${c.status}.` };
  const rng = { state: cs.rng };
  const trust = 1 + 0.15 * cs.reputation;
  const perks = lifestylePerks(state);
  let msg: string;
  if (kind === 'post') {
    if (!canPostToday(state, c)) return { ok: false, error: "You already posted today. Posting twice looks desperate." };
    c.lastPostDay = state.day;
    // The same dev posting about the same coin gets old.
    const lift = uniform(rng, 0.12, 0.3) * trust * (1 + perks.coinHype) * Math.exp(-(state.day - c.launchDay) / 40);
    c.hype += lift;
    msg = `You posted about $${ticker}. A few bros noticed.`;
  } else {
    const cost = kolCost(c, perks.kolDiscount);
    if (cost > state.cash) { cs.rng = rng.state; return { ok: false, error: 'Not enough cash to pay an influencer.' }; }
    state.cash -= cost;
    const flop = chance(rng, 0.2);
    const lift = (flop ? uniform(rng, 0.1, 0.3) : uniform(rng, 0.8, 1.6)) * trust;
    c.hype += lift;
    const kol = pick(rng, ['@cryptoking_ace', '@moonmathmike', '@alpha_annie', '@100x_hunter']);
    post(cs, [], state.day, kol, flop ? `check out $${ticker} I guess` : `🚨 $${ticker} is the most undervalued coin I've seen all year. not sponsored 🚀`, flop ? 'neutral' : 'good', ticker);
    msg = flop ? `You paid ${formatK(cost)}. ${kol}'s post barely landed.` : `You paid ${formatK(cost)}. ${kol} told their followers to buy.`;
  }
  cs.rng = rng.state;
  return { ok: true, usd: 0, tokens: 0, message: msg };
}

/** What you would walk away with if you rugged now, before any of it gets frozen. */
export function rugTake(c: MemeCoin): number {
  return realReserve(c);
}

/** Chance that sleuths trace a rug and an exchange freezes part of it. */
export function rugFreezeChance(cs: CryptoState): number {
  return Math.min(0.6, 0.15 + 0.1 * cs.rugs);
}
export const RUG_FREEZE_SHARE = 0.4;

/**
 * Dump your bag and pull every real dollar out of the pool. The coin goes to
 * zero, everyone holding it is wiped out, and the bros remember.
 */
export function rugPull(state: GameState, ticker: string): CoinResult & { frozen?: number } {
  const cs = state.crypto;
  const c = findCoin(state, ticker);
  if (!c || !c.mine) return { ok: false, error: 'You can only rug your own coins.' };
  if (c.status !== 'live') return { ok: false, error: `$${ticker} is already ${c.status}.` };
  const rng = { state: cs.rng };
  const take = realReserve(c);
  const bag = cs.bags[ticker];
  const cost = bag?.cost ?? 0;
  const frozen = chance(rng, rugFreezeChance(cs)) ? take * RUG_FREEZE_SHARE : 0;
  const usd = take - frozen;
  state.cash += usd;
  delete cs.bags[ticker];
  c.status = 'rugged';
  c.endedDay = state.day;
  c.hype = 0;
  c.history[c.history.length - 1] = 0;
  cs.rugs += 1;
  cs.rugProceeds += usd;
  cs.seized += frozen;
  cs.reputation = Math.max(-3, cs.reputation - 1);
  recordCoinTrade(cs, state.day, { ticker, side: 'rug', tokens: bag?.tokens ?? 0, usd, realized: usd - cost, realizedPct: cost > 0 ? usd / cost - 1 : undefined });
  post(cs, [], state.day, pick(rng, ['@rugradar', '@pumpwatcher']), `🚨 $${ticker} RUGGED. the dev pulled ${formatK(take)} and vanished. rip to everyone holding`, 'bad', ticker);
  if (frozen > 0) {
    post(cs, [], state.day, '@chainsleuth', `traced the $${ticker} rug to an exchange account. ${formatK(frozen)} frozen. you can't hide on-chain`, 'good', ticker);
  }
  cs.rng = rng.state;
  return {
    ok: true,
    usd,
    tokens: 0,
    frozen,
    message: frozen > 0
      ? `You pulled ${formatK(take)}, but sleuths traced it and ${formatK(frozen)} got frozen. You kept ${formatK(usd)}.`
      : `You pulled ${formatK(usd)} out of $${ticker}. The coin is dead and the bros are furious.`,
  };
}

export function formatTokens(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toFixed(0);
}

export function reputationLabel(rep: number): string {
  if (rep <= -3) return 'Known scammer';
  if (rep <= -2) return 'Serial rugger';
  if (rep <= -1) return 'Sketchy';
  if (rep === 0) return 'Unknown dev';
  if (rep === 1) return 'Legit';
  if (rep === 2) return 'Trusted';
  return 'Legend';
}
