import { useState } from 'react';
import {
  CONTACTS, CONTACT_BY_ID, COMPANY_BY_TICKER, callContact, canCall, caseAction, caseSources, contactAvailable, contactRecord, contactRole,
  cooperateCost, formatDate, heatLabel, isBanned, lawyerCost, netWorth, reportTip, settlementCost, tradedAhead, trialPenalty,
  type Tip,
} from '../engine';
import { useGame } from '../store';
import { money0 } from './format';

/** The tip inbox, your contacts and where you stand with the SEC. Lives in the stock account tabs. */
export function Tips({ onPick }: { onPick?: () => void }) {
  const g = useGame();
  const s = g.state;
  const ins = s.insider;
  const open = ins.tips.filter((t) => t.status === 'open').reverse();
  const done = ins.tips.filter((t) => t.status !== 'open').slice(-8).reverse();

  return (
    <div className="tips">
      <div className="tips-main">
        <Sec />
        <section aria-labelledby="tips-open">
          <h3 id="tips-open" className="tips-h">Tips you're sitting on</h3>
          {open.length === 0 ? (
            <p className="empty">No open tips. Contacts call when they hear something, or you can pay one for a tip below.</p>
          ) : (
            <ul className="tip-list">
              {open.map((t) => <TipCard key={t.id} tip={t} onPick={onPick} />)}
            </ul>
          )}
        </section>
        {done.length > 0 && (
          <section aria-labelledby="tips-done">
            <h3 id="tips-done" className="tips-h">How recent tips turned out</h3>
            <ul className="tip-done">
              {done.map((t) => (
                <li key={t.id}>
                  <span className={`tip-result ${t.status}`}>{t.status === 'hit' ? 'Came true' : 'Nothing'}</span>
                  <span><strong>{t.ticker}</strong> from {CONTACT_BY_ID[t.contactId]?.name}: {t.text}</span>
                  {(t.profit ?? 0) > 0 && <span className="up">{money0(t.profit!)}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <Contacts />
    </div>
  );
}

function TipCard({ tip, onPick }: { tip: Tip; onPick?: () => void }) {
  const g = useGame();
  const s = g.state;
  const c = CONTACT_BY_ID[tip.contactId];
  const ahead = tradedAhead(s, tip);
  const [asking, setAsking] = useState(false);

  return (
    <li className={`tip-card ${tip.illegal ? 'inside' : 'chatter'}`}>
      <div className="tip-meta">
        <span className="tip-from">{c?.name}</span>
        <TierTag illegal={tip.illegal} />
        <span className="muted">{formatDate(tip.day, { month: 'short', day: 'numeric' })}</span>
      </div>
      <p className="tip-text">“{tip.text}”</p>
      <div className="tip-foot">
        <button className="chip" onClick={() => { g.select(tip.ticker); onPick?.(); }}>{tip.ticker}</button>
        <span className={tip.tone === 'good' ? 'up' : 'down'}>{tip.tone === 'good' ? 'Says it will jump' : 'Says it will drop'}</span>
        <span className="muted">by {formatDate(tip.byDay, { month: 'short', day: 'numeric' })}</span>
        {ahead > 0 && <span className="tip-acted">You {tip.tone === 'good' ? 'bought' : 'sold'} {ahead.toLocaleString('en-US')} since</span>}
      </div>
      {tip.illegal && !tip.reported && (
        asking ? (
          <div className="confirm">
            <p>Report this tip to the SEC? {c?.name} will never talk to you again. If it turns out true and you didn't trade on it, you get a reward.</p>
            <div className="rug-actions">
              <button className="dev-btn" onClick={() => { reportTip(s, tip.id); setAsking(false); g.changed(); }}>Report it</button>
              <button className="link-btn" onClick={() => setAsking(false)}>Keep it quiet</button>
            </div>
          </div>
        ) : (
          <button className="link-btn" onClick={() => setAsking(true)}>Report to the SEC</button>
        )
      )}
      {tip.reported && <p className="tip-reported">Reported to the SEC. Don't trade on it now.</p>}
    </li>
  );
}

function TierTag({ illegal }: { illegal: boolean }) {
  return illegal
    ? <span className="tier inside" title="Material non-public information. Trading on it is a crime.">Inside info</span>
    : <span className="tier chatter" title="Rumors and research. Legal to trade on, often wrong.">Street chatter</span>;
}

function Sec() {
  const g = useGame();
  const s = g.state;
  const ins = s.insider;
  const cs = ins.case;
  const heat = heatLabel(ins.heat);
  const [msg, setMsg] = useState<string | null>(null);

  function act(a: 'settle' | 'cooperate' | 'lawyer') {
    const res = caseAction(s, a);
    setMsg(res.ok ? null : res.error);
    g.changed();
  }

  return (
    <section className={`sec ${cs ? 'open' : ''}`} aria-labelledby="sec-title">
      <div className="sec-head">
        <h3 id="sec-title" className="tips-h">SEC</h3>
        <span className={`sec-label ${heat.tone}`}>{cs ? 'Under investigation' : heat.label}</span>
      </div>
      <div className="heat" title={`Heat ${Math.round(ins.heat)} of 100`}>
        <span className="heat-bar"><span style={{ width: `${Math.min(100, ins.heat)}%` }} /></span>
        <span className="muted">{cs ? `Case covers ${cs.incidents.length} flagged ${cs.incidents.length === 1 ? 'trade' : 'trades'}` : ins.incidents.length > 0 ? `${ins.incidents.length} flagged ${ins.incidents.length === 1 ? 'trade' : 'trades'}` : 'Nothing flagged'}</span>
      </div>
      {isBanned(s) && (
        <p className="sec-ban">Barred from buying stocks until {formatDate(ins.banUntil, { month: 'short', day: 'numeric', year: 'numeric' })}. You can still sell.</p>
      )}
      {cs ? (
        <div className="sec-case">
          <p>
            Opened {formatDate(cs.openedDay, { month: 'short', day: 'numeric' })}. The verdict comes on{' '}
            <strong>{formatDate(cs.decideDay, { month: 'short', day: 'numeric' })}</strong>. {money0(cs.exposure)} in profits is under review,
            and their case looks <strong>{cs.strength > 0.6 ? 'strong' : cs.strength > 0.35 ? 'decent' : 'weak'}</strong>
            {' '}({Math.round(cs.strength * 100)}% chance they win{cs.lawyer ? ', with your lawyer' : ''}).
          </p>
          <p className="muted">Lose at trial and you pay {money0(trialPenalty(cs))} and can't buy stocks for three months.</p>
          <div className="sec-actions">
            <button className="dev-btn" onClick={() => act('settle')}>Settle for {money0(settlementCost(cs))}</button>
            {!cs.lawyer && <button className="dev-btn" onClick={() => act('lawyer')}>Hire a lawyer ({money0(lawyerCost(cs))})</button>}
            {caseSources(cs).length > 0 && (
              <button className="rug-btn" onClick={() => act('cooperate')}>
                Name your source for {money0(cooperateCost(cs))}
              </button>
            )}
          </div>
          <p className="muted small">Or do nothing and wait for the verdict.</p>
          {msg && <p className="ticket-msg err">{msg}</p>}
        </div>
      ) : (
        <p className="muted small">
          Trading on inside info before the news breaks gets flagged. The more you make, the hotter it gets. Rug pulls count too. Heat cools off over a few months.
        </p>
      )}
      {(ins.finesPaid > 0 || ins.tipProfit > 0) && (
        <p className="sec-totals">Made on tips: <strong className="up">{money0(ins.tipProfit)}</strong>. Paid to the SEC: <strong className="down">{money0(ins.finesPaid)}</strong>.</p>
      )}
    </section>
  );
}

function Contacts() {
  const g = useGame();
  const s = g.state;
  const worth = netWorth(s);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function call(id: string) {
    const res = callContact(s, id, worth);
    setMsg(res.ok ? { ok: true, text: `${CONTACT_BY_ID[id].name} gave you a tip on ${COMPANY_BY_TICKER[res.tip.ticker].name}.` } : { ok: false, text: res.error });
    g.changed();
  }

  return (
    <section className="contacts" aria-labelledby="contacts-title">
      <h3 id="contacts-title" className="tips-h">Your contacts</h3>
      <ul className="contact-list">
        {CONTACTS.map((c) => {
          const burned = !!s.insider.burned[c.id];
          const here = contactAvailable(s, c);
          const check = c.cost > 0 ? canCall(s, c.id, worth) : null;
          return (
            <li key={c.id} className={here ? '' : 'gone'}>
              <div className="contact-top">
                <strong>{c.name}</strong>
                <TierTag illegal={c.tier === 'insider'} />
              </div>
              <p className="contact-role">{contactRole(s, c)}</p>
              <p className="contact-rec muted">
                {burned ? "Won't talk to you anymore." : !here ? 'Only if you work at a listed company.' : contactRecord(s, c.id)}
                {c.cost === 0 && here && '. Calls when they hear something.'}
              </p>
              {c.cost > 0 && !burned && (
                <>
                  <button className="dev-btn" disabled={!check?.ok} onClick={() => call(c.id)}>Pay {money0(c.cost)} for a tip</button>
                  {check && !check.ok && <p className="muted small">{check.reason}</p>}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</p>}
    </section>
  );
}

/** Shown on a stock's page while you hold a tip about it. */
export function TipNote({ ticker }: { ticker: string }) {
  const g = useGame();
  const tip = g.state.insider.tips.find((t) => t.status === 'open' && t.ticker === ticker);
  if (!tip) return null;
  return (
    <p className={`tip-note ${tip.illegal ? 'inside' : 'chatter'}`}>
      <strong>{CONTACT_BY_ID[tip.contactId]?.name}:</strong> “{tip.text}” <TierTag illegal={tip.illegal} />
      {tip.illegal && <span className="muted"> Trading on this is illegal and the SEC watches for it.</span>}
    </p>
  );
}
