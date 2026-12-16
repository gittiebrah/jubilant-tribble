import { useState } from 'react';
import {
  MAX_RIGS, RIGS, RIG_BY_ID, buyRig, dailyPower, formatDate, formatKits, kitsPerHash, paybackDays, repairRig, rigHash, rigProfit, rigResale, runningHash,
  sellRig, toggleRig, type MiningResult, type OwnedRig, type RigDef,
} from '../engine';
import { useGame } from '../store';
import { dir, money, money0, signedMoney } from './format';

type Msg = { ok: boolean; text: string } | null;

/** KitKoin mining: your rigs, the shop, daily output and mining news. Sits under the KitKoin chart. */
export function MiningPanel() {
  const g = useGame();
  const s = g.state;
  const m = s.mining;
  const k = s.kitkoin;
  const [msg, setMsg] = useState<Msg>(null);

  function act(r: MiningResult) {
    setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
    g.changed();
  }

  const hash = runningHash(m);
  const power = dailyPower(m);
  const expected = hash * kitsPerHash(s);
  const today = m.days.at(-1);
  const net = m.totalUsd - m.powerPaid - m.repairsPaid;
  const conditions = [
    m.powerMult > 1 ? 'Heat wave: power bills up' : m.powerMult < 1 ? 'Cheap power right now' : null,
    m.heat > 1 ? 'Rigs running hot' : null,
  ].filter(Boolean);

  return (
    <section className="mining" aria-labelledby="mining-title">
      <div className="mining-head">
        <h2 className="panel-title" id="mining-title">Mine KitKoin ⛏️</h2>
        {msg && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
      </div>
      <p className="mining-intro muted">
        Buy a rig and it mines KIT every trading day, straight into your wallet, where you can sell it. What you get is never fixed:
        some days your pool is unlucky, now and then it hits a lucky block, and when the price climbs more miners join and your share shrinks.
        Halvings cut every miner's output in half. Power comes out of your cash daily, and rigs wear out and break.
      </p>

      <dl className="job-facts mining-facts">
        <div><dt>Hashrate</dt><dd>{hash.toFixed(1)} TH/s</dd></div>
        <div><dt>Average day now</dt><dd>{hash ? `${formatKits(expected)} KIT` : '—'}</dd></div>
        <div><dt>Worth</dt><dd>{hash ? `${money(expected * k.price)}/day` : '—'}</dd></div>
        <div><dt>Power bill</dt><dd className={power > 0 ? 'down' : ''}>{money(power)}/day</dd></div>
        <div><dt>Last close</dt><dd>{today && today.kits > 0 ? `${formatKits(today.kits)} KIT` : '—'}</dd></div>
        <div><dt>Mined so far</dt><dd>{m.totalKits > 0 ? `${formatKits(m.totalKits)} KIT` : '—'}</dd></div>
        <div><dt>Value when mined</dt><dd>{money0(m.totalUsd)}</dd></div>
        <div><dt>Power and repairs</dt><dd>{money0(m.powerPaid + m.repairsPaid)}</dd></div>
        <div><dt>Mining profit</dt><dd className={dir(net)}>{m.rigs.length || m.totalUsd ? signedMoney(net) : '—'}</dd></div>
      </dl>
      {conditions.length > 0 && <p className="mining-cond">{conditions.join(' · ')}</p>}

      {m.days.length > 1 && <OutputChart />}

      {m.rigs.length > 0 && (
        <>
          <h3 className="lux-cat-title">Your rigs ({m.rigs.length}/{MAX_RIGS})</h3>
          <ul className="job-list">
            {m.rigs.map((r) => <MyRig key={r.id} r={r} act={act} />)}
          </ul>
        </>
      )}

      <h3 className="lux-cat-title">Rig shop</h3>
      <ul className="job-list">
        {RIGS.map((d) => <ShopRig key={d.id} d={d} onBuy={() => act(buyRig(s, d.id))} />)}
      </ul>

      <MiningLog />
    </section>
  );
}

function OutputChart() {
  const g = useGame();
  const days = g.state.mining.days.slice(-30);
  // Scale to a normal day so one lucky block doesn't flatten the rest. Lucky bars run off the top.
  const sorted = days.map((d) => d.usd).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const max = Math.max(median * 2.5, ...days.map((d) => d.power * 1.2), 1);
  const power = g.state.mining.days.at(-1)?.power ?? 0;
  return (
    <figure className="mining-chart">
      <figcaption className="muted">Daily output, last {days.length} trading days. Green bars are lucky blocks, red bars didn't cover power. The dashed line is today's power bill.</figcaption>
      <div className="mining-bars" role="img" aria-label="Daily mining output">
        {days.map((d) => (
          <span
            key={d.day}
            className={`mining-bar${d.luck > 2 ? ' lucky' : d.usd < d.power ? ' poor' : ''}`}
            style={{ height: `${Math.min(100, Math.max(2, (d.usd / max) * 100))}%` }}
            title={`${formatDate(d.day, { month: 'short', day: 'numeric' })}: ${formatKits(d.kits)} KIT (${money(d.usd)}), power ${money(d.power)}`}
          />
        ))}
        {power > 0 && <span className="mining-power" style={{ bottom: `${(power / max) * 100}%` }} aria-hidden="true" />}
      </div>
    </figure>
  );
}

function statusText(r: OwnedRig): string {
  if (r.status === 'broken') return 'Broken';
  if (r.status === 'off') return 'Switched off';
  return 'Mining';
}

function MyRig({ r, act }: { r: OwnedRig; act: (res: MiningResult) => void }) {
  const g = useGame();
  const s = g.state;
  const def = RIG_BY_ID[r.model];
  const [confirm, setConfirm] = useState(false);
  const profit = rigProfit(s, r);
  const resale = rigResale(s.mining, r);
  return (
    <li className={`job-post mine rig ${r.status}`}>
      <div className="job-post-main">
        <div className="job-post-title">
          <strong>{def.name}</strong>
          <span className={`job-post-where rig-status ${r.status}`}>{statusText(r)} · {Math.round(r.condition * 100)}% condition</span>
        </div>
        <p className="job-req lux-owned">
          <span>{rigHash(r).toFixed(1)} TH/s</span>
          <span>Mined {formatKits(r.mined)} KIT ({money0(r.minedUsd)})</span>
          <span>Power paid {money0(r.powerPaid)}</span>
          {r.status === 'running' && <span>About <span className={dir(profit)}>{signedMoney(profit)}</span>/day now</span>}
        </p>
      </div>
      <div className="job-post-side">
        {r.status === 'broken' ? (
          <button className="apply-btn" disabled={r.repairCost > s.cash} onClick={() => act(repairRig(s, r.id))}>Repair ({money0(r.repairCost)})</button>
        ) : (
          <button className="apply-btn" onClick={() => act(toggleRig(s, r.id))}>{r.status === 'running' ? 'Switch off' : 'Switch on'}</button>
        )}
        {confirm ? (
          <>
            <button className="link-btn" onClick={() => { act(sellRig(s, r.id)); setConfirm(false); }}>{r.status === 'broken' ? 'Scrap' : 'Sell'} for {money0(resale)}</button>
            <button className="link-btn" onClick={() => setConfirm(false)}>Keep it</button>
          </>
        ) : (
          <button className="link-btn" onClick={() => setConfirm(true)}>{r.status === 'broken' ? 'Scrap…' : 'Sell…'}</button>
        )}
      </div>
    </li>
  );
}

function ShopRig({ d, onBuy }: { d: RigDef; onBuy: () => void }) {
  const g = useGame();
  const s = g.state;
  const afford = d.price <= s.cash;
  const full = s.mining.rigs.length >= MAX_RIGS;
  const profit = rigProfit(s, d);
  const payback = paybackDays(s, d);
  return (
    <li className={`job-post${!afford ? ' locked' : ''}`}>
      <div className="job-post-main">
        <div className="job-post-title">
          <strong>{d.name}</strong>
          <span className="job-post-where">{d.hash} TH/s · {money(d.power)}/day power</span>
        </div>
        <p className="job-post-blurb">{d.blurb}</p>
        <ul className="job-tags">
          <li className={profit < 0 ? 'risky' : 'perk'}>About {signedMoney(profit)}/day today</li>
          <li>{Number.isFinite(payback) ? `Pays for itself in ~${Math.round(payback)} days if nothing changes` : 'Loses money at today\'s price'}</li>
        </ul>
      </div>
      <div className="job-post-side">
        <div className="job-post-pay">{money0(d.price)}</div>
        <button className="apply-btn" disabled={!afford || full} title={full ? `Max ${MAX_RIGS} rigs` : afford ? undefined : `You need ${money0(d.price)} in cash`} onClick={onBuy}>Buy</button>
      </div>
    </li>
  );
}

function MiningLog() {
  const g = useGame();
  const log = g.state.mining.log.slice().reverse().slice(0, 6);
  return (
    <>
      <h3 className="lux-cat-title">Mining news</h3>
      {log.length === 0 ? (
        <p className="empty">Heat waves, power deals, new chips, breakdowns and lucky blocks will show up here.</p>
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
    </>
  );
}
