import { useEffect, useRef } from 'react';
import { useGame } from '../store';

export function Intro() {
  const g = useGame();
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => btn.current?.focus(), []);
  if (g.introSeen) return null;
  return (
    <div className="intro-scrim">
      <div className="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
        <h1 id="intro-title" className="intro-title"><span>Open</span><span>Outcry</span></h1>
        <p className="intro-lead">You have $100,000 and a seat on a busy exchange. Fourteen companies, all made up, all trading.</p>
        <ul className="intro-points">
          <li>Prices move every day. Earnings reports, headlines and the mood of the whole market push them around.</li>
          <li>Buy now at the going price, or set your own price and wait for the market to come to you.</li>
          <li>Some companies pay you a dividend every quarter just for holding them.</li>
          <li>Feeling reckless? Switch to meme coins to gamble on crypto bros' coins, or launch your own.</li>
          <li>Or build something: start a business, pick what it sells and what to charge, and sell shares in it once it makes money.</li>
          <li>Need a steady paycheck? Get a job. It pays every two weeks while you trade, and better jobs open up as you gain experience.</li>
          <li>Made it big? Buy cars, homes, yachts and a jet. They cost upkeep, but the perks boost your coins, your career and your businesses.</li>
          <li>Retire whenever you like to put your result on your leaderboard.</li>
        </ul>
        <button ref={btn} className="intro-go" onClick={() => g.finishIntro()}>Open the market</button>
        <p className="intro-small">Your game saves in this browser. Press space to pause or resume.</p>
      </div>
    </div>
  );
}

export function Toasts() {
  const g = useGame();
  return (
    <div className="toasts" aria-live="polite">
      {g.toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          <strong>{t.title}</strong>
          {t.detail && <span>{t.detail}</span>}
          <button className="toast-x" aria-label="Dismiss" onClick={() => g.dismiss(t.id)}>×</button>
        </div>
      ))}
    </div>
  );
}
