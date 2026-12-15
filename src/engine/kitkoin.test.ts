import { describe, expect, test } from 'vitest';
import {
  COMPANIES, KIT_FEE, KIT_HALVING_EVERY, KIT_MAX_SUPPLY, buyKit, ensureKitKoin, kitDominance, kitMcap, kitValue, marketCap, netWorth, newGame,
  sellKit, tick, type GameState,
} from './index';

function stockMarketCap(s: GameState) {
  return COMPANIES.reduce((sum, d) => sum + marketCap(s, d.ticker), 0);
}

describe('KitKoin', () => {
  test('opens worth more than every listed company put together', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const s = newGame(seed);
      expect(kitMcap(s.kitkoin)).toBeGreaterThan(stockMarketCap(s));
      expect(s.kitkoin.history.length).toBeGreaterThan(200);
    }
  });

  test('stays bigger than the whole stock market for years', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const s = newGame(seed);
      for (let i = 0; i < 504; i++) {
        tick(s);
        expect(kitMcap(s.kitkoin)).toBeGreaterThan(stockMarketCap(s));
      }
    }
  });

  test('dominates the crypto market', () => {
    const s = newGame(3);
    for (let i = 0; i < 100; i++) tick(s);
    expect(kitDominance(s)).toBeGreaterThan(0.99);
  });

  test('never changes the stock market', () => {
    const a = newGame(42);
    const b = newGame(42);
    buyKit(b, 50_000);
    for (let i = 0; i < 120; i++) {
      tick(a);
      tick(b);
    }
    expect(b.companies.LUMC.history).toEqual(a.companies.LUMC.history);
    expect(b.kitkoin.history).toEqual(a.kitkoin.history);
  });

  test('price stays finite and positive, supply never passes 21 million, halvings happen', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const s = newGame(seed);
      const before = s.kitkoin.halvings;
      for (let i = 0; i < KIT_HALVING_EVERY * 3; i++) {
        tick(s);
        expect(Number.isFinite(s.kitkoin.price)).toBe(true);
        expect(s.kitkoin.price).toBeGreaterThan(0);
        expect(s.kitkoin.supply).toBeLessThanOrEqual(KIT_MAX_SUPPLY);
      }
      expect(s.kitkoin.halvings).toBeGreaterThanOrEqual(before + 2);
    }
  });

  test('buying and selling right away costs only the fees', () => {
    const s = newGame(7);
    const start = s.cash;
    const r = buyKit(s, 10_000);
    expect(r.ok).toBe(true);
    expect(s.cash).toBeCloseTo(start - 10_000);
    expect(kitValue(s)).toBeCloseTo(10_000 * (1 - KIT_FEE) ** 2, 2);
    expect(netWorth(s)).toBeCloseTo(start - 10_000 + kitValue(s), 2);
    sellKit(s, s.kitkoin.kits);
    expect(s.kitkoin.kits).toBe(0);
    expect(s.cash).toBeCloseTo(start - 10_000 * (1 - (1 - KIT_FEE) ** 2), 2);
    expect(s.kitkoin.trades.at(-1)?.realized).toBeLessThan(0);
  });

  test('refuses buys with no cash and sells with nothing held', () => {
    const s = newGame(8);
    expect(buyKit(s, s.cash + 1).ok).toBe(false);
    expect(sellKit(s, 1).ok).toBe(false);
  });

  test('old saves without KitKoin get it added', () => {
    const s = newGame(9);
    delete (s as Partial<GameState>).kitkoin;
    ensureKitKoin(s);
    expect(s.kitkoin.price).toBeGreaterThan(0);
    tick(s);
    expect(s.kitkoin.history.length).toBeGreaterThan(1);
  });
});
