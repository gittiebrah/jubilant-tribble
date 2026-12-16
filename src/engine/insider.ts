/**
 * Insider tips and the SEC. Contacts pass the player tips about companies.
 * Street chatter is legal and usually wrong. Real inside information is
 * usually right, and trading on it is a crime. When a tip comes true the
 * news hits the stock that day, and any profit the player made by trading
 * ahead of it is flagged. Flagged trades (and rug pulls) raise "heat", and
 * heat can turn into an SEC investigation: settle, hire a lawyer, name your
 * source, or fight it and risk a big fine and a ban on buying stocks.
 *
 * Tips run on a random stream of their own, so the rest of the market is
 * unchanged by whether you listen.
 */
import { COMPANIES, COMPANY_BY_TICKER } from './companies';
import { findJob } from './jobs';
import { indexValue } from './market';
import { applyCompanyImpact, emptyShocks, type Impact } from './news';
import { chance, createRng, pick, pickWeighted, randInt, uniform, type Rng } from './rng';
import type { GameState, NewsItem, SectorId, Tone } from './types';

export const MAX_INSIDER_LOG = 60;
export const MAX_TIPS_KEPT = 40;
/** Daily fade of SEC heat. Half-life of about 70 trading days. */
export const HEAT_DECAY = 0.99;
/** Chance per day of an investigation at full heat. Scales with heat squared. */
export const CASE_P_AT_MAX = 0.04;
/** Trading days an SEC ban on buying stocks lasts (three months). */
export const BAN_DAYS = 63;

export type TipTier = 'chatter' | 'insider';

export interface ContactDef {
  id: string;
  name: string;
  /** Who they are. {company} and {employer} are filled in. */
  role: string;
  tier: TipTier;
  /** For paid calls: chance they pass on something real when they know of it. Hidden from the player. */
  accuracy: number;
  /** Price of asking for a tip. 0 means they only call when they feel like it. */
  cost: number;
  /** Trading days between paid tips. */
  cooldown: number;
  /** Free tips: chance per day of passing on real news they have access to. */
  leakRate: number;
  /** Free tips: chance per day of a made-up or misheard tip. */
  fakeRate: number;
  /** Net worth before they'll take your calls. */
  needNetWorth: number;
  /** Which companies they hear about. */
  about: 'any' | 'family' | 'employer';
  /** Restrict to these tip kinds. */
  kinds?: string[];
}

export const CONTACTS: ContactDef[] = [
  {
    id: 'gus', name: 'Gus from the gym', role: 'Spots you on bench and "knows a guy" at every company.',
    tier: 'chatter', accuracy: 0, cost: 0, cooldown: 0, leakRate: 0.02, fakeRate: 1 / 18, needNetWorth: 0, about: 'any',
  },
  {
    id: 'dan', name: '@deepvalue_dan', role: 'Slides into your DMs with stock picks. Claims a 90% hit rate.',
    tier: 'chatter', accuracy: 0, cost: 0, cooldown: 0, leakRate: 0.025, fakeRate: 1 / 28, needNetWorth: 0, about: 'any',
  },
  {
    id: 'sal', name: 'Sal Ferro', role: 'Writes a pricey newsletter from public filings and phone calls. Legal, mostly.',
    tier: 'chatter', accuracy: 0.5, cost: 750, cooldown: 8, leakRate: 0, fakeRate: 0, needNetWorth: 0, about: 'any',
  },
  {
    id: 'rick', name: 'Your brother-in-law Rick', role: 'Middle manager at {company}. Talks too much at family dinners.',
    tier: 'insider', accuracy: 0, cost: 0, cooldown: 0, leakRate: 0.2, fakeRate: 1 / 300, needNetWorth: 0, about: 'family',
  },
  {
    id: 'coworker', name: 'Priya, two desks over', role: 'Your coworker at {employer}. Hears everything first.',
    tier: 'insider', accuracy: 0, cost: 0, cooldown: 0, leakRate: 0.25, fakeRate: 1 / 300, needNetWorth: 0, about: 'employer',
  },
  {
    id: 'marla', name: 'Marla Quint', role: 'Deal banker. Knows about takeovers weeks before anyone else.',
    tier: 'insider', accuracy: 0.85, cost: 4_000, cooldown: 15, leakRate: 0, fakeRate: 0, needNetWorth: 200_000, about: 'any', kinds: ['takeover', 'contract'],
  },
  {
    id: 'theo', name: 'Theo Vance', role: 'Executive assistant who sits outside a lot of boardrooms.',
    tier: 'insider', accuracy: 0.88, cost: 9_000, cooldown: 20, leakRate: 0, fakeRate: 0, needNetWorth: 400_000, about: 'any',
  },
];

export const CONTACT_BY_ID: Record<string, ContactDef> = Object.fromEntries(CONTACTS.map((c) => [c.id, c]));

interface TipKind {
  kind: string;
  tone: Exclude<Tone, 'neutral'>;
  weight: number;
  sectors?: SectorId[];
  /** What the contact says. */
  whispers: string[];
  headlines: string[];
  body: string;
  impact: Impact;
}

export const TIP_KINDS: TipKind[] = [
  {
    kind: 'takeover', tone: 'good', weight: 2,
    whispers: ['Someone big is about to make an offer for {name}. At a fat premium.', 'Bankers are drawing up a buyout of {name}. Keep it quiet.'],
    headlines: ['Rival bids for {name} at a big premium', '{name} confirms takeover talks'],
    body: 'The offer is well above where the shares traded yesterday. The board says it will consider it.',
    impact: { jump: [0.12, 0.24], drift: { total: [-0.04, 0.03], days: [8, 15] }, vol: 1.8 },
  },
  {
    kind: 'contract', tone: 'good', weight: 2, sectors: ['industrials', 'tech', 'energy', 'health'],
    whispers: ['{name} is about to sign the biggest contract in its history.', 'The government deal for {name} is done. Announcement soon.'],
    headlines: ['{name} lands a record contract', '{name} wins huge multi-year deal'],
    body: 'The contract adds years of steady revenue at better-than-usual margins.',
    impact: { jump: [0.06, 0.11], eps: [0.03, 0.06] },
  },
  {
    kind: 'breakthrough', tone: 'good', weight: 1.5, sectors: ['health', 'tech'],
    whispers: ['The {name} test results are way better than anyone expects.', '{name} cracked the thing they have been working on for years.'],
    headlines: ['{name} unveils surprise breakthrough', 'Stunning results from {name} send shares flying'],
    body: 'Analysts are scrambling to raise their forecasts.',
    impact: { jump: [0.08, 0.15], drift: { total: [0.01, 0.04], days: [4, 10] }, eps: [0.02, 0.05], growth: 0.01 },
  },
  {
    kind: 'guidance-up', tone: 'good', weight: 2,
    whispers: ['{name} is going to raise its forecast. Sales are way ahead of plan.'],
    headlines: ['{name} raises its outlook mid-quarter', '{name} lifts full-year forecast'],
    body: 'Management says demand is running well ahead of plan.',
    impact: { jump: [0.04, 0.08], drift: { total: [0, 0.03], days: [3, 8] }, eps: [0.02, 0.04] },
  },
  {
    kind: 'probe', tone: 'bad', weight: 1.5,
    whispers: ['Regulators are about to open a probe into {name}. Something about the books.', 'Auditors found a hole in {name}\'s accounts. It\'s coming out soon.'],
    headlines: ['Regulators open probe into {name}', '{name} accounting questioned, auditor quits'],
    body: 'The company says it is cooperating fully. Investors are not waiting to find out.',
    impact: { jump: [-0.16, -0.07], drift: { total: [-0.05, 0], days: [3, 8] }, vol: 1.7, eps: [-0.03, 0] },
  },
  {
    kind: 'defect', tone: 'bad', weight: 1.5, sectors: ['consumer', 'industrials', 'health', 'tech'],
    whispers: ['{name} found a serious defect. A recall is coming.', 'There is a safety problem at {name} they haven\'t told anyone about.'],
    headlines: ['{name} announces major recall', '{name} discloses safety defect'],
    body: 'The fix will be expensive and lawsuits are likely.',
    impact: { jump: [-0.12, -0.05], vol: 1.5, eps: [-0.05, -0.02] },
  },
  {
    kind: 'guidance-down', tone: 'bad', weight: 2,
    whispers: ['{name} is about to slash its forecast. Sales fell off a cliff.'],
    headlines: ['{name} cuts its outlook', '{name} warns profit will fall short'],
    body: 'Management blamed weaker orders and higher costs.',
    impact: { jump: [-0.1, -0.04], eps: [-0.04, -0.02] },
  },
  {
    kind: 'ceo-exit', tone: 'bad', weight: 1,
    whispers: ['The {name} CEO is about to quit. The board forced it.'],
    headlines: ['{name} CEO quits abruptly', 'Shake-up at {name} as chief executive exits'],
    body: 'The board gave no reason and named an interim chief.',
    impact: { jump: [-0.09, -0.04], vol: 1.5 },
  },
];

const KIND_BY_ID: Record<string, TipKind> = Object.fromEntries(TIP_KINDS.map((k) => [k.kind, k]));

export type TipStatus = 'open' | 'hit' | 'miss';

export interface Tip {
  id: number;
  contactId: string;
  ticker: string;
  kind: string;
  tone: 'good' | 'bad';
  text: string;
  day: number;
  /** Latest day the contact says it will happen by. */
  byDay: number;
  /** The real news behind it, or undefined if it's made up. Hidden until it resolves. */
  secretId?: number;
  /** Trading on it is a crime. */
  illegal: boolean;
  /** Shares owned when the tip arrived. */
  shares0: number;
  status: TipStatus;
  reported?: boolean;
  /** Profit made (or loss avoided) by trading ahead of the news. */
  profit?: number;
}

/**
 * News that is going to break about a company. Secrets are scheduled on a
 * random stream of their own whatever the player does, so the market plays
 * out the same way whether or not anyone leaks them.
 */
export interface Secret {
  id: number;
  ticker: string;
  kind: string;
  dueDay: number;
  leaked: boolean;
}

export interface Incident {
  day: number;
  kind: 'tip' | 'rug';
  ticker: string;
  /** Dollars the SEC would ask back. */
  profit: number;
  contactId?: string;
}

export interface SecCase {
  openedDay: number;
  decideDay: number;
  incidents: Incident[];
  /** Dollars of profit at stake. */
  exposure: number;
  /** Chance the SEC wins at trial. */
  strength: number;
  lawyer: boolean;
}

export interface InsiderEvent {
  id: number;
  day: number;
  tone: 'good' | 'bad' | 'neutral';
  title: string;
  detail: string;
}

export interface InsiderState {
  rng: number;
  /** Stream for scheduling and breaking secrets. Never touched by player choices. */
  secretRng: number;
  nextId: number;
  secrets: Secret[];
  /** Company Rick works at. */
  family: string;
  tips: Tip[];
  /** Day each contact will take another paid call. */
  nextCall: Record<string, number>;
  /** Contacts who stopped talking to you. */
  burned: Record<string, true>;
  record: Record<string, { hits: number; misses: number }>;
  /** 0 to 100. How closely the SEC is looking at you. */
  heat: number;
  /** Flagged trades not yet dealt with. */
  incidents: Incident[];
  case: SecCase | null;
  /** No buying stocks before this day. */
  banUntil: number;
  /** Rug pulls already counted. */
  rugsSeen: number;
  rugProceedsSeen: number;
  tipProfit: number;
  finesPaid: number;
  convictions: number;
  cleared: number;
  awards: number;
  log: InsiderEvent[];
}

export function newInsider(seed: number, state?: GameState): InsiderState {
  const rng = createRng((seed ^ 0x5ec_7a1e) >>> 0);
  const family = pick(rng, COMPANIES).ticker;
  return {
    rng: rng.state,
    secretRng: createRng((seed ^ 0x0b5e_c2e7) >>> 0).state,
    nextId: 1,
    secrets: [],
    family,
    tips: [],
    nextCall: {},
    burned: {},
    record: {},
    heat: 0,
    incidents: [],
    case: null,
    banUntil: 0,
    rugsSeen: state?.crypto?.rugs ?? 0,
    rugProceedsSeen: state?.crypto?.rugProceeds ?? 0,
    tipProfit: 0,
    finesPaid: 0,
    convictions: 0,
    cleared: 0,
    awards: 0,
    log: [],
  };
}

/** Saves from before tips existed start with a clean record. */
export function ensureInsider(state: GameState): void {
  if (!state.insider) state.insider = newInsider(state.seed, state);
}

const fmt = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

function fill(template: string, ticker: string): string {
  const def = COMPANY_BY_TICKER[ticker];
  return template.replaceAll('{name}', def.name).replaceAll('{ticker}', def.ticker).replaceAll('..', '.');
}

function log(ins: InsiderState, day: number, e: Omit<InsiderEvent, 'id' | 'day'>, out: InsiderEvent[]) {
  const full: InsiderEvent = { id: ins.nextId++, day, ...e };
  ins.log.push(full);
  if (ins.log.length > MAX_INSIDER_LOG) ins.log.splice(0, ins.log.length - MAX_INSIDER_LOG);
  out.push(full);
}

/** Listed employer of the player's current job, if any. */
function employerTicker(state: GameState): string | undefined {
  const id = state.jobs?.current?.jobId;
  return id ? findJob(id)?.employer : undefined;
}

/** Fill in {company} and {employer} in a contact's description. */
export function contactRole(state: GameState, c: ContactDef): string {
  const fam = COMPANY_BY_TICKER[state.insider.family]?.name ?? 'a listed company';
  const emp = employerTicker(state);
  return c.role.replaceAll('{company}', fam).replaceAll('{employer}', emp ? COMPANY_BY_TICKER[emp].name : 'work');
}

/** Whether the contact is someone you can hear from right now. */
export function contactAvailable(state: GameState, c: ContactDef): boolean {
  if (state.insider.burned[c.id]) return false;
  if (c.about === 'employer') return employerTicker(state) !== undefined;
  return true;
}

export type CallCheck = { ok: true } | { ok: false; reason: string };

export function canCall(state: GameState, contactId: string, worth: number): CallCheck {
  const c = CONTACT_BY_ID[contactId];
  const ins = state.insider;
  if (!c || c.cost <= 0) return { ok: false, reason: 'They only call when they feel like it.' };
  if (ins.burned[c.id]) return { ok: false, reason: "They won't take your calls anymore." };
  if (worth < c.needNetWorth) return { ok: false, reason: `Only talks to people worth ${fmt(c.needNetWorth)} or more.` };
  const next = ins.nextCall[c.id] ?? 0;
  if (state.day < next) return { ok: false, reason: `Call back in ${next - state.day} ${next - state.day === 1 ? 'day' : 'days'}.` };
  if (state.cash < c.cost) return { ok: false, reason: `Costs ${fmt(c.cost)} and you don't have the cash.` };
  return { ok: true };
}

/** Chance per day that some company has news scheduled to break. */
export const SECRET_P = 0.2;

/** Companies whose secrets the contact could hear about. */
function reach(state: GameState, c: ContactDef): string[] | 'all' {
  if (c.about === 'family') return [state.insider.family];
  if (c.about === 'employer') {
    const t = employerTicker(state);
    return t ? [t] : [];
  }
  return 'all';
}

function kindFits(c: ContactDef, kind: string, ticker: string): boolean {
  if (c.kinds && !c.kinds.includes(kind)) return false;
  const k = KIND_BY_ID[kind];
  return !k.sectors || k.sectors.includes(COMPANY_BY_TICKER[ticker].sector);
}

function openTickers(ins: InsiderState): Set<string> {
  return new Set(ins.tips.filter((t) => t.status === 'open').map((t) => t.ticker));
}

/** Upcoming news this contact could pass on. */
function leakable(state: GameState, c: ContactDef): Secret[] {
  const r = reach(state, c);
  const taken = openTickers(state.insider);
  return state.insider.secrets.filter((x) => !x.leaked && x.dueDay > state.day + 1 && !taken.has(x.ticker)
    && (r === 'all' || r.includes(x.ticker)) && kindFits(c, x.kind, x.ticker));
}

function addTip(state: GameState, rng: Rng, c: ContactDef, ticker: string, kindId: string, byDay: number, secret?: Secret): Tip {
  const ins = state.insider;
  const kind = KIND_BY_ID[kindId];
  if (secret) secret.leaked = true;
  const tip: Tip = {
    id: ins.nextId++,
    contactId: c.id,
    ticker,
    kind: kindId,
    tone: kind.tone,
    text: fill(pick(rng, kind.whispers), ticker),
    day: state.day,
    byDay,
    secretId: secret?.id,
    illegal: c.tier === 'insider',
    shares0: state.holdings[ticker]?.shares ?? 0,
    status: 'open',
  };
  ins.tips.push(tip);
  if (ins.tips.length > MAX_TIPS_KEPT) {
    const i = ins.tips.findIndex((t) => t.status !== 'open');
    if (i >= 0) ins.tips.splice(i, 1);
  }
  return tip;
}

/** Pass on real news the contact knows about. */
function leakTip(state: GameState, rng: Rng, c: ContactDef): Tip | null {
  const options = leakable(state, c);
  if (options.length === 0) return null;
  const secret = pick(rng, options);
  return addTip(state, rng, c, secret.ticker, secret.kind, secret.dueDay + randInt(rng, 0, 3), secret);
}

/** A tip with nothing behind it. */
function fakeTip(state: GameState, rng: Rng, c: ContactDef): Tip | null {
  const r = reach(state, c);
  const taken = openTickers(state.insider);
  const pool = (r === 'all' ? COMPANIES.map((d) => d.ticker) : r).filter((t) => !taken.has(t));
  if (pool.length === 0) return null;
  const ticker = pick(rng, pool);
  const kind = pickWeighted(rng, TIP_KINDS, (k) => (kindFits(c, k.kind, ticker) ? k.weight : 0));
  if (!kind) return null;
  return addTip(state, rng, c, ticker, kind.kind, state.day + randInt(rng, 5, 10));
}

/** Pay a contact for a tip. It arrives right away. If they have nothing, you don't pay. */
export function callContact(state: GameState, contactId: string, worth: number): { ok: true; tip: Tip } | { ok: false; error: string } {
  ensureInsider(state);
  const check = canCall(state, contactId, worth);
  if (!check.ok) return { ok: false, error: check.reason };
  const c = CONTACT_BY_ID[contactId];
  const ins = state.insider;
  const rng = { state: ins.rng };
  const tip = chance(rng, c.accuracy) ? leakTip(state, rng, c) : fakeTip(state, rng, c);
  ins.rng = rng.state;
  if (!tip) {
    ins.nextCall[c.id] = state.day + 3;
    return { ok: false, error: `${c.name} has nothing for you this week. No charge. Try again in a few days.` };
  }
  state.cash -= c.cost;
  ins.nextCall[c.id] = state.day + c.cooldown;
  return { ok: true, tip };
}

/** Turn a tip in to the SEC. The contact stops talking to you. Pays an award if it was real and you kept your hands clean. */
export function reportTip(state: GameState, tipId: number): { ok: true } | { ok: false; error: string } {
  const ins = state.insider;
  const tip = ins.tips.find((t) => t.id === tipId);
  if (!tip || tip.status !== 'open') return { ok: false, error: 'That tip is no longer open.' };
  if (!tip.illegal) return { ok: false, error: "Street chatter isn't a crime. The SEC won't care." };
  tip.reported = true;
  ins.burned[tip.contactId] = true;
  ins.heat = Math.max(0, ins.heat - 15);
  return { ok: true };
}

/** Shares bought (good news) or sold (bad news) since the tip came in. */
export function tradedAhead(state: GameState, tip: Tip): number {
  const now = state.holdings[tip.ticker]?.shares ?? 0;
  return tip.tone === 'good' ? Math.max(0, now - tip.shares0) : Math.max(0, tip.shares0 - now);
}

/** Move a stock after today's close, as if the news broke late in the day. */
function hitStock(state: GameState, rng: Rng, ticker: string, impact: Impact): { before: number; after: number } {
  const c = state.companies[ticker];
  const before = c.price;
  const shocks = emptyShocks();
  applyCompanyImpact(state, rng, ticker, impact, shocks);
  c.price = Math.max(0.5, Math.round(c.price * Math.exp(shocks.companies[ticker] ?? 0) * 100) / 100);
  c.history[c.history.length - 1] = c.price;
  const idx = state.market.index;
  idx[idx.length - 1] = Math.round(indexValue(state) * 100) / 100;
  return { before, after: c.price };
}

/** A made-up tip runs out of time. */
function missTip(state: GameState, tip: Tip, out: InsiderEvent[]) {
  const ins = state.insider;
  const c = CONTACT_BY_ID[tip.contactId];
  tip.status = 'miss';
  (ins.record[tip.contactId] ??= { hits: 0, misses: 0 }).misses += 1;
  const ahead = tradedAhead(state, tip);
  log(ins, state.day, {
    tone: ahead > 0 ? 'bad' : 'neutral', title: `${c.name} was wrong about ${tip.ticker}`,
    detail: `Nothing happened at ${COMPANY_BY_TICKER[tip.ticker].name.replace(/\.$/, '')}.${ahead > 0 ? ' You traded on it for nothing.' : ''}`,
  }, out);
}

/** The news breaks. Moves the stock and writes the headline. */
function breakSecret(state: GameState, secret: Secret, news: NewsItem[]): { before: number; after: number } {
  const ins = state.insider;
  const rng = { state: ins.secretRng };
  const kind = KIND_BY_ID[secret.kind];
  const def = COMPANY_BY_TICKER[secret.ticker];
  const move = hitStock(state, rng, secret.ticker, kind.impact);
  news.push({
    id: state.nextId++, day: state.day, headline: fill(pick(rng, kind.headlines), secret.ticker), body: kind.body,
    scope: 'company', tickers: [secret.ticker], sectors: [def.sector], tone: kind.tone, kind: `tip-${kind.kind}`,
  });
  ins.secretRng = rng.state;
  return move;
}

/** A leaked tip came true. Work out what the player made and whether the SEC cares. */
function hitTip(state: GameState, rng: Rng, tip: Tip, before: number, after: number, out: InsiderEvent[]) {
  const ins = state.insider;
  const c = CONTACT_BY_ID[tip.contactId];
  const def = COMPANY_BY_TICKER[tip.ticker];
  tip.status = 'hit';
  (ins.record[tip.contactId] ??= { hits: 0, misses: 0 }).hits += 1;
  const ahead = tradedAhead(state, tip);
  const profit = ahead * Math.abs(after - before);
  tip.profit = profit;
  ins.tipProfit += profit;

  if (tip.reported) {
    if (ahead === 0) {
      const award = Math.round(uniform(rng, 8_000, 30_000) / 100) * 100;
      state.cash += award;
      ins.awards += 1;
      log(ins, state.day, { tone: 'good', title: `SEC award: ${fmt(award)}`, detail: `Your tip about ${def.name} checked out. The SEC thanks you.` }, out);
    } else {
      ins.incidents.push({ day: state.day, kind: 'tip', ticker: tip.ticker, profit, contactId: tip.contactId });
      ins.heat = Math.min(100, ins.heat + 45);
      log(ins, state.day, { tone: 'bad', title: 'You reported a tip and traded on it', detail: `The SEC noticed. ${fmt(profit)} in profit is now flagged.` }, out);
    }
    return;
  }

  if (ahead > 0 && profit > 0) {
    log(ins, state.day, {
      tone: 'good', title: `${c.name} was right about ${tip.ticker}`,
      detail: `You ${tip.tone === 'good' ? 'made' : 'dodged'} ${fmt(profit)} by trading ahead of the news.`,
    }, out);
    if (tip.illegal) {
      ins.incidents.push({ day: state.day, kind: 'tip', ticker: tip.ticker, profit, contactId: tip.contactId });
      ins.heat = Math.min(100, ins.heat + 12 + 30 * Math.min(1, profit / 20_000));
    }
  } else {
    log(ins, state.day, { tone: 'neutral', title: `${c.name} was right about ${tip.ticker}`, detail: `The news came out. You didn't trade on it.` }, out);
  }
}

function openCase(state: GameState, rng: Rng, out: InsiderEvent[]) {
  const ins = state.insider;
  const exposure = ins.incidents.reduce((s, i) => s + i.profit, 0);
  ins.case = {
    openedDay: state.day,
    decideDay: state.day + randInt(rng, 25, 40),
    incidents: ins.incidents,
    exposure,
    strength: Math.min(0.92, 0.3 + ins.heat / 200 + 0.08 * ins.incidents.length),
    lawyer: false,
  };
  ins.incidents = [];
  log(ins, state.day, {
    tone: 'bad', title: 'The SEC opened an investigation',
    detail: `They want records of your trades. ${fmt(exposure)} in profits is under review. Settle, lawyer up, or wait for the verdict.`,
  }, out);
}

/** What the SEC asks for at each way out. */
export function settlementCost(cs: SecCase): number {
  return cs.exposure + Math.max(5_000, cs.exposure);
}

export function cooperateCost(cs: SecCase): number {
  return cs.exposure + Math.max(2_500, cs.exposure * 0.25);
}

export function trialPenalty(cs: SecCase): number {
  return cs.exposure + Math.max(25_000, cs.exposure * 3);
}

export function lawyerCost(cs: SecCase): number {
  return Math.max(15_000, Math.round(cs.exposure * 0.15));
}

/** Contacts whose tips are in the case. Naming them gets you a lighter deal. */
export function caseSources(cs: SecCase): string[] {
  return [...new Set(cs.incidents.map((i) => i.contactId).filter((x): x is string => !!x))];
}

function closeCase(state: GameState, heat: number) {
  state.insider.case = null;
  state.insider.heat = heat;
}

export type CaseAction = 'settle' | 'cooperate' | 'lawyer';

export function caseAction(state: GameState, action: CaseAction): { ok: true; event: InsiderEvent } | { ok: false; error: string } {
  const ins = state.insider;
  const cs = ins.case;
  if (!cs) return { ok: false, error: 'There is no open investigation.' };
  const out: InsiderEvent[] = [];
  if (action === 'lawyer') {
    if (cs.lawyer) return { ok: false, error: 'You already have a lawyer.' };
    const cost = lawyerCost(cs);
    state.cash -= cost;
    cs.lawyer = true;
    cs.strength *= 0.55;
    log(ins, state.day, { tone: 'neutral', title: 'You hired a securities lawyer', detail: `${fmt(cost)} retainer. Your odds at trial just got a lot better.` }, out);
  } else if (action === 'settle') {
    const cost = settlementCost(cs);
    state.cash -= cost;
    ins.finesPaid += cost;
    closeCase(state, 20);
    log(ins, state.day, { tone: 'neutral', title: 'You settled with the SEC', detail: `Paid ${fmt(cost)}: your profits back plus a fine. No admission of guilt.` }, out);
  } else {
    const sources = caseSources(cs);
    if (sources.length === 0) return { ok: false, error: 'There is nobody to name.' };
    const cost = cooperateCost(cs);
    state.cash -= cost;
    ins.finesPaid += cost;
    for (const id of sources) ins.burned[id] = true;
    closeCase(state, 10);
    const names = sources.map((id) => CONTACT_BY_ID[id]?.name ?? id).join(' and ');
    log(ins, state.day, { tone: 'neutral', title: 'You named your source', detail: `Paid ${fmt(cost)} and gave up ${names}. They won't be calling again.` }, out);
  }
  return { ok: true, event: out[0] };
}

function verdict(state: GameState, rng: Rng, out: InsiderEvent[]) {
  const ins = state.insider;
  const cs = ins.case!;
  if (chance(rng, cs.strength)) {
    const cost = trialPenalty(cs);
    state.cash -= cost;
    ins.finesPaid += cost;
    ins.convictions += 1;
    ins.banUntil = state.day + BAN_DAYS;
    state.orders = state.orders.filter((o) => o.side !== 'buy');
    closeCase(state, 35);
    log(ins, state.day, {
      tone: 'bad', title: 'Found liable for insider trading',
      detail: `You owe ${fmt(cost)} and can't buy stocks for three months. Open buy orders were cancelled.`,
    }, out);
  } else {
    ins.cleared += 1;
    closeCase(state, ins.heat * 0.3);
    log(ins, state.day, { tone: 'good', title: 'Case closed: cleared', detail: "The SEC couldn't prove it. You walk away without paying a cent." }, out);
  }
}

function scheduleSecrets(state: GameState) {
  const ins = state.insider;
  const rng = { state: ins.secretRng };
  if (chance(rng, SECRET_P)) {
    const busy = new Set(ins.secrets.map((x) => x.ticker));
    const def = pick(rng, COMPANIES);
    const kind = pickWeighted(rng, TIP_KINDS, (k) => (!k.sectors || k.sectors.includes(def.sector) ? k.weight : 0))!;
    const dueDay = state.day + randInt(rng, 3, 10);
    if (!busy.has(def.ticker)) ins.secrets.push({ id: ins.nextId++, ticker: def.ticker, kind: kind.kind, dueDay, leaked: false });
  }
  ins.secretRng = rng.state;
}

export interface InsiderStepResult {
  events: InsiderEvent[];
  tips: Tip[];
}

/** One day of whispers and watchdogs. Runs after the market closes. */
export function stepInsider(state: GameState, news: NewsItem[]): InsiderStepResult {
  ensureInsider(state);
  const ins = state.insider;
  const rng = { state: ins.rng };
  const out: InsiderEvent[] = [];
  const fresh: Tip[] = [];

  // News that was always going to break today.
  for (const secret of ins.secrets.filter((x) => x.dueDay === state.day)) {
    const { before, after } = breakSecret(state, secret, news);
    for (const tip of ins.tips) {
      if (tip.status === 'open' && tip.secretId === secret.id) hitTip(state, rng, tip, before, after, out);
    }
  }
  ins.secrets = ins.secrets.filter((x) => x.dueDay > state.day);
  for (const tip of ins.tips) {
    if (tip.status === 'open' && tip.secretId === undefined && state.day >= tip.byDay) missTip(state, tip, out);
  }
  // Schedule what breaks in the coming days. Uses its own stream so the market never depends on the player.
  scheduleSecrets(state);

  // Rug pulls are fraud too.
  const rugs = state.crypto?.rugs ?? 0;
  if (rugs > ins.rugsSeen) {
    const proceeds = (state.crypto.rugProceeds ?? 0) - ins.rugProceedsSeen;
    ins.incidents.push({ day: state.day, kind: 'rug', ticker: 'coin', profit: Math.max(0, proceeds) });
    ins.heat = Math.min(100, ins.heat + 25 * (rugs - ins.rugsSeen));
    log(ins, state.day, { tone: 'bad', title: 'The SEC noticed your rug pull', detail: 'Pulling the money out of your own coin is fraud. Heat is rising.' }, out);
  }
  ins.rugsSeen = rugs;
  ins.rugProceedsSeen = state.crypto?.rugProceeds ?? 0;

  // Contacts who call on their own.
  for (const c of CONTACTS) {
    if (c.cost > 0 || !contactAvailable(state, c)) continue;
    const tip = chance(rng, c.leakRate) ? leakTip(state, rng, c) : chance(rng, c.fakeRate) ? fakeTip(state, rng, c) : null;
    if (tip) fresh.push(tip);
  }

  if (ins.case) {
    if (state.day >= ins.case.decideDay) verdict(state, rng, out);
  } else if (ins.incidents.length > 0 && chance(rng, CASE_P_AT_MAX * (ins.heat / 100) ** 2)) {
    openCase(state, rng, out);
  }

  ins.heat *= HEAT_DECAY;
  ins.rng = rng.state;
  return { events: out, tips: fresh };
}

export function heatLabel(heat: number): { label: string; tone: 'good' | 'bad' | 'neutral' } {
  if (heat < 8) return { label: 'Clean', tone: 'good' };
  if (heat < 30) return { label: 'On their radar', tone: 'neutral' };
  if (heat < 60) return { label: 'Under watch', tone: 'bad' };
  return { label: 'Red hot', tone: 'bad' };
}

export function contactRecord(state: GameState, id: string): string {
  const r = state.insider.record[id];
  if (!r || r.hits + r.misses === 0) return 'No track record yet';
  return `Right ${r.hits} of ${r.hits + r.misses}`;
}

export function isBanned(state: GameState): boolean {
  return (state.insider?.banUntil ?? 0) > state.day;
}
