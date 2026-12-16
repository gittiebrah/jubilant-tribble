import { describe, expect, it } from 'vitest';
import { BIZ_TYPES, SCENES, makePost, netWorth, newGame, startBusiness, tick, worthBreakdown, buyKit, buyLux, buyRig, marketOrder } from './index';

describe('net worth breakdown', () => {
  it('adds up to net worth', () => {
    const s = newGame(11);
    marketOrder(s, 'GSTO', 'buy', 100);
    buyKit(s, 5_000);
    buyRig(s, 'tower');
    buyLux(s, 'hatchback');
    startBusiness(s, { name: 'Cafe', ticker: 'CAFE', color: '#000', type: 'coffee', quality: 'standard', products: ['drip', 'latte'] });
    for (let i = 0; i < 10; i++) tick(s);
    const sum = worthBreakdown(s).reduce((a, p) => a + p.value, 0);
    expect(sum).toBeCloseTo(netWorth(s), 6);
  });
});

describe('balance', () => {
  it('a budget business can survive its first year', () => {
    let open = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const s = newGame(seed);
      const t = BIZ_TYPES.find((x) => x.id === 'coffee')!;
      startBusiness(s, { name: 'Cheap', ticker: 'CHP', color: '#000', type: t.id, quality: 'budget', products: t.products.map((p) => p.id) });
      for (let d = 0; d < 252; d++) tick(s);
      if (s.business.list[0].status === 'open') open++;
    }
    expect(open).toBeGreaterThanOrEqual(6);
  });

  it('posting every day grows an account, but it does not snowball into millions in two years', () => {
    const s = newGame(3);
    for (let d = 0; d < 504; d++) {
      for (let i = 0; i < 3; i++) makePost(s, { kind: 'vibe', caption: 'hi', ref: SCENES[(d + i) % SCENES.length].id, monetized: true });
      tick(s);
    }
    expect(s.social.followers).toBeGreaterThan(50_000);
    expect(s.social.followers).toBeLessThan(1_000_000);
    expect(s.social.earned).toBeLessThan(400_000);
  });
});
