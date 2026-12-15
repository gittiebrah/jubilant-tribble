import type { CompanyDef } from './types';

/**
 * The listed companies. All fictional. Numbers are chosen so that
 * price / eps gives a believable P/E for each kind of business.
 */
export const COMPANIES: CompanyDef[] = [
  {
    ticker: 'LUMC', name: 'Lumen Circuitry', sector: 'tech',
    blurb: 'Designs the low-power chips inside phones, cars and smart thermostats.',
    startPrice: 142, sharesM: 410, eps: 4.4, growth: 0.16, vol: 0.32, beta: 1.3, sectorBeta: 1.1,
    payout: 0.05, eventRisk: 1.1, surpriseSd: 0.07,
  },
  {
    ticker: 'PRLX', name: 'Parallax Software', sector: 'tech',
    blurb: 'Sells accounting and payroll software to small businesses on monthly plans.',
    startPrice: 88, sharesM: 620, eps: 2.1, growth: 0.2, vol: 0.34, beta: 1.2, sectorBeta: 1.0,
    payout: 0, eventRisk: 1.0, surpriseSd: 0.06,
  },
  {
    ticker: 'BWAV', name: 'Brightwave Networks', sector: 'tech',
    blurb: 'Runs fiber and 5G networks across the Midlands. Steady, slow, pays a dividend.',
    startPrice: 37, sharesM: 1500, eps: 2.6, growth: 0.04, vol: 0.18, beta: 0.7, sectorBeta: 0.6,
    payout: 0.55, eventRisk: 0.7, surpriseSd: 0.03,
  },
  {
    ticker: 'CNDR', name: 'Cinder Ridge Oil', sector: 'energy',
    blurb: 'Pumps crude from shale basins. Its fortunes rise and fall with oil prices.',
    startPrice: 64, sharesM: 900, eps: 6.2, growth: 0.02, vol: 0.28, beta: 0.9, sectorBeta: 1.4,
    payout: 0.4, eventRisk: 0.9, surpriseSd: 0.09,
  },
  {
    ticker: 'SOLC', name: 'Solace Solar', sector: 'energy',
    blurb: 'Builds rooftop and utility-scale solar farms. Young, fast-growing, barely profitable.',
    startPrice: 29, sharesM: 380, eps: 0.6, growth: 0.3, vol: 0.5, beta: 1.4, sectorBeta: 0.8,
    payout: 0, eventRisk: 1.3, surpriseSd: 0.14,
  },
  {
    ticker: 'MPLF', name: 'Mapleton Foods', sector: 'consumer',
    blurb: 'Makes cereal, soups and frozen dinners found in nearly every grocery store.',
    startPrice: 51, sharesM: 700, eps: 3.0, growth: 0.04, vol: 0.16, beta: 0.5, sectorBeta: 0.8,
    payout: 0.6, eventRisk: 0.7, surpriseSd: 0.03,
  },
  {
    ticker: 'RVBD', name: 'Riverbend Apparel', sector: 'consumer',
    blurb: 'Outdoor clothing brand with 600 stores. Lives and dies by the holiday season.',
    startPrice: 46, sharesM: 260, eps: 2.5, growth: 0.07, vol: 0.3, beta: 1.1, sectorBeta: 1.2,
    payout: 0.25, eventRisk: 1.0, surpriseSd: 0.08,
  },
  {
    ticker: 'GSTO', name: 'Gusto Coffee Co.', sector: 'consumer',
    blurb: 'Coffee chain with 4,000 cafés and a loyalty app people actually use.',
    startPrice: 73, sharesM: 520, eps: 2.8, growth: 0.11, vol: 0.24, beta: 1.0, sectorBeta: 1.0,
    payout: 0.35, eventRisk: 1.0, surpriseSd: 0.05,
  },
  {
    ticker: 'HLCN', name: 'Halcyon Therapeutics', sector: 'health',
    blurb: 'Biotech with one approved drug and three in trials. Swings hard on trial news.',
    startPrice: 22, sharesM: 140, eps: 0.4, growth: 0.25, vol: 0.6, beta: 1.2, sectorBeta: 0.9,
    payout: 0, eventRisk: 1.8, surpriseSd: 0.18,
  },
  {
    ticker: 'WSTM', name: 'Westfield Medical', sector: 'health',
    blurb: 'Supplies hospitals with surgical tools, scanners and everyday medical gear.',
    startPrice: 118, sharesM: 330, eps: 5.6, growth: 0.07, vol: 0.2, beta: 0.7, sectorBeta: 1.0,
    payout: 0.3, eventRisk: 0.8, surpriseSd: 0.04,
  },
  {
    ticker: 'IRBG', name: 'Ironbridge Bank', sector: 'finance',
    blurb: 'Regional bank with 300 branches. Earns more when interest rates rise.',
    startPrice: 41, sharesM: 1100, eps: 4.1, growth: 0.05, vol: 0.22, beta: 1.1, sectorBeta: 1.3,
    payout: 0.4, eventRisk: 0.9, surpriseSd: 0.05,
  },
  {
    ticker: 'NLKI', name: 'Northlake Insurance', sector: 'finance',
    blurb: 'Home and car insurer. Quiet most years, until a hurricane season goes badly.',
    startPrice: 96, sharesM: 290, eps: 7.0, growth: 0.06, vol: 0.18, beta: 0.6, sectorBeta: 0.9,
    payout: 0.35, eventRisk: 0.8, surpriseSd: 0.07,
  },
  {
    ticker: 'ATLF', name: 'Atlas Freight', sector: 'industrials',
    blurb: 'Trucks, rail cars and warehouses. A good read on how busy the economy is.',
    startPrice: 58, sharesM: 450, eps: 3.6, growth: 0.06, vol: 0.24, beta: 1.2, sectorBeta: 1.1,
    payout: 0.3, eventRisk: 0.9, surpriseSd: 0.06,
  },
  {
    ticker: 'KSTL', name: 'Kestrel Aerospace', sector: 'industrials',
    blurb: 'Builds regional jets and satellite parts. Big contracts, long delays.',
    startPrice: 131, sharesM: 210, eps: 5.2, growth: 0.09, vol: 0.27, beta: 1.0, sectorBeta: 1.0,
    payout: 0.15, eventRisk: 1.1, surpriseSd: 0.08,
  },
];

export const COMPANY_BY_TICKER: Record<string, CompanyDef> = Object.fromEntries(
  COMPANIES.map((c) => [c.ticker, c]),
);
