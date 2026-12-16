import { useEffect, useState } from 'react';
import {
  COIN_FEE, LAUNCH_FEE, MAX_DEV_BUY, RUG_FREEZE_SHARE, SUPPLY, VIRTUAL_USD, buyCoin, canPostToday, coinMcap, coinPrice, findCoin, formatDate,
  formatTokens, kolCost, launchCoin, lifestylePerks, quoteBuy, quoteSell, realReserve, reputationLabel, rugFreezeChance, rugPull, sellCoin, shillCoin,
  validateLaunch, KIT_FEE, KIT_TICKER, formatKits, type MemeCoin,
} from '../engine';
import { useGame } from '../store';
import { Chart, Sparkline } from './Chart';
import { KitPanel, KitRow } from './KitKoin';
import { coinMoney, compactMoney, dir, money, pct, signedMoney } from './format';

type Msg = { ok: boolean; text: string } | null;

function hypeLabel(h: number): string {
  if (h < 0.4) return 'Dead quiet';
  if (h < 0.8) return 'Cooling off';
  if (h < 1.2) return 'Steady';
  if (h < 1.8) return 'Buzzing';
  if (h < 2.6) return 'Hot';
  return 'Viral';
}

function coinChange(c: MemeCoin): number {
  return c.prevClose ? coinPrice(c) / c.prevClose - 1 : 0;
}

function statusText(c: MemeCoin): string {
  return c.status === 'rugged' ? 'Rugged' : c.status === 'dead' ? 'Dead' : '';
}

// ---------- The list of coins (left column) ----------

export function CoinList({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const cs = g.state.crypto;
  const mine = cs.coins.filter((c) => c.mine).sort((a, b) => b.launchDay - a.launchDay);
  const live = cs.coins.filter((c) => !c.mine && c.status === 'live').sort((a, b) => coinMcap(b) - coinMcap(a));
  const ended = cs.coins.filter((c) => !c.mine && c.status !== 'live').sort((a, b) => (b.endedDay ?? 0) - (a.endedDay ?? 0));
  const pick = (t: string | null) => { g.selectCoin(t); onPick?.(); };

  return (
    <nav className="board" aria-label="Meme coins">
      <div className="coin-list-head">
        <h2 className="panel-title">Meme coins</h2>
        <button className="launch-btn" data-tut="launch" aria-current={g.selectedCoin === null ? 'true' : undefined} onClick={() => pick(null)}>
          + Launch a coin
        </button>
      </div>
      <KitRow onPick={pick} />
      {mine.length > 0 && <CoinGroup title="Your coins" coins={mine} onPick={pick} />}
      <CoinGroup title="Trending now" coins={live} onPick={pick} />
      {ended.length > 0 && <CoinGroup title="Rugged and dead" coins={ended} onPick={pick} />}
    </nav>
  );
}

function CoinGroup({ title, coins, onPick }: { title: string; coins: MemeCoin[]; onPick: (t: string) => void }) {
  const g = useGame();
  const cs = g.state.crypto;
  return (
    <section className="board-sector">
      <h3 className="board-sector-name" style={{ ['--sector' as string]: 'var(--coin)' }}>{title}</h3>
      <ul>
        {coins.map((c) => {
          const ch = coinChange(c);
          const held = cs.bags[c.ticker];
          return (
            <li key={c.ticker}>
              <button className="board-row coin-row" aria-current={g.selectedCoin === c.ticker ? 'true' : undefined} onClick={() => onPick(c.ticker)}>
                <span className="board-ticker">${c.ticker}</span>
                <span className="board-name">{c.name}{held ? <span className="owned-dot" title="You hold this"> ●</span> : null}</span>
                <Sparkline values={c.history.length > 1 ? c.history.slice(-22) : [c.history[0], c.history[0]]} />
                <span className="board-price">{c.status === 'rugged' ? '$0' : compactMoney(coinMcap(c))}</span>
                {c.status === 'live'
                  ? <span className={`board-change ${dir(ch)}`}>{pct(ch, 0)}</span>
                  : <span className={`board-change coin-status ${c.status}`}>{statusText(c)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {coins.length === 0 && <p className="empty coin-empty">Nothing here right now. New coins launch every few days.</p>}
    </section>
  );
}

// ---------- One coin (main column) ----------

export function CoinPanel() {
  const g = useGame();
  if (g.selectedCoin === KIT_TICKER && !g.state.tutorial) return <KitPanel />;
  const c = g.selectedCoin ? findCoin(g.state, g.selectedCoin) : undefined;
  if (!c) return <LaunchPanel />;
  return <CoinView key={c.ticker} c={c} />;
}

function CoinView({ c }: { c: MemeCoin }) {
  const g = useGame();
  const s = g.state;
  const cs = s.crypto;
  const values = c.history.slice(-252).map((p) => p * SUPPLY);
  const startDay = s.day - values.length + 1;
  const ch = coinChange(c);
  const bag = cs.bags[c.ticker];
  const age = s.day - c.launchDay;
  const devHolds = c.mine ? (bag?.tokens ?? 0) / SUPPLY : c.devTokens / SUPPLY;
  const pastRugs = c.mine ? cs.rugs : cs.devRugs[c.dev] ?? 0;
  const markers = cs.posts
    .filter((p) => p.ticker === c.ticker && p.tone !== 'neutral' && p.day >= startDay)
    .map((p) => ({ day: p.day, tone: p.tone, headline: `${p.author}: ${p.text}` }));
  const avgMcap = bag && bag.tokens > 0 ? (bag.cost / bag.tokens) * SUPPLY : undefined;

  return (
    <article className="stock coin" aria-labelledby="coin-title">
      <header className="stock-head">
        <div className="badge" style={{ ['--sector' as string]: 'var(--coin)' }}>
          <span className="badge-ticker" id="coin-title">${c.ticker}</span>
        </div>
        <div className="stock-id">
          <div className="stock-name">{c.name}</div>
          <div className="stock-sector">
            {c.mine ? 'Your coin' : <>Launched by {c.dev}</>}, {age === 0 ? 'today' : `${age} ${age === 1 ? 'day' : 'days'} old`}
            {c.status !== 'live' && <> · <span className="down">{statusText(c)}</span></>}
          </div>
        </div>
        <div className="stock-quote">
          <div className="stock-price">{c.status === 'rugged' ? '$0' : compactMoney(coinMcap(c))}</div>
          <div className={`stock-change ${dir(ch)}`}>
            {c.status === 'rugged' ? 'Rugged. Worth nothing.' : <>{pct(ch)} today · market value</>}
          </div>
        </div>
      </header>

      <div className="coin-chart">
        {values.length > 1 ? (
          <Chart
            label={`${c.name} market value`}
            values={values}
            startDay={startDay}
            markers={markers}
            format={compactMoney}
            refLine={avgMcap ? { value: avgMcap, label: `You bought in at ${compactMoney(avgMcap)}` } : undefined}
          />
        ) : (
          <p className="empty">Launched today. The chart starts once the day closes.</p>
        )}
      </div>

      <div className="stock-body">
        <section className="facts" aria-label="Coin numbers">
          <dl>
            <div><dt>Price per token</dt><dd>{coinMoney(coinPrice(c))}</dd></div>
            <div><dt>Real money in the pool</dt><dd>{compactMoney(realReserve(c))}</dd></div>
            <div><dt>Traded today</dt><dd>{compactMoney(c.volume)}</dd></div>
            <div><dt>All-time high</dt><dd>{compactMoney(c.athMcap)}</dd></div>
            <div>
              <dt>{c.mine ? 'You hold' : 'Dev holds'}</dt>
              <dd className={!c.mine && devHolds > 0.15 ? 'down' : ''}>{c.status === 'rugged' ? 'Nothing' : `${pct(devHolds, 1).replace('+', '')} of supply`}</dd>
            </div>
            <div>
              <dt>{c.mine ? 'Your rugs so far' : "Dev's past rugs"}</dt>
              <dd className={pastRugs > 0 ? 'down' : ''}>{pastRugs === 0 ? 'None' : pastRugs}</dd>
            </div>
          </dl>
          {c.status === 'live' && (
            <div className="hype">
              <span className="hype-label">Hype: <strong>{hypeLabel(c.hype)}</strong></span>
              <span className="hype-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (c.hype / 3) * 100)}%` }} /></span>
            </div>
          )}
          {!c.mine && c.status === 'live' && (
            <p className="blurb">
              Meme coins have no earnings and no floor. The price is whatever the next buyer pays. Watch how much the dev holds and whether they've rugged before.
            </p>
          )}
          {bag && (
            <p className="position">
              You hold <strong>{formatTokens(bag.tokens)}</strong> tokens. Selling them all now gets you about{' '}
              <strong>{money(quoteSell(c, bag.tokens))}</strong>,{' '}
              <span className={dir(quoteSell(c, bag.tokens) - bag.cost)}>{signedMoney(quoteSell(c, bag.tokens) - bag.cost)}</span> on the {money(bag.cost)} you put in.
            </p>
          )}
          {c.mine && c.status === 'rugged' && (
            <p className="position">You rugged this coin on {formatDate(c.endedDay ?? s.day, { month: 'short', day: 'numeric' })}. It earned you {money(c.feesEarned)} in fees before that.</p>
          )}
        </section>
        <div className="coin-side">
          {c.mine && c.status === 'live' && <DevTools c={c} />}
          <CoinTicket c={c} />
        </div>
      </div>
    </article>
  );
}

function DevTools({ c }: { c: MemeCoin }) {
  const g = useGame();
  const s = g.state;
  const [msg, setMsg] = useState<Msg>(null);
  const [confirm, setConfirm] = useState(false);
  const perks = lifestylePerks(s);
  const cost = kolCost(c, perks.kolDiscount);
  const take = realReserve(c);
  const freeze = rugFreezeChance(s.crypto);
  const nextRep = reputationLabel(Math.max(-3, s.crypto.reputation - 1));

  function act(fn: () => { ok: boolean; message?: string; error?: string }) {
    const r = fn();
    setMsg({ ok: r.ok, text: (r.ok ? r.message : r.error) ?? '' });
    g.changed();
  }

  return (
    <section className="ticket dev-tools" aria-label="Dev tools">
      <h3 className="dev-title">Dev tools</h3>
      <p className="ticket-note">You've earned {money(c.feesEarned)} in creator fees. You get {COIN_FEE * 100}% of every trade.</p>
      {(perks.coinHype > 0 || perks.kolDiscount > 0) && (
        <p className="ticket-note">
          Your lifestyle is working for you:{perks.coinHype > 0 && ` +${Math.round(perks.coinHype * 100)}% hype`}{perks.coinHype > 0 && perks.kolDiscount > 0 && ','}
          {perks.kolDiscount > 0 && ` ${Math.round(perks.kolDiscount * 100)}% off influencers`}.{' '}
          <button className="link-btn" onClick={() => g.setMode('lifestyle')}>See lifestyle</button>
        </p>
      )}
      <button className="dev-btn" disabled={!canPostToday(s, c)} onClick={() => act(() => shillCoin(s, c.ticker, 'post'))}>
        {canPostToday(s, c) ? 'Post about it (free)' : 'Posted today'}
      </button>
      <button className="dev-btn" disabled={cost > s.cash} onClick={() => act(() => shillCoin(s, c.ticker, 'kol'))}>
        Pay an influencer ({money(cost)})
      </button>
      {!confirm ? (
        <button className="rug-btn" onClick={() => setConfirm(true)}>Rug pull…</button>
      ) : (
        <div className="confirm rug-confirm" role="alertdialog" aria-labelledby="rug-q">
          <p id="rug-q">
            Pull every real dollar out of ${c.ticker}? You walk away with <strong>{money(take)}</strong>. The coin goes to zero and everyone holding it loses everything.
          </p>
          <p>Your reputation drops to <strong>{nextRep}</strong>, so your next coins get less hype. There's a {Math.round(freeze * 100)}% chance sleuths trace it and {RUG_FREEZE_SHARE * 100}% gets frozen.</p>
          <div className="rug-actions">
            <button
              className="rug-btn solid"
              onClick={() => {
                // This panel goes away once the coin is dead, so say how it went in a toast.
                const r = rugPull(s, c.ticker);
                if (r.ok) g.toast({ tone: r.frozen ? 'bad' : 'goal', title: `You rugged $${c.ticker}`, detail: r.message });
                else setMsg({ ok: false, text: r.error });
                g.changed();
              }}
            >
              Rug it
            </button>
            <button className="link-btn" onClick={() => setConfirm(false)}>Keep building</button>
          </div>
        </div>
      )}
      {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    </section>
  );
}

function CoinTicket({ c }: { c: MemeCoin }) {
  const g = useGame();
  const s = g.state;
  const bag = s.crypto.bags[c.ticker];
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [usd, setUsd] = useState('500');
  const [share, setShare] = useState(1);
  const [msg, setMsg] = useState<Msg>(null);

  useEffect(() => {
    if (!bag && side === 'sell') setSide('buy');
  }, [bag, side]);

  if (c.status === 'rugged') {
    if (!bag) return null;
    return (
      <section className="ticket sell" aria-label={`Write off ${c.ticker}`}>
        <p className="ticket-note">There's no money left in the pool, so nobody can sell. Clear it from your bags to book the loss.</p>
        <button className="ticket-go" onClick={() => { const r = sellCoin(s, c.ticker, bag.tokens); setMsg({ ok: r.ok, text: r.ok ? r.message : r.error }); g.changed(); }}>
          Write off {formatTokens(bag.tokens)} ${c.ticker}
        </button>
        {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
      </section>
    );
  }

  const canBuy = c.status === 'live';
  const amount = Number(usd);
  const tokensOut = canBuy && amount > 0 ? quoteBuy(c, amount) : 0;
  const net = amount * (1 - COIN_FEE);
  const impact = canBuy && amount > 0 ? ((c.v + net) / c.v) ** 2 - 1 : 0;
  const sellTokens = bag ? bag.tokens * share : 0;
  const sellUsd = bag ? quoteSell(c, sellTokens) : 0;
  const sellImpact = bag && sellTokens > 0 ? (c.t / (c.t + sellTokens)) ** 2 - 1 : 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = side === 'buy' ? buyCoin(s, c.ticker, amount) : sellCoin(s, c.ticker, sellTokens);
    setMsg({ ok: r.ok, text: r.ok ? r.message : r.error });
    g.changed();
  }

  return (
    <form className={`ticket ${side}`} onSubmit={submit} aria-label={`Trade ${c.ticker}`}>
      <div className="seg" role="group" aria-label="Buy or sell">
        <button type="button" aria-pressed={side === 'buy'} disabled={!canBuy} onClick={() => { setSide('buy'); setMsg(null); }}>Buy</button>
        <button type="button" aria-pressed={side === 'sell'} disabled={!bag} onClick={() => { setSide('sell'); setMsg(null); }}>Sell</button>
      </div>
      {side === 'buy' ? (
        canBuy ? (
          <>
            <label className="field">
              <span>Spend</span>
              <input inputMode="decimal" value={usd} onChange={(e) => setUsd(e.target.value.replace(/[^0-9.]/g, ''))} />
            </label>
            <div className="quick" role="group" aria-label="Quick amounts">
              {[100, 1000, 5000].map((n) => <button type="button" key={n} onClick={() => setUsd(String(n))}>{compactMoney(n)}</button>)}
              <button type="button" onClick={() => setUsd(String(Math.floor(s.cash)))}>All cash</button>
            </div>
            <div className="ticket-sum"><span>You get about</span><strong>{formatTokens(tokensOut)}</strong></div>
            <p className="ticket-note">
              Your buy pushes the price up {pct(impact, 1).replace('+', '')}. {COIN_FEE * 100}% fee{c.mine ? ', which comes back to you as the dev' : ''}.
            </p>
            <button className="ticket-go" disabled={!(amount > 0)}>Buy ${c.ticker}</button>
          </>
        ) : (
          <p className="ticket-note">${c.ticker} is dead. Nobody is buying it, but you can still sell what you hold.</p>
        )
      ) : (
        <>
          <div className="quick" role="group" aria-label="How much to sell">
            {[0.25, 0.5, 1].map((f) => (
              <button type="button" key={f} aria-pressed={share === f} onClick={() => setShare(f)}>{f === 1 ? 'All' : `${f * 100}%`}</button>
            ))}
          </div>
          <div className="ticket-sum"><span>Sell {formatTokens(sellTokens)} for about</span><strong>{money(sellUsd)}</strong></div>
          <p className="ticket-note">
            Your sale pushes the price down {pct(-sellImpact, 1).replace('+', '')}.
            {c.mine && ' Bros watch the dev wallet, so selling a big chunk cools the hype.'}
          </p>
          <button className="ticket-go" disabled={!bag}>Sell ${c.ticker}</button>
        </>
      )}
      {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    </form>
  );
}

// ---------- Launch form ----------

function LaunchPanel() {
  const g = useGame();
  const s = g.state;
  const cs = s.crypto;
  const [name, setName] = useState('');
  const [ticker, setTicker] = useState('');
  const [devBuy, setDevBuy] = useState('2000');
  const [msg, setMsg] = useState<Msg>(null);

  const buy = Number(devBuy) || 0;
  const net = buy * (1 - COIN_FEE);
  const tokens = SUPPLY - (VIRTUAL_USD * SUPPLY) / (VIRTUAL_USD + net);
  const share = tokens / SUPPLY;
  const startMcap = ((VIRTUAL_USD + net) ** 2 / VIRTUAL_USD);
  const input = { name, ticker, devBuy: buy };
  const problem = name || ticker ? validateLaunch(s, input) : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = launchCoin(s, input);
    if (!r.ok) {
      setMsg({ ok: false, text: r.error });
      g.changed();
      return;
    }
    g.selectCoin(ticker.trim().toUpperCase().replace(/^\$/, ''));
  }

  return (
    <article className="launch" aria-labelledby="launch-title">
      <header className="launch-head">
        <div className="badge" style={{ ['--sector' as string]: 'var(--coin)' }}>
          <span className="badge-ticker" id="launch-title">${ticker.trim().toUpperCase().replace(/^\$/, '') || 'YOURS'}</span>
        </div>
        <div>
          <h2 className="stock-name">Launch a meme coin</h2>
          <p className="stock-sector">Make it, hype it, then decide: build it up or rug it.</p>
        </div>
      </header>

      <div className="stock-body">
        <section className="launch-how" aria-label="How it works">
          <ol>
            <li><strong>Launch.</strong> Pay {money(LAUNCH_FEE)} and buy the first tokens yourself at the cheapest price there will ever be.</li>
            <li><strong>Shill.</strong> Post about it once a day for free, or pay an influencer. Hype brings crypto bros, and their buying pushes the price up.</li>
            <li><strong>Collect.</strong> You earn {COIN_FEE * 100}% of every trade in your coin, and you can sell some of your tokens along the way.</li>
            <li><strong>Or rug it.</strong> Pull every real dollar out of the pool and walk away. The coin dies, holders lose everything, and your reputation takes the hit.</li>
          </ol>
          <p className="rep">Your reputation: <strong>{reputationLabel(cs.reputation)}</strong>.{' '}
            {cs.reputation < 0 ? 'Bros remember your rugs, so your coins start with less hype.' : cs.reputation > 0 ? 'Bros trust you, so your coins start with more hype.' : 'Nobody knows you yet.'}
          </p>
        </section>

        <form className="ticket buy" onSubmit={submit} aria-label="Launch a coin">
          <label className="field">
            <span>Coin name</span>
            <input value={name} maxLength={28} placeholder="Sleepy Walrus" onChange={(e) => { setName(e.target.value); setMsg(null); }} />
          </label>
          <label className="field">
            <span>Ticker</span>
            <input value={ticker} maxLength={7} placeholder="WALRUS" onChange={(e) => { setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9$]/g, '')); setMsg(null); }} />
          </label>
          <label className="field">
            <span>Your first buy (up to {compactMoney(MAX_DEV_BUY)})</span>
            <input inputMode="decimal" value={devBuy} onChange={(e) => { setDevBuy(e.target.value.replace(/[^0-9.]/g, '')); setMsg(null); }} />
          </label>
          <div className="quick" role="group" aria-label="Quick amounts">
            {[0, 1000, 5000, 20000].map((n) => <button type="button" key={n} aria-pressed={buy === n} onClick={() => setDevBuy(String(n))}>{n === 0 ? 'None' : compactMoney(n)}</button>)}
          </div>
          <div className="ticket-sum"><span>You'd own</span><strong>{pct(share, 1).replace('+', '')} of supply</strong></div>
          <p className={`ticket-note ${share > 0.15 ? 'down' : ''}`}>
            {share > 0.15
              ? 'Bros can see the dev wallet. Holding this much makes them nervous, so the coin starts with less hype.'
              : `Your coin starts at a ${compactMoney(startMcap)} market value.`}
          </p>
          <div className="ticket-sum"><span>Total cost</span><strong>{money(LAUNCH_FEE + buy)}</strong></div>
          <button className="ticket-go" disabled={!name || !ticker}>Launch{ticker ? ` $${ticker.replace(/^\$/, '')}` : ''}</button>
          {(msg || problem) && <p className="ticket-msg err" role="status">{msg?.text ?? problem}</p>}
        </form>
      </div>
    </article>
  );
}

// ---------- Bags and record (account pane) ----------

const TABS = ['Bags', 'Trades', 'Your record'] as const;

export function CoinAccount({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Bags');
  const cs = g.state.crypto;
  const bagCount = Object.keys(cs.bags).length + (g.state.kitkoin.kits > 0 ? 1 : 0);
  return (
    <section className="portfolio" aria-label="Your coins">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t}
            {t === 'Bags' && bagCount > 0 && <span className="count">{bagCount}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="tabpanel">
        {tab === 'Bags' && <Bags onPick={onPick} />}
        {tab === 'Trades' && <CoinTrades />}
        {tab === 'Your record' && <Record />}
      </div>
    </section>
  );
}

function Bags({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const cs = g.state.crypto;
  const rows = Object.entries(cs.bags).map(([t, bag]) => {
    const c = findCoin(g.state, t)!;
    return { t, bag, c, worth: c ? quoteSell(c, bag.tokens) : 0 };
  }).sort((a, b) => b.worth - a.worth);
  const k = g.state.kitkoin;
  const kitWorth = k.kits * k.price * (1 - KIT_FEE);
  if (rows.length === 0 && k.kits === 0) return <p className="empty">You don't hold any coins. Pick one from the list, or launch your own.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Coin</th><th>Tokens</th><th>Paid</th><th>Sells for now</th><th>Gain</th></tr></thead>
        <tbody>
          {k.kits > 0 && (
            <tr>
              <td><button className="row-link" onClick={() => { g.selectCoin(KIT_TICKER); onPick?.(); }}>${KIT_TICKER}</button></td>
              <td>{formatKits(k.kits)}</td>
              <td>{money(k.cost)}</td>
              <td>{money(kitWorth)}</td>
              <td className={dir(kitWorth - k.cost)}>{signedMoney(kitWorth - k.cost)} <small>{k.cost > 0 ? pct(kitWorth / k.cost - 1, 0) : ''}</small></td>
            </tr>
          )}
          {rows.map(({ t, bag, c, worth }) => (
            <tr key={t}>
              <td><button className="row-link" onClick={() => { g.selectCoin(t); onPick?.(); }}>${t}</button>{c?.mine && <small className="muted"> yours</small>}</td>
              <td>{formatTokens(bag.tokens)}</td>
              <td>{money(bag.cost)}</td>
              <td>{c?.status === 'rugged' ? 'Rugged' : money(worth)}</td>
              <td className={dir(worth - bag.cost)}>{signedMoney(worth - bag.cost)} <small>{bag.cost > 0 ? pct(worth / bag.cost - 1, 0) : ''}</small></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CoinTrades() {
  const g = useGame();
  const kitTrades = g.state.kitkoin.trades.map((t) => ({ ...t, id: -t.id, ticker: KIT_TICKER, tokens: t.kits }));
  // Both lists are in time order; merge by day, keeping each list's own order within a day.
  const trades = [...g.state.crypto.trades, ...kitTrades].sort((a, b) => a.day - b.day);
  if (trades.length === 0) return <p className="empty">Your coin trades will be listed here.</p>;
  const verb = { buy: 'Bought', sell: 'Sold', rug: 'Rugged', launch: 'Launched' } as const;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Date</th><th>Trade</th><th>Dollars</th><th>Profit</th></tr></thead>
        <tbody>
          {trades.slice(-100).reverse().map((t) => (
            <tr key={t.id}>
              <td>{formatDate(t.day, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
              <td>{verb[t.side]} {t.side === 'rug' || t.side === 'launch' ? '' : `${t.ticker === KIT_TICKER ? formatKits(t.tokens) : formatTokens(t.tokens)} `}${t.ticker}</td>
              <td>{money(t.usd)}</td>
              <td className={t.realized !== undefined ? dir(t.realized) : ''}>
                {t.realized !== undefined ? <>{signedMoney(t.realized)} {t.realizedPct !== undefined && <small>{pct(t.realizedPct, 0)}</small>}</> : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Record() {
  const g = useGame();
  const cs = g.state.crypto;
  return (
    <section className="facts coin-record" aria-label="Your record as a dev">
      <dl>
        <div><dt>Reputation</dt><dd>{reputationLabel(cs.reputation)}</dd></div>
        <div><dt>Coins launched</dt><dd>{cs.launches}</dd></div>
        <div><dt>Creator fees earned</dt><dd>{money(cs.feesEarned)}</dd></div>
        <div><dt>Rug pulls</dt><dd>{cs.rugs}</dd></div>
        <div><dt>Taken in rugs</dt><dd>{money(cs.rugProceeds)}</dd></div>
        <div><dt>Frozen by sleuths</dt><dd>{money(cs.seized)}</dd></div>
      </dl>
      <p className="blurb">Rugs drop your reputation and coins that reach a $1M market value while you still hold raise it. Better reputation means more hype at launch.</p>
    </section>
  );
}

// ---------- Chatter (right column) ----------

export function Chatter({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const s = g.state;
  const cs = s.crypto;
  const [mine, setMine] = useState(false);
  const watched = new Set([...Object.keys(cs.bags), ...cs.coins.filter((c) => c.mine).map((c) => c.ticker)]);
  // KitKoin doesn't exist yet in the tutorial, so nobody talks about it.
  const hidden = (p: (typeof cs.posts)[number]) => !!s.tutorial && (p.ticker === KIT_TICKER || /kitkoin|kitoshi|\$KIT\b/i.test(p.text));
  const items = cs.posts.filter((p) => !hidden(p) && (!mine || (p.ticker && watched.has(p.ticker)))).slice(-80).reverse();
  return (
    <aside className="news" aria-label="Crypto chatter">
      <div className="news-head">
        <h2 className="panel-title">Chatter</h2>
        <div className="seg small" role="group" aria-label="Filter posts">
          <button aria-pressed={!mine} onClick={() => setMine(false)}>Everything</button>
          <button aria-pressed={mine} onClick={() => setMine(true)}>My coins</button>
        </div>
      </div>
      {items.length === 0 && <p className="empty news-empty">Nobody's talking about your coins yet.</p>}
      <ol className="news-list">
        {items.map((p) => (
          <li key={p.id} className={`news-item post ${p.tone} ${p.day === s.day ? 'fresh' : ''}`}>
            <div className="news-meta">
              <span className="post-author">{p.author}</span>
              <time>{p.day === s.day ? 'Today' : formatDate(p.day, { month: 'short', day: 'numeric' })}</time>
              {p.ticker && (p.ticker === KIT_TICKER || findCoin(s, p.ticker)) && (
                <button className="chip" onClick={() => { g.selectCoin(p.ticker!); onPick?.(); }}>${p.ticker}</button>
              )}
            </div>
            <p className="post-text">{p.text}</p>
          </li>
        ))}
      </ol>
    </aside>
  );
}
