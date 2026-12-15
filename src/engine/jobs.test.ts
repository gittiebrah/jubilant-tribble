import { describe, expect, test } from 'vitest';
import {
  INTERVIEW_DAYS, PAY_PERIOD, applyForJob, canApply, ensureJobs, netWorth, newGame, quitJob, tick, type GameState,
} from './index';

/** Apply and keep ticking until the interview is decided, retrying after rejections. */
function getHired(s: GameState, jobId: string) {
  for (let tries = 0; tries < 20 && s.jobs.current?.jobId !== jobId; tries++) {
    const res = applyForJob(s, jobId, netWorth(s));
    if (!res.ok) {
      tick(s);
      continue;
    }
    for (let i = 0; i < INTERVIEW_DAYS; i++) tick(s);
  }
  if (s.jobs.current?.jobId !== jobId) throw new Error(`never hired as ${jobId}`);
}

describe('jobs', () => {
  test('a new game starts unemployed with entry jobs open and senior jobs locked', () => {
    const s = newGame(3);
    expect(s.jobs.current).toBeNull();
    expect(canApply(s, 'barista', netWorth(s)).ok).toBe(true);
    expect(canApply(s, 'swe', netWorth(s)).ok).toBe(false);
    expect(canApply(s, 'partner', netWorth(s)).ok).toBe(false);
  });

  test('working never changes the stock market', () => {
    const a = newGame(42);
    const b = newGame(42);
    applyForJob(b, 'teller', netWorth(b));
    for (let i = 0; i < 200; i++) {
      tick(a);
      tick(b);
    }
    expect(b.companies.IRBG.history).toEqual(a.companies.IRBG.history);
    expect(b.market.index).toEqual(a.market.index);
  });

  test('a job pays into cash every payday', () => {
    const s = newGame(7);
    getHired(s, 'barista');
    const cash = s.cash;
    for (let i = 0; i < PAY_PERIOD; i++) tick(s);
    const paid = s.jobs.log.filter((e) => e.kind === 'payday');
    expect(paid.length).toBe(1);
    expect(paid[0].amount).toBeCloseTo((31_000 / 252) * PAY_PERIOD, 0);
    expect(s.cash).toBeGreaterThan(cash);
  });

  test('a year of work earns roughly the salary, and experience opens better jobs', () => {
    let total = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const s = newGame(seed);
      getHired(s, 'warehouse');
      const start = s.jobs.earned;
      for (let i = 0; i < 252; i++) tick(s);
      total += s.jobs.earned - start;
      expect(s.jobs.experience).toBeGreaterThan(0);
      if (s.jobs.experience >= 100) expect(canApply(s, 'field-eng', netWorth(s)).ok || s.jobs.cooldowns['field-eng'] !== undefined).toBe(true);
    }
    const avg = total / 8;
    // Layoffs, raises and severance move it around, but it stays near $37k.
    expect(avg).toBeGreaterThan(20_000);
    expect(avg).toBeLessThan(50_000);
  });

  test('stock pay lands as employer shares in your holdings', () => {
    const s = newGame(11);
    s.jobs.experience = 400;
    getHired(s, 'chip');
    for (let i = 0; i < PAY_PERIOD + 1; i++) tick(s);
    expect(s.holdings.LUMC?.shares ?? 0).toBeGreaterThan(0);
  });

  test('quitting pays what was earned and leaves you unemployed', () => {
    const s = newGame(5);
    getHired(s, 'barista');
    for (let i = 0; i < 4; i++) tick(s);
    const before = s.cash;
    const accrued = s.jobs.current!.accrued;
    quitJob(s);
    expect(s.jobs.current).toBeNull();
    expect(s.cash).toBeCloseTo(before + accrued, 6);
  });

  test('layoffs happen, pay severance and lock out that employer for a while', () => {
    let layoffs = 0;
    for (let seed = 1; seed <= 30 && layoffs === 0; seed++) {
      const s = newGame(seed);
      getHired(s, 'warehouse');
      for (let i = 0; i < 504 && s.jobs.current; i++) tick(s);
      const e = s.jobs.log.find((x) => x.kind === 'laid-off');
      if (e) {
        layoffs++;
        expect(e.amount).toBeGreaterThan(0);
        expect(s.jobs.cooldowns.warehouse).toBeGreaterThan(e.day);
      }
    }
    expect(layoffs).toBeGreaterThan(0);
  });

  test('saves from before jobs get an empty career', () => {
    const s = newGame(2) as Partial<GameState> & GameState;
    delete (s as Partial<GameState>).jobs;
    ensureJobs(s);
    expect(s.jobs.experience).toBe(0);
    tick(s);
  });
});
