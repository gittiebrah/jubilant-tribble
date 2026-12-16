/**
 * Larpagram: the photo app everyone pretends to live on. Post pictures,
 * gain followers, and use the audience: promote your meme coins and your
 * businesses, flex what you own, take brand deals, and once you're big
 * enough, turn on ads and get paid for your posts. Hit the numbers and you
 * can apply for the verified check.
 *
 * It is a promotion tool, not a news source. Its posts and its own activity
 * log stay on Larpagram and never show up in the market wire or the other
 * logs. It runs on its own random stream, so it never changes the market.
 */
import { findCoin } from './crypto';
import { findLux, lifestylePerks, statusPoints } from './lifestyle';
import { chance, createRng, normal, pick, randInt, uniform, type Rng } from './rng';
import type { GameState } from './types';

/** Friends and family follow you on day one. */
export const START_FOLLOWERS = 120;
export const MAX_POSTS_PER_DAY = 3;
/** Followers needed to join the creator program and put ads on posts. */
export const MONETIZE_FOLLOWERS = 1_000;
export const VERIFY_FOLLOWERS = 10_000;
export const VERIFY_POSTS = 15;
/** Trading days a verification review takes. */
export const VERIFY_REVIEW_DAYS = 5;
/** Creator earnings are paid out every this many trading days. */
export const PAYOUT_EVERY = 5;
/** A promoted coin that gets rugged within this many days comes back on you. */
export const RUG_MEMORY_DAYS = 30;
/** Most you can spend boosting one post. */
export const MAX_BOOST = 50_000;
/** Views a boost dollar buys, before the post's quality. */
export const BOOST_VIEWS_PER_DOLLAR = 40;
/** Ad dollars per 1,000 views on a monetized post, before the verified bonus. */
export const AD_RPM = 3;
/** Follower count where growth has slowed to half: the bigger you get, the harder each new follower is to win. */
export const SATURATION = 150_000;
/** Each post collects its views over this many days. */
const SPREAD = [0.5, 0.3, 0.2];
const MAX_POSTS_KEPT = 120;
const MAX_FEED = 40;
const MAX_LOG = 60;

export type PostKind = 'vibe' | 'flex' | 'coin' | 'biz' | 'sponsored';

/** Pictures for everyday posts. */
export const SCENES = [
  { id: 'sunset', emoji: '🌅', label: 'Sunset' },
  { id: 'coffee', emoji: '☕', label: 'Coffee' },
  { id: 'gym', emoji: '🏋️', label: 'Gym' },
  { id: 'desk', emoji: '💻', label: 'Grind' },
  { id: 'food', emoji: '🍣', label: 'Dinner' },
  { id: 'beach', emoji: '🏝️', label: 'Beach' },
  { id: 'chart', emoji: '📈', label: 'Chart' },
  { id: 'mirror', emoji: '🪞', label: 'Mirror selfie' },
] as const;

export const LUX_EMOJI: Record<string, string> = {
  car: '🏎️', home: '🏡', yacht: '🛥️', jet: '🛩️', collectible: '🖼️',
};

export interface LarpPost {
  id: number;
  day: number;
  kind: PostKind;
  caption: string;
  /** Emoji on the picture. */
  pic: string;
  /** Coin ticker, business ticker, lifestyle item id or brand, depending on kind. */
  ref?: string;
  monetized: boolean;
  boost: number;
  /** Totals the post will reach, and what it has reached so far. */
  finalViews: number;
  finalLikes: number;
  finalFollows: number;
  views: number;
  likes: number;
  comments: number;
  follows: number;
  earned: number;
  viral: boolean;
  /** A promoted coin later got rugged and it came back on you. */
  backfired?: boolean;
}

export interface SponsorOffer {
  id: number;
  brand: string;
  product: string;
  pic: string;
  pay: number;
  expires: number;
}

export interface FeedPost {
  id: number;
  day: number;
  author: string;
  verified: boolean;
  pic: string;
  caption: string;
  likes: number;
}

export interface SocialEvent {
  id: number;
  day: number;
  tone: 'good' | 'bad' | 'neutral';
  title: string;
  detail: string;
}

export interface SocialState {
  rng: number;
  nextId: number;
  followers: number;
  following: number;
  posts: LarpPost[];
  /** Every post ever made, including ones trimmed from the list. */
  postCount: number;
  verified: boolean;
  /** Day a verification review ends, while one is under way. */
  verifyReviewEnds: number | null;
  /** Earliest day you can apply again after a rejection or losing the check. */
  verifyCooldownUntil: number;
  /** Ad money waiting for the next payout. */
  pending: number;
  earned: number;
  sponsorEarned: number;
  boostSpent: number;
  offers: SponsorOffer[];
  feed: FeedPost[];
  log: SocialEvent[];
  /** Highest follower milestone already celebrated. */
  milestone: number;
}

export interface SocialStepResult {
  events: SocialEvent[];
  /** Creator money paid to you today. */
  paid: number;
}

export type SocialResult = { ok: true; message: string; post?: LarpPost } | { ok: false; error: string };

export function newSocial(seed: number): SocialState {
  return {
    rng: createRng((seed ^ 0x1a2b_96a3) >>> 0).state,
    nextId: 1,
    followers: START_FOLLOWERS,
    following: 180,
    posts: [],
    postCount: 0,
    verified: false,
    verifyReviewEnds: null,
    verifyCooldownUntil: 0,
    pending: 0,
    earned: 0,
    sponsorEarned: 0,
    boostSpent: 0,
    offers: [],
    feed: [],
    log: [],
    milestone: 0,
  };
}

/** Saves from before Larpagram existed start with a fresh account. */
export function ensureSocial(state: GameState): void {
  if (!state.social) state.social = newSocial(state.seed);
}

const fmt = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export function compactCount(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}K`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

function logEvent(ss: SocialState, day: number, e: Omit<SocialEvent, 'id' | 'day'>, out: SocialEvent[]): SocialEvent {
  const full: SocialEvent = { id: ss.nextId++, day, ...e };
  ss.log.push(full);
  if (ss.log.length > MAX_LOG) ss.log.splice(0, ss.log.length - MAX_LOG);
  out.push(full);
  return full;
}

// ---------- Reading ----------

export function postsToday(state: GameState): number {
  return state.social?.posts.filter((p) => p.day === state.day).length ?? 0;
}

export function canMonetize(state: GameState): boolean {
  return (state.social?.followers ?? 0) >= MONETIZE_FOLLOWERS;
}

/** How hard a post or promo lands for an account this size. 0 at no followers, about 1 at 30K, 1.6 at 1M. */
export function clout(followers: number): number {
  return Math.log2(1 + followers / 1_000) / 5;
}

/** Ad money per 1,000 views. Verified accounts get better ads. */
export function adRate(state: GameState): number {
  return AD_RPM * (state.social?.verified ? 1.3 : 1);
}

/** Coin promos you posted that you could still get burned by. */
function trust(state: GameState): number {
  const rep = state.crypto?.reputation ?? 0;
  return 1 + 0.1 * rep;
}

export interface VerifyCheck {
  ok: boolean;
  reasons: string[];
}

export function verifyCheck(state: GameState): VerifyCheck {
  const ss = state.social;
  const reasons: string[] = [];
  if (!ss) return { ok: false, reasons: ['No account yet.'] };
  if (ss.verified) return { ok: false, reasons: ['You are already verified.'] };
  if (ss.verifyReviewEnds !== null) return { ok: false, reasons: ['Your application is being reviewed.'] };
  if (ss.followers < VERIFY_FOLLOWERS) reasons.push(`Reach ${compactCount(VERIFY_FOLLOWERS)} followers (you have ${compactCount(ss.followers)}).`);
  if (ss.postCount < VERIFY_POSTS) reasons.push(`Make ${VERIFY_POSTS} posts (you have ${ss.postCount}).`);
  if (state.day < ss.verifyCooldownUntil) reasons.push(`Wait ${ss.verifyCooldownUntil - state.day} more trading days before applying again.`);
  return { ok: reasons.length === 0, reasons };
}

// ---------- Posting ----------

export interface PostInput {
  kind: PostKind;
  caption: string;
  /** Scene id for vibe posts, coin ticker, business ticker, lifestyle item id, or offer id for sponsored posts. */
  ref?: string;
  monetized?: boolean;
  /** Dollars paid to push the post to people who don't follow you. */
  boost?: number;
}

/** What a post is about, checked before it goes up. Returns an error, or the picture and label. */
function describe(state: GameState, input: PostInput): { error: string } | { pic: string; ref?: string } {
  switch (input.kind) {
    case 'vibe': {
      const scene = SCENES.find((x) => x.id === input.ref) ?? SCENES[0];
      return { pic: scene.emoji, ref: scene.id };
    }
    case 'flex': {
      const o = state.lifestyle?.owned.find((x) => x.id === input.ref);
      const def = o && findLux(o.id);
      if (!def) return { error: 'You can only flex something you own. Buy something in Lifestyle first.' };
      return { pic: LUX_EMOJI[def.category] ?? '✨', ref: def.id };
    }
    case 'coin': {
      const c = input.ref ? findCoin(state, input.ref) : undefined;
      if (!c) return { error: 'Pick a coin to promote.' };
      if (c.status !== 'live') return { error: `$${c.ticker} is ${c.status}. Nobody can buy it.` };
      if (state.social.posts.some((p) => p.day === state.day && p.kind === 'coin' && p.ref === c.ticker)) {
        return { error: `You already promoted $${c.ticker} today. Twice looks desperate.` };
      }
      return { pic: '🚀', ref: c.ticker };
    }
    case 'biz': {
      const b = state.business?.list.find((x) => x.ticker === input.ref && x.status === 'open');
      if (!b) return { error: 'Pick one of your open businesses to promote.' };
      if (state.social.posts.some((p) => p.day === state.day && p.kind === 'biz' && p.ref === b.ticker)) {
        return { error: `You already promoted ${b.name} today.` };
      }
      return { pic: '🛍️', ref: b.ticker };
    }
    case 'sponsored': {
      const offer = state.social.offers.find((x) => String(x.id) === input.ref);
      if (!offer) return { error: 'That brand deal is gone.' };
      return { pic: offer.pic, ref: offer.brand };
    }
  }
}

/**
 * Put up a post. Views, likes and new followers roll in over the next few
 * days. Promos hit their coin or business right away.
 */
export function makePost(state: GameState, input: PostInput): SocialResult {
  ensureSocial(state);
  const ss = state.social;
  const today = postsToday(state);
  if (today >= MAX_POSTS_PER_DAY) return { ok: false, error: `That's ${MAX_POSTS_PER_DAY} posts today. Any more and people mute you.` };
  const caption = input.caption.trim().slice(0, 220);
  if (!caption) return { ok: false, error: 'Write a caption.' };
  const boost = Math.max(0, Math.round(input.boost ?? 0));
  if (boost > MAX_BOOST) return { ok: false, error: `Boosts top out at ${fmt(MAX_BOOST)}.` };
  if (boost > state.cash) return { ok: false, error: `You need ${fmt(boost)} in cash to boost this.` };
  const what = describe(state, input);
  if ('error' in what) return { ok: false, error: what.error };
  const promo = input.kind === 'coin' || input.kind === 'biz' || input.kind === 'sponsored';
  const monetized = !!input.monetized && !promo && canMonetize(state);

  const rng = { state: ss.rng };
  const perks = lifestylePerks(state);
  const buzz = state.lifestyle?.buzz ?? 0;
  // Each extra post in a day reaches fewer people.
  const fatigue = [1, 0.6, 0.35][today];
  let quality = Math.exp(0.35 * normal(rng)) * (1 + 0.5 * buzz) * (ss.verified ? 1.25 : 1);
  if (input.kind === 'flex') {
    const def = findLux(what.ref!)!;
    quality *= 1 + Math.min(1.2, def.status / 30);
  } else if (input.kind === 'vibe') {
    // A little status shows in every picture.
    quality *= 1 + Math.min(0.4, statusPoints(state) / 250);
  } else if (promo) {
    // Ads read like ads.
    quality *= 0.7;
  }
  if (monetized) quality *= 0.9;
  const viral = chance(rng, 0.03 + 0.03 * buzz + (input.kind === 'flex' ? 0.03 : 0));
  if (viral) quality *= uniform(rng, 6, 14);

  const reach = ss.followers * uniform(rng, 0.18, 0.32) * fatigue * quality;
  // Explore page: people who don't follow you yet. Bigger accounts get shown to more of them.
  const explore = uniform(rng, 60, 220) * quality * (1 + Math.sqrt(ss.followers) / 10) * fatigue;
  // Paid boosts buy views from strangers. Good posts convert them better.
  const bought = boost * BOOST_VIEWS_PER_DOLLAR * Math.min(2, Math.sqrt(quality));
  const discovery = explore + bought;
  const views = Math.round(reach + discovery);
  const likes = Math.round(views * uniform(rng, 0.06, 0.12));
  // Strangers who like it follow; followers share it and their friends follow too.
  const saturation = 1 / (1 + ss.followers / SATURATION);
  const follows = Math.round((discovery * uniform(rng, 0.04, 0.07) + reach * 0.006) * (promo ? 0.5 : 1) * saturation);
  if (boost > 0) {
    state.cash -= boost;
    ss.boostSpent += boost;
  }

  const post: LarpPost = {
    id: ss.nextId++,
    day: state.day,
    kind: input.kind,
    caption,
    pic: what.pic,
    ref: what.ref,
    monetized,
    boost,
    finalViews: views,
    finalLikes: likes,
    finalFollows: follows,
    views: 0,
    likes: 0,
    comments: 0,
    follows: 0,
    earned: 0,
    viral,
  };
  ss.posts.push(post);
  if (ss.posts.length > MAX_POSTS_KEPT) ss.posts.splice(0, ss.posts.length - MAX_POSTS_KEPT);
  ss.postCount += 1;
  collect(state, post, 0);

  let message = viral ? 'Posted, and it is taking off. 🔥' : boost > 0 ? `Posted and boosted for ${fmt(boost)}.` : 'Posted.';
  const power = clout(ss.followers) * fatigue * (ss.verified ? 1.2 : 1);
  if (input.kind === 'coin') {
    const c = findCoin(state, what.ref!)!;
    const lift = power * uniform(rng, 0.6, 1.1) * trust(state) * (1 + perks.coinHype) * (viral ? 2 : 1);
    c.hype += lift;
    message = lift < 0.05
      ? `You promoted $${c.ticker}, but with ${compactCount(ss.followers)} followers hardly anyone saw it.`
      : `You promoted $${c.ticker} to ${compactCount(ss.followers)} followers. Buyers are coming.`;
  } else if (input.kind === 'biz') {
    const b = state.business.list.find((x) => x.ticker === what.ref)!;
    const lift = Math.min(0.5, power * uniform(rng, 0.12, 0.22) * (viral ? 2 : 1));
    b.awareness += lift;
    message = lift < 0.01
      ? `You posted about ${b.name}. Your few followers liked it.`
      : `You promoted ${b.name}. More people know about it now.`;
  } else if (input.kind === 'sponsored') {
    const i = ss.offers.findIndex((x) => String(x.id) === input.ref);
    const offer = ss.offers[i];
    ss.offers.splice(i, 1);
    state.cash += offer.pay;
    ss.sponsorEarned += offer.pay;
    post.earned = offer.pay;
    message = `${offer.brand} paid you ${fmt(offer.pay)} for the post.`;
    // Too many ads and people start to tune out.
    const recentAds = ss.posts.filter((p) => p.kind === 'sponsored' && p.day > state.day - 10).length;
    if (recentAds > 2) {
      const lost = Math.round(ss.followers * 0.01 * (recentAds - 2));
      ss.followers = Math.max(0, ss.followers - lost);
      message += ` ${compactCount(lost)} people unfollowed: your feed is all ads.`;
    }
  }
  ss.rng = rng.state;
  return { ok: true, message, post };
}

/** Hand out a share of a post's views, likes, follows and ad money for day `age` of its life. */
function collect(state: GameState, p: LarpPost, age: number): number {
  const ss = state.social;
  const share = SPREAD[age];
  if (share === undefined) return 0;
  const views = Math.round(p.finalViews * share);
  const likes = Math.round(p.finalLikes * share);
  const follows = Math.round(p.finalFollows * share);
  p.views += views;
  p.likes += likes;
  p.comments = Math.round(p.likes * 0.04);
  p.follows += follows;
  ss.followers += follows;
  let money = 0;
  if (p.monetized) {
    money = (views / 1000) * adRate(state);
    p.earned += money;
    ss.pending += money;
  }
  return money;
}

// ---------- Verification and brand deals ----------

export function applyForVerification(state: GameState): SocialResult {
  ensureSocial(state);
  const check = verifyCheck(state);
  if (!check.ok) return { ok: false, error: check.reasons[0] };
  state.social.verifyReviewEnds = state.day + VERIFY_REVIEW_DAYS;
  return { ok: true, message: `Applied. Larpagram will decide in ${VERIFY_REVIEW_DAYS} trading days.` };
}

export function declineOffer(state: GameState, id: number): void {
  ensureSocial(state);
  state.social.offers = state.social.offers.filter((o) => o.id !== id);
}

const BRANDS = [
  { brand: 'Glowra', product: 'face serum', pic: '🧴' },
  { brand: 'ShredFuel', product: 'protein powder', pic: '🥤' },
  { brand: 'VPNinja', product: 'VPN', pic: '🥷' },
  { brand: 'Moonboots', product: 'sneakers', pic: '👟' },
  { brand: 'Sippy Gold', product: 'energy drink', pic: '⚡' },
  { brand: 'Hustle U', product: 'online course', pic: '🎓' },
  { brand: 'Tidewatch', product: 'dive watch', pic: '⌚' },
  { brand: 'Crumb & Co', product: 'meal kits', pic: '🥗' },
  { brand: 'LeverageX', product: 'trading app', pic: '📲' },
] as const;

const NPCS: { handle: string; verified: boolean; posts: [string, string][] }[] = [
  { handle: '@lambo_larry', verified: true, posts: [['🏎️', 'new toy. hard work pays (my dad paid)'], ['🛥️', 'office for the day'], ['💸', 'passive income is a mindset']] },
  { handle: '@sunset.sophie', verified: false, posts: [['🌅', 'golden hour hits different'], ['🥑', 'brunch is a personality'], ['🧘', 'protecting my peace today']] },
  { handle: '@gymbro_gains', verified: false, posts: [['🏋️', '5am. no excuses. no friends either'], ['🍗', 'meal prep sunday x8'], ['💪', 'chest day is every day']] },
  { handle: '@cryptoking_ace', verified: true, posts: [['🚀', 'told you all to buy. you didn’t listen'], ['📈', 'up 400% this week. not financial advice'], ['🌕', 'see you on the moon']] },
  { handle: '@hustle_hannah', verified: true, posts: [['💻', 'quit my 9-5 to work 9-9 for myself'], ['☕', 'cold brew + spreadsheets = love'], ['📚', 'read 50 books this year. ask me which']] },
  { handle: '@wanderwill', verified: false, posts: [['🏝️', 'remote work from a beach (wifi is terrible)'], ['🗻', 'climbed it for the photo'], ['✈️', 'airport lounge era']] },
  { handle: '@chef.dmitri', verified: false, posts: [['🍣', 'plated this in 4 hours. ate it in 4 minutes'], ['🍝', 'nonna would cry'], ['🔥', 'kitchen is my therapy']] },
  { handle: '@techbro_tyler', verified: false, posts: [['🤖', 'building an AI for my AI'], ['🧠', 'just had a 10x idea in the shower'], ['🖥️', 'my setup > your setup']] },
];

// ---------- The daily step ----------

/** One trading day: posts collect views, followers drift, brands reach out, reviews finish, payouts land. */
export function stepSocial(state: GameState): SocialStepResult {
  ensureSocial(state);
  const ss = state.social;
  const out: SocialEvent[] = [];
  const day = state.day;
  const rng = { state: ss.rng };
  let paid = 0;

  // Older posts keep picking up views for a couple of days.
  for (const p of ss.posts) {
    const age = day - p.day;
    if (age >= 1 && age < SPREAD.length) collect(state, p, age);
  }

  // Quiet accounts slowly lose people. Active ones pick up a few from the explore page.
  const last = ss.posts.length ? ss.posts[ss.posts.length - 1].day : -Infinity;
  const idle = day - last;
  const churn = idle > 10 ? 0.006 : idle > 4 ? 0.002 : 0.0005;
  const drift = Math.round(ss.followers * churn * uniform(rng, 0.5, 1.5));
  ss.followers = Math.max(0, ss.followers - drift);
  if (ss.verified && idle <= 4) ss.followers += Math.round(ss.followers * 0.001 * uniform(rng, 0.5, 1.5));

  // A coin you promoted got rugged: your followers lost money because of you.
  for (const p of ss.posts) {
    if (p.kind !== 'coin' || p.backfired || day - p.day > RUG_MEMORY_DAYS) continue;
    const c = findCoin(state, p.ref!);
    if (!c || c.status !== 'rugged') continue;
    // One callout per coin, however many times you promoted it.
    for (const q of ss.posts) if (q.kind === 'coin' && q.ref === p.ref) q.backfired = true;
    const yours = c.mine;
    const share = yours ? uniform(rng, 0.25, 0.4) : uniform(rng, 0.06, 0.14);
    const lost = Math.round(ss.followers * share);
    ss.followers -= lost;
    const lostCheck = yours && ss.verified;
    if (lostCheck) {
      ss.verified = false;
      ss.verifyCooldownUntil = day + 120;
    }
    logEvent(ss, day, {
      tone: 'bad',
      title: yours ? `You promoted $${c.ticker}, then rugged it` : `$${c.ticker}, which you promoted, got rugged`,
      detail: yours
        ? `Screenshots of your posts are everywhere. ${compactCount(lost)} people unfollowed${lostCheck ? ' and Larpagram took your check away' : ''}.`
        : `Followers who bought on your word lost everything. ${compactCount(lost)} unfollowed you.`,
    }, out);
  }

  // Verification review.
  if (ss.verifyReviewEnds !== null && day >= ss.verifyReviewEnds) {
    ss.verifyReviewEnds = null;
    const rugs = state.crypto?.rugs ?? 0;
    if (chance(rng, Math.max(0.3, 0.9 - 0.2 * rugs))) {
      ss.verified = true;
      logEvent(ss, day, { tone: 'good', title: 'You got verified ✓', detail: 'The check is yours. Posts reach more people, ads pay more and brands offer bigger deals.' }, out);
    } else {
      ss.verifyCooldownUntil = day + 30;
      logEvent(ss, day, { tone: 'bad', title: 'Verification denied', detail: 'Larpagram says you are not notable enough yet. You can apply again in 30 trading days.' }, out);
    }
  }

  // Brand deals.
  ss.offers = ss.offers.filter((o) => o.expires >= day);
  if (ss.followers >= 2_000 && ss.offers.length < 3 && chance(rng, Math.min(0.35, 0.06 + clout(ss.followers) * 0.15))) {
    const b = pick(rng, BRANDS);
    const pay = Math.round((ss.followers * uniform(rng, 0.008, 0.02) * (ss.verified ? 1.6 : 1)) / 10) * 10 + 50;
    const offer: SponsorOffer = { id: ss.nextId++, brand: b.brand, product: b.product, pic: b.pic, pay, expires: day + randInt(rng, 4, 8) };
    ss.offers.push(offer);
    logEvent(ss, day, { tone: 'good', title: `${b.brand} wants a post`, detail: `They'll pay ${fmt(pay)} for one post about their ${b.product}.` }, out);
  }

  // Creator payout.
  if (day % PAYOUT_EVERY === 0 && ss.pending >= 1) {
    paid = ss.pending;
    state.cash += paid;
    ss.earned += paid;
    ss.pending = 0;
    logEvent(ss, day, { tone: 'good', title: 'Creator payout', detail: `Ads on your posts earned you ${fmt(paid)}.` }, out);
  }

  // Milestones.
  for (const m of [1_000, 10_000, 100_000, 1_000_000, 10_000_000]) {
    if (ss.followers >= m && ss.milestone < m) {
      ss.milestone = m;
      logEvent(ss, day, {
        tone: 'good', title: `${compactCount(m)} followers`,
        detail: m === MONETIZE_FOLLOWERS ? 'You joined the creator program. Turn on ads when you post to get paid for views.'
          : m === VERIFY_FOLLOWERS ? 'Big enough to apply for the verified check.' : 'People know your name now.',
      }, out);
    }
  }

  stepFeed(ss, day, rng);
  ss.rng = rng.state;
  return { events: out, paid };
}

/** Other people's posts, for scrolling. */
function stepFeed(ss: SocialState, day: number, rng: Rng): void {
  const n = randInt(rng, 1, 3);
  for (let i = 0; i < n; i++) {
    const npc = pick(rng, NPCS);
    const [pic, caption] = pick(rng, npc.posts);
    ss.feed.push({ id: ss.nextId++, day, author: npc.handle, verified: npc.verified, pic, caption, likes: Math.round(uniform(rng, 200, 4000) * (npc.verified ? 8 : 1)) });
  }
  if (ss.feed.length > MAX_FEED) ss.feed.splice(0, ss.feed.length - MAX_FEED);
}

/** Caption ideas, by kind of post. */
export function suggestCaption(kind: PostKind, subject: string | undefined, seed: number): string {
  const ideas: Record<PostKind, string[]> = {
    vibe: ['grateful for the grind 🙏', 'living my best life', 'they said I couldn’t. I did anyway', 'mindset is everything', 'no days off', 'soft launch of my new era'],
    flex: [`just picked up the ${subject ?? 'new toy'}. manifestation works`, `${subject ?? 'this'} was a reward for discipline`, `woke up and chose ${subject ?? 'luxury'}`],
    coin: [`$${subject} is the most undervalued coin I've seen all year 🚀`, `still early on $${subject}. you know what to do`, `$${subject} community is unreal. we're going to the moon 🌕`],
    biz: [`come see us at ${subject} 🛍️`, `proud of what we're building at ${subject}`, `${subject}: new menu, same love`],
    sponsored: [`obsessed with my new ${subject} #ad`, `${subject} changed my routine #partner`, `thank you ${subject} for sponsoring this post #ad`],
  };
  const list = ideas[kind];
  return list[Math.abs(Math.floor(seed)) % list.length];
}
