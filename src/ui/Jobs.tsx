import { useState } from 'react';
import {
  INTERVIEW_DAYS, JOBS, MAX_LEVEL, PAY_PERIOD, TRADING_DAYS_PER_YEAR, applyForJob, canApply, employerName, employerReturn, findJob, formatDate,
  layoffRiskNow, levelTitle, netWorth, quitJob, securityLabel, withdrawApplication, type Employment, type JobDef,
} from '../engine';
import { useGame } from '../store';
import { dir, money, money0, pct } from './format';

type Msg = { ok: boolean; text: string } | null;

export function JobsPage() {
  const g = useGame();
  const js = g.state.jobs;
  return (
    <div className="jobs">
      <div className="jobs-side">
        {js.current ? <CurrentJob emp={js.current} /> : <NoJob />}
        <Application />
        <Career />
      </div>
      <JobBoard />
    </div>
  );
}

function perDay(salary: number) {
  return salary / TRADING_DAYS_PER_YEAR;
}

function Employer({ job }: { job: JobDef }) {
  const g = useGame();
  if (!job.employer) return <>{employerName(job)}</>;
  return (
    <button className="chip" title={`See ${job.employer} on the board`} onClick={() => { g.select(job.employer!); g.setMode('stocks'); }}>
      {job.employer}
    </button>
  );
}

function NoJob() {
  return (
    <section className="job-card job-none" aria-labelledby="job-title">
      <h2 className="panel-title" id="job-title">Your job</h2>
      <p className="job-none-lead">You don't have a job.</p>
      <p className="muted">
        A job pays you every two weeks while you trade, even when the market is falling. Pick one from the board and apply. Everyone starts at the bottom:
        better jobs open up as you rack up days of work experience.
      </p>
    </section>
  );
}

function CurrentJob({ emp }: { emp: Employment }) {
  const g = useGame();
  const s = g.state;
  const job = findJob(emp.jobId)!;
  const [confirm, setConfirm] = useState(false);
  const risk = layoffRiskNow(s, emp);
  const sec = securityLabel(risk);
  const ret = employerReturn(s, job);
  const days = s.day - emp.startDay;

  return (
    <section className="job-card" aria-labelledby="job-title">
      <h2 className="panel-title" id="job-title">Your job</h2>
      <div className="job-head">
        <div className="job-name">{levelTitle(job, emp.level)}</div>
        <div className="job-where">
          <Employer job={job} /> {job.employer && <span>{employerName(job)}</span>} · {days === 0 ? 'started today' : `${days} trading ${days === 1 ? 'day' : 'days'} in`}
        </div>
      </div>
      <div className="job-pay">
        <span className="job-pay-big">{money0(emp.salary)}</span>
        <span className="muted">a year, take-home · {money(perDay(emp.salary))} a trading day</span>
      </div>

      <div className="payday">
        <div className="payday-row">
          <span>Next payday</span>
          <span>{formatDate(emp.nextPayday, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
        </div>
        <div className="payday-bar" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (1 - (emp.nextPayday - s.day) / PAY_PERIOD) * 100)}%` }} />
        </div>
        <div className="payday-row muted">
          <span>Earned so far this period</span>
          <strong className="num">{money(emp.accrued)}</strong>
        </div>
      </div>

      <dl className="job-facts">
        <div><dt>Level</dt><dd>{emp.level} of {MAX_LEVEL}</dd></div>
        <div><dt>Next review</dt><dd>in {emp.nextReview - s.day} days</dd></div>
        <div><dt>Last review</dt><dd>{emp.lastRating ? RATING[emp.lastRating] : 'None yet'}</dd></div>
        <div><dt>Job security</dt><dd className={sec.tone === 'good' ? 'up' : sec.tone === 'bad' ? 'down' : ''}>{sec.label}</dd></div>
        <div>
          <dt>{job.employer ? `${job.employer} last quarter` : 'Market last quarter'}</dt>
          <dd className={dir(ret)}>{pct(ret, 1)}</dd>
        </div>
        <div><dt>Paid in stock</dt><dd>{job.stockPct > 0 ? `${Math.round(job.stockPct * 100)}% of pay` : 'None'}</dd></div>
      </dl>
      <p className="job-note muted">
        Reviews come once a quarter. Do well and you get a raise or a promotion{job.bonusPct > 0 ? ', plus a bonus that grows when the company does well' : ''}.
        Layoffs get likelier when {job.employer ? `${job.employer} stock is falling` : 'the market is falling'} or in a bear market. A layoff pays four weeks of severance.
      </p>

      {confirm ? (
        <div className="confirm">
          <span>Quit as {job.title.toLowerCase()}? You'll get the {money(emp.accrued)} earned so far, but no severance.</span>
          <div className="rug-actions">
            <button className="retire" onClick={() => { quitJob(s); setConfirm(false); g.changed(); }}>Quit</button>
            <button className="link-btn" onClick={() => setConfirm(false)}>Keep working</button>
          </div>
        </div>
      ) : (
        <button className="link-btn" onClick={() => setConfirm(true)}>Quit this job</button>
      )}
    </section>
  );
}

const RATING = { exceeds: 'Exceeds', meets: 'Meets', below: 'Below' } as const;

function Application() {
  const g = useGame();
  const s = g.state;
  const app = s.jobs.application;
  if (!app) return null;
  const job = findJob(app.jobId);
  if (!job) return null;
  const left = app.decideDay - s.day;
  return (
    <section className="job-app" aria-label="Application">
      <strong>Interviewing for {job.title.toLowerCase()} at {employerName(job)}</strong>
      <span className="muted">
        You'll hear back {left <= 0 ? 'at the next close' : `in ${left} trading ${left === 1 ? 'day' : 'days'}`}.
        {s.jobs.current ? ' If they hire you, you leave your current job and its pay so far is paid out.' : ''}
      </span>
      <button className="link-btn" onClick={() => { withdrawApplication(s); g.changed(); }}>Withdraw application</button>
    </section>
  );
}

function Career() {
  const g = useGame();
  const js = g.state.jobs;
  const log = js.log.slice().reverse().slice(0, 8);
  return (
    <section className="career" aria-labelledby="career-title">
      <h2 className="panel-title" id="career-title">Career</h2>
      <dl className="job-facts">
        <div><dt>Work experience</dt><dd>{js.experience} days</dd></div>
        <div><dt>Earned from work</dt><dd>{money0(js.earned)}</dd></div>
        <div><dt>Promotions</dt><dd>{js.promotions}</dd></div>
      </dl>
      {log.length === 0 ? (
        <p className="empty">Paydays, reviews and job changes will show up here.</p>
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

function JobBoard() {
  const g = useGame();
  const s = g.state;
  const worth = netWorth(s);
  const [msg, setMsg] = useState<Msg>(null);

  function apply(job: JobDef) {
    const res = applyForJob(s, job.id, worth);
    setMsg(res.ok ? { ok: true, text: `Applied. ${employerName(job)} will get back to you in ${INTERVIEW_DAYS} trading days.` } : { ok: false, text: res.error });
    g.changed();
  }

  return (
    <section className="job-board" aria-labelledby="board-title">
      <div className="job-board-head">
        <h2 className="panel-title" id="board-title">Job board</h2>
        {msg && (!msg.ok || s.jobs.application) && <p className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</p>}
      </div>
      <ul className="job-list">
        {JOBS.map((job) => {
          const e = canApply(s, job.id, worth);
          const mine = s.jobs.current?.jobId === job.id;
          const applied = s.jobs.application?.jobId === job.id;
          const locked = s.jobs.experience < job.needExperience || worth < job.needNetWorth;
          return (
            <li key={job.id} className={`job-post${mine ? ' mine' : ''}${locked ? ' locked' : ''}`}>
              <div className="job-post-main">
                <div className="job-post-title">
                  <strong>{job.title}</strong>
                  <span className="job-post-where"><Employer job={job} /> {job.employer ? employerName(job) : ''}</span>
                </div>
                <p className="job-post-blurb">{job.blurb}</p>
                <ul className="job-tags">
                  {job.stockPct > 0 && <li>{Math.round(job.stockPct * 100)}% paid in {job.employer} stock</li>}
                  {job.bonusPct > 0 && <li>Quarterly bonus, about {Math.round(job.bonusPct * 100)}% of pay</li>}
                  <li className={job.layoffRisk >= 0.1 ? 'risky' : ''}>{job.layoffRisk >= 0.1 ? 'Higher layoff risk' : 'Steady'}</li>
                </ul>
                <Requirements job={job} worth={worth} />
              </div>
              <div className="job-post-side">
                <div className="job-post-pay">{money0(job.salary)}<span>/year</span></div>
                <div className="muted job-post-day">{money(perDay(job.salary))} a day</div>
                {mine ? (
                  <span className="job-badge">Your job</span>
                ) : applied ? (
                  <span className="job-badge pending">Interviewing</span>
                ) : (
                  <button className="apply-btn" disabled={!e.ok} title={e.ok ? `About ${Math.round(e.odds * 100)}% chance of an offer` : e.reason} onClick={() => apply(job)}>
                    Apply
                  </button>
                )}
                {e.ok && !mine && !applied && <div className="muted job-post-odds">{Math.round(e.odds * 100)}% chance of an offer</div>}
                {!e.ok && !locked && !mine && !applied && <div className="muted job-post-odds">{e.reason}</div>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Requirements({ job, worth }: { job: JobDef; worth: number }) {
  const g = useGame();
  const exp = g.state.jobs.experience;
  if (job.needExperience === 0 && job.needNetWorth === 0) return <p className="job-req ok">No experience needed</p>;
  return (
    <p className="job-req">
      {job.needExperience > 0 && (
        <span className={exp >= job.needExperience ? 'ok' : 'no'}>
          {exp >= job.needExperience ? '✓' : '✗'} {job.needExperience} days of work experience{exp < job.needExperience && ` (you have ${exp})`}
        </span>
      )}
      {job.needNetWorth > 0 && (
        <span className={worth >= job.needNetWorth ? 'ok' : 'no'}>
          {worth >= job.needNetWorth ? '✓' : '✗'} Net worth of {money0(job.needNetWorth)}
        </span>
      )}
    </p>
  );
}
