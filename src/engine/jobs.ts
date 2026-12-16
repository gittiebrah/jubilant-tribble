/**
 * Jobs: a steady paycheck on the side. The player holds one job at a time.
 * Pay builds up every trading day and lands in cash on payday. Reviews bring
 * raises, promotions and bonuses, and layoffs get likelier when the
 * employer's stock is falling. Some jobs pay part of their salary in the
 * employer's shares. Jobs run on a random stream of their own, so working
 * never changes the stock market.
 */
import { COMPANIES } from './companies';
import { lifestylePerks } from './lifestyle';
import { chance, createRng, normal, randInt, uniform, type Rng } from './rng';
import type { GameState } from './types';

/** Trading days between paychecks (every two weeks). */
export const PAY_PERIOD = 10;
/** Trading days between performance reviews (once a quarter). */
export const REVIEW_PERIOD = 63;
/** Trading days an application takes to hear back. */
export const INTERVIEW_DAYS = 3;
/** Trading days before you can apply again after a rejection. */
export const REJECT_COOLDOWN = 10;
/** Trading days a company won't rehire someone it laid off. */
export const LAYOFF_COOLDOWN = 126;
/** Severance after a layoff, in trading days of pay (four weeks). */
export const SEVERANCE_DAYS = 20;
export const MAX_LEVEL = 4;
export const TRADING_DAYS_PER_YEAR = 252;
export const MAX_JOB_LOG = 60;

export interface JobDef {
  id: string;
  title: string;
  /** Listed company you work for, or undefined for a private firm. */
  employer?: string;
  /** Shown when there is no listed employer. */
  employerName?: string;
  blurb: string;
  /** Starting take-home pay per year. */
  salary: number;
  /** Share of each paycheck paid in the employer's stock instead of cash. */
  stockPct: number;
  /** Target quarterly bonus as a share of a quarter's salary. */
  bonusPct: number;
  /** Chance of being laid off in a normal year. */
  layoffRisk: number;
  /** Days worked at any job before they'll hire you. */
  needExperience: number;
  /** Net worth needed before they'll hire you. */
  needNetWorth: number;
}

export const JOBS: JobDef[] = [
  {
    id: 'barista', title: 'Barista', employer: 'GSTO', salary: 31_000, stockPct: 0, bonusPct: 0, layoffRisk: 0.05, needExperience: 0, needNetWorth: 0,
    blurb: 'Pull shots at a Gusto Coffee café. Early starts, steady hours.',
  },
  {
    id: 'warehouse', title: 'Warehouse associate', employer: 'ATLF', salary: 37_000, stockPct: 0, bonusPct: 0, layoffRisk: 0.08, needExperience: 0, needNetWorth: 0,
    blurb: 'Pick, pack and load trucks at an Atlas Freight hub. Hours get cut when shipping slows.',
  },
  {
    id: 'teller', title: 'Bank teller', employer: 'IRBG', salary: 35_000, stockPct: 0, bonusPct: 0.02, layoffRisk: 0.06, needExperience: 0, needNetWorth: 0,
    blurb: 'Count cash and open accounts at an Ironbridge branch. A small bonus if the bank has a good quarter.',
  },
  {
    id: 'claims', title: 'Claims adjuster', employer: 'NLKI', salary: 56_000, stockPct: 0, bonusPct: 0.03, layoffRisk: 0.05, needExperience: 40, needNetWorth: 0,
    blurb: 'Decide what Northlake Insurance pays out after storms and fender benders.',
  },
  {
    id: 'lab-tech', title: 'Lab technician', employer: 'HLCN', salary: 61_000, stockPct: 0.05, bonusPct: 0, layoffRisk: 0.09, needExperience: 40, needNetWorth: 0,
    blurb: 'Run assays for Halcyon drug trials. Part of your pay comes in Halcyon stock. A failed trial can mean cuts.',
  },
  {
    id: 'field-eng', title: 'Field engineer', employer: 'CNDR', salary: 86_000, stockPct: 0.05, bonusPct: 0.08, layoffRisk: 0.12, needExperience: 100, needNetWorth: 0,
    blurb: 'Keep Cinder Ridge wells pumping. Great pay when oil is up, layoffs when it crashes.',
  },
  {
    id: 'analyst', title: 'Equity analyst', employer: 'IRBG', salary: 98_000, stockPct: 0, bonusPct: 0.2, layoffRisk: 0.1, needExperience: 100, needNetWorth: 150_000,
    blurb: 'Write research on the Outcry 14 for Ironbridge clients. They want someone who can show a trading record.',
  },
  {
    id: 'swe', title: 'Software engineer', employer: 'PRLX', salary: 124_000, stockPct: 0.15, bonusPct: 0.05, layoffRisk: 0.08, needExperience: 160, needNetWorth: 0,
    blurb: 'Build payroll software at Parallax. A good chunk of pay comes in Parallax shares.',
  },
  {
    id: 'flight-test', title: 'Flight test engineer', employer: 'KSTL', salary: 132_000, stockPct: 0.05, bonusPct: 0.06, layoffRisk: 0.06, needExperience: 220, needNetWorth: 0,
    blurb: 'Fly with new Kestrel airframes and sign off on what you see. Stable, well paid.',
  },
  {
    id: 'chip', title: 'Chip architect', employer: 'LUMC', salary: 168_000, stockPct: 0.2, bonusPct: 0.08, layoffRisk: 0.07, needExperience: 300, needNetWorth: 0,
    blurb: 'Design the next generation of Lumen chips. Heavy on stock, so your pay rides the share price.',
  },
  {
    id: 'pm', title: 'Portfolio manager', employer: 'NLKI', salary: 205_000, stockPct: 0.05, bonusPct: 0.3, layoffRisk: 0.1, needExperience: 380, needNetWorth: 300_000,
    blurb: "Invest Northlake's insurance float. Bonus swings with the market.",
  },
  {
    id: 'partner', title: 'Hedge fund partner', employerName: 'Pitside Capital', salary: 380_000, stockPct: 0, bonusPct: 0.6, layoffRisk: 0.12, needExperience: 500, needNetWorth: 1_000_000,
    blurb: 'A private fund. Huge bonuses in a good market, and the partners show you the door in a bad one.',
  },
];

export function findJob(id: string): JobDef | undefined {
  return JOBS.find((j) => j.id === id);
}

export function employerName(job: JobDef): string {
  if (!job.employer) return job.employerName ?? 'Private firm';
  return COMPANIES.find((c) => c.ticker === job.employer)?.name ?? job.employer;
}

export type Rating = 'exceeds' | 'meets' | 'below';

export interface Employment {
  jobId: string;
  startDay: number;
  /** Current take-home pay per year, after raises. */
  salary: number;
  level: number;
  /** Pay earned since the last payday, not yet paid. */
  accrued: number;
  nextPayday: number;
  nextReview: number;
  lastRating?: Rating;
}

export interface Application {
  jobId: string;
  appliedDay: number;
  decideDay: number;
}

export type JobEventKind = 'hired' | 'rejected' | 'payday' | 'review' | 'bonus' | 'laid-off' | 'quit';

export interface JobEvent {
  id: number;
  day: number;
  kind: JobEventKind;
  tone: 'good' | 'bad' | 'neutral';
  title: string;
  detail: string;
  amount?: number;
}

export interface JobsState {
  rng: number;
  nextId: number;
  current: Employment | null;
  application: Application | null;
  /** Total trading days worked at any job. */
  experience: number;
  /** Cash and stock paid out over the whole career, including bonuses and severance. */
  earned: number;
  promotions: number;
  /** Job id to the first day you may apply again. */
  cooldowns: Record<string, number>;
  log: JobEvent[];
}

export function newJobs(seed: number): JobsState {
  return {
    rng: createRng((seed ^ 0x10b5_ca11) >>> 0).state,
    nextId: 1,
    current: null,
    application: null,
    experience: 0,
    earned: 0,
    promotions: 0,
    cooldowns: {},
    log: [],
  };
}

/** Saves from before jobs existed start unemployed. */
export function ensureJobs(state: GameState): void {
  if (!state.jobs) state.jobs = newJobs(state.seed);
}

function event(js: JobsState, day: number, e: Omit<JobEvent, 'id' | 'day'>, out: JobEvent[]) {
  const full: JobEvent = { id: js.nextId++, day, ...e };
  js.log.push(full);
  if (js.log.length > MAX_JOB_LOG) js.log.splice(0, js.log.length - MAX_JOB_LOG);
  out.push(full);
}

const fmt = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** Return of the employer's stock (or the whole market for a private firm) over the last `days`. */
export function employerReturn(state: GameState, job: JobDef, days = REVIEW_PERIOD): number {
  const series = job.employer ? state.companies[job.employer].history : state.market.index;
  const now = series[series.length - 1];
  const then = series[Math.max(0, series.length - 1 - days)];
  return then > 0 ? now / then - 1 : 0;
}

/** Yearly chance of being laid off right now, given how the employer is doing. */
export function layoffRiskNow(state: GameState, emp: Employment): number {
  const job = findJob(emp.jobId);
  if (!job) return 0;
  const drop = Math.max(0, -employerReturn(state, job));
  let mult = 1 + drop * 8;
  if (state.market.regime === 'bear') mult *= 1.5;
  if (emp.lastRating === 'below') mult *= 2;
  return Math.min(0.9, job.layoffRisk * mult);
}

export function securityLabel(yearlyRisk: number): { label: string; tone: 'good' | 'bad' | 'neutral' } {
  if (yearlyRisk < 0.08) return { label: 'Solid', tone: 'good' };
  if (yearlyRisk < 0.18) return { label: 'Okay', tone: 'neutral' };
  if (yearlyRisk < 0.35) return { label: 'Shaky', tone: 'bad' };
  return { label: 'At risk', tone: 'bad' };
}

export type Eligibility = { ok: true; odds: number } | { ok: false; reason: string };

/** Chance an interview turns into an offer, once you meet the requirements. */
export function hireOdds(state: GameState, job: JobDef): number {
  // The tutorial needs the job step to work the first time.
  if (state.tutorial) return 1;
  const js = state.jobs;
  const extra = js.experience - job.needExperience;
  let p = 0.7 + Math.min(0.2, (extra / REVIEW_PERIOD) * 0.05);
  if (js.current) p += 0.05;
  // A good car, a good watch and the right address help in the room.
  p += lifestylePerks(state).hireOdds;
  return Math.min(0.97, p);
}

export function canApply(state: GameState, jobId: string, worth: number): Eligibility {
  const js = state.jobs;
  const job = findJob(jobId);
  if (!job) return { ok: false, reason: 'No such job.' };
  if (js.current?.jobId === jobId) return { ok: false, reason: 'This is your job.' };
  if (js.application) return { ok: false, reason: 'You are already waiting to hear back from an interview.' };
  const until = js.cooldowns[jobId];
  if (until !== undefined && state.day < until) return { ok: false, reason: `They won't see you again until ${until - state.day} more trading days pass.` };
  if (js.experience < job.needExperience) return { ok: false, reason: `Needs ${job.needExperience} days of work experience. You have ${js.experience}.` };
  if (worth < job.needNetWorth) return { ok: false, reason: `Needs a net worth of ${fmt(job.needNetWorth)} to show you can invest.` };
  return { ok: true, odds: hireOdds(state, job) };
}

/** Send an application. You hear back after a few trading days. */
export function applyForJob(state: GameState, jobId: string, worth: number): { ok: true } | { ok: false; error: string } {
  ensureJobs(state);
  const e = canApply(state, jobId, worth);
  if (!e.ok) return { ok: false, error: e.reason };
  state.jobs.application = { jobId, appliedDay: state.day, decideDay: state.day + INTERVIEW_DAYS };
  return { ok: true };
}

export function withdrawApplication(state: GameState): void {
  state.jobs.application = null;
}

/** Pay out what has built up since the last payday. Part may come as employer stock. */
function payOut(state: GameState, emp: Employment, amount: number): { cash: number; shares: number } {
  const job = findJob(emp.jobId);
  let cash = amount;
  let shares = 0;
  if (job?.employer && job.stockPct > 0) {
    const price = state.companies[job.employer].price;
    shares = Math.floor((amount * job.stockPct) / price);
    if (shares > 0) {
      const value = shares * price;
      cash -= value;
      const h = state.holdings[job.employer] ?? { shares: 0, cost: 0 };
      h.shares += shares;
      h.cost += value;
      state.holdings[job.employer] = h;
    }
  }
  state.cash += cash;
  state.jobs.earned += amount;
  return { cash, shares };
}

function leave(state: GameState, out: JobEvent[], kind: 'quit' | 'laid-off' | 'switch') {
  const js = state.jobs;
  const emp = js.current;
  if (!emp) return;
  const job = findJob(emp.jobId)!;
  const final = emp.accrued;
  if (final > 0) payOut(state, emp, final);
  js.current = null;
  if (kind === 'quit') {
    event(js, state.day, { kind: 'quit', tone: 'neutral', title: `You quit as ${job.title.toLowerCase()}`, detail: `Your last ${fmt(final)} of pay went to your account.`, amount: final }, out);
  } else if (kind === 'laid-off') {
    const severance = (emp.salary / TRADING_DAYS_PER_YEAR) * SEVERANCE_DAYS;
    state.cash += severance;
    js.earned += severance;
    for (const j of JOBS) if (j.employer && j.employer === job.employer) js.cooldowns[j.id] = state.day + LAYOFF_COOLDOWN;
    if (!job.employer) js.cooldowns[job.id] = state.day + LAYOFF_COOLDOWN;
    event(js, state.day, {
      kind: 'laid-off', tone: 'bad', title: `Laid off from ${employerName(job)}`,
      detail: `They cut your role. You got ${fmt(final)} in final pay and ${fmt(severance)} in severance.`, amount: final + severance,
    }, out);
  }
}

/** Walk away from your job. Pay built up so far is paid out now. */
export function quitJob(state: GameState): JobEvent | undefined {
  const out: JobEvent[] = [];
  leave(state, out, 'quit');
  return out[0];
}

function startJob(state: GameState, job: JobDef) {
  state.jobs.current = {
    jobId: job.id,
    startDay: state.day,
    salary: job.salary,
    level: 1,
    accrued: 0,
    nextPayday: state.day + PAY_PERIOD,
    nextReview: state.day + REVIEW_PERIOD,
  };
}

function review(state: GameState, rng: Rng, emp: Employment, out: JobEvent[]) {
  const js = state.jobs;
  const job = findJob(emp.jobId)!;
  const ret = employerReturn(state, job);
  const perf = normal(rng) * 0.7 + Math.max(-1, Math.min(1, ret * 3)) + lifestylePerks(state).review;
  const rating: Rating = perf > 0.75 ? 'exceeds' : perf > -0.9 ? 'meets' : 'below';
  emp.lastRating = rating;
  emp.nextReview = state.day + REVIEW_PERIOD;

  let raise = 0;
  let promoted = false;
  if (rating === 'exceeds') {
    raise = uniform(rng, 0.03, 0.05);
    if (emp.level < MAX_LEVEL) {
      emp.level += 1;
      js.promotions += 1;
      promoted = true;
      raise += 0.1;
    }
  } else if (rating === 'meets') {
    raise = uniform(rng, 0.01, 0.03);
  }
  emp.salary = Math.round(emp.salary * (1 + raise));

  const title = promoted ? `Promoted to ${levelTitle(job, emp.level)}` : rating === 'below' ? 'Review: below expectations' : rating === 'meets' ? 'Review: meets expectations' : 'Review: exceeds expectations';
  const detail = raise > 0
    ? `A ${(raise * 100).toFixed(1)}% raise. You now make ${fmt(emp.salary)} a year.`
    : 'No raise this quarter, and your manager is watching. Layoff risk is higher until next review.';
  event(js, state.day, { kind: 'review', tone: rating === 'below' ? 'bad' : 'good', title, detail }, out);

  if (job.bonusPct > 0) {
    const mult = (rating === 'exceeds' ? 1.5 : rating === 'meets' ? 1 : 0.25) * Math.max(0.2, Math.min(2, 1 + ret * 2));
    const bonus = Math.round((emp.salary / 4) * job.bonusPct * mult);
    if (bonus > 0) {
      state.cash += bonus;
      js.earned += bonus;
      const why = job.employer ? `${job.employer} ${ret >= 0 ? 'rose' : 'fell'} ${Math.abs(ret * 100).toFixed(0)}% this quarter` : `the market ${ret >= 0 ? 'rose' : 'fell'} ${Math.abs(ret * 100).toFixed(0)}% this quarter`;
      event(js, state.day, { kind: 'bonus', tone: 'good', title: `Quarterly bonus: ${fmt(bonus)}`, detail: `Paid in cash. It's bigger or smaller depending on how ${why}.`, amount: bonus }, out);
    }
  }
}

export function levelTitle(job: JobDef, level: number): string {
  const prefix = ['', '', 'Senior ', 'Lead ', 'Principal '][level] ?? '';
  return `${prefix}${prefix ? job.title.toLowerCase() : job.title}`;
}

export interface JobsStepResult {
  events: JobEvent[];
}

/** One trading day of work: earn, get paid, get reviewed, maybe get laid off, hear back on applications. */
export function stepJobs(state: GameState): JobsStepResult {
  ensureJobs(state);
  const js = state.jobs;
  const rng = { state: js.rng };
  const out: JobEvent[] = [];
  const day = state.day;

  const emp = js.current;
  if (emp) {
    js.experience += 1;
    emp.accrued += emp.salary / TRADING_DAYS_PER_YEAR;
    if (day >= emp.nextPayday) {
      const amount = emp.accrued;
      const { shares } = payOut(state, emp, amount);
      emp.accrued = 0;
      emp.nextPayday = day + PAY_PERIOD;
      const job = findJob(emp.jobId)!;
      event(js, day, {
        kind: 'payday', tone: 'good', title: `Payday: ${fmt(amount)}`,
        detail: shares > 0 ? `Includes ${shares} ${job.employer} shares, added to your holdings.` : 'Two weeks of pay, straight to your cash.',
        amount,
      }, out);
    }
    if (day >= emp.nextReview) review(state, rng, emp, out);

    const risk = layoffRiskNow(state, emp);
    if (day - emp.startDay > 10 && chance(rng, risk / TRADING_DAYS_PER_YEAR)) leave(state, out, 'laid-off');
  }

  const app = js.application;
  if (app && day >= app.decideDay) {
    js.application = null;
    const job = findJob(app.jobId);
    if (job) {
      if (chance(rng, hireOdds(state, job))) {
        const wasAt = js.current ? findJob(js.current.jobId) : undefined;
        if (js.current) leave(state, out, 'switch');
        startJob(state, job);
        event(js, day, {
          kind: 'hired', tone: 'good', title: `Hired: ${job.title} at ${employerName(job)}`,
          detail: `${wasAt ? `You left ${wasAt.title.toLowerCase()} behind. ` : ''}${fmt(job.salary)} a year, paid every two weeks.`,
        }, out);
      } else {
        js.cooldowns[job.id] = day + REJECT_COOLDOWN + randInt(rng, 0, 5);
        event(js, day, { kind: 'rejected', tone: 'bad', title: `${employerName(job)} passed on you`, detail: `They went with another candidate for ${job.title.toLowerCase()}. You can try again in a couple of weeks.` }, out);
      }
    }
  }

  js.rng = rng.state;
  return { events: out };
}

/** Yearly pay right now, or 0 when unemployed. */
export function currentSalary(state: GameState): number {
  return state.jobs?.current?.salary ?? 0;
}
