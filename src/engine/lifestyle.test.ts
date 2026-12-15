import { describe, expect, test } from 'vitest';
import {
  LUX_ITEMS, PARTY_COOLDOWN, PERK_CAPS, buyLux, dailyUpkeep, economyFactor, ensureLifestyle, findLux, hireOdds, findJob, kolCost, launchCoin,
  lifestylePerks, lifestyleValue, netWorth, newGame, sellLux, statusPoints, statusTier, throwParty, tick, type GameState,
} from './index';

function rich(seed = 7, cash = 200_000_000): GameState {
  const s = newGame(seed);
  s.cash = cash;
  return s;
}

describe('lifestyle', () => {
  test('a new game owns nothing and has no perks', () => {
    const s = newGame(1);
    expect(s.lifestyle.owned).toEqual([]);
    expect(statusPoints(s)).toBe(0);
    expect(statusTier(0).name).toBe('Nobody');
    expect(lifestylePerks(s)).toEqual({ coinHype: 0, kolDiscount: 0, hireOdds: 0, review: 0, bizDemand: 0 });
  });

  test('old saves without lifestyle get an empty one', () => {
    const s = newGame(2);
    delete (s as Partial<GameState>).lifestyle;
    expect(lifestyleValue(s)).toBe(0);
    ensureLifestyle(s);
    expect(s.lifestyle.owned).toEqual([]);
    tick(s);
  });

  test('buying moves cash into the item and net worth drops by the selling fee', () => {
    const s = newGame(3);
    const before = netWorth(s);
    const res = buyLux(s, 'watch');
    expect(res.ok).toBe(true);
    const watch = findLux('watch')!;
    expect(s.cash).toBeCloseTo(100_000 - watch.price);
    expect(netWorth(s)).toBeCloseTo(before - watch.price * watch.sellFee);
    expect(buyLux(s, 'watch').ok).toBe(false);
    expect(buyLux(s, 'superyacht').ok).toBe(false);
  });

  test('upkeep comes out of cash every day', () => {
    const s = rich();
    buyLux(s, 'superyacht');
    const upkeep = dailyUpkeep(s);
    expect(upkeep).toBeCloseTo(2_800_000 / 252);
    s.lifestyle.rng = 1; // a stream with no random event on the next day
    const cash = s.cash;
    const res = tick(s);
    const otherIncome = res.dividends + res.bizPaid + res.coinFees;
    expect(res.upkeep).toBeGreaterThanOrEqual(upkeep - 1e-6);
    expect(s.cash).toBeCloseTo(cash - res.upkeep + otherIncome, 0);
  });

  test('perks add up and are capped', () => {
    const s = rich();
    for (const d of LUX_ITEMS) expect(buyLux(s, d.id).ok).toBe(true);
    const p = lifestylePerks(s);
    for (const k of Object.keys(PERK_CAPS) as (keyof typeof PERK_CAPS)[]) expect(p[k]).toBeLessThanOrEqual(PERK_CAPS[k] + 1e-9);
    expect(p.coinHype).toBeGreaterThan(0.3);
    expect(statusTier(statusPoints(s)).name).toBe('Icon');
  });

  test('perks reach coins, jobs and business', () => {
    const s = rich();
    const job = findJob('barista')!;
    const odds = hireOdds(s, job);
    const econ = economyFactor(s);
    launchCoin(s, { name: 'Flex Coin', ticker: 'FLEX', devBuy: 0 });
    const coin = s.crypto.coins.find((c) => c.ticker === 'FLEX')!;
    const fullKol = kolCost(coin);
    buyLux(s, 'superyacht');
    buyLux(s, 'jet');
    expect(hireOdds(s, job)).toBeGreaterThan(odds);
    expect(economyFactor(s)).toBeGreaterThan(econ);
    expect(kolCost(coin, lifestylePerks(s).kolDiscount)).toBeLessThan(fullKol);
  });

  test('a party needs a venue, gives buzz, and has a cooldown', () => {
    const s = rich();
    expect(throwParty(s).ok).toBe(false);
    buyLux(s, 'mansion');
    const before = lifestylePerks(s).coinHype;
    expect(throwParty(s).ok).toBe(true);
    expect(s.lifestyle.buzz).toBeGreaterThan(0.5);
    expect(lifestylePerks(s).coinHype).toBeGreaterThan(before);
    expect(throwParty(s).ok).toBe(false);
    for (let i = 0; i < PARTY_COOLDOWN; i++) tick(s);
    expect(throwParty(s).ok).toBe(true);
  });

  test('selling returns value after the fee', () => {
    const s = rich();
    buyLux(s, 'condo');
    const cash = s.cash;
    const res = sellLux(s, 'condo');
    expect(res.ok).toBe(true);
    expect(s.cash).toBeCloseTo(cash + 480_000 * 0.94);
    expect(s.lifestyle.owned).toEqual([]);
  });

  test("the bank repossesses things when you can't pay upkeep", () => {
    const s = rich(9, 28_000_000);
    buyLux(s, 'superyacht');
    s.cash = 0;
    tick(s);
    expect(s.lifestyle.owned).toEqual([]);
    expect(s.lifestyle.log.some((e) => e.kind === 'repo')).toBe(true);
    expect(s.cash).toBeGreaterThan(0);
  });

  test('lifestyle never changes the stock market', () => {
    const a = rich(42);
    const b = rich(42);
    buyLux(b, 'supercar');
    buyLux(b, 'penthouse');
    throwParty(b);
    for (let i = 0; i < 40; i++) {
      tick(a);
      tick(b);
    }
    expect(b.companies).toEqual(a.companies);
    expect(b.market.index).toEqual(a.market.index);
  });
});
