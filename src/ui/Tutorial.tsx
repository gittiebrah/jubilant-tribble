import { useEffect, useRef, useState } from 'react';
import { dayLabel } from '../engine';
import { useGame } from '../store';
import { STORY, TUTORIAL_STEPS, storyStart } from '../tutorial';
import { money0 } from './format';

const MODE_NAMES = { stocks: 'Stocks', coins: 'Meme coins', jobs: 'Jobs', business: 'Business', lifestyle: 'Lifestyle', larpagram: 'Larpagram' } as const;

/** Everything the tutorial draws over the game: the coach card, then the story. */
export function Tutorial() {
  const g = useGame();
  const t = g.tutorial;
  if (!t) return null;
  if (t.phase === 'steps') return <Coach />;
  if (t.phase === 'story') return <Story />;
  if (t.phase === 'launch') return <LastLaunch />;
  return <Ending />;
}

/** A small card with one thing to do. It ticks itself off when you do it. */
function Coach() {
  const g = useGame();
  const t = g.tutorial!;
  const step = TUTORIAL_STEPS[t.step];
  const done = !!step.done?.(g.state, t.at);
  const [cheer, setCheer] = useState(false);

  // When the check passes, show a tick for a moment, then move on.
  useEffect(() => {
    if (!done) return;
    setCheer(true);
    const id = window.setTimeout(() => { setCheer(false); g.nextTutorialStep(); }, 900);
    return () => window.clearTimeout(id);
  }, [done, t.step, g]);

  // Point at the thing to click: the screen first, then the control on it.
  const away = step.mode && g.mode !== step.mode;
  const target = away ? step.mode : step.target;
  useEffect(() => {
    const root = document.documentElement;
    if (target && !cheer) root.dataset.tutTarget = target;
    else delete root.dataset.tutTarget;
    return () => { delete root.dataset.tutTarget; };
  }, [target, cheer]);

  return (
    <aside className={`coach${cheer ? ' cheer' : ''}`} aria-live="polite" aria-label="Tutorial">
      <div className="coach-meta">
        <span className="coach-who">Kitoshi</span>
        <span>{t.step + 1} / {TUTORIAL_STEPS.length}</span>
      </div>
      <div className="coach-bar" aria-hidden="true"><span style={{ width: `${((t.step + (cheer ? 1 : 0)) / TUTORIAL_STEPS.length) * 100}%` }} /></div>
      <h2 className="coach-title">{cheer ? '✓ ' : ''}{step.title}</h2>
      <p className="coach-text">{step.text}</p>
      {step.button && <button className="coach-go" onClick={() => g.nextTutorialStep()}>{step.button}</button>}
      {away && !cheer && <button className="coach-link" onClick={() => g.setMode(step.mode!)}>Take me to {MODE_NAMES[step.mode!]}</button>}
    </aside>
  );
}

/** Things fall apart, one beat at a time, and the money meter runs down to $100. */
function Story() {
  const g = useGame();
  const start = useRef(storyStart(g.state)).current;
  const [i, setI] = useState(0);
  const beat = STORY[i];
  const left = beat.left(start);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => btn.current?.focus(), [i]);
  const last = i === STORY.length - 1;

  return (
    <div className="story-scrim">
      <div className="story" role="dialog" aria-modal="true" aria-labelledby="story-day">
        <div className="story-day" id="story-day">{dayLabel(g.state.day + beat.after)}</div>
        <p className="story-text" key={i}>{beat.text}</p>
        <div className="story-meter">
          <span>Kitoshi has</span>
          <strong className={last ? 'down' : ''}><Count value={left} /></strong>
          <div className="story-bar"><span style={{ width: `${Math.max(0.6, (left / start) * 100)}%` }} /></div>
        </div>
        <button ref={btn} className="story-go" onClick={() => (last ? g.nextTutorialStep() : setI(i + 1))}>
          {last ? 'One last idea…' : 'Next'}
        </button>
      </div>
    </div>
  );
}

/** Rolls a number toward its new value. */
function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 700);
      const v = a + (value - a) * (1 - (1 - k) ** 3);
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{money0(shown)}</>;
}

/** The last $100 goes into a coin called KitKoin. */
function LastLaunch() {
  const g = useGame();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => btn.current?.focus(), []);
  return (
    <div className="story-scrim">
      <form className="story launch-card" onSubmit={(e) => { e.preventDefault(); g.nextTutorialStep(); }} aria-labelledby="last-title">
        <div className="story-day">{dayLabel(g.state.day + STORY[STORY.length - 1].after + 1)}</div>
        <h2 className="story-h" id="last-title">$100 left. One last shot.</h2>
        <p className="story-text">Kitoshi opens the laptop and starts writing code.</p>
        <div className="kit-form">
          <label className="field"><span>Coin name</span><input value="KitKoin" readOnly /></label>
          <label className="field"><span>Ticker</span><input value="$KIT" readOnly /></label>
          <label className="field"><span>Put in</span><input value="$100" readOnly /></label>
        </div>
        <button ref={btn} className="story-go kit" type="submit">Launch $KIT</button>
      </form>
    </div>
  );
}

/** KitKoin takes off. Then it's your turn. */
function Ending() {
  const g = useGame();
  const [line, setLine] = useState(0);
  useEffect(() => {
    if (line >= 2) return;
    const id = window.setTimeout(() => setLine(line + 1), 1600);
    return () => window.clearTimeout(id);
  }, [line]);
  // A slow start, a couple of crashes, then a long climb.
  const pts = [0, 0.5, 0.4, 1.4, 1, 3, 2.2, 6, 4.5, 11, 9, 20, 17, 34, 30, 52, 48, 80, 100];
  const path = pts.map((v, i) => `${i ? 'L' : 'M'}${(i / (pts.length - 1)) * 300},${118 - v * 1.1}`).join('');

  return (
    <div className="story-scrim">
      <div className="story ending" role="dialog" aria-modal="true" aria-labelledby="end-title">
        <svg className="kit-rise" viewBox="-4 -4 308 128" aria-hidden="true">
          <path d={path} pathLength={1} />
        </svg>
        <p className="story-text">Nobody notices at first.</p>
        {line >= 1 && <h2 className="story-h fade-in" id="end-title">In the years to come, KitKoin would dominate the market.</h2>}
        {line >= 2 && (
          <div className="fade-in end-actions">
            <p className="story-text">That's Kitoshi's story. Now write yours.</p>
            <button className="story-go" onClick={() => g.go('create')}>Start a new game</button>
            <button className="coach-link" onClick={() => g.toMenu()}>Main menu</button>
          </div>
        )}
      </div>
    </div>
  );
}
