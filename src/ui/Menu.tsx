import { useEffect, useRef, useState } from 'react';
import { COMPANIES } from '../engine';
import { cleanHandle, type SaveMeta } from '../saves';
import { useGame } from '../store';
import { money0 } from './format';

/** The title screen. Opens first, every time. */
export function MainMenu() {
  const g = useGame();
  const latest = g.saves[0];
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);

  return (
    <div className="menu-screen">
      <div className="menu">
        <h1 className="menu-title"><span>Open</span><span>Outcry</span></h1>
        <p className="menu-lead">Trade stocks. Pump coins. Run a business. Get rich, or get rugged.</p>
        <div className="menu-actions">
          {latest && (
            <button ref={first} className="menu-btn primary" onClick={() => g.loadGame(latest.id) || g.go('load')}>
              <strong>Continue</strong>
              <span>{latest.name} · Day {latest.day} · {money0(latest.netWorth)}</span>
            </button>
          )}
          <button ref={latest ? undefined : first} className={`menu-btn${latest ? '' : ' primary'}`} onClick={() => g.go('create')}>
            <strong>New game</strong>
            <span>Make a character and start with $100,000</span>
          </button>
          <button className="menu-btn" onClick={() => g.go('load')} disabled={g.saves.length === 0}>
            <strong>Load game</strong>
            <span>{g.saves.length === 0 ? 'No saved games yet' : `${g.saves.length} saved ${g.saves.length === 1 ? 'game' : 'games'}`}</span>
          </button>
          <button className="menu-btn tutorial" onClick={() => g.startTutorial()}>
            <strong>Tutorial {!g.tutorialDone && <em>Start here</em>}</strong>
            <span>Play as Kitoshi Nakamoto, the founder of KitKoin</span>
          </button>
        </div>
      </div>
      <Tape />
    </div>
  );
}

/** A ticker tape along the bottom of the title screen. */
function Tape() {
  const items = COMPANIES.map((c, i) => ({ t: c.ticker, p: c.startPrice, up: (i * 7) % 3 !== 0 }));
  const row = (key: string) => (
    <span className="tape-run" key={key} aria-hidden="true">
      {items.map((x) => (
        <span key={x.t} className="tape-item">
          <b>{x.t}</b> {x.p.toFixed(2)} <i className={x.up ? 'up' : 'down'}>{x.up ? '▲' : '▼'}</i>
        </span>
      ))}
    </span>
  );
  return <div className="tape">{row('a')}{row('b')}</div>;
}

function Back() {
  const g = useGame();
  return <button className="menu-back" onClick={() => g.go('menu')}>← Main menu</button>;
}

/** New game: just a name and a social handle. No difficulty settings. */
export function CreateCharacter() {
  const g = useGame();
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [touchedHandle, setTouchedHandle] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const cleanName = name.trim().replace(/\s+/g, ' ');
  // Suggest a handle from the name until the player types their own.
  const shownHandle = touchedHandle ? handle : cleanHandle(cleanName.toLowerCase());
  const finalHandle = cleanHandle(shownHandle);
  const ok = cleanName.length >= 2 && finalHandle.length >= 3;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (ok) g.newGame({ name: cleanName.slice(0, 24), handle: finalHandle });
  }

  return (
    <div className="menu-screen">
      <form className="menu sheet" onSubmit={submit}>
        <Back />
        <h2 className="menu-h">Who are you?</h2>
        <label className="field">
          <span>Your name</span>
          <input ref={input} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Alex Moneybags" autoComplete="off" />
        </label>
        <label className="field">
          <span>Social media handle</span>
          <span className="handle-input">
            <span aria-hidden="true">@</span>
            <input
              value={shownHandle.replace(/^@/, '')}
              maxLength={20}
              onChange={(e) => { setTouchedHandle(true); setHandle(e.target.value); }}
              placeholder="moneybags"
              autoComplete="off"
              aria-label="Handle, without the @"
            />
          </span>
        </label>
        <div className="profile-card" aria-label="Preview">
          <div className="profile-avatar" aria-hidden="true">{(cleanName[0] ?? '?').toUpperCase()}</div>
          <div>
            <strong>{cleanName || 'Your name'}</strong>
            <span>{finalHandle || '@handle'}</span>
          </div>
          <div className="profile-cash">$100,000</div>
        </div>
        <button className="menu-go" type="submit" disabled={!ok}>Start trading</button>
      </form>
    </div>
  );
}

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.round(hrs / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export function LoadGame() {
  const g = useGame();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="menu-screen">
      <div className="menu sheet">
        <Back />
        <h2 className="menu-h">Load game</h2>
        {g.saves.length === 0 && <p className="muted">No saved games yet. Start a new one from the main menu.</p>}
        <ul className="save-list">
          {g.saves.map((m) => <SaveRow key={m.id} m={m} onFail={() => setErr(`${m.name}'s save couldn't be read.`)} />)}
        </ul>
        {err && <p className="ticket-msg err" role="status">{err}</p>}
      </div>
    </div>
  );
}

function SaveRow({ m, onFail }: { m: SaveMeta; onFail: () => void }) {
  const g = useGame();
  const [confirm, setConfirm] = useState(false);
  return (
    <li className="save-row">
      <div className="profile-avatar" aria-hidden="true">{(m.name[0] ?? '?').toUpperCase()}</div>
      <div className="save-who">
        <strong>{m.name}</strong>
        <span>{m.handle} · Day {m.day} · saved {ago(m.savedAt)}</span>
      </div>
      <div className="save-worth">{money0(m.netWorth)}</div>
      {confirm ? (
        <div className="save-actions">
          <span className="muted">Delete for good?</span>
          <button className="retire" onClick={() => g.deleteSave(m.id)}>Delete</button>
          <button className="link-btn" onClick={() => setConfirm(false)}>Keep</button>
        </div>
      ) : (
        <div className="save-actions">
          <button className="menu-go small" onClick={() => { if (!g.loadGame(m.id)) onFail(); }}>Load</button>
          <button className="link-btn" onClick={() => setConfirm(true)} aria-label={`Delete ${m.name}'s save`}>Delete</button>
        </div>
      )}
    </li>
  );
}
