import { describe, expect, it } from 'vitest';
import { applyForJob, buyCoin, buyLux, callContact, makePost, dayLabel, formatDate, launchCoin, marketOrder, netWorth, newGame, setDayNumbersOnly, startBusiness, tick } from './engine';
import { STORY, TUTORIAL_STEPS, snap, uiCounts } from './tutorial';

describe('Kitoshi tutorial', () => {
  it('can be finished by doing each step once, in order', () => {
    const s = newGame(7);
    s.tutorial = true;
    const actions: Record<string, () => void> = {
      buy: () => { marketOrder(s, 'GSTO', 'buy', 50); },
      wait: () => { tick(s); tick(s); },
      sell: () => { marketOrder(s, 'GSTO', 'sell', 10); },
      apply: () => { applyForJob(s, 'barista', netWorth(s)); },
      hired: () => { for (let i = 0; i < 5 && !s.jobs.current; i++) tick(s); },
      'coin-buy': () => { const c = s.crypto.coins.find((x) => x.status === 'live' && !x.mine)!; buyCoin(s, c.ticker, 200); },
      'coin-launch': () => { launchCoin(s, { name: 'Practice', ticker: 'PRAC', devBuy: 100 }); },
      business: () => { startBusiness(s, { name: 'Kit Cafe', ticker: 'KCAF', color: '#e8590c', type: 'coffee', quality: 'standard', products: ['drip'] }); },
      lux: () => { buyLux(s, 'hatchback'); },
      worth: () => { uiCounts.worthOpens++; },
      larp: () => { makePost(s, { kind: 'vibe', caption: 'just getting started', ref: 'desk' }); },
      tip: () => { callContact(s, 'sal', netWorth(s)); },
      run: () => { for (let i = 0; i < 5; i++) tick(s); },
    };
    for (const step of TUTORIAL_STEPS) {
      const at = snap(s);
      if (!step.done) continue;
      expect(step.done(s, at), `${step.id} passes before doing anything`).toBe(false);
      actions[step.id]();
      expect(step.done(s, at), `${step.id} passes after doing it`).toBe(true);
    }
  });

  it('every interview succeeds in the tutorial', () => {
    const s = newGame(3);
    s.tutorial = true;
    applyForJob(s, 'teller', netWorth(s));
    for (let i = 0; i < 4; i++) tick(s);
    expect(s.jobs.current?.jobId).toBe('teller');
  });

  it('ends with Kitoshi down to $100', () => {
    expect(STORY[STORY.length - 1].left(250_000)).toBe(100);
  });

  it('shows only day numbers while on', () => {
    setDayNumbersOnly(true);
    expect(formatDate(0)).toBe('Day 1');
    expect(formatDate(-3)).toBe('Earlier');
    setDayNumbersOnly(false);
    expect(formatDate(0)).toMatch(/2027/);
    expect(dayLabel(9)).toBe('Day 10');
  });
});
