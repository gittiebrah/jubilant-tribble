import { netWorth, worthBreakdown } from './portfolio';
import type { GameState } from './types';

export interface Goal {
  id: string;
  title: string;
  description: string;
  check: (state: GameState) => boolean;
}

const worth = (target: number) => (s: GameState) => netWorth(s) >= target;

export const GOALS: Goal[] = [
  { id: 'first-trade', title: 'Ring the bell', description: 'Make your first trade.', check: (s) => s.trades.length > 0 },
  { id: 'limit-fill', title: 'Name your price', description: 'Get a limit order filled.', check: (s) => s.trades.some((t) => t.viaLimit) },
  { id: 'dividend', title: 'Paid to wait', description: 'Collect your first dividend.', check: (s) => s.dividendsReceived > 0 },
  { id: 'diversified', title: 'Spread it around', description: 'Hold five different companies at once.', check: (s) => Object.keys(s.holdings).length >= 5 },
  { id: 'big-win', title: 'Cash out', description: 'Sell shares for a gain of 25% or more.', check: (s) => s.trades.some((t) => (t.realizedPct ?? 0) >= 0.25) },
  {
    id: 'hold-the-line', title: 'Hold the line', description: 'Stay invested through a day the market falls 3% or more.',
    check: (s) => {
      const i = s.market.index;
      return i.length > 1 && i[i.length - 1] / i[i.length - 2] - 1 <= -0.03 && Object.keys(s.holdings).length > 0;
    },
  },
  { id: 'one-year', title: 'One year in', description: 'Trade through 252 days, one full market year.', check: (s) => s.day >= 252 },
  { id: 'open-shop', title: 'Open for business', description: 'Start a business of your own.', check: (s) => (s.business?.started ?? 0) > 0 },
  {
    id: 'go-public', title: 'Ring your own bell', description: 'Sell shares in your business to outside investors.',
    check: (s) => (s.business?.list ?? []).some((b) => b.listed),
  },
  { id: 'coin-launch', title: 'Ship it', description: 'Launch your own meme coin.', check: (s) => (s.crypto?.launches ?? 0) > 0 },
  {
    id: 'coin-10x', title: 'Ten-bagger', description: 'Sell a meme coin for 10× what you paid.',
    check: (s) => (s.crypto?.trades ?? []).some((t) => t.side === 'sell' && (t.realizedPct ?? 0) >= 9),
  },
  { id: 'coin-1m', title: 'Seven figures, on paper', description: 'Get a coin you launched to a $1M market value.', check: (s) => (s.crypto?.coins ?? []).some((c) => c.mine && c.athMcap >= 1_000_000) },
  { id: 'coin-fees', title: 'Honest work', description: 'Earn $10,000 in creator fees from your coins.', check: (s) => (s.crypto?.feesEarned ?? 0) >= 10_000 },
  { id: 'rug', title: 'Pull the rug', description: 'Rug pull a coin you launched. Optional, and the bros will remember.', check: (s) => (s.crypto?.rugs ?? 0) > 0 },
  { id: 'first-job', title: 'Clocked in', description: 'Get hired for a job.', check: (s) => (s.jobs?.experience ?? 0) > 0 },
  { id: 'promoted', title: 'Moving up', description: 'Earn a promotion at work.', check: (s) => (s.jobs?.promotions ?? 0) > 0 },
  { id: 'six-figures', title: 'Six-figure salary', description: 'Land a job that pays $100,000 a year or more.', check: (s) => (s.jobs?.current?.salary ?? 0) >= 100_000 },
  {
    id: 'tip-hit', title: 'Heard it first', description: 'Profit from a tip before the news breaks.',
    check: (s) => (s.insider?.tips ?? []).some((t) => (t.profit ?? 0) > 0 && !t.reported),
  },
  { id: 'whistle', title: 'Whistleblower', description: 'Collect an SEC award for reporting a tip.', check: (s) => (s.insider?.awards ?? 0) > 0 },
  { id: 'sec-cleared', title: 'Nothing to see here', description: 'Get cleared in an SEC investigation.', check: (s) => (s.insider?.cleared ?? 0) > 0 },
  { id: 'kit-hodl', title: 'HODL', description: 'Own a whole KitKoin.', check: (s) => (s.kitkoin?.kits ?? 0) >= 1 },
  { id: 'first-rig', title: 'Proof of work', description: 'Buy a mining rig.', check: (s) => (s.mining?.rigs.length ?? 0) > 0 },
  { id: 'mined-1', title: 'Struck gold', description: 'Mine a whole KitKoin with your rigs.', check: (s) => (s.mining?.totalKits ?? 0) >= 1 },
  { id: 'first-lux', title: 'Treat yourself', description: 'Buy something in Lifestyle.', check: (s) => (s.lifestyle?.owned.length ?? 0) > 0 },
  { id: 'party', title: 'Life of the party', description: 'Throw a party.', check: (s) => (s.lifestyle?.parties ?? 0) > 0 },
  { id: 'larp-1k', title: 'Creator', description: 'Reach 1,000 Larpagram followers.', check: (s) => (s.social?.followers ?? 0) >= 1_000 },
  { id: 'brand-deal', title: 'Sellout', description: 'Get paid for a brand deal post.', check: (s) => (s.social?.sponsorEarned ?? 0) > 0 },
  { id: 'verified', title: 'Blue check', description: 'Get verified on Larpagram.', check: (s) => !!s.social?.verified },
  {
    id: 'empire', title: 'Fingers in every pie', description: 'Have money in five kinds of things at once: stocks, KitKoin, meme coins, rigs, businesses or stuff.',
    check: (s) => worthBreakdown(s).filter((p) => p.id !== 'cash' && p.value >= 100).length >= 5,
  },
  { id: 'nw-150k', title: 'Six figures and change', description: 'Reach a net worth of $150,000.', check: worth(150_000) },
  { id: 'nw-250k', title: 'Quarter million', description: 'Reach a net worth of $250,000.', check: worth(250_000) },
  { id: 'nw-500k', title: 'Half a million', description: 'Reach a net worth of $500,000.', check: worth(500_000) },
  { id: 'nw-1m', title: 'Millionaire', description: 'Reach a net worth of $1,000,000.', check: worth(1_000_000) },
  { id: 'nw-10m', title: 'Eight figures', description: 'Reach a net worth of $10,000,000.', check: worth(10_000_000) },
];

/** Mark any newly reached goals. Returns their ids. */
export function checkGoals(state: GameState): string[] {
  const out: string[] = [];
  for (const g of GOALS) {
    if (state.goals[g.id] === undefined && g.check(state)) {
      state.goals[g.id] = state.day;
      out.push(g.id);
    }
  }
  return out;
}
