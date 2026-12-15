import { describe, expect, test } from 'vitest';
import {
  BAN_DAYS, CONTACTS, callContact, caseAction, marketOrder, newGame, reportTip, settlementCost, stepInsider, tick, trialPenalty,
  type GameState, type Tip,
} from './index';

/** Plant news that breaks tomorrow and a tip about it from the given contact. */
function plant(s: GameState, contactId: string, ticker = 'LUMC', kind = 'takeover'): Tip {
  const ins = s.insider;
  const secret = { id: ins.nextId++, ticker, kind, dueDay: s.day + 1, leaked: true };
  ins.secrets.push(secret);
  const tip: Tip = {
    id: ins.nextId++, contactId, ticker, kind, tone: kind === 'takeover' ? 'good' : 'bad', text: 'psst', day: s.day,
    byDay: s.day + 3, secretId: secret.id, illegal: CONTACTS.find((c) => c.id === contactId)!.tier === 'insider',
    shares0: s.holdings[ticker]?.shares ?? 0, status: 'open',
  };
  ins.tips.push(tip);
  return tip;
}

describe('insider tips', () => {
  test('the market plays out the same whatever the player does with tips', () => {
    const a = newGame(11);
    const b = newGame(11);
    for (let i = 0; i < 300; i++) {
      tick(a);
      // b chases every tip it can and calls paid contacts whenever allowed.
      for (const c of CONTACTS) if (c.cost > 0) callContact(b, c.id, 1e9);
      for (const t of b.insider.tips) if (t.status === 'open' && t.tone === 'good' && b.cash > 5000) marketOrder(b, t.ticker, 'buy', 10);
      tick(b);
    }
    expect(b.companies.LUMC.history).toEqual(a.companies.LUMC.history);
    expect(b.market.index).toEqual(a.market.index);
  });

  test('news breaks on schedule even when nobody leaks it', () => {
    const s = newGame(3);
    let tipNews = 0;
    for (let i = 0; i < 252; i++) tipNews += tick(s).news.filter((n) => n.kind.startsWith('tip-')).length;
    expect(tipNews).toBeGreaterThan(20);
    expect(tipNews).toBeLessThan(80);
  });

  test('trading ahead of a real inside tip is flagged and raises heat', () => {
    const s = newGame(5);
    tick(s);
    const tip = plant(s, 'rick');
    marketOrder(s, 'LUMC', 'buy', 500);
    const before = s.companies.LUMC.price;
    tick(s);
    expect(tip.status).toBe('hit');
    expect(s.companies.LUMC.price).toBeGreaterThan(before);
    expect(tip.profit).toBeGreaterThan(0);
    expect(s.insider.incidents).toHaveLength(1);
    expect(s.insider.heat).toBeGreaterThan(10);
  });

  test('trading on street chatter is legal', () => {
    const s = newGame(5);
    tick(s);
    const tip = plant(s, 'gus');
    marketOrder(s, 'LUMC', 'buy', 500);
    tick(s);
    expect(tip.status).toBe('hit');
    expect(s.insider.incidents).toHaveLength(0);
  });

  test('made-up tips run out and count against the contact', () => {
    const s = newGame(5);
    tick(s);
    const tip = plant(s, 'dan');
    tip.secretId = undefined;
    s.insider.secrets = [];
    for (let i = 0; i < 4; i++) tick(s);
    expect(tip.status).toBe('miss');
    expect(s.insider.record.dan.misses).toBe(1);
  });

  test('reporting a real tip without trading pays an award and burns the contact', () => {
    const s = newGame(5);
    tick(s);
    const tip = plant(s, 'rick');
    expect(reportTip(s, tip.id).ok).toBe(true);
    const cash = s.cash;
    tick(s);
    expect(s.insider.burned.rick).toBe(true);
    expect(s.insider.awards).toBe(1);
    expect(s.cash).toBeGreaterThan(cash);
  });
});

describe('the SEC', () => {
  function withCase(seed = 9): GameState {
    const s = newGame(seed);
    tick(s);
    s.insider.heat = 100;
    s.insider.incidents.push({ day: s.day, kind: 'tip', ticker: 'LUMC', profit: 20_000, contactId: 'theo' });
    // At full heat a case opens within a few weeks.
    for (let i = 0; i < 400 && !s.insider.case; i++) {
      s.insider.heat = 100;
      stepInsider(s, []);
    }
    expect(s.insider.case).not.toBeNull();
    return s;
  }

  test('settling pays back profits plus a fine and closes the case', () => {
    const s = withCase();
    const cost = settlementCost(s.insider.case!);
    expect(cost).toBe(40_000);
    const cash = s.cash;
    expect(caseAction(s, 'settle').ok).toBe(true);
    expect(s.cash).toBeCloseTo(cash - cost);
    expect(s.insider.case).toBeNull();
    expect(s.insider.incidents).toHaveLength(0);
  });

  test('naming your source burns them', () => {
    const s = withCase();
    expect(caseAction(s, 'cooperate').ok).toBe(true);
    expect(s.insider.burned.theo).toBe(true);
  });

  test('losing at trial costs a big fine and bans buying stocks', () => {
    const s = withCase();
    const cs = s.insider.case!;
    cs.strength = 1;
    const fine = trialPenalty(cs);
    const cash = s.cash;
    s.day = cs.decideDay;
    stepInsider(s, []);
    expect(s.insider.convictions).toBe(1);
    expect(s.cash).toBeCloseTo(cash - fine);
    expect(s.insider.banUntil).toBe(s.day + BAN_DAYS);
    const res = marketOrder(s, 'LUMC', 'buy', 1);
    expect(res.ok).toBe(false);
  });

  test('a lawyer weakens the case', () => {
    const s = withCase();
    const before = s.insider.case!.strength;
    caseAction(s, 'lawyer');
    expect(s.insider.case!.strength).toBeLessThan(before * 0.6);
    expect(caseAction(s, 'lawyer').ok).toBe(false);
  });
});
