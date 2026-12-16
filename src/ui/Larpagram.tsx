import { useState } from 'react';
import {
  LUX_EMOJI, MAX_BOOST, MAX_POSTS_PER_DAY, MONETIZE_FOLLOWERS, PAYOUT_EVERY, SCENES, VERIFY_FOLLOWERS, VERIFY_POSTS, adRate, applyForVerification, canMonetize,
  compactCount, declineOffer, findLux, formatDate, makePost, postsToday, suggestCaption, verifyCheck, type LarpPost, type PostKind,
} from '../engine';
import { useGame } from '../store';
import { money0 } from './format';

type Msg = { ok: boolean; text: string } | null;

const KINDS: { id: PostKind; label: string }[] = [
  { id: 'vibe', label: 'Everyday' },
  { id: 'flex', label: 'Flex' },
  { id: 'coin', label: 'Promote a coin' },
  { id: 'biz', label: 'Promote a business' },
];

const BOOSTS = [0, 500, 2_000, 10_000, MAX_BOOST];

/** The Larpagram screen: your profile, a composer, your grid, and everyone else's feed. */
export function LarpagramPage() {
  // A brand deal you pick lands in the composer.
  const [deal, setDeal] = useState<number | null>(null);
  return (
    <div className="larp">
      <div className="larp-side">
        <Profile />
        <Deals onTake={setDeal} />
      </div>
      <div className="larp-main">
        <Composer deal={deal} clearDeal={() => setDeal(null)} />
        <Grid />
      </div>
      <div className="larp-side">
        <Activity />
        <Feed />
      </div>
    </div>
  );
}

function Check({ title = 'Verified' }: { title?: string }) {
  return (
    <svg className="larp-check" viewBox="0 0 24 24" role="img" aria-label={title}>
      <path d="M12 1.5l2.6 2 3.2-.4 1.2 3 3 1.2-.4 3.2 2 2.6-2 2.6.4 3.2-3 1.2-1.2 3-3.2-.4-2.6 2-2.6-2-3.2.4-1.2-3-3-1.2.4-3.2-2-2.6 2-2.6-.4-3.2 3-1.2 1.2-3 3.2.4z" />
      <path d="M7.5 12.3l3 3 6-6.3" fill="none" />
    </svg>
  );
}

export function Wordmark() {
  return <span className="larp-word">Larpagram</span>;
}

function Profile() {
  const g = useGame();
  const s = g.state;
  const ss = s.social;
  const [msg, setMsg] = useState<Msg>(null);
  const handle = s.player?.handle ?? '@you';
  const name = s.player?.name ?? 'You';
  const check = verifyCheck(s);
  const monet = canMonetize(s);

  return (
    <section className="job-card larp-profile" aria-labelledby="larp-me">
      <div className="larp-brand"><Wordmark /></div>
      <div className="larp-me">
        <div className="larp-avatar" aria-hidden="true"><span>{name.slice(0, 1).toUpperCase()}</span></div>
        <div>
          <div className="larp-handle" id="larp-me">{handle}{ss.verified && <Check />}</div>
          <div className="muted larp-name">{name}</div>
        </div>
      </div>
      <dl className="larp-stats">
        <div><dd>{compactCount(ss.postCount)}</dd><dt>posts</dt></div>
        <div><dd>{compactCount(ss.followers)}</dd><dt>followers</dt></div>
        <div><dd>{compactCount(ss.following)}</dd><dt>following</dt></div>
      </dl>

      <div className="payday">
        <div className="payday-row">
          <span>Creator program</span>
          <span>{monet ? 'You’re in' : `${compactCount(MONETIZE_FOLLOWERS - ss.followers)} followers to go`}</span>
        </div>
        {!monet && <div className="payday-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (ss.followers / MONETIZE_FOLLOWERS) * 100)}%` }} /></div>}
        <span className="muted">
          {monet
            ? `Turn on ads when you post to earn about ${money0(adRate(s))} per 1,000 views. Paid every ${PAYOUT_EVERY} trading days.`
            : `At ${compactCount(MONETIZE_FOLLOWERS)} followers you can put ads on your posts and get paid for views.`}
        </span>
      </div>

      <dl className="job-facts">
        <div><dt>Ads pending</dt><dd>{money0(ss.pending)}</dd></div>
        <div><dt>Ads paid</dt><dd>{money0(ss.earned)}</dd></div>
        <div><dt>Brand deals</dt><dd>{money0(ss.sponsorEarned)}</dd></div>
      </dl>

      <div className="job-app larp-verify">
        {ss.verified ? (
          <>
            <strong className="larp-verified-line"><Check /> You’re verified</strong>
            <span className="muted">Your posts reach 25% more people, ads pay 30% more and brands offer bigger deals. Rug a coin you promoted and you lose it.</span>
          </>
        ) : ss.verifyReviewEnds !== null ? (
          <>
            <strong>Verification under review</strong>
            <span className="muted">Larpagram decides in {ss.verifyReviewEnds - s.day} trading {ss.verifyReviewEnds - s.day === 1 ? 'day' : 'days'}.</span>
          </>
        ) : (
          <>
            <strong>Get verified</strong>
            <span className="muted">Needs {compactCount(VERIFY_FOLLOWERS)} followers and {VERIFY_POSTS} posts. Past rugs count against you.</span>
            {!check.ok && <ul className="larp-reqs">{check.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
            <button
              className="apply-btn"
              disabled={!check.ok}
              onClick={() => {
                const r = applyForVerification(s);
                setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
                g.changed();
              }}
            >
              Apply for the check
            </button>
          </>
        )}
        {msg && <span className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</span>}
      </div>
    </section>
  );
}

function Composer({ deal, clearDeal }: { deal: number | null; clearDeal: () => void }) {
  const g = useGame();
  const s = g.state;
  const ss = s.social;
  const [kind, setKind] = useState<PostKind>('vibe');
  const [scene, setScene] = useState<string>(SCENES[0].id);
  const [flex, setFlex] = useState<string>('');
  const [coin, setCoin] = useState<string>('');
  const [biz, setBiz] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [ads, setAds] = useState(true);
  const [boost, setBoost] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);

  const offer = deal !== null ? ss.offers.find((o) => o.id === deal) : undefined;
  const active: PostKind = offer ? 'sponsored' : kind;
  const owned = s.lifestyle.owned.map((o) => findLux(o.id)!).filter(Boolean);
  const coins = s.crypto.coins.filter((c) => c.status === 'live' && (c.mine || s.crypto.bags[c.ticker]));
  const bizs = s.business.list.filter((b) => b.status === 'open');
  const flexId = owned.some((d) => d.id === flex) ? flex : owned[0]?.id;
  const coinId = coins.some((c) => c.ticker === coin) ? coin : coins[0]?.ticker;
  const bizId = bizs.some((b) => b.ticker === biz) ? biz : bizs[0]?.ticker;
  const ref = offer ? String(offer.id) : active === 'vibe' ? scene : active === 'flex' ? flexId : active === 'coin' ? coinId : bizId;
  const subject = offer ? offer.brand
    : active === 'flex' ? findLux(flexId ?? '')?.name.toLowerCase()
    : active === 'coin' ? coinId
    : active === 'biz' ? bizs.find((b) => b.ticker === bizId)?.name
    : undefined;
  const left = MAX_POSTS_PER_DAY - postsToday(s);
  const promo = active !== 'vibe' && active !== 'flex';
  const monet = canMonetize(s);
  const pic = offer ? offer.pic
    : active === 'vibe' ? SCENES.find((x) => x.id === scene)!.emoji
    : active === 'flex' ? (flexId ? LUX_EMOJI[findLux(flexId)!.category] : '✨')
    : active === 'coin' ? '🚀' : '🛍️';
  const missing = !ref
    ? active === 'flex' ? 'Buy something in Lifestyle to flex it.'
      : active === 'coin' ? 'Launch a coin, or buy one, to promote it.'
      : 'Open a business to promote it.'
    : null;

  function post() {
    const r = makePost(s, { kind: active, caption, ref, monetized: ads && !promo, boost });
    if (r.ok) {
      setMsg({ ok: true, text: r.message });
      setCaption('');
      setBoost(0);
      if (offer) clearDeal();
    } else {
      setMsg({ ok: false, text: r.error });
    }
    g.changed();
  }

  return (
    <section className="job-card larp-compose" aria-labelledby="larp-new" data-tut="larp-post">
      <div className="job-board-head">
        <h2 className="panel-title" id="larp-new">New post</h2>
        <span className="muted larp-left">{left > 0 ? `${left} of ${MAX_POSTS_PER_DAY} posts left today` : 'No posts left today'}</span>
      </div>

      {offer ? (
        <div className="larp-deal-banner">
          <span><strong>{offer.brand}</strong> is paying {money0(offer.pay)} for this post about their {offer.product}.</span>
          <button className="link-btn" onClick={clearDeal}>Not now</button>
        </div>
      ) : (
        <div className="seg small larp-kinds" role="group" aria-label="What kind of post">
          {KINDS.map((k) => (
            <button key={k.id} aria-pressed={kind === k.id} onClick={() => { setKind(k.id); setMsg(null); }}>{k.label}</button>
          ))}
        </div>
      )}

      <div className="larp-compose-body">
        <div className={`larp-pic kind-${active}`} aria-hidden="true">
          <span>{pic}</span>
          {active === 'coin' && coinId && <em>${coinId}</em>}
          {active === 'biz' && bizId && <em>{bizId}</em>}
          {offer && <em>#ad</em>}
        </div>
        <div className="larp-compose-fields">
          {active === 'vibe' && (
            <div className="larp-scenes" role="radiogroup" aria-label="Picture">
              {SCENES.map((sc) => (
                <button key={sc.id} role="radio" aria-checked={scene === sc.id} title={sc.label} aria-label={sc.label} onClick={() => setScene(sc.id)}>{sc.emoji}</button>
              ))}
            </div>
          )}
          {active === 'flex' && owned.length > 0 && (
            <label className="field">Show off
              <select value={flexId} onChange={(e) => setFlex(e.target.value)}>
                {owned.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
          )}
          {active === 'coin' && coins.length > 0 && (
            <label className="field">Coin
              <select value={coinId} onChange={(e) => setCoin(e.target.value)}>
                {coins.map((c) => <option key={c.ticker} value={c.ticker}>${c.ticker} · {c.name}{c.mine ? ' (yours)' : ''}</option>)}
              </select>
            </label>
          )}
          {active === 'biz' && bizs.length > 0 && (
            <label className="field">Business
              <select value={bizId} onChange={(e) => setBiz(e.target.value)}>
                {bizs.map((b) => <option key={b.ticker} value={b.ticker}>{b.name}</option>)}
              </select>
            </label>
          )}
          {missing && <p className="muted larp-missing">{missing}</p>}

          <label className="field">Caption
            <textarea value={caption} maxLength={220} rows={2} placeholder="Say something…" onChange={(e) => setCaption(e.target.value)} />
          </label>
          <button className="link-btn larp-suggest" onClick={() => setCaption(suggestCaption(active, subject, Math.random() * 1000))}>Write one for me</button>

          <div className="larp-options">
            {!promo && (
              <label className={`larp-toggle${monet ? '' : ' off'}`} title={monet ? undefined : `Unlocks at ${compactCount(MONETIZE_FOLLOWERS)} followers`}>
                <input type="checkbox" checked={ads && monet} disabled={!monet} onChange={(e) => setAds(e.target.checked)} />
                <span>Monetize with ads{monet ? '' : ` (at ${compactCount(MONETIZE_FOLLOWERS)} followers)`}</span>
              </label>
            )}
            <label className="field larp-boost">Boost
              <select value={boost} onChange={(e) => setBoost(Number(e.target.value))}>
                {BOOSTS.map((b) => <option key={b} value={b} disabled={b > s.cash}>{b === 0 ? 'No boost' : `${money0(b)} · about ${compactCount(b * 40)} more views`}</option>)}
              </select>
            </label>
          </div>
          {active === 'coin' && <p className="muted larp-note">If a coin you promote gets rugged, your followers lose money and many of them leave.</p>}

          <button className="apply-btn larp-share" disabled={left <= 0 || !!missing || !caption.trim()} onClick={post}>
            {offer ? `Post and get ${money0(offer.pay)}` : boost > 0 ? `Post and boost for ${money0(boost)}` : 'Post'}
          </button>
          {msg && <span className={`ticket-msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.text}</span>}
        </div>
      </div>
    </section>
  );
}

function Grid() {
  const g = useGame();
  const posts = g.state.social.posts.slice().reverse();
  return (
    <section className="larp-grid-wrap" aria-labelledby="larp-grid">
      <h2 className="panel-title" id="larp-grid">Your posts</h2>
      {posts.length === 0 ? (
        <p className="empty">Nothing here yet. Your first post is the hardest.</p>
      ) : (
        <ul className="larp-grid">{posts.map((p) => <Tile key={p.id} p={p} />)}</ul>
      )}
    </section>
  );
}

const KIND_LABEL: Record<PostKind, string> = { vibe: 'Post', flex: 'Flex', coin: 'Promo', biz: 'Promo', sponsored: 'Paid deal' };

function Tile({ p }: { p: LarpPost }) {
  return (
    <li className={`larp-tile kind-${p.kind}${p.backfired ? ' burned' : ''}`}>
      <div className="larp-pic" aria-hidden="true">
        <span>{p.pic}</span>
        {p.kind === 'coin' && <em>${p.ref}</em>}
        {p.kind === 'biz' && <em>{p.ref}</em>}
        {p.viral && <b className="larp-flag">Viral</b>}
      </div>
      <div className="larp-tile-meta">
        <span className="larp-tile-kind">{KIND_LABEL[p.kind]}{p.monetized ? ' · ads' : ''}{p.boost ? ' · boosted' : ''}</span>
        <p className="larp-caption">{p.caption}</p>
        <span className="larp-tile-stats">
          <span title="Likes">♥ {compactCount(p.likes)}</span>
          <span title="Views">👁 {compactCount(p.views)}</span>
          <span title="New followers">+{compactCount(p.follows)}</span>
          {p.earned > 0.5 && <span className="up" title="Earned">{money0(p.earned)}</span>}
        </span>
        <span className="career-date">{formatDate(p.day, { month: 'short', day: 'numeric' })}{p.backfired ? ' · came back on you' : ''}</span>
      </div>
    </li>
  );
}

function Deals({ onTake }: { onTake: (id: number) => void }) {
  const g = useGame();
  const s = g.state;
  const offers = s.social.offers;
  return (
    <section className="career" aria-labelledby="larp-deals">
      <h2 className="panel-title" id="larp-deals">Brand deals</h2>
      {offers.length === 0 ? (
        <p className="empty">{s.social.followers < 2_000 ? 'Brands start calling at 2K followers.' : 'No offers right now. Bigger accounts get more of them.'}</p>
      ) : (
        <ul className="larp-deals">
          {offers.map((o) => (
            <li key={o.id}>
              <span className="larp-deal-pic" aria-hidden="true">{o.pic}</span>
              <span>
                <strong>{o.brand}</strong> <span className="muted">{o.product}</span>
                <span className="larp-deal-pay">{money0(o.pay)} for one post · {Math.max(0, o.expires - s.day)}d left</span>
              </span>
              <span className="larp-deal-act">
                <button className="apply-btn" onClick={() => onTake(o.id)}>Take it</button>
                <button className="link-btn" onClick={() => { declineOffer(s, o.id); g.changed(); }}>Pass</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Activity() {
  const g = useGame();
  const log = g.state.social.log.slice().reverse().slice(0, 8);
  return (
    <section className="career" aria-labelledby="larp-activity">
      <h2 className="panel-title" id="larp-activity">Notifications</h2>
      {log.length === 0 ? (
        <p className="empty">Milestones, brand deals, payouts and drama show up here.</p>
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

function Feed() {
  const g = useGame();
  const feed = g.state.social.feed.slice().reverse().slice(0, 12);
  return (
    <section className="career" aria-labelledby="larp-feed">
      <h2 className="panel-title" id="larp-feed">Your feed</h2>
      {feed.length === 0 ? (
        <p className="empty">Press Next day and the people you follow start posting.</p>
      ) : (
        <ul className="larp-feed">
          {feed.map((f) => (
            <li key={f.id}>
              <span className="larp-feed-pic" aria-hidden="true">{f.pic}</span>
              <span>
                <strong className="larp-feed-who">{f.author}{f.verified && <Check />}</strong>
                <span className="larp-feed-cap">{f.caption}</span>
                <span className="muted larp-feed-likes">♥ {compactCount(f.likes)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
