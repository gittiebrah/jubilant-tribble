# Open Outcry

A stock market game in the browser. You start with $100,000 on an exchange of fourteen made-up companies and try to grow it. Prices move on their own every trading day, pushed by earnings reports, headlines, sector news and the mood of the whole market.

**Play:** https://gittiebrah.github.io/jubilant-tribble/

## What's in it

- **A living market.** Each company has earnings, a growth rate, volatility, and sensitivity to its sector and to the market. Prices wander with daily noise but are pulled back toward what the company's earnings say it's worth. The market switches between calm bull runs and choppier bear markets.
- **News that matters.** About 40 kinds of headline (product launches, recalls, drug trials, takeover rumors, oil shocks, rate cuts, flash crashes) each move prices in a believable way, some for a day and some for weeks. Every company reports earnings each quarter and the stock reacts to the surprise.
- **Real trading mechanics.** Buy or sell now at the going price (with a small bid-ask spread), or set your own price with a limit order. Dividend payers send you cash each quarter, and the share price drops by the dividend that day, as it does in real markets.
- **Meme coins.** Flip the top bar to Meme coins. Crypto bros launch a new coin every few days: some go to the moon, most fade out, and plenty get rugged. Each coin shows how much of it the dev holds and how many coins that dev has rugged before. Or launch your own: buy the first bag, shill it with free posts or paid influencers, collect 1% of every trade, and decide whether to play it straight or rug pull it. Rugs pay well but hurt your reputation, and sleuths sometimes get some of the money frozen.
- **KitKoin ($KIT).** The king of crypto, a parody of the original coin: 21 million max, a creator nobody has met, and a halving every 210 trading days that sets off a bull run, a blow-off top and a long crypto winter. It's worth more than every listed company combined. Buy any slice of a kit from the top of the coin list (or click its price in the top bar), and the meme coins follow its lead: when KitKoin pumps the bros get greedy, when it dumps they panic.
- **Jobs.** Flip the top bar to Jobs for a steady paycheck on the side. Start as a barista or warehouse associate, build up work experience, and work up to software engineer, chip architect or hedge fund partner. Pay lands every two weeks, quarterly reviews bring raises, promotions and bonuses, some jobs pay partly in company stock, and layoffs get likelier when your employer's stock is sinking.
- **Insider tips and the SEC.** The Tips tab under the stock screen holds tips from your contacts. Street chatter from the gym or your DMs is legal and usually wrong. Inside info from your brother-in-law, a coworker, a deal banker or an executive assistant is usually right, and trading on it is a crime. Pay contacts for tips or wait for them to call. Make money ahead of the news on inside info (or rug pull a coin) and SEC heat rises; enough heat opens an investigation. Settle, hire a lawyer, name your source, or wait for the verdict and risk a big fine and a three-month ban on buying stocks. You can also report a tip and collect an award.
- **Main menu and save slots.** The site opens on a title screen: continue your last game, start a new one (pick a name and a social media handle, no difficulty settings), or load any saved character.
- **The Kitoshi tutorial.** Play as Kitoshi Nakamoto, the founder of KitKoin, before KitKoin exists. A small coach card gives one thing to do at a time on the real screens (buy, sell, get a job, buy and launch a meme coin, start a business, buy something, call a tipster) and ticks it off when you do it. Then it all goes wrong, Kitoshi is down to $100, and launches KitKoin. The tutorial shows only day numbers, never a month or year.
- **Goals and a leaderboard.** Nineteen goals to reach, and a "retire" button that records your run and opens a brand new market.
- Game speed from paused to 10×, autosave in your browser, and a layout that works on phones.

## Run it locally

```sh
npm install
npm run dev     # play at http://localhost:5173
npm test        # engine tests
npm run build   # production build in dist/
```

## How the code is laid out

- `src/engine/` is the simulation, with no UI code. `market.ts` moves prices, `news.ts` holds the headline catalog and earnings, `portfolio.ts` handles orders, `crypto.ts` the meme coins (bonding-curve pricing, bro coins, launching and rugging, on a random stream of its own so it never changes the stock market), `kitkoin.ts` KitKoin (halving cycle, news, and the pull it has on meme coin mood, also on its own random stream), `jobs.ts` the jobs (pay, reviews, layoffs, on its own random stream too), `insider.ts` the tips and the SEC (the news behind real tips is scheduled on its own random stream, so the market plays out the same whether or not you listen), `goals.ts` the goals, and `game.ts` ties a trading day together. Everything runs off a seeded random number generator, so a saved game resumes exactly.
- `src/store.ts` runs the clock, the menu screens and the tutorial's progress, and keeps the leaderboard. `src/saves.ts` holds the save slots.
- `src/tutorial.ts` is the tutorial script: one entry per step, each with a check on the game state. **When you add a feature, add a tutorial step for it there** (and a beat in `STORY` if it should go wrong for Kitoshi), plus a case in `src/tutorial.test.ts`.
- `src/ui/` is the React interface.

## Adding more ways to make money

New activities (businesses, property, a job) can plug into the same daily `tick` in `src/engine/game.ts`: give them state on `GameState`, update it each day, and add their value to `netWorth` in `portfolio.ts`. Then teach it in the tutorial (`src/tutorial.ts`).
