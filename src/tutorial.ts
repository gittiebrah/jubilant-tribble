/**
 * The Kitoshi tutorial. You play as Kitoshi Nakamoto, before KitKoin, and
 * learn the game by doing each thing once on the real screens. Each step is
 * one short instruction and a check on the game state that says it's done.
 *
 * KEEP THIS UP TO DATE: when a new feature ships, add a step for it here
 * (and a beat to STORY if it should go wrong for Kitoshi in the ending).
 */
import { netWorth, type GameState } from './engine';
import type { Mode } from './store';

/** Counts taken when a step starts, so a step only passes on something new. */
export interface Snap {
  day: number;
  buys: number;
  sells: number;
  coinBuys: number;
  launches: number;
  businesses: number;
  lux: number;
  tips: number;
  larpPosts: number;
  worthOpens: number;
}

/** Things the player does on screen that leave no mark in the game state. */
export const uiCounts = { worthOpens: 0 };

export function snap(s: GameState): Snap {
  return {
    day: s.day,
    buys: s.trades.filter((t) => t.side === 'buy').length,
    sells: s.trades.filter((t) => t.side === 'sell').length,
    coinBuys: s.crypto.trades.filter((t) => t.side === 'buy').length,
    launches: s.crypto.launches,
    businesses: s.business.started,
    lux: s.lifestyle.owned.length,
    tips: s.insider.tips.length,
    larpPosts: s.social.postCount,
    worthOpens: uiCounts.worthOpens,
  };
}

/** What on screen to point at. Matches data-tut attributes in the UI. */
export type Target = 'next' | 'speed' | 'tips' | 'ticket' | 'launch' | 'larp-post' | 'worth';

export interface TutorialStep {
  id: string;
  /** Short headline, like a chapter name. */
  title: string;
  /** One or two short lines. No walls of text. */
  text: string;
  /** Screen to be on. Its top-bar button is highlighted until you get there. */
  mode?: Mode;
  /** Then what to click there. Shown highlighted. */
  target?: Target;
  /** Steps with no check move on when the player presses the button. */
  button?: string;
  done?: (s: GameState, at: Snap) => boolean;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'hello',
    title: 'You are Kitoshi Nakamoto',
    text: "Coder. Dreamer. $100,000 in savings and a head full of ideas. Let's put that money to work.",
    button: "Let's go",
  },
  {
    id: 'buy',
    title: 'Buy a stock',
    text: 'Pick any company on the board, choose how many shares, and hit Buy.',
    mode: 'stocks',
    target: 'ticket',
    done: (s, at) => snap(s).buys > at.buys,
  },
  {
    id: 'wait',
    title: 'Let time pass',
    text: 'Prices move every day. Press Next day twice and watch your stock.',
    mode: 'stocks',
    target: 'next',
    done: (s, at) => s.day >= at.day + 2,
  },
  {
    id: 'sell',
    title: 'Sell',
    text: 'Switch the ticket to Sell and sell some shares. Up or down, you learn either way.',
    mode: 'stocks',
    target: 'ticket',
    done: (s, at) => snap(s).sells > at.sells,
  },
  {
    id: 'apply',
    title: 'Get a job',
    text: 'Savings run dry. Open Hustle, then Job, and apply for anything that takes you.',
    mode: 'jobs',
    done: (s) => !!s.jobs.application || !!s.jobs.current,
  },
  {
    id: 'hired',
    title: 'Wait for the call',
    text: 'Interviews take a few days. Press Next day until they hire you.',
    mode: 'jobs',
    target: 'next',
    done: (s) => !!s.jobs.current,
  },
  {
    id: 'coin-buy',
    title: 'Meme coins',
    text: 'Open Markets, then Crypto. Pick a meme coin some bro launched and buy a little.',
    mode: 'coins',
    done: (s, at) => snap(s).coinBuys > at.coinBuys,
  },
  {
    id: 'coin-launch',
    title: 'Launch your own coin',
    text: 'Press + Launch a coin. Any name, any ticker. This is practice.',
    mode: 'coins',
    target: 'launch',
    done: (s, at) => s.crypto.launches > at.launches,
  },
  {
    id: 'business',
    title: 'Start a business',
    text: 'Open Hustle, then Business. Pick a type, name it, choose what it sells, and open.',
    mode: 'business',
    done: (s, at) => s.business.started > at.businesses,
  },
  {
    id: 'lux',
    title: 'Treat yourself',
    text: 'Open Life, then Lifestyle, and buy something. A cheap car helps at job interviews.',
    mode: 'lifestyle',
    done: (s, at) => s.lifestyle.owned.length > at.lux,
  },
  {
    id: 'worth',
    title: "Where's the money?",
    text: 'Tap your net worth at the top. It shows where every dollar sits.',
    target: 'worth',
    done: (_s, at) => uiCounts.worthOpens > at.worthOpens,
  },
  {
    id: 'larp',
    title: 'Post on Larpagram',
    text: 'Open Life, then Larpagram. Pick a picture, write a caption (or tap Write one for me) and post.',
    mode: 'larpagram',
    target: 'larp-post',
    done: (s, at) => s.social.postCount > at.larpPosts,
  },
  {
    id: 'tip',
    title: 'Get a tip',
    text: 'Open the Tips tab under your account and call Sal Ferro. Some tips are legal. Some are not.',
    mode: 'stocks',
    target: 'tips',
    // A call can come back empty. Making the call is what counts.
    done: (s, at) => s.insider.tips.length > at.tips || Object.values(s.insider.nextCall).some((d) => d > at.day),
  },
  {
    id: 'run',
    title: 'Let it ride',
    text: 'Set the speed to 3× and let five days go by.',
    target: 'speed',
    done: (s, at) => s.day >= at.day + 5,
  },
];

/** The ending: everything goes wrong, one beat at a time. Days are added to the day the tutorial ends. */
export interface StoryBeat {
  after: number;
  text: string;
  /** Kitoshi's money after this beat. */
  left: (start: number) => number;
}

export const STORY: StoryBeat[] = [
  { after: 3, text: 'The market crashes. Your stocks lose most of their value overnight.', left: (w) => w * 0.55 },
  { after: 6, text: 'Your meme coin fades to nothing. The bros moved on.', left: (w) => w * 0.4 },
  { after: 9, text: "Layoffs. Security walks you out with a cardboard box.", left: (w) => w * 0.28 },
  { after: 11, text: 'Your Larpagram followers find out about the practice coin. They unfollow by the thousands.', left: (w) => w * 0.2 },
  { after: 14, text: 'The business runs out of cash and shuts its doors.', left: (w) => w * 0.08 },
  { after: 19, text: "The SEC comes asking about that tip. The lawyer's bill takes the rest.", left: () => 100 },
];

/** Where the story starts counting from, so the cash meter is honest. */
export function storyStart(s: GameState): number {
  return Math.max(100, netWorth(s));
}

export const TUTORIAL_DONE_KEY = 'open-outcry.tutorial-done';
