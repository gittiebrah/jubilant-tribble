import { describe, expect, it } from 'vitest';
import {
  MAX_POSTS_PER_DAY, MONETIZE_FOLLOWERS, START_FOLLOWERS, VERIFY_FOLLOWERS, VERIFY_POSTS, VERIFY_REVIEW_DAYS, applyForVerification, buyLux, ensureSocial, findCoin,
  launchCoin, makePost, newGame, rugPull, startBusiness, stepSocial, tick, verifyCheck, type GameState,
} from '.';

function game(seed = 11): GameState {
  return newGame(seed);
}

describe('Larpagram', () => {
  it('starts every player with a small account', () => {
    const s = game();
    expect(s.social.followers).toBe(START_FOLLOWERS);
    expect(s.social.verified).toBe(false);
  });

  it('old saves get an account', () => {
    const s = game();
    delete (s as Partial<GameState>).social;
    ensureSocial(s);
    expect(s.social.followers).toBe(START_FOLLOWERS);
  });

  it('posts gain views and followers over the next few days', () => {
    const s = game();
    const r = makePost(s, { kind: 'vibe', caption: 'gm', ref: 'coffee' });
    expect(r.ok).toBe(true);
    const p = s.social.posts[0];
    const first = p.views;
    expect(first).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) tick(s);
    expect(p.views).toBeGreaterThan(first);
    expect(Math.abs(p.views - p.finalViews)).toBeLessThanOrEqual(2);
    expect(s.social.followers).toBeGreaterThan(START_FOLLOWERS - 5);
  });

  it(`allows ${MAX_POSTS_PER_DAY} posts a day`, () => {
    const s = game();
    for (let i = 0; i < MAX_POSTS_PER_DAY; i++) expect(makePost(s, { kind: 'vibe', caption: `post ${i}` }).ok).toBe(true);
    expect(makePost(s, { kind: 'vibe', caption: 'one more' }).ok).toBe(false);
    tick(s);
    expect(makePost(s, { kind: 'vibe', caption: 'new day' }).ok).toBe(true);
  });

  it('needs a caption and something to flex', () => {
    const s = game();
    expect(makePost(s, { kind: 'vibe', caption: '   ' }).ok).toBe(false);
    expect(makePost(s, { kind: 'flex', caption: 'new car', ref: 'hatchback' }).ok).toBe(false);
    buyLux(s, 'hatchback');
    expect(makePost(s, { kind: 'flex', caption: 'new car', ref: 'hatchback' }).ok).toBe(true);
  });

  it('promoting a coin pumps its hype, more with more followers', () => {
    const lift = (followers: number) => {
      const s = game(5);
      launchCoin(s, { name: 'Promo', ticker: 'PRMO', devBuy: 100 });
      s.social.followers = followers;
      const c = findCoin(s, 'PRMO')!;
      const before = c.hype;
      expect(makePost(s, { kind: 'coin', caption: 'buy it', ref: 'PRMO' }).ok).toBe(true);
      return c.hype - before;
    };
    expect(lift(500_000)).toBeGreaterThan(lift(500) * 3);
    expect(lift(500_000)).toBeGreaterThan(0.5);
  });

  it('promoting a business raises its awareness', () => {
    const s = game();
    startBusiness(s, { name: 'Larp Cafe', ticker: 'LCAF', color: '#e8590c', type: 'coffee', quality: 'standard', products: ['drip'] });
    s.social.followers = 50_000;
    const b = s.business.list[0];
    const before = b.awareness;
    expect(makePost(s, { kind: 'biz', caption: 'come by', ref: 'LCAF' }).ok).toBe(true);
    expect(b.awareness).toBeGreaterThan(before);
  });

  it('pays for monetized posts once you are big enough', () => {
    const s = game();
    makePost(s, { kind: 'vibe', caption: 'small', monetized: true });
    expect(s.social.posts[0].monetized).toBe(false);
    s.social.followers = MONETIZE_FOLLOWERS * 50;
    makePost(s, { kind: 'vibe', caption: 'big', monetized: true });
    expect(s.social.posts[1].monetized).toBe(true);
    const cash = s.cash;
    let paid = 0;
    for (let i = 0; i < 8; i++) paid += tick(s).socialPaid;
    expect(paid).toBeGreaterThan(0);
    expect(s.social.earned).toBeCloseTo(paid, 6);
    expect(s.cash).not.toBe(cash);
  });

  it('boosting costs cash and buys reach', () => {
    const a = game(9);
    const b = game(9);
    makePost(a, { kind: 'vibe', caption: 'x' });
    const cash = b.cash;
    makePost(b, { kind: 'vibe', caption: 'x', boost: 2_000 });
    expect(b.cash).toBe(cash - 2_000);
    expect(b.social.posts[0].finalViews).toBeGreaterThan(a.social.posts[0].finalViews + 20_000);
  });

  it('verification needs followers and posts, then a review', () => {
    const s = game();
    expect(verifyCheck(s).ok).toBe(false);
    s.social.followers = VERIFY_FOLLOWERS;
    s.social.postCount = VERIFY_POSTS;
    expect(applyForVerification(s).ok).toBe(true);
    expect(applyForVerification(s).ok).toBe(false);
    for (let i = 0; i < VERIFY_REVIEW_DAYS; i++) tick(s);
    expect(s.social.verifyReviewEnds).toBeNull();
    // Approved, or told to wait.
    expect(s.social.verified || s.social.verifyCooldownUntil > s.day).toBe(true);
  });

  it('rugging a coin you promoted costs followers and the check', () => {
    const s = game(4);
    launchCoin(s, { name: 'Trap', ticker: 'TRAP', devBuy: 1_000 });
    s.social.followers = 200_000;
    s.social.verified = true;
    makePost(s, { kind: 'coin', caption: 'safe as houses', ref: 'TRAP' });
    const before = s.social.followers;
    rugPull(s, 'TRAP');
    const res = stepSocial(s);
    expect(s.social.followers).toBeLessThan(before * 0.8);
    expect(s.social.verified).toBe(false);
    expect(res.events.some((e) => e.tone === 'bad')).toBe(true);
    // Only once per coin.
    const after = s.social.followers;
    stepSocial(s);
    expect(s.social.followers).toBeGreaterThan(after * 0.95);
  });

  it('brand deals pay when you take them', () => {
    const s = game();
    s.social.followers = 400_000;
    for (let i = 0; i < 60 && s.social.offers.length === 0; i++) tick(s);
    const offer = s.social.offers[0];
    expect(offer).toBeDefined();
    const cash = s.cash;
    const r = makePost(s, { kind: 'sponsored', caption: '#ad', ref: String(offer.id) });
    expect(r.ok).toBe(true);
    expect(s.cash).toBeCloseTo(cash + offer.pay, 6);
    expect(s.social.offers.find((o) => o.id === offer.id)).toBeUndefined();
  });

  it('never touches the stock market', () => {
    const a = game(21);
    const b = game(21);
    for (let i = 0; i < 20; i++) {
      makePost(b, { kind: 'vibe', caption: 'hi' });
      tick(a);
      tick(b);
    }
    expect(b.market.index).toEqual(a.market.index);
    expect(b.news.map((n) => n.headline)).toEqual(a.news.map((n) => n.headline));
  });
});
