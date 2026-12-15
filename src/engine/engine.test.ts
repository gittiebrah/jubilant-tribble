import { describe, expect, test } from 'vitest';
import {
  COMPANIES, GOALS, cancelOrder, marketOrder, netWorth, newGame, placeLimitOrder, tick, dayToDate, PREHISTORY, STARTING_CASH,
} from './index';

function run(seed: number, days: number) {
  const s = newGame(seed);
  for (let i = 0; i < days; i++) tick(s);
  return s;
}

describe('market simulation', () => {
  test('the same seed gives the same market', () => {
    const a = run(42, 100);
    const b = run(42, 100);
    expect(a.companies.LUMC.history).toEqual(b.companies.LUMC.history);
    expect(a.news.map((n) => n.headline)).toEqual(b.news.map((n) => n.headline));
  });

  test('a saved game resumes exactly where it left off', () => {
    const a = run(7, 50);
    const b = JSON.parse(JSON.stringify(a));
    for (let i = 0; i < 50; i++) { tick(a); tick(b); }
    expect(b).toEqual(a);
  });

  test('starts with a year of history and the player at day 0', () => {
    const s = newGame(1);
    expect(s.day).toBe(0);
    expect(s.companies.LUMC.history).toHaveLength(PREHISTORY + 1);
    expect(s.cash).toBe(STARTING_CASH);
    expect(s.news.length).toBeGreaterThan(5);
  });

  test('prices stay finite, positive and believable over 5 years', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = run(seed, 252 * 5);
      for (const def of COMPANIES) {
        const c = s.companies[def.ticker];
        expect(Number.isFinite(c.price)).toBe(true);
        expect(c.price).toBeGreaterThan(0);
        const moves = c.history.slice(1).map((p, i) => Math.abs(Math.log(p / c.history[i])));
        // No single day should move more than about 60%.
        expect(Math.max(...moves)).toBeLessThan(0.6);
      }
    }
  });

  test('the market index has realistic yearly volatility', () => {
    const vols: number[] = [];
    for (let seed = 1; seed <= 10; seed++) {
      const idx = run(seed, 252 * 2).market.index;
      const r = idx.slice(1).map((v, i) => Math.log(v / idx[i]));
      const mean = r.reduce((a, b) => a + b, 0) / r.length;
      vols.push(Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / r.length) * Math.sqrt(252));
    }
    const avg = vols.reduce((a, b) => a + b, 0) / vols.length;
    expect(avg).toBeGreaterThan(0.1);
    expect(avg).toBeLessThan(0.32);
  });

  test('news arrives regularly, including earnings', () => {
    const s = newGame(3);
    const kinds: string[] = [];
    for (let i = 0; i < 252; i++) kinds.push(...tick(s).news.map((n) => n.kind));
    expect(kinds.length).toBeGreaterThan(60);
    // Every company reports four times a year.
    expect(kinds.filter((k) => k === 'earnings').length).toBeGreaterThanOrEqual(COMPANIES.length * 3);
  });

  test('earnings beats lift the stock on average and misses sink it', () => {
    const beat: number[] = [];
    const miss: number[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const s = newGame(seed);
      for (let i = 0; i < 252; i++) {
        const { news } = tick(s);
        for (const n of news) {
          if (n.kind !== 'earnings' || n.tone === 'neutral') continue;
          const c = s.companies[n.tickers[0]];
          (n.tone === 'good' ? beat : miss).push(c.price / c.prevClose - 1);
        }
      }
    }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(avg(beat)).toBeGreaterThan(0.01);
    expect(avg(miss)).toBeLessThan(-0.01);
  });

  test('weekends are skipped on the calendar', () => {
    for (let d = -10; d < 30; d++) {
      const wd = dayToDate(d).getUTCDay();
      expect(wd).not.toBe(0);
      expect(wd).not.toBe(6);
    }
  });
});

describe('trading', () => {
  test('buying and selling keeps the books balanced', () => {
    const s = newGame(5);
    const before = netWorth(s);
    const buy = marketOrder(s, 'LUMC', 'buy', 100);
    expect(buy.ok).toBe(true);
    expect(s.holdings.LUMC.shares).toBe(100);
    // Paying the spread costs a little, never more than 0.1%.
    expect(before - netWorth(s)).toBeGreaterThan(0);
    expect(before - netWorth(s)).toBeLessThan(before * 0.001);
    const sell = marketOrder(s, 'LUMC', 'sell', 100);
    expect(sell.ok).toBe(true);
    expect(s.holdings.LUMC).toBeUndefined();
    expect(s.trades).toHaveLength(2);
  });

  test('rejects orders the player cannot afford or cover', () => {
    const s = newGame(5);
    expect(marketOrder(s, 'LUMC', 'buy', 1_000_000).ok).toBe(false);
    expect(marketOrder(s, 'LUMC', 'sell', 1).ok).toBe(false);
    expect(marketOrder(s, 'LUMC', 'buy', 1.5).ok).toBe(false);
    expect(marketOrder(s, 'LUMC', 'buy', 0).ok).toBe(false);
  });

  test('cash set aside for a limit buy cannot be spent twice', () => {
    const s = newGame(5);
    const price = s.companies.MPLF.price;
    const shares = Math.floor(90_000 / price);
    expect(placeLimitOrder(s, 'MPLF', 'buy', shares, price).ok).toBe(true);
    expect(marketOrder(s, 'LUMC', 'buy', Math.floor(20_000 / s.companies.LUMC.price)).ok).toBe(false);
  });

  test('limit orders fill only when the price is reached', () => {
    const s = newGame(9);
    const start = s.companies.HLCN.price;
    placeLimitOrder(s, 'HLCN', 'buy', 10, start * 0.97);
    let filledAt: number | undefined;
    for (let i = 0; i < 252 && filledAt === undefined; i++) {
      const res = tick(s);
      if (res.fills.length) filledAt = res.fills[0].price;
    }
    expect(filledAt).toBeDefined();
    expect(filledAt!).toBeLessThanOrEqual(start * 0.97 + 0.01);
    expect(s.holdings.HLCN.shares).toBe(10);
    expect(s.goals['limit-fill']).toBeDefined();
  });

  test('cancelled orders go away', () => {
    const s = newGame(9);
    const res = placeLimitOrder(s, 'HLCN', 'buy', 10, 1);
    expect(res.ok && res.order).toBeTruthy();
    if (res.ok && res.order) cancelOrder(s, res.order.id);
    expect(s.orders).toHaveLength(0);
  });

  test('shareholders collect dividends', () => {
    const s = newGame(11);
    marketOrder(s, 'MPLF', 'buy', 500);
    let paid = 0;
    for (let i = 0; i < 70; i++) paid += tick(s).dividends;
    expect(paid).toBeGreaterThan(0);
    expect(s.dividendsReceived).toBeCloseTo(paid);
    expect(s.goals.dividend).toBeDefined();
  });

  test('goals have unique ids', () => {
    expect(new Set(GOALS.map((g) => g.id)).size).toBe(GOALS.length);
  });
});
