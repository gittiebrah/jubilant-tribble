import { describe, expect, test } from 'vitest';
import {
  RIGS, buyRig, ensureMining, miningValue, netWorth, newGame, paybackDays, repairRig, rigResale, sellRig, tick, toggleRig, type GameState,
} from './index';

describe('KitKoin mining', () => {
  test('a new rig pays for itself in a few months, not days or years', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const s = newGame(seed);
      for (const def of RIGS) {
        const days = paybackDays(s, def);
        expect(days).toBeGreaterThan(40);
        expect(days).toBeLessThan(400);
      }
      // Bigger rigs are a little more efficient.
      expect(paybackDays(s, RIGS[RIGS.length - 1])).toBeLessThan(paybackDays(s, RIGS[0]));
    }
  });

  test('rigs mine KIT into your wallet and pay power out of cash', () => {
    const s = newGame(7);
    expect(buyRig(s, 'asic').ok).toBe(true);
    const cash = s.cash;
    for (let i = 0; i < 30; i++) tick(s);
    expect(s.mining.totalKits).toBeGreaterThan(0);
    expect(s.kitkoin.kits).toBeCloseTo(s.mining.totalKits, 9);
    expect(s.mining.powerPaid).toBeGreaterThan(0);
    expect(s.cash).toBeLessThan(cash);
  });

  test('output is random from day to day', () => {
    const s = newGame(11);
    buyRig(s, 'rack');
    for (let i = 0; i < 60; i++) tick(s);
    const luck = s.mining.days.filter((d) => d.kits > 0).map((d) => d.luck);
    expect(Math.max(...luck) / Math.min(...luck)).toBeGreaterThan(1.5);
  });

  test('never changes the stock market or the KitKoin price', () => {
    const a = newGame(42);
    const b = newGame(42);
    buyRig(b, 'rack');
    buyRig(b, 'tower');
    for (let i = 0; i < 150; i++) {
      tick(a);
      tick(b);
    }
    expect(b.companies.LUMC.history).toEqual(a.companies.LUMC.history);
    expect(b.kitkoin.history).toEqual(a.kitkoin.history);
  });

  test('rigs count toward net worth at resale value and can be sold', () => {
    const s = newGame(3);
    const before = netWorth(s);
    buyRig(s, 'twin-gpu');
    expect(miningValue(s)).toBeCloseTo(5_000 * 0.6, 5);
    expect(netWorth(s)).toBeCloseTo(before - 5_000 + 3_000, 5);
    const id = s.mining.rigs[0].id;
    expect(sellRig(s, id).ok).toBe(true);
    expect(s.mining.rigs.length).toBe(0);
    expect(netWorth(s)).toBeCloseTo(before - 2_000, 5);
  });

  test('switched-off and broken rigs mine nothing; repairs bring them back', () => {
    const s = newGame(5);
    buyRig(s, 'basement');
    const r = s.mining.rigs[0];
    toggleRig(s, r.id);
    for (let i = 0; i < 20; i++) tick(s);
    expect(r.mined).toBe(0);
    r.status = 'broken';
    r.repairCost = 150;
    expect(toggleRig(s, r.id).ok).toBe(false);
    tick(s);
    expect(r.mined).toBe(0);
    expect(repairRig(s, r.id).ok).toBe(true);
    expect(r.status).toBe('running');
    tick(s);
    expect(r.mined).toBeGreaterThan(0);
  });

  test('rigs eventually break down and wear out', () => {
    const s = newGame(9);
    for (let i = 0; i < 6; i++) buyRig(s, 'basement');
    let broke = 0;
    for (let i = 0; i < 250; i++) {
      tick(s);
      for (const r of s.mining.rigs) if (r.status === 'broken') { broke++; repairRig(s, r.id); }
    }
    expect(broke).toBeGreaterThan(0);
    expect(s.mining.rigs.every((r) => r.condition < 1)).toBe(true);
    expect(rigResale(s.mining, s.mining.rigs[0])).toBeLessThan(600);
  });

  test('no cash for power shuts the rigs off', () => {
    const s = newGame(2);
    buyRig(s, 'rack');
    s.cash = 0;
    tick(s);
    expect(s.mining.rigs[0].status).toBe('off');
    expect(s.mining.log.at(-1)?.title).toBe('Power cut off');
  });

  test('old saves without mining get it added', () => {
    const s = newGame(4);
    delete (s as Partial<GameState>).mining;
    ensureMining(s);
    expect(s.mining.difficulty).toBeGreaterThan(0);
    tick(s);
  });
});
