import { useState } from 'react';
import {
  AD_LEVELS, BIZ_COLORS, BIZ_SHARES, BIZ_TYPES, BUYBACK_PREMIUM, INVESTOR_DISCOUNT, MAX_BUSINESSES, MAX_LOCATIONS, MIN_FOUNDER_STAKE, QUALITY,
  QUALITY_IDS, bizType, buyBackShares, closeBusiness, closeValue, companyValue, creditLine, economyFactor, estimateDay, findBiz, fixedCosts,
  formatDate, investInBiz, investorsWilling, lineCost, locationCost, maxSellable, openLocation, playerStake, recentProfit, sellBizShares, setAdBudget, setProduct,
  setQuality, sharePrice, startBusiness, validateStart, type Business, type QualityId,
} from '../engine';
import { useGame } from '../store';
import { Chart, Sparkline } from './Chart';
import { compactMoney, dir, money, money0, pct, signedMoney } from './format';

type Msg = { ok: boolean; text: string } | null;
type Act = { ok: true; message: string } | { ok: false; error: string };

function buzzLabel(a: number): string {
  if (a < 0.35) return 'Hardly anyone';
  if (a < 0.6) return 'Some locals';
  if (a < 0.9) return 'Well known';
  if (a < 1.2) return 'The talk of the town';
  return 'Everyone';
}

function stars(r: number): string {
  return `★ ${r.toFixed(1)}`;
}

function valueChange(b: Business): number {
  const h = b.history;
  return h.length > 1 && h[h.length - 2] > 0 ? h[h.length - 1] / h[h.length - 2] - 1 : 0;
}

function statusText(b: Business): string {
  return b.status === 'bankrupt' ? 'Bankrupt' : b.status === 'closed' ? 'Closed' : '';
}

function pctOf(n: number, digits = 0): string {
  return pct(n, digits).replace('+', '');
}

// ---------- List of businesses (left column) ----------

export function BizList({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const list = g.state.business.list;
  const open = list.filter((b) => b.status === 'open');
  const ended = list.filter((b) => b.status !== 'open').sort((a, b) => (b.endedDay ?? 0) - (a.endedDay ?? 0));
  const pick = (t: string | null) => { g.selectBiz(t); onPick?.(); };

  return (
    <nav className="board" aria-label="Your businesses">
      <div className="coin-list-head">
        <h2 className="panel-title">Businesses</h2>
        <button className="launch-btn biz-start-btn" aria-current={g.selectedBiz === null ? 'true' : undefined} onClick={() => pick(null)}>
          + Start a business
        </button>
      </div>
      <BizGroup title="Yours" list={open} onPick={pick} empty="You don't run anything yet. Start a business and see if it sells." />
      {ended.length > 0 && <BizGroup title="Closed and bust" list={ended} onPick={pick} />}
    </nav>
  );
}

function BizGroup({ title, list, onPick, empty }: { title: string; list: Business[]; onPick: (t: string) => void; empty?: string }) {
  const g = useGame();
  return (
    <section className="board-sector">
      <h3 className="board-sector-name" style={{ ['--sector' as string]: 'var(--biz)' }}>{title}</h3>
      <ul>
        {list.map((b) => {
          const ch = valueChange(b);
          return (
            <li key={b.ticker}>
              <button className="board-row coin-row" aria-current={g.selectedBiz === b.ticker ? 'true' : undefined} onClick={() => onPick(b.ticker)}>
                <span className="board-ticker"><span className="biz-dot" style={{ background: b.color }} aria-hidden="true" />{b.ticker}</span>
                <span className="board-name">{b.name}</span>
                <Sparkline values={b.history.length > 1 ? b.history.slice(-22) : [b.history[0] ?? 0, b.history[0] ?? 0]} />
                <span className="board-price">{b.status === 'open' ? compactMoney(companyValue(b)) : '$0'}</span>
                {b.status === 'open'
                  ? <span className={`board-change ${dir(ch)}`}>{pct(ch, 0)}</span>
                  : <span className={`board-change coin-status ${b.status === 'bankrupt' ? 'rugged' : ''}`}>{statusText(b)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && empty && <p className="empty coin-empty">{empty}</p>}
    </section>
  );
}

// ---------- One business (main column) ----------

export function BizPanel() {
  const g = useGame();
  const b = g.selectedBiz ? findBiz(g.state, g.selectedBiz) : undefined;
  if (!b) return <StartPanel />;
  return <BizView key={b.ticker} b={b} />;
}

function BizView({ b }: { b: Business }) {
  const g = useGame();
  const s = g.state;
  const t = bizType(b.type);
  const open = b.status === 'open';
  const values = b.history.slice(-252);
  const startDay = s.day - values.length + 1;
  const ch = valueChange(b);
  const age = s.day - b.startDay;
  const markers = s.business.log
    .filter((n) => n.ticker === b.ticker && n.tone !== 'neutral' && !n.text.startsWith('Payday') && n.day >= startDay)
    .map((n) => ({ day: n.day, tone: n.tone, headline: n.text }));
  const month = recentProfit(b);
  const stake = playerStake(b);

  return (
    <article className="stock biz" aria-labelledby="biz-title">
      <header className="stock-head">
        <div className="badge" style={{ ['--sector' as string]: b.color }}>
          <span className="badge-ticker biz-badge" id="biz-title">{b.ticker}</span>
        </div>
        <div className="stock-id">
          <div className="stock-name">{b.name}</div>
          <div className="stock-sector">
            {t.name}, {b.locations} {b.locations === 1 ? 'location' : 'locations'}, {age === 0 ? 'opened today' : `open ${age} ${age === 1 ? 'day' : 'days'}`}
            {!open && <> · <span className="down">{statusText(b)}</span></>}
          </div>
        </div>
        <div className="stock-quote">
          <div className="stock-price">{open ? compactMoney(companyValue(b)) : '$0'}</div>
          <div className={`stock-change ${dir(ch)}`}>
            {open ? <>{pct(ch)} today · {b.listed ? 'market value' : 'what investors would pay'}</> : b.status === 'bankrupt' ? 'Bankrupt. The shares are worthless.' : 'Closed for good.'}
          </div>
        </div>
      </header>

      <div className="coin-chart">
        {values.length > 1 ? (
          <Chart label={`${b.name} company value`} values={values} startDay={startDay} markers={markers} format={compactMoney} />
        ) : (
          <p className="empty">Opened today. The chart starts once the first day of trading closes.</p>
        )}
      </div>

      <div className="stock-body">
        <section className="facts" aria-label="Business numbers">
          <dl>
            <div><dt>Sales today</dt><dd>{money0(b.revenueToday)}</dd></div>
            <div><dt>Profit today</dt><dd className={dir(b.profitToday)}>{signedMoney(Math.round(b.profitToday)).replace('.00', '')}</dd></div>
            <div><dt>Profit a day, last 4 weeks</dt><dd className={dir(month)}>{signedMoney(Math.round(month)).replace('.00', '')}</dd></div>
            <div>
              <dt>In the bank</dt>
              <dd className={b.treasury < 0 ? 'down' : ''}>{money0(b.treasury)}</dd>
            </div>
            <div><dt>Rating</dt><dd className="biz-stars">{stars(b.rating)}</dd></div>
            <div><dt>Who knows you</dt><dd>{buzzLabel(b.awareness)}</dd></div>
            <div><dt>You own</dt><dd>{open ? pctOf(stake, stake < 1 ? 1 : 0) : '—'}</dd></div>
            <div><dt>Paid out to you</dt><dd>{money0(b.takenOut)}</dd></div>
            <div><dt>Costs a day before sales</dt><dd>{money0(fixedCosts(b))}</dd></div>
          </dl>
          {open && b.treasury < 0 && (
            <p className="position down">
              You're running on the bank's money. If the overdraft passes {money0(creditLine(b))} the business goes bankrupt. Put cash in, cut costs or fix your prices.
            </p>
          )}
        </section>
        <div className="coin-side">
          {open && <RunIt b={b} />}
          {open && <Shares b={b} />}
          {!open && (
            <p className="position">
              {b.name} {b.status === 'bankrupt' ? 'went bankrupt' : 'closed'} on {formatDate(b.endedDay ?? s.day, { month: 'short', day: 'numeric', year: 'numeric' })}.
              {' '}You put in {money0(b.putIn)} and took out {money0(b.takenOut)}, <span className={dir(b.takenOut - b.putIn)}>{signedMoney(b.takenOut - b.putIn)}</span> overall.
            </p>
          )}
        </div>
      </div>
      {open && <Products b={b} />}
    </article>
  );
}

/** The product table: what's on sale, what it costs you, what you charge, and how it sold. */
function Products({ b }: { b: Business }) {
  const g = useGame();
  const s = g.state;
  const t = bizType(b.type);
  const q = QUALITY[b.quality];
  const [msg, setMsg] = useState<Msg>(null);
  const expected = estimateDay(b, economyFactor(s));

  function act(r: Act) {
    setMsg(r.ok ? null : { ok: false, text: r.error });
    g.changed();
  }

  return (
    <section className="biz-products" aria-label="Products">
      <h3 className="dev-title">What you sell</h3>
      <p className="ticket-note">Each product line costs {money0(lineCost(t) * b.locations)} a day to keep stocked. Price changes start at the next close.</p>
      <div className="table-wrap">
        <table className="biz-table">
          <thead>
            <tr><th>Sell</th><th>Product</th><th>Your price</th><th>Costs you</th><th>Sold today</th><th>Profit today</th></tr>
          </thead>
          <tbody>
            {t.products.map((d) => {
              const line = b.products[d.id];
              const price = d.basePrice * line.priceMult;
              const trend = line.trend > 0.25 ? 'Hot' : line.trend < -0.25 ? 'Cold' : '';
              return (
                <tr key={d.id} className={line.on ? '' : 'off'}>
                  <td>
                    <input
                      type="checkbox"
                      checked={line.on}
                      aria-label={`Sell ${d.name}`}
                      onChange={(e) => act(setProduct(s, b.ticker, d.id, { on: e.target.checked }))}
                    />
                  </td>
                  <td>
                    {d.name}
                    {trend && <small className={trend === 'Hot' ? 'up' : 'down'}> {trend}</small>}
                  </td>
                  <td>
                    <div className="price-ctl">
                      <button type="button" aria-label={`Lower the price of ${d.name}`} disabled={!line.on || line.priceMult <= 0.5}
                        onClick={() => act(setProduct(s, b.ticker, d.id, { priceMult: line.priceMult - 0.05 }))}>−</button>
                      <span className="price-val">
                        {money(price)}
                        <small className={line.priceMult === 1 ? 'muted' : dir(line.priceMult - 1)}>{line.priceMult === 1 ? 'usual' : pct(line.priceMult - 1, 0)}</small>
                      </span>
                      <button type="button" aria-label={`Raise the price of ${d.name}`} disabled={!line.on || line.priceMult >= 2.5}
                        onClick={() => act(setProduct(s, b.ticker, d.id, { priceMult: line.priceMult + 0.05 }))}>+</button>
                    </div>
                  </td>
                  <td>{money(d.unitCost * q.unitCost * (b.costShock.days > 0 ? b.costShock.mult : 1))}</td>
                  <td>{line.on ? line.sold.toLocaleString('en-US') : '—'}</td>
                  <td className={line.on ? dir(line.profit) : ''}>{line.on ? signedMoney(Math.round(line.profit)).replace('.00', '') : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={`ticket-note ${expected.profit < 0 ? 'down' : ''}`}>
        With these settings an ordinary day brings in about {money0(expected.revenue)} and {expected.profit >= 0 ? 'makes' : 'loses'} about {money0(Math.abs(expected.profit))}.
        {expected.turnedAway > 1 && <> You're full: about {Math.round(expected.turnedAway)} customers a day get turned away.</>}
      </p>
      {msg && <p className="ticket-msg err" role="status">{msg.text}</p>}
    </section>
  );
}

/** Quality, ads, new locations, cash in. */
function RunIt({ b }: { b: Business }) {
  const g = useGame();
  const s = g.state;
  const [msg, setMsg] = useState<Msg>(null);
  const [cashIn, setCashIn] = useState('5000');
  const locCost = locationCost(b);

  function act(r: Act) {
    setMsg({ ok: r.ok, text: r.ok ? r.message : r.error });
    g.changed();
  }

  return (
    <section className="ticket dev-tools biz-tools" aria-label="Run the business">
      <h3 className="dev-title">Run it</h3>
      <div className="field">
        <span>Quality</span>
        <div className="seg small" role="group" aria-label="Quality">
          {QUALITY_IDS.map((id) => (
            <button key={id} type="button" aria-pressed={b.quality === id} onClick={() => act(setQuality(s, b.ticker, id))}>{QUALITY[id].name}</button>
          ))}
        </div>
        <small className="ticket-note">{QUALITY[b.quality].blurb}</small>
      </div>
      <div className="field">
        <span>Ads a day</span>
        <div className="quick" role="group" aria-label="Ad budget">
          {AD_LEVELS.map((n) => (
            <button key={n} type="button" aria-pressed={b.adBudget === n} onClick={() => act(setAdBudget(s, b.ticker, n))}>{n === 0 ? 'None' : compactMoney(n)}</button>
          ))}
        </div>
      </div>
      <button className="dev-btn" disabled={b.locations >= MAX_LOCATIONS} onClick={() => act(openLocation(s, b.ticker))}>
        {b.locations >= MAX_LOCATIONS ? 'No room for more locations' : `Open another location (${money0(locCost)})`}
      </button>
      <form className="field" onSubmit={(e) => { e.preventDefault(); act(investInBiz(s, b.ticker, Number(cashIn))); }}>
        <span>Put cash in for new shares</span>
        <div className="field-row">
          <input inputMode="decimal" value={cashIn} aria-label="Amount to put in" onChange={(e) => setCashIn(e.target.value.replace(/[^0-9.]/g, ''))} />
          <button className="dev-btn" disabled={!(Number(cashIn) > 0)}>Put in</button>
        </div>
      </form>
      {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    </section>
  );
}

/** Sell part of the company to investors, buy it back, or shut it down. */
function Shares({ b }: { b: Business }) {
  const g = useGame();
  const s = g.state;
  const [share, setShare] = useState(0.25);
  const [msg, setMsg] = useState<Msg>(null);
  const [confirm, setConfirm] = useState(false);
  const price = sharePrice(b);
  const stake = playerStake(b);
  const investors = b.totalShares - b.playerShares;
  const sellable = maxSellable(b);
  const shares = Math.min(sellable, Math.floor(b.totalShares * share));
  const proceeds = shares * price * (1 - INVESTOR_DISCOUNT);
  const buyBackCost = investors * price * (1 + BUYBACK_PREMIUM);
  const closePay = closeValue(b);

  function act(r: Act) {
    setMsg({ ok: r.ok, text: r.ok ? r.message : r.error });
    g.changed();
  }

  return (
    <section className="ticket biz-shares" aria-label="Shares">
      <h3 className="dev-title">Shares</h3>
      <p className="ticket-note">
        {b.listed
          ? `${b.ticker} is public. Investors own ${pctOf(investors / b.totalShares, 1)}, and the share price moves every day with profits and mood.`
          : `You own all ${BIZ_SHARES.toLocaleString('en-US')} shares. Sell some to investors to cash out part of what it's worth. You keep getting your share of every payday.`}
      </p>
      <div className="ticket-sum"><span>Share price</span><strong>{money(price)}</strong></div>
      {sellable > 0 && !investorsWilling(b) ? (
        <p className="ticket-note down">Investors want to see profits before they buy in. Get the last two weeks into the black first.</p>
      ) : sellable > 0 ? (
        <>
          <div className="quick" role="group" aria-label="How much of the company to sell">
            {[0.1, 0.25, 0.5].map((f) => (
              <button type="button" key={f} aria-pressed={share === f} onClick={() => setShare(f)}>{pctOf(f)}</button>
            ))}
            <button type="button" aria-pressed={share === 1} onClick={() => setShare(1)}>Max</button>
          </div>
          <div className="ticket-sum"><span>Investors pay you</span><strong>{money0(proceeds)}</strong></div>
          <p className="ticket-note">
            You'd keep {pctOf((b.playerShares - shares) / b.totalShares, 1)}. Investors pay {INVESTOR_DISCOUNT * 100}% under the share price. Founders keep at least {MIN_FOUNDER_STAKE * 100}%.
          </p>
          <button className="ticket-go" disabled={shares <= 0} onClick={() => act(sellBizShares(s, b.ticker, shares))}>
            {b.listed ? 'Sell shares' : `Take ${b.ticker} public`}
          </button>
        </>
      ) : (
        <p className="ticket-note">You're down to the {MIN_FOUNDER_STAKE * 100}% founders keep. You still get {pctOf(stake, 0)} of every payday.</p>
      )}
      {investors > 0 && (
        <button className="dev-btn" disabled={buyBackCost > s.cash} onClick={() => act(buyBackShares(s, b.ticker, investors))}>
          Buy back every investor share ({money0(buyBackCost)})
        </button>
      )}
      {!confirm ? (
        <button className="rug-btn" onClick={() => setConfirm(true)}>Close the business…</button>
      ) : (
        <div className="confirm rug-confirm" role="alertdialog" aria-labelledby="close-q">
          <p id="close-q">
            Shut {b.name} down for good? The gear gets sold off at half price and what's left is split by shares. You'd get <strong>{money0(closePay)}</strong>.
          </p>
          <div className="rug-actions">
            <button
              className="rug-btn solid"
              onClick={() => {
                const r = closeBusiness(s, b.ticker);
                if (r.ok) g.toast({ tone: 'neutral', title: `${b.name} closed`, detail: r.message });
                else setMsg({ ok: false, text: r.error });
                setConfirm(false);
                g.changed();
              }}
            >
              Close it
            </button>
            <button className="link-btn" onClick={() => setConfirm(false)}>Keep it open</button>
          </div>
        </div>
      )}
      {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
    </section>
  );
}

// ---------- Start form ----------

function suggestTicker(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z ]/g, '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1 || words[0].length >= 3) return words[0].slice(0, 4);
  return words.map((w) => w[0]).join('').slice(0, 5).padEnd(2, words[0][1] ?? 'X');
}

function StartPanel() {
  const g = useGame();
  const s = g.state;
  const [type, setType] = useState(BIZ_TYPES[0].id);
  const [name, setName] = useState('');
  const [ticker, setTicker] = useState('');
  const [tickerEdited, setTickerEdited] = useState(false);
  const [color, setColor] = useState(BIZ_COLORS[0]);
  const [quality, setQ] = useState<QualityId>('standard');
  const [products, setProducts] = useState<string[]>(BIZ_TYPES[0].products.map((p) => p.id));
  const [msg, setMsg] = useState<Msg>(null);
  const t = bizType(type);
  const shownTicker = tickerEdited ? ticker : suggestTicker(name);
  const input = { name, ticker: shownTicker, color, type, quality, products };
  const problem = name ? validateStart(s, input) : null;
  const openCount = s.business.list.filter((b) => b.status === 'open').length;

  function pickType(id: string) {
    setType(id);
    setProducts(bizType(id).products.map((p) => p.id));
    setMsg(null);
  }

  function toggle(id: string) {
    setProducts((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
    setMsg(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = startBusiness(s, input);
    if (!r.ok) {
      setMsg({ ok: false, text: r.error });
      g.changed();
      return;
    }
    g.toast({ tone: 'goal', title: `${name.trim()} is open`, detail: 'Customers start showing up at the next close. Watch the first few weeks: it takes time for word to spread.' });
    g.selectBiz(shownTicker.trim().toUpperCase());
  }

  return (
    <article className="launch biz-start" aria-labelledby="start-title">
      <header className="launch-head">
        <div className="badge" style={{ ['--sector' as string]: color }}>
          <span className="badge-ticker biz-badge" id="start-title">{shownTicker || 'YOURS'}</span>
        </div>
        <div>
          <h2 className="stock-name">Start a business</h2>
          <p className="stock-sector">Pick what you sell, set your prices, and find out if anyone buys.</p>
        </div>
      </header>

      <form onSubmit={submit} aria-label="Start a business">
        <fieldset className="biz-types">
          <legend className="dev-title">What kind of business?</legend>
          {BIZ_TYPES.map((bt) => (
            <label key={bt.id} className={`biz-type ${type === bt.id ? 'picked' : ''}`}>
              <input type="radio" name="biz-type" value={bt.id} checked={type === bt.id} onChange={() => pickType(bt.id)} />
              <strong>{bt.name}</strong>
              <span className="biz-type-cost">{money0(bt.startCost)} to open</span>
              <span className="biz-type-blurb">{bt.blurb}</span>
            </label>
          ))}
        </fieldset>

        <div className="stock-body">
          <section aria-label="Products and quality">
            <fieldset className="biz-pick">
              <legend className="dev-title">What it sells</legend>
              {t.products.map((d) => (
                <label key={d.id} className="biz-check">
                  <input type="checkbox" checked={products.includes(d.id)} onChange={() => toggle(d.id)} />
                  <span>{d.name}</span>
                  <small className="muted">sells for {money(d.basePrice)}, costs you {money(d.unitCost)}</small>
                </label>
              ))}
            </fieldset>
            <fieldset className="biz-pick">
              <legend className="dev-title">Quality</legend>
              <div className="seg small" role="group" aria-label="Quality">
                {QUALITY_IDS.map((id) => (
                  <button key={id} type="button" aria-pressed={quality === id} onClick={() => setQ(id)}>{QUALITY[id].name}</button>
                ))}
              </div>
              <p className="ticket-note">{QUALITY[quality].blurb}</p>
            </fieldset>
            <ol className="launch-how biz-how">
              <li><strong>Every day</strong> customers buy based on your prices, quality, rating and how many people know you. Ads spread the word.</li>
              <li><strong>Every Friday</strong> cash the business doesn't need gets paid out to whoever owns the shares.</li>
              <li><strong>Sell shares</strong> to investors to cash out early. You keep a stake and your cut of every payday.</li>
              <li><strong>If it runs dry</strong> the bank covers you for a while. Past that, it goes bankrupt and the shares are worth nothing.</li>
            </ol>
          </section>

          <div className="ticket buy biz-name">
            <label className="field">
              <span>Business name</span>
              <input value={name} maxLength={28} placeholder="Bean There" onChange={(e) => { setName(e.target.value); setMsg(null); }} />
            </label>
            <label className="field">
              <span>Ticker (2 to 5 letters)</span>
              <input value={shownTicker} maxLength={5} placeholder="BEAN"
                onChange={(e) => { setTicker(e.target.value.toUpperCase().replace(/[^A-Z]/g, '')); setTickerEdited(true); setMsg(null); }} />
            </label>
            <div className="field">
              <span>Color</span>
              <div className="swatches" role="radiogroup" aria-label="Badge color">
                {BIZ_COLORS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className="swatch" style={{ background: c }} onClick={() => setColor(c)} />
                ))}
              </div>
            </div>
            <div className="ticket-sum"><span>Costs to open</span><strong>{money0(t.startCost)}</strong></div>
            <p className="ticket-note">
              {money0(t.startCost * 0.6)} goes into fittings and gear, {money0(t.startCost * 0.4)} stays in the business bank account. You have {money0(s.cash)} in cash.
            </p>
            <button className="ticket-go" disabled={!name || openCount >= MAX_BUSINESSES}>Open {name.trim() || 'it'}</button>
            {(msg || problem) && <p className="ticket-msg err" role="status">{msg?.text ?? problem}</p>}
          </div>
        </div>
      </form>
    </article>
  );
}

// ---------- Stakes and record (account pane) ----------

const TABS = ['Stakes', 'Your record'] as const;

export function BizAccount({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Stakes');
  const open = g.state.business.list.filter((b) => b.status === 'open').length;
  return (
    <section className="portfolio" aria-label="Your businesses">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t}
            {t === 'Stakes' && open > 0 && <span className="count">{open}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="tabpanel">
        {tab === 'Stakes' && <Stakes onPick={onPick} />}
        {tab === 'Your record' && <Record />}
      </div>
    </section>
  );
}

function Stakes({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const list = g.state.business.list;
  if (list.length === 0) return <p className="empty">Businesses you start will be listed here, with what you've put in and taken out.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Business</th><th>You own</th><th>Your stake is worth</th><th>Put in</th><th>Taken out</th><th>Gain</th></tr></thead>
        <tbody>
          {list.slice().reverse().map((b) => {
            const worth = b.status === 'open' ? b.playerShares * sharePrice(b) : 0;
            const gain = worth + b.takenOut - b.putIn;
            return (
              <tr key={b.ticker}>
                <td><button className="row-link" onClick={() => { g.selectBiz(b.ticker); onPick?.(); }}>{b.ticker}</button> <small className="muted">{statusText(b) || b.name}</small></td>
                <td>{b.status === 'open' ? pctOf(playerStake(b), 1) : '—'}</td>
                <td>{money0(worth)}</td>
                <td>{money0(b.putIn)}</td>
                <td>{money0(b.takenOut)}</td>
                <td className={dir(gain)}>{signedMoney(Math.round(gain)).replace('.00', '')} <small>{b.putIn > 0 ? pct(gain / b.putIn, 0) : ''}</small></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Record() {
  const g = useGame();
  const bs = g.state.business;
  const bust = bs.list.filter((b) => b.status === 'bankrupt').length;
  const lifetime = bs.list.reduce((sum, b) => sum + b.lifetimeProfit, 0);
  return (
    <section className="facts coin-record" aria-label="Your record as a founder">
      <dl>
        <div><dt>Businesses started</dt><dd>{bs.started}</dd></div>
        <div><dt>Went bankrupt</dt><dd className={bust > 0 ? 'down' : ''}>{bust}</dd></div>
        <div><dt>Taken public</dt><dd>{bs.list.filter((b) => b.listed).length}</dd></div>
        <div><dt>Paydays to you</dt><dd>{money0(bs.paidToYou)}</dd></div>
        <div><dt>Profit made, all businesses</dt><dd className={dir(lifetime)}>{signedMoney(Math.round(lifetime)).replace('.00', '')}</dd></div>
        <div><dt>In business now</dt><dd>{money0(bs.list.reduce((sum, b) => sum + (b.status === 'open' ? b.playerShares * sharePrice(b) : 0), 0))}</dd></div>
      </dl>
    </section>
  );
}

// ---------- Business log (right column) ----------

export function BizLog({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const s = g.state;
  const items = s.business.log.slice(-80).reverse();
  return (
    <aside className="news" aria-label="Business log">
      <div className="news-head">
        <h2 className="panel-title">Business log</h2>
      </div>
      {items.length === 0 && <p className="empty news-empty">Fads, reviews, paydays and trouble at your businesses show up here.</p>}
      <ol className="news-list">
        {items.map((n) => (
          <li key={n.id} className={`news-item post ${n.tone} ${n.day === s.day ? 'fresh' : ''}`}>
            <div className="news-meta">
              <time>{n.day === s.day ? 'Today' : formatDate(n.day, { month: 'short', day: 'numeric' })}</time>
              {findBiz(s, n.ticker) && <button className="chip" onClick={() => { g.selectBiz(n.ticker); onPick?.(); }}>{n.ticker}</button>}
            </div>
            <p className="post-text">{n.text}</p>
          </li>
        ))}
      </ol>
    </aside>
  );
}
