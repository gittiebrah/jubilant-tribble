import { useState } from 'react';
import {
  CATEGORIES, LUX_ITEMS, PARTY_COOLDOWN, REPO_HAIRCUT, STATUS_TIERS, TRADING_DAYS, buyLux, dailyUpkeep, daysUntilParty, formatDate, lifestylePerks, lifestyleValue, partyCost,
  partyVenues, resaleValue, sellLux, statusPoints, statusTier, throwParty, type LuxItemDef, type OwnedLux, type Perks,
} from '../engine';
import { useGame } from '../store';
import { dir, money, money0, pct } from './format';

type Msg = { ok: boolean; text: string } | null;

export function LifestylePage() {
  return (
    <div className="jobs lux">
      <div className="jobs-side">
        <Status />
        <Party />
        <LuxLog />
      </div>
      <Showroom />
    </div>
  );
}

/** Short tags for what an item does, e.g. "+15% coin hype". */
export function perkTags(p: Partial<Perks>): string[] {
  const out: string[] = [];
  if (p.coinHype) out.push(`+${Math.round(p.coinHype * 100)}% hype on your coins`);
  if (p.kolDiscount) out.push(`${Math.round(p.kolDiscount * 100)}% off influencers`);
  if (p.hireOdds) out.push(`+${Math.round(p.hireOdds * 100)}% interview odds`);
  if (p.review) out.push('Better job reviews');
  if (p.bizDemand) out.push(`+${Math.round(p.bizDemand * 100)}% business customers`);
  return out;
}

function Status() {
  const g = useGame();
  const s = g.state;
  const pts = statusPoints(s);
  const tier = statusTier(pts);
  const prevMin = STATUS_TIERS[tier.index].min;
  const progress = tier.next ? (pts - prevMin) / (tier.next.min - prevMin) : 1;
  const upkeep = dailyUpkeep(s);
  const perks = lifestylePerks(s);
  const tags = perkTags(perks);
  const owned = s.lifestyle.owned.length;

  return (
    <section className="job-card lux-status" aria-labelledby="lux-title">
      <h2 className="panel-title" id="lux-title">Your status</h2>
      <div className="job-head">
        <div className="job-name">{tier.name}</div>
        <div className="job-where">{pts} status points · {owned === 0 ? 'you own nothing fancy yet' : `${owned} ${owned === 1 ? 'thing' : 'things'} owned`}</div>
      </div>
      <div className="payday">
        <div className="payday-row">
          <span>{tier.next ? `Next: ${tier.next.name}` : 'Top of the ladder'}</span>
          <span>{tier.next ? `${tier.next.min - pts} points to go` : ''}</span>
        </div>
        <div className="payday-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, progress * 100)}%` }} /></div>
      </div>
      <dl className="job-facts">
        <div><dt>Upkeep</dt><dd className={upkeep > 0 ? 'down' : ''}>{money0(upkeep)}/day</dd></div>
        <div><dt>Upkeep a year</dt><dd>{money0(upkeep * TRADING_DAYS)}</dd></div>
        <div><dt>Resale value</dt><dd>{money0(lifestyleValue(s))}</dd></div>
        <div><dt>Spent so far</dt><dd>{money0(s.lifestyle.spent)}</dd></div>
        <div><dt>Upkeep paid</dt><dd>{money0(s.lifestyle.upkeepPaid)}</dd></div>
        <div><dt>Buzz</dt><dd className={s.lifestyle.buzz > 0.05 ? 'up' : ''}>{s.lifestyle.buzz > 0.05 ? `${Math.round(s.lifestyle.buzz * 100)}%` : 'Quiet'}</dd></div>
      </dl>
      <div className="lux-perks">
        <strong>Perks right now</strong>
        {tags.length ? (
          <ul className="job-tags">{tags.map((t) => <li key={t} className="perk">{t}</li>)}</ul>
        ) : (
          <p className="muted">Buy something to start earning perks. A good watch or a car helps you land jobs; flashy toys pump your meme coins; big homes and a jet bring customers to your businesses.</p>
        )}
      </div>
      <p className="job-note muted">
        Upkeep comes out of your cash every trading day. If you can't pay it, the bank repossesses your costliest thing and sells it for {Math.round(REPO_HAIRCUT * 100)}% of its value.
      </p>
    </section>
  );
}

function Party() {
  const g = useGame();
  const s = g.state;
  const [msg, setMsg] = useState<Msg>(null);
  const venue = partyVenues(s)[0];
  const wait = daysUntilParty(s);
  const cost = venue ? partyCost(venue) : 0;

  return (
    <section className="job-app lux-party" aria-labelledby="party-title">
      <strong id="party-title">Throw a party</strong>
      {venue ? (
        <>
          <span className="muted">
            Host at your {venue.name.toLowerCase()} for {money0(cost)}. Guests post about it, so your coins get hype, your businesses get noticed and your boss hears good things.
            The buzz fades over a few weeks. One party every {PARTY_COOLDOWN} trading days.
          </span>
          <button
            className="apply-btn"
            disabled={wait > 0 || cost > s.cash}
            onClick={() => {
              const r = throwParty(s);
              setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
              g.changed();
            }}
          >
            {wait > 0 ? `Next party in ${wait} ${wait === 1 ? 'day' : 'days'}` : `Throw a party (${money0(cost)})`}
          </button>
          {msg && <span className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</span>}
        </>
      ) : (
        <span className="muted">You need somewhere to host: a penthouse, a mansion, a private island or a superyacht.</span>
      )}
    </section>
  );
}

function LuxLog() {
  const g = useGame();
  const log = g.state.lifestyle.log.slice().reverse().slice(0, 8);
  return (
    <section className="career" aria-labelledby="lux-log-title">
      <h2 className="panel-title" id="lux-log-title">The good life</h2>
      {log.length === 0 ? (
        <p className="empty">Purchases, parties, repair bills and viral moments will show up here.</p>
      ) : (
        <ul className="career-log">
          {log.map((e) => (
            <li key={e.id} className={e.tone}>
              <span className="career-date">{formatDate(e.day, { month: 'short', day: 'numeric' })}</span>
              <span><strong>{e.title}</strong> <span className="muted">{e.detail}</span></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function valueTrend(d: LuxItemDef): string {
  if (d.drift > 0.01) return `Tends to gain ${Math.round(d.drift * 100)}% a year`;
  if (d.drift < -0.01) return `Loses about ${Math.round(-d.drift * 100)}% a year`;
  return 'Holds its value';
}

function Showroom() {
  const g = useGame();
  const s = g.state;
  const [msg, setMsg] = useState<Msg>(null);

  function act(r: { ok: true; message: string; event?: { title: string; detail: string } } | { ok: false; error: string }) {
    setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
    if (r.ok && r.event) g.toast({ tone: 'neutral', title: r.event.title, detail: r.event.detail });
    g.changed();
  }

  return (
    <section className="job-board" aria-labelledby="showroom-title">
      <div className="job-board-head">
        <h2 className="panel-title" id="showroom-title">Showroom</h2>
        {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
      </div>
      {CATEGORIES.map((cat) => (
        <div key={cat.id} className="lux-cat">
          <h3 className="lux-cat-title">{cat.name}</h3>
          <ul className="job-list">
            {LUX_ITEMS.filter((d) => d.category === cat.id).map((d) => {
              const o = s.lifestyle.owned.find((x) => x.id === d.id);
              return <Item key={d.id} d={d} owned={o} onBuy={() => act(buyLux(s, d.id))} onSell={() => act(sellLux(s, d.id))} />;
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

function Item({ d, owned, onBuy, onSell }: { d: LuxItemDef; owned?: OwnedLux; onBuy: () => void; onSell: () => void }) {
  const g = useGame();
  const s = g.state;
  const [confirm, setConfirm] = useState(false);
  const afford = d.price <= s.cash;
  return (
    <li className={`job-post${owned ? ' mine' : ''}${!owned && !afford ? ' locked' : ''}`}>
      <div className="job-post-main">
        <div className="job-post-title">
          <strong>{d.name}</strong>
          <span className="job-post-where">{d.status} status{d.venue ? ' · party venue' : ''}</span>
        </div>
        <p className="job-post-blurb">{d.blurb}</p>
        <ul className="job-tags">
          {perkTags(d.perks).map((t) => <li key={t} className="perk">{t}</li>)}
          <li className={d.drift < -0.01 ? 'risky' : ''}>{valueTrend(d)}</li>
        </ul>
        {owned && <OwnedFacts d={d} o={owned} />}
      </div>
      <div className="job-post-side">
        <div className="job-post-pay">{money0(d.price)}</div>
        <div className="muted job-post-day">{money0(d.upkeepYear)}/year upkeep</div>
        {owned ? (
          confirm ? (
            <>
              <button className="apply-btn" onClick={() => { onSell(); setConfirm(false); }}>Sell for {money0(resaleValue(owned))}</button>
              <button className="link-btn" onClick={() => setConfirm(false)}>Keep it</button>
            </>
          ) : (
            <>
              <span className="job-badge">Yours</span>
              <button className="link-btn" onClick={() => setConfirm(true)}>Sell…</button>
            </>
          )
        ) : (
          <button className="apply-btn" disabled={!afford} title={afford ? undefined : `You need ${money0(d.price)} in cash`} onClick={onBuy}>Buy</button>
        )}
      </div>
    </li>
  );
}

function OwnedFacts({ d, o }: { d: LuxItemDef; o: OwnedLux }) {
  const change = o.value / o.paid - 1;
  return (
    <p className="job-req lux-owned">
      <span>Worth {money0(o.value)} <span className={dir(change)}>{pct(change, 1)}</span></span>
      <span>Sells for {money0(resaleValue(o))} after {Math.round(d.sellFee * 100)}% fees</span>
      <span>Upkeep paid {money(o.upkeepPaid)}</span>
    </p>
  );
}
