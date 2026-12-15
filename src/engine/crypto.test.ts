import { describe, expect, test } from 'vitest';
import {
  LAUNCH_FEE, SUPPLY, buyCoin, coinPrice, coinsValue, findCoin, launchCoin, netWorth, newGame, quoteSell, rugPull, sellCoin, shillCoin, tick,
  type GameState,
} from './index';

function liveBroCoin(s: GameState) {
  const c = s.crypto.coins.find((x) => !x.mine && x.status === 'live');
  if (!c) throw new Error('no live coin');
  return c;
}

describe('meme coins', () => {
  test('a new game opens with bro coins already trading', () => {
    const s = newGame(1);
    expect(s.crypto.coins.filter((c) => c.status === 'live').length).toBeGreaterThanOrEqual(3);
    expect(s.crypto.posts.length).toBeGreaterThan(0);
  });

  test('crypto never changes the stock market', () => {
    const a = newGame(42);
    const b = newGame(42);
    launchCoin(b, { name: 'Side Quest', ticker: 'SIDE', devBuy: 1000 });
    for (let i = 0; i < 60; i++) {
      shillCoin(b, 'SIDE', 'post');
      tick(a);
      tick(b);
    }
    expect(b.companies.LUMC.history).toEqual(a.companies.LUMC.history);
  });

  test('coin prices stay finite and never go negative over two years', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const s = newGame(seed);
      for (let i = 0; i < 504; i++) {
        tick(s);
        for (const c of s.crypto.coins) {
          expect(Number.isFinite(coinPrice(c))).toBe(true);
          expect(coinPrice(c)).toBeGreaterThanOrEqual(0);
          expect(c.t).toBeGreaterThan(0);
          expect(c.t).toBeLessThanOrEqual(SUPPLY);
        }
      }
    }
  });

  test('buying and selling straight back costs about the fees, no free money', () => {
    const s = newGame(3);
    const c = liveBroCoin(s);
    const cash = s.cash;
    const bought = buyCoin(s, c.ticker, 2000);
    expect(bought.ok).toBe(true);
    // Net worth counts what the coins would sell for, not the quoted price.
    expect(coinsValue(s)).toBeLessThan(2000);
    const sold = sellCoin(s, c.ticker, s.crypto.bags[c.ticker].tokens);
    expect(sold.ok).toBe(true);
    expect(s.crypto.bags[c.ticker]).toBeUndefined();
    const lost = cash - s.cash;
    expect(lost).toBeGreaterThan(30);
    expect(lost).toBeLessThan(45);
  });

  test('big buys move small coins a lot', () => {
    const s = newGame(3);
    const c = liveBroCoin(s);
    const before = coinPrice(c);
    buyCoin(s, c.ticker, 30_000);
    expect(coinPrice(c) / before).toBeGreaterThan(1.5);
  });

  test('launching costs the fee plus your first buy and starts your bag', () => {
    const s = newGame(4);
    const res = launchCoin(s, { name: 'Grumpy Gull', ticker: '$gull', devBuy: 5000 });
    expect(res.ok).toBe(true);
    const c = findCoin(s, 'GULL')!;
    expect(c.mine).toBe(true);
    expect(s.cash).toBeCloseTo(100_000 - LAUNCH_FEE - 5000);
    expect(s.crypto.bags.GULL.tokens).toBeGreaterThan(SUPPLY * 0.1);
    expect(launchCoin(s, { name: 'Dupe', ticker: 'GULL', devBuy: 0 }).ok).toBe(false);
    expect(launchCoin(s, { name: 'Stock', ticker: 'LUMC', devBuy: 0 }).ok).toBe(false);
    expect(s.goals['coin-launch']).toBeUndefined();
    tick(s);
    expect(s.goals['coin-launch']).toBeDefined();
  });

  test('you can post once a day and paying an influencer costs cash', () => {
    const s = newGame(4);
    launchCoin(s, { name: 'Grumpy Gull', ticker: 'GULL', devBuy: 1000 });
    expect(shillCoin(s, 'GULL', 'post').ok).toBe(true);
    expect(shillCoin(s, 'GULL', 'post').ok).toBe(false);
    const cash = s.cash;
    expect(shillCoin(s, 'GULL', 'kol').ok).toBe(true);
    expect(s.cash).toBeLessThan(cash);
    tick(s);
    expect(shillCoin(s, 'GULL', 'post').ok).toBe(true);
  });

  test('your coin earns creator fees from other people trading it', () => {
    const s = newGame(6);
    launchCoin(s, { name: 'Fee Farm', ticker: 'FEE', devBuy: 2000 });
    let fees = 0;
    for (let i = 0; i < 20; i++) fees += tick(s).coinFees;
    expect(fees).toBeGreaterThan(0);
    expect(findCoin(s, 'FEE')!.feesEarned).toBeCloseTo(fees);
  });

  test('a rug pull takes every real dollar in the pool and kills the coin', () => {
    const s = newGame(8);
    launchCoin(s, { name: 'Exit Liquidity', ticker: 'EXIT', devBuy: 5000 });
    const c = findCoin(s, 'EXIT')!;
    // Some outside money comes in.
    for (let i = 0; i < 5; i++) {
      shillCoin(s, 'EXIT', 'post');
      tick(s);
    }
    const bagValue = quoteSell(c, s.crypto.bags.EXIT.tokens);
    const pool = c.v - 30_000;
    const cash = s.cash;
    const res = rugPull(s, 'EXIT');
    expect(res.ok).toBe(true);
    const got = s.cash - cash;
    // Either the whole pool, or the pool less a frozen share if sleuths caught it.
    expect(got).toBeGreaterThanOrEqual(pool * 0.6 - 1);
    expect(got).toBeLessThanOrEqual(pool + 1);
    if (!res.ok || !res.frozen) expect(got).toBeGreaterThan(bagValue);
    expect(c.status).toBe('rugged');
    expect(coinPrice(c)).toBe(0);
    expect(s.crypto.reputation).toBe(-1);
    expect(s.crypto.bags.EXIT).toBeUndefined();
    expect(rugPull(s, 'EXIT').ok).toBe(false);
    tick(s);
    expect(s.goals.rug).toBeDefined();
  });

  test('you can only rug your own coins', () => {
    const s = newGame(8);
    expect(rugPull(s, liveBroCoin(s).ticker).ok).toBe(false);
  });

  test('getting rugged by a bro leaves a worthless bag you can write off', () => {
    let s: GameState | undefined;
    let ticker = '';
    for (let seed = 1; seed < 40 && !ticker; seed++) {
      s = newGame(seed);
      const c = s.crypto.coins.find((x) => !x.mine && x.status === 'live' && x.fate === 'rug');
      if (!c) continue;
      buyCoin(s, c.ticker, 500);
      for (let i = 0; i < 40 && c.status === 'live'; i++) {
        if (tick(s).ruggedOnYou.includes(c.ticker)) ticker = c.ticker;
      }
    }
    expect(ticker).not.toBe('');
    const g = s!;
    expect(quoteSell(findCoin(g, ticker)!, g.crypto.bags[ticker].tokens)).toBe(0);
    const before = netWorth(g);
    expect(sellCoin(g, ticker, 1).ok).toBe(true);
    expect(g.crypto.bags[ticker]).toBeUndefined();
    expect(netWorth(g)).toBeCloseTo(before);
  });

  test('saves from before meme coins get a crypto scene on the next day', () => {
    const s = newGame(12);
    const old = JSON.parse(JSON.stringify(s));
    delete old.crypto;
    expect(netWorth(old)).toBeCloseTo(s.cash);
    tick(old);
    expect(old.crypto.coins.length).toBeGreaterThan(0);
  });
});
