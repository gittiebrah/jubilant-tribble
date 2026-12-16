import { COMPANIES, COMPANY_BY_TICKER } from './companies';
import { chance, normal, pick, pickWeighted, randInt, uniform, type Rng } from './rng';
import { SECTORS, SECTOR_IDS, type CompanyDef, type GameState, type NewsItem, type Regime, type SectorId, type Tone } from './types';

/** How a headline moves prices. Ranges are picked at random when it fires. */
export interface Impact {
  /** Immediate log move on the day of the news. */
  jump: [number, number];
  /** Extra move spread over the following days. */
  drift?: { total: [number, number]; days: [number, number] };
  /** Volatility multiplier right after the news. */
  vol?: number;
  /** Lasting change to earnings per share (0.05 = +5%). */
  eps?: [number, number];
  /** Change to long-run growth rate. */
  growth?: number;
}

interface CompanyEvent {
  kind: string;
  tone: Tone;
  weight: number;
  sectors?: SectorId[];
  headlines: string[];
  body: string[];
  impact: Impact;
}

interface SectorEvent {
  kind: string;
  sector: SectorId;
  tone: Tone;
  weight: number;
  headlines: string[];
  body: string[];
  effects: Partial<Record<SectorId, Impact>>;
}

interface MarketEvent {
  kind: string;
  tone: Tone;
  weight: number;
  headlines: string[];
  body: string[];
  market: Impact;
  sectors?: Partial<Record<SectorId, Impact>>;
  regime?: { to: Regime; p: number };
}

export const COMPANY_EVENTS: CompanyEvent[] = [
  {
    kind: 'launch-hit', tone: 'good', weight: 3,
    headlines: ['{name} launch beats expectations', 'Early sales of new {name} product run hot', '{name} says demand for its new line is "off the charts"'],
    body: ['Retailers report waitlists. Analysts are raising sales forecasts for the next two quarters.'],
    impact: { jump: [0.03, 0.08], drift: { total: [0.01, 0.05], days: [4, 12] }, eps: [0.02, 0.05], growth: 0.01 },
  },
  {
    kind: 'launch-flop', tone: 'bad', weight: 2.5,
    headlines: ['{name} product launch falls flat', 'Reviews savage new {name} release', '{name} cuts price on new product weeks after launch'],
    body: ['Early reviews are harsh and stores are already discounting. Investors worry about wasted spending.'],
    impact: { jump: [-0.08, -0.03], drift: { total: [-0.04, -0.01], days: [3, 8] }, eps: [-0.04, -0.01] },
  },
  {
    kind: 'contract', tone: 'good', weight: 2, sectors: ['industrials', 'tech', 'energy', 'health'],
    headlines: ['{name} wins multi-year government contract', '{name} lands its biggest customer deal ever', '{name} signs $2B supply agreement'],
    body: ['The deal adds years of predictable revenue. Management says margins on the work will be above average.'],
    impact: { jump: [0.04, 0.1], eps: [0.03, 0.07] },
  },
  {
    kind: 'recall', tone: 'bad', weight: 1.5, sectors: ['consumer', 'industrials', 'health'],
    headlines: ['{name} issues nationwide recall', 'Regulators order {name} to pull products from shelves', '{name} recall widens after more complaints'],
    body: ['The company expects a one-time charge and says it is working with regulators. Lawsuits are likely to follow.'],
    impact: { jump: [-0.12, -0.04], drift: { total: [-0.04, 0], days: [3, 7] }, vol: 1.6, eps: [-0.05, -0.02] },
  },
  {
    kind: 'ceo-exit', tone: 'bad', weight: 1.2,
    headlines: ['{name} CEO resigns effective immediately', '{name} chief executive steps down without explanation', 'Shake-up at {name} as CEO departs'],
    body: ['The board named an interim chief and gave no reason. Sudden exits tend to make investors nervous.'],
    impact: { jump: [-0.1, -0.03], vol: 1.6 },
  },
  {
    kind: 'new-ceo', tone: 'good', weight: 1,
    headlines: ['{name} hires turnaround veteran as CEO', 'Investors cheer {name} pick for new chief executive'],
    body: ['The new chief has a record of cutting costs and growing margins at bigger rivals.'],
    impact: { jump: [0.02, 0.06], drift: { total: [0, 0.03], days: [5, 10] }, growth: 0.01 },
  },
  {
    kind: 'lawsuit', tone: 'bad', weight: 1.5,
    headlines: ['{name} hit with class-action lawsuit', 'Former customers sue {name} over hidden fees', '{name} loses patent case to smaller rival'],
    body: ['The amount at stake is unclear. Cases like this can drag on for years.'],
    impact: { jump: [-0.06, -0.02], eps: [-0.02, 0] },
  },
  {
    kind: 'breach', tone: 'bad', weight: 1.4, sectors: ['tech', 'finance', 'consumer'],
    headlines: ['{name} confirms data breach affecting millions', 'Hackers expose customer records at {name}'],
    body: ['The company says payment data may be included. Regulators have asked for details.'],
    impact: { jump: [-0.09, -0.03], drift: { total: [-0.03, 0], days: [2, 6] }, vol: 1.4, eps: [-0.02, 0] },
  },
  {
    kind: 'takeover-rumor', tone: 'good', weight: 1,
    headlines: ['Report: {name} explores sale to larger rival', 'Takeover chatter sends {name} shares jumping', '{name} said to have hired bankers to field offers'],
    body: ['Neither company has commented. Rumors like this do not always lead to a deal.'],
    impact: { jump: [0.06, 0.15], drift: { total: [-0.06, 0.02], days: [8, 20] }, vol: 1.8 },
  },
  {
    kind: 'upgrade', tone: 'good', weight: 3.5,
    headlines: ['Analysts upgrade {ticker} to buy', '{name} gets price-target bump from Holloway & Co.', 'Brokers turn bullish on {name}'],
    body: ['The note points to improving margins and says the shares look cheap against peers.'],
    impact: { jump: [0.01, 0.035] },
  },
  {
    kind: 'downgrade', tone: 'bad', weight: 3.5,
    headlines: ['Analysts downgrade {ticker} to sell', '{name} cut to underweight at Marsh Street Research', 'Brokers sour on {name} after recent run'],
    body: ['The note says growth is slowing and the shares are priced for perfection.'],
    impact: { jump: [-0.035, -0.01] },
  },
  {
    kind: 'buyback', tone: 'good', weight: 1.5,
    headlines: ['{name} announces big share buyback', '{name} to return more cash to shareholders'],
    body: ['Buying back shares spreads profits over fewer shares, which lifts earnings per share.'],
    impact: { jump: [0.015, 0.04], eps: [0.01, 0.03] },
  },
  {
    kind: 'short-report', tone: 'bad', weight: 0.8,
    headlines: ['Short seller targets {name} in scathing report', 'Activist short claims {name} inflates its numbers'],
    body: ['The company calls the report "misleading" and says it will respond in detail.'],
    impact: { jump: [-0.15, -0.05], drift: { total: [-0.02, 0.05], days: [5, 15] }, vol: 2.0 },
  },
  {
    kind: 'drug-approved', tone: 'good', weight: 2, sectors: ['health'],
    headlines: ['Regulators approve {name} treatment', '{name} drug clears final trial with strong results'],
    body: ['Approval opens a market worth billions. The company plans to launch within months.'],
    impact: { jump: [0.1, 0.3], drift: { total: [0, 0.06], days: [4, 10] }, vol: 1.8, eps: [0.08, 0.2], growth: 0.03 },
  },
  {
    kind: 'drug-rejected', tone: 'bad', weight: 1.6, sectors: ['health'],
    headlines: ['{name} trial misses its main goal', 'Regulators reject {name} drug application'],
    body: ['The company may need to run another trial, which could take years and cost hundreds of millions.'],
    impact: { jump: [-0.35, -0.12], vol: 1.8, eps: [-0.15, -0.05], growth: -0.03 },
  },
];

export const SECTOR_EVENTS: SectorEvent[] = [
  {
    kind: 'oil-spike', sector: 'energy', tone: 'good', weight: 1.2,
    headlines: ['Oil jumps 9% as major pipeline goes offline', 'Crude surges after producers agree to cut output'],
    body: ['Higher oil prices fatten drillers\' profits but raise fuel costs for shippers and airlines.'],
    effects: { energy: { jump: [0.03, 0.07], drift: { total: [0, 0.04], days: [4, 10] } }, industrials: { jump: [-0.025, -0.01] }, consumer: { jump: [-0.015, 0] } },
  },
  {
    kind: 'oil-glut', sector: 'energy', tone: 'bad', weight: 1.2,
    headlines: ['Oil slides as global stockpiles swell', 'Crude falls to two-year low on weak demand'],
    body: ['Cheap oil squeezes drillers but helps anyone who burns a lot of fuel.'],
    effects: { energy: { jump: [-0.07, -0.03], drift: { total: [-0.04, 0], days: [4, 10] } }, industrials: { jump: [0.005, 0.02] } },
  },
  {
    kind: 'chip-glut', sector: 'tech', tone: 'good', weight: 1,
    headlines: ['Chip shortage finally eases', 'Tech spending rebounds as companies upgrade gear'],
    body: ['Suppliers say order books are filling up again for the first time in a year.'],
    effects: { tech: { jump: [0.02, 0.05], drift: { total: [0, 0.03], days: [5, 12] } } },
  },
  {
    kind: 'tech-regulation', sector: 'tech', tone: 'bad', weight: 1,
    headlines: ['Lawmakers unveil sweeping tech privacy bill', 'Regulators open antitrust probe into software makers'],
    body: ['The rules could raise costs across the industry. Final details are months away.'],
    effects: { tech: { jump: [-0.05, -0.02], vol: 1.3 } },
  },
  {
    kind: 'consumer-boom', sector: 'consumer', tone: 'good', weight: 1,
    headlines: ['Retail sales blow past forecasts', 'Shoppers keep spending despite higher prices'],
    body: ['Stores and restaurants report busy months. Economists say household finances look healthy.'],
    effects: { consumer: { jump: [0.015, 0.04], drift: { total: [0, 0.02], days: [3, 8] } } },
  },
  {
    kind: 'consumer-slump', sector: 'consumer', tone: 'bad', weight: 1,
    headlines: ['Consumer confidence drops to 3-year low', 'Retail sales fall for third straight month'],
    body: ['Households are cutting back on non-essentials. Discretionary brands feel it first.'],
    effects: { consumer: { jump: [-0.04, -0.015], drift: { total: [-0.02, 0], days: [3, 8] } } },
  },
  {
    kind: 'drug-pricing', sector: 'health', tone: 'bad', weight: 0.8,
    headlines: ['Drug pricing bill gains momentum in Congress', 'Government moves to cap prices on common medicines'],
    body: ['Healthcare companies could see thinner margins if the bill passes.'],
    effects: { health: { jump: [-0.05, -0.02], vol: 1.3 } },
  },
  {
    kind: 'bank-wobble', sector: 'finance', tone: 'bad', weight: 0.8,
    headlines: ['Small lender collapses, rattling bank stocks', 'Depositors pull money from regional banks'],
    body: ['Regulators say the system is sound, but investors are selling first and asking questions later.'],
    effects: { finance: { jump: [-0.08, -0.03], drift: { total: [-0.03, 0.02], days: [5, 12] }, vol: 1.7 } },
  },
  {
    kind: 'hurricane', sector: 'finance', tone: 'bad', weight: 0.6,
    headlines: ['Category 4 hurricane makes landfall on the Gulf Coast', 'Insurers brace for record storm claims'],
    body: ['Early estimates put insured losses in the billions. Rebuilding could keep builders busy.'],
    effects: { finance: { jump: [-0.04, -0.015] }, industrials: { jump: [0, 0.02] } },
  },
  {
    kind: 'infrastructure', sector: 'industrials', tone: 'good', weight: 1,
    headlines: ['Infrastructure bill passes with bipartisan support', 'Freight volumes hit record as factories ramp up'],
    body: ['Billions in new spending on roads, rail and power will flow to builders and shippers.'],
    effects: { industrials: { jump: [0.02, 0.05], drift: { total: [0, 0.03], days: [5, 12] } }, energy: { jump: [0, 0.015] } },
  },
];

export const MARKET_EVENTS: MarketEvent[] = [
  {
    kind: 'rate-cut', tone: 'good', weight: 1,
    headlines: ['Central bank cuts interest rates', 'Fed surprises markets with a rate cut'],
    body: ['Cheaper borrowing tends to lift stocks, though banks earn less on loans.'],
    market: { jump: [0.008, 0.02], drift: { total: [0, 0.015], days: [5, 10] } },
    sectors: { finance: { jump: [-0.02, -0.005] }, tech: { jump: [0, 0.015] } },
    regime: { to: 'bull', p: 0.25 },
  },
  {
    kind: 'rate-hike', tone: 'bad', weight: 1,
    headlines: ['Central bank raises rates to fight inflation', 'Fed hikes and signals more to come'],
    body: ['Higher rates make borrowing pricier and future profits worth less today. Banks tend to benefit.'],
    market: { jump: [-0.025, -0.008], vol: 1.3 },
    sectors: { finance: { jump: [0.005, 0.02] }, tech: { jump: [-0.02, 0] } },
    regime: { to: 'bear', p: 0.15 },
  },
  {
    kind: 'jobs-strong', tone: 'good', weight: 1.5,
    headlines: ['Economy adds far more jobs than expected', 'Unemployment falls to multi-decade low'],
    body: ['A strong job market keeps people spending, which is good news for most companies.'],
    market: { jump: [0.004, 0.014] },
    sectors: { consumer: { jump: [0, 0.01] } },
  },
  {
    kind: 'recession-fears', tone: 'bad', weight: 1,
    headlines: ['Recession fears grip markets', 'Factory orders plunge, stoking slowdown worries'],
    body: ['Investors are moving into safer assets. Steady dividend payers usually hold up better.'],
    market: { jump: [-0.035, -0.012], drift: { total: [-0.03, 0], days: [5, 15] }, vol: 1.6 },
    regime: { to: 'bear', p: 0.35 },
  },
  {
    kind: 'inflation-cools', tone: 'good', weight: 1.2,
    headlines: ['Inflation cools more than forecast', 'Prices rise at slowest pace in two years'],
    body: ['Cooler inflation gives the central bank room to stop raising rates.'],
    market: { jump: [0.006, 0.018] },
    regime: { to: 'bull', p: 0.15 },
  },
  {
    kind: 'flash-crash', tone: 'bad', weight: 0.4,
    headlines: ['Stocks plunge in chaotic trading session', 'Sell-off snowballs as automated funds dump shares'],
    body: ['Traders blame forced selling rather than any one piece of news. Crashes like this sometimes bounce back fast.'],
    market: { jump: [-0.07, -0.035], drift: { total: [0.01, 0.04], days: [4, 10] }, vol: 2.2 },
  },
  {
    kind: 'geopolitics', tone: 'bad', weight: 0.8,
    headlines: ['Trade talks collapse, tariffs threatened', 'Tensions flare overseas, markets turn jittery'],
    body: ['Uncertainty tends to hit stocks broadly and push up oil.'],
    market: { jump: [-0.025, -0.008], vol: 1.4 },
    sectors: { energy: { jump: [0.01, 0.03] }, industrials: { jump: [-0.02, 0] } },
  },
];

/** Moves that today's news adds on top of the normal market. */
export interface Shocks {
  market: number;
  sectors: Record<SectorId, number>;
  companies: Record<string, number>;
}

export function emptyShocks(): Shocks {
  return {
    market: 0,
    sectors: Object.fromEntries(SECTOR_IDS.map((s) => [s, 0])) as Record<SectorId, number>,
    companies: {},
  };
}

function fill(template: string, def?: CompanyDef): string {
  if (!def) return template;
  return template.replaceAll('{name}', def.name).replaceAll('{ticker}', def.ticker).replaceAll('..', '.');
}

function makeDrift(rng: Rng, impact: Impact) {
  if (!impact.drift) return undefined;
  const days = randInt(rng, impact.drift.days[0], impact.drift.days[1]);
  const total = uniform(rng, impact.drift.total[0], impact.drift.total[1]);
  return { perDay: total / days, days };
}

/** Apply a company headline. Returns the size of the immediate move. */
export function applyCompanyImpact(state: GameState, rng: Rng, ticker: string, impact: Impact, shocks: Shocks): number {
  const c = state.companies[ticker];
  const jump = uniform(rng, impact.jump[0], impact.jump[1]);
  shocks.companies[ticker] = (shocks.companies[ticker] ?? 0) + jump;
  c.sentiment += jump;
  const drift = makeDrift(rng, impact);
  if (drift) c.drifts.push(drift);
  if (impact.vol) c.volMult = Math.max(c.volMult, impact.vol);
  if (impact.eps) {
    // Lasting earnings changes move fair value, so take them out of
    // sentiment to avoid counting the same news twice.
    const change = uniform(rng, impact.eps[0], impact.eps[1]);
    c.eps *= 1 + change;
    c.sentiment -= Math.log(1 + change);
  }
  if (impact.growth) c.growth += impact.growth;
  return jump;
}

function applySectorImpact(state: GameState, rng: Rng, sector: SectorId, impact: Impact, shocks: Shocks) {
  shocks.sectors[sector] += uniform(rng, impact.jump[0], impact.jump[1]);
  const drift = makeDrift(rng, impact);
  if (drift) state.sectors[sector].drifts.push(drift);
  if (impact.vol) {
    for (const def of COMPANIES) {
      if (def.sector === sector) {
        const c = state.companies[def.ticker];
        c.volMult = Math.max(c.volMult, impact.vol);
      }
    }
  }
}

function newsItem(state: GameState, partial: Omit<NewsItem, 'id' | 'day'>): NewsItem {
  return { id: state.nextId++, day: state.day, ...partial };
}

/** Chances per trading day. Roughly one headline every two days, plus earnings. */
const COMPANY_EVENT_P = 0.012;
const SECTOR_EVENT_P = 0.035;
const MARKET_EVENT_P = 0.022;

/** Roll today's random headlines and apply their effects. */
export function rollEvents(state: GameState, rng: Rng, shocks: Shocks): NewsItem[] {
  const out: NewsItem[] = [];

  if (chance(rng, MARKET_EVENT_P)) {
    const ev = pickWeighted(rng, MARKET_EVENTS, (e) => e.weight)!;
    shocks.market += uniform(rng, ev.market.jump[0], ev.market.jump[1]);
    const drift = makeDrift(rng, ev.market);
    if (drift) state.market.drifts.push(drift);
    if (ev.market.vol) state.market.volMult = Math.max(state.market.volMult, ev.market.vol);
    for (const [sector, impact] of Object.entries(ev.sectors ?? {})) {
      applySectorImpact(state, rng, sector as SectorId, impact, shocks);
    }
    if (ev.regime && chance(rng, ev.regime.p)) state.market.regime = ev.regime.to;
    out.push(newsItem(state, {
      headline: pick(rng, ev.headlines), body: pick(rng, ev.body), scope: 'market',
      tickers: [], sectors: Object.keys(ev.sectors ?? {}) as SectorId[], tone: ev.tone, kind: ev.kind,
    }));
  }

  if (chance(rng, SECTOR_EVENT_P)) {
    const ev = pickWeighted(rng, SECTOR_EVENTS, (e) => e.weight)!;
    for (const [sector, impact] of Object.entries(ev.effects)) {
      applySectorImpact(state, rng, sector as SectorId, impact, shocks);
    }
    out.push(newsItem(state, {
      headline: pick(rng, ev.headlines), body: pick(rng, ev.body), scope: 'sector',
      tickers: [], sectors: Object.keys(ev.effects) as SectorId[], tone: ev.tone, kind: ev.kind,
    }));
  }

  for (const def of COMPANIES) {
    if (!chance(rng, COMPANY_EVENT_P * def.eventRisk)) continue;
    const ev = pickWeighted(rng, COMPANY_EVENTS, (e) => (!e.sectors || e.sectors.includes(def.sector) ? e.weight : 0));
    if (!ev) continue;
    applyCompanyImpact(state, rng, def.ticker, ev.impact, shocks);
    out.push(newsItem(state, {
      headline: fill(pick(rng, ev.headlines), def), body: fill(pick(rng, ev.body), def), scope: 'company',
      tickers: [def.ticker], sectors: [def.sector], tone: ev.tone, kind: ev.kind,
    }));
  }

  return out;
}

export function longRunGrowth(def: CompanyDef): number {
  return Math.min(def.growth, 0.06 + (def.growth - 0.06) * 0.35);
}

export function fmtMoney(n: number): string {
  return `$${n.toFixed(2)}`;
}

/**
 * Quarterly earnings report. Compares actual profit to what analysts
 * expected, moves the stock on the surprise, and writes the headline.
 */
export function reportEarnings(state: GameState, rng: Rng, ticker: string, shocks: Shocks): NewsItem {
  const def = COMPANY_BY_TICKER[ticker];
  const c = state.companies[ticker];
  const expected = (c.eps / 4) * Math.exp(c.growth / 4);
  const surprise = Math.max(-0.6, Math.min(0.6, normal(rng) * def.surpriseSd));
  const actual = expected * (1 + surprise);

  // Part of the surprise sticks to future earnings; guidance nudges growth.
  c.eps *= 1 + surprise * 0.5;
  c.growth = Math.max(-0.1, Math.min(0.45, c.growth + surprise * 0.15));
  // Growth drifts toward a long-run rate. Fast growers slow down as they get big.
  c.growth += (longRunGrowth(def) - c.growth) * 0.12;

  // Reaction is bigger than the surprise itself; noise reflects the call with management.
  const reaction = Math.max(-0.3, Math.min(0.3, surprise * 0.8 + normal(rng) * 0.015));
  const persistent = Math.log(1 + surprise * 0.5);
  shocks.companies[ticker] = (shocks.companies[ticker] ?? 0) + reaction;
  c.sentiment += reaction - persistent;
  c.volMult = Math.max(c.volMult, 1.3);

  const pct = Math.round(Math.abs(surprise) * 100);
  const nums = `EPS of ${fmtMoney(actual)} against ${fmtMoney(expected)} expected`;
  let headline: string;
  let tone: Tone;
  if (surprise > 0.02) {
    tone = 'good';
    headline = pct >= 10 ? `${def.name} smashes earnings estimates` : `${def.name} beats on earnings`;
  } else if (surprise < -0.02) {
    tone = 'bad';
    headline = pct >= 10 ? `${def.name} badly misses earnings` : `${def.name} falls short of estimates`;
  } else {
    tone = 'neutral';
    headline = `${def.name} reports earnings in line with forecasts`;
  }
  const body = tone === 'neutral'
    ? `Quarterly ${nums}. No big surprises either way.`
    : `Quarterly ${nums}, a ${pct}% ${tone === 'good' ? 'beat' : 'miss'}.`;
  return newsItem(state, { headline, body, scope: 'company', tickers: [ticker], sectors: [def.sector], tone, kind: 'earnings' });
}

export function sectorName(id: SectorId): string {
  return SECTORS[id].name;
}
