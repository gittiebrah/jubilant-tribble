import { describe, expect, test } from 'vitest';
import {
  BIZ_SHARES, BIZ_TYPES, MIN_FOUNDER_STAKE, closeBusiness, findBiz, investInBiz, maxSellable, netWorth, newGame, openLocation, playerStake, recentProfit,
  sellBizShares, setAdBudget, setProduct, setQuality, sharePrice, startBusiness, tick, type GameState,
} from './index';

const coffee = (s: GameState, ticker = 'BEAN') =>
  startBusiness(s, { name: 'Bean There', ticker, color: '#e8590c', type: 'coffee', quality: 'standard', products: BIZ_TYPES[0].products.map((p) => p.id) });

function days(s: GameState, n: number) {
  for (let i = 0; i < n; i++) tick(s);
}

describe('businesses', () => {
  test('opening a business costs cash but not net worth', () => {
    const s = newGame(3);
    const before = netWorth(s);
    const r = coffee(s);
    expect(r.ok).toBe(true);
    expect(s.cash).toBe(100_000 - BIZ_TYPES[0].startCost);
    expect(netWorth(s)).toBeCloseTo(before, 0);
    expect(playerStake(findBiz(s, 'BEAN')!)).toBe(1);
  });

  test('bad input is refused', () => {
    const s = newGame(3);
    const base = { name: 'X Co', ticker: 'XCO', color: '#000', type: 'coffee', quality: 'standard' as const, products: ['drip'] };
    expect(startBusiness(s, { ...base, ticker: 'X1' }).ok).toBe(false);
    expect(startBusiness(s, { ...base, products: [] }).ok).toBe(false);
    expect(startBusiness(s, { ...base, ticker: 'LUMC' }).ok).toBe(false);
    s.cash = 100;
    expect(startBusiness(s, base).ok).toBe(false);
  });

  test('businesses never change the stock market or meme coins', () => {
    const a = newGame(42);
    const b = newGame(42);
    coffee(b);
    days(a, 60);
    days(b, 60);
    expect(b.companies.LUMC.history).toEqual(a.companies.LUMC.history);
    expect(b.crypto.coins.map((c) => c.history)).toEqual(a.crypto.coins.map((c) => c.history));
  });

  test('a sensibly run coffee shop makes money over a year, a neglected one goes under', () => {
    let good = 0;
    let bust = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = newGame(seed);
      coffee(s);
      days(s, 252);
      const b = findBiz(s, 'BEAN')!;
      if (b.status === 'open' && b.takenOut + playerStake(b) * BIZ_SHARES * sharePrice(b) > b.putIn) good++;

      const t = newGame(seed);
      coffee(t, 'DUD');
      setAdBudget(t, 'DUD', 0);
      setQuality(t, 'DUD', 'budget');
      for (const p of BIZ_TYPES[0].products) setProduct(t, 'DUD', p.id, { priceMult: 2 });
      days(t, 252);
      if (findBiz(t, 'DUD')!.status === 'bankrupt') bust++;
    }
    expect(good).toBeGreaterThanOrEqual(5);
    expect(bust).toBe(6);
  });

  test('selling shares pays the founder, lists the company and splits payouts', () => {
    const s = newGame(5);
    coffee(s);
    const b = findBiz(s, 'BEAN')!;
    // Investors only buy in once it's making money, so wait for a good stretch.
    days(s, 30);
    while (recentProfit(b, 10) <= 0 && s.day < 400) tick(s);
    expect(b.status).toBe('open');
    const cash = s.cash;
    const r = sellBizShares(s, 'BEAN', BIZ_SHARES * 0.4);
    expect(r.ok).toBe(true);
    expect(s.cash).toBeGreaterThan(cash);
    expect(b.listed).toBe(true);
    expect(playerStake(b)).toBeCloseTo(0.6, 5);
    // The founder can't sell below the floor.
    expect(sellBizShares(s, 'BEAN', maxSellable(b) + 1).ok).toBe(false);
    expect(sellBizShares(s, 'BEAN', maxSellable(b)).ok).toBe(true);
    expect(playerStake(b)).toBeCloseTo(MIN_FOUNDER_STAKE, 3);

    const paidBefore = b.paidOut;
    const youBefore = s.business.paidToYou;
    days(s, 40);
    if (b.paidOut > paidBefore) {
      expect((s.business.paidToYou - youBefore) / (b.paidOut - paidBefore)).toBeCloseTo(MIN_FOUNDER_STAKE, 2);
    }
  });

  test('putting money in buys new shares without hurting investors', () => {
    const s = newGame(6);
    coffee(s);
    const b = findBiz(s, 'BEAN')!;
    days(s, 3);
    expect(sellBizShares(s, 'BEAN', BIZ_SHARES * 0.5).ok).toBe(true);
    const price = sharePrice(b);
    const r = investInBiz(s, 'BEAN', 10_000);
    expect(r.ok).toBe(true);
    expect(playerStake(b)).toBeGreaterThan(0.5);
    expect(sharePrice(b)).toBeCloseTo(price, 1);
  });

  test('opening a location adds capacity and keeps the books balanced', () => {
    const s = newGame(7);
    coffee(s);
    const nw = netWorth(s);
    const r = openLocation(s, 'BEAN');
    expect(r.ok).toBe(true);
    expect(findBiz(s, 'BEAN')!.locations).toBe(2);
    expect(netWorth(s)).toBeCloseTo(nw, -1);
  });

  test('closing a business pays out what is left', () => {
    const s = newGame(8);
    coffee(s);
    const cash = s.cash;
    const r = closeBusiness(s, 'BEAN');
    expect(r.ok).toBe(true);
    expect(s.cash).toBeGreaterThan(cash);
    expect(findBiz(s, 'BEAN')!.status).toBe('closed');
  });

  test('old saves without businesses keep working', () => {
    const s = newGame(9);
    delete (s as Partial<GameState>).business;
    expect(() => tick(s)).not.toThrow();
    expect(s.business.list).toEqual([]);
  });
});
