import type { MarketDataset, OhlcvBar, SecuritySeries } from '../types/quant.ts';

/**
 * Deterministic Mulberry32 PRNG for reproducible sample demonstration datasets.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

interface PsxTickerBlueprint {
  symbol: string;
  name: string;
  sector: string;
  initialPricePkr: number;
  marketCapPkrBn: number;
  annualDrift: number;
  idioVol: number;
  betaMarket: number;
  sectorFactorIndex: number; // 0: Energy/Power, 1: Banking, 2: Industrial/Fert/Cement, 3: Tech
  baseVolume: number;
}

const PSX_BLUEPRINTS: PsxTickerBlueprint[] = [
  {
    symbol: 'OGDC',
    name: 'Oil & Gas Development Co.',
    sector: 'Oil & Gas Exploration',
    initialPricePkr: 112.4,
    marketCapPkrBn: 685.2,
    annualDrift: 0.24,
    idioVol: 0.21,
    betaMarket: 1.12,
    sectorFactorIndex: 0,
    baseVolume: 4_850_000,
  },
  {
    symbol: 'PPL',
    name: 'Pakistan Petroleum Ltd.',
    sector: 'Oil & Gas Exploration',
    initialPricePkr: 98.6,
    marketCapPkrBn: 368.4,
    annualDrift: 0.22,
    idioVol: 0.24,
    betaMarket: 1.18,
    sectorFactorIndex: 0,
    baseVolume: 4_120_000,
  },
  {
    symbol: 'MEBL',
    name: 'Meezan Bank Ltd.',
    sector: 'Commercial Banks',
    initialPricePkr: 168.5,
    marketCapPkrBn: 412.8,
    annualDrift: 0.28,
    idioVol: 0.17,
    betaMarket: 0.94,
    sectorFactorIndex: 1,
    baseVolume: 2_380_000,
  },
  {
    symbol: 'MCB',
    name: 'MCB Bank Ltd.',
    sector: 'Commercial Banks',
    initialPricePkr: 174.2,
    marketCapPkrBn: 279.6,
    annualDrift: 0.21,
    idioVol: 0.16,
    betaMarket: 0.85,
    sectorFactorIndex: 1,
    baseVolume: 1_150_000,
  },
  {
    symbol: 'FFC',
    name: 'Fauji Fertilizer Co.',
    sector: 'Fertilizer',
    initialPricePkr: 118.9,
    marketCapPkrBn: 342.1,
    annualDrift: 0.26,
    idioVol: 0.15,
    betaMarket: 0.72,
    sectorFactorIndex: 2,
    baseVolume: 1_690_000,
  },
  {
    symbol: 'EFERT',
    name: 'Engro Fertilizers Ltd.',
    sector: 'Fertilizer',
    initialPricePkr: 144.3,
    marketCapPkrBn: 248.5,
    annualDrift: 0.23,
    idioVol: 0.16,
    betaMarket: 0.76,
    sectorFactorIndex: 2,
    baseVolume: 1_540_000,
  },
  {
    symbol: 'LUCK',
    name: 'Lucky Cement Ltd.',
    sector: 'Cement',
    initialPricePkr: 735.0,
    marketCapPkrBn: 294.7,
    annualDrift: 0.25,
    idioVol: 0.20,
    betaMarket: 1.05,
    sectorFactorIndex: 2,
    baseVolume: 640_000,
  },
  {
    symbol: 'SYS',
    name: 'Systems Limited',
    sector: 'Technology & Communication',
    initialPricePkr: 412.0,
    marketCapPkrBn: 146.9,
    annualDrift: 0.20,
    idioVol: 0.25,
    betaMarket: 0.68,
    sectorFactorIndex: 3,
    baseVolume: 510_000,
  },
  {
    symbol: 'HUBC',
    name: 'Hub Power Company Ltd.',
    sector: 'Power Generation & Distribution',
    initialPricePkr: 116.8,
    marketCapPkrBn: 184.2,
    annualDrift: 0.18,
    idioVol: 0.22,
    betaMarket: 0.89,
    sectorFactorIndex: 0,
    baseVolume: 3_210_000,
  },
  {
    symbol: 'PSO',
    name: 'Pakistan State Oil Co.',
    sector: 'Oil & Gas Marketing',
    initialPricePkr: 172.0,
    marketCapPkrBn: 129.4,
    annualDrift: 0.19,
    idioVol: 0.26,
    betaMarket: 1.24,
    sectorFactorIndex: 0,
    baseVolume: 2_840_000,
  },
];

function generateTradingDates(count: number, startDateStr: string): string[] {
  const dates: string[] = [];
  const d = new Date(`${startDateStr}T00:00:00Z`);
  while (dates.length < count) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(d.toISOString().slice(0, 10));
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dates;
}

export function buildPsxSampleDataset(seed = 202604): MarketDataset {
  const rng = createSeededRng(seed);
  const numDays = 504; // 2 trading years (252 * 2)
  const dt = 1 / 252;
  const sqrtDt = Math.sqrt(dt);
  const dates = generateTradingDates(numDays, '2024-01-02');

  // Market factor (KSE-100) with mild GARCH-like volatility clustering + regime shift
  const marketDrift = 0.21;
  let marketVol = 0.165;
  const marketReturns: number[] = [];
  const marketBars: OhlcvBar[] = [];
  let kseLevel = 64200;

  // Sector factor shocks (4 sectors)
  const sectorShocks: number[][] = Array.from({ length: 4 }, () => []);

  for (let t = 0; t < numDays; t++) {
    const zM = sampleStandardNormal(rng);
    // Mild volatility clustering
    marketVol = Math.sqrt(
      0.000018 + 0.08 * Math.pow(marketVol * zM, 2) + 0.86 * Math.pow(marketVol, 2)
    );
    marketVol = Math.min(0.32, Math.max(0.11, marketVol));

    const rM = (marketDrift - 0.5 * marketVol * marketVol) * dt + marketVol * sqrtDt * zM;
    if (t > 0) {
      marketReturns.push(rM);
      kseLevel = kseLevel * Math.exp(rM);
    }

    const intraRange = Math.abs(sampleStandardNormal(rng)) * 0.006 + 0.004;
    const open = t === 0 ? kseLevel : marketBars[t - 1].close * (1 + sampleStandardNormal(rng) * 0.0018);
    const close = Number(kseLevel.toFixed(2));
    const high = Number((Math.max(open, close) * (1 + intraRange)).toFixed(2));
    const low = Number((Math.min(open, close) * (1 - intraRange)).toFixed(2));
    const vol = Math.round(280_000_000 * (0.75 + rng() * 0.65));
    marketBars.push({ date: dates[t], open: Number(open.toFixed(2)), high, low, close, volume: vol });

    for (let s = 0; s < 4; s++) {
      sectorShocks[s].push(sampleStandardNormal(rng));
    }
  }

  const securities: SecuritySeries[] = PSX_BLUEPRINTS.map((bp) => {
    const bars: OhlcvBar[] = [];
    const simpleReturns: number[] = [];
    const logReturns: number[] = [];
    let price = bp.initialPricePkr;
    let prevShock = 0;

    for (let t = 0; t < numDays; t++) {
      const zIdio = sampleStandardNormal(rng);
      const zSector = sectorShocks[bp.sectorFactorIndex][t];
      const marketR = t === 0 ? 0 : marketReturns[t - 1];

      // Multi-factor return with realistic momentum autocorrelation + sector coupling
      const sectorVol = 0.095;
      const arMomentum = 0.03 * prevShock;
      const logR =
        bp.annualDrift * dt +
        bp.betaMarket * (marketR - marketDrift * dt) +
        sectorVol * sqrtDt * zSector +
        bp.idioVol * sqrtDt * zIdio +
        arMomentum -
        0.5 * (bp.idioVol * bp.idioVol) * dt;

      prevShock = bp.idioVol * sqrtDt * zIdio;

      if (t > 0) {
        logReturns.push(logR);
        const simpleR = Math.exp(logR) - 1;
        simpleReturns.push(simpleR);
        price = price * Math.exp(logR);
      }

      const spread = (Math.abs(logR) * 0.6 + 0.005) * (0.8 + rng() * 0.5);
      const prevClose = t === 0 ? price : bars[t - 1].close;
      const open = Number((prevClose * (1 + sampleStandardNormal(rng) * 0.0025)).toFixed(2));
      const close = Number(price.toFixed(2));
      const high = Number((Math.max(open, close) * (1 + spread)).toFixed(2));
      const low = Number((Math.max(1, Math.min(open, close) * (1 - spread))).toFixed(2));
      const volMult = 0.65 + Math.abs(logR) * 35 + rng() * 0.5;
      const volume = Math.round(bp.baseVolume * volMult);

      bars.push({ date: dates[t], open, high, low, close, volume });
    }

    return {
      symbol: bp.symbol,
      name: bp.name,
      sector: bp.sector,
      marketCapPkrBn: bp.marketCapPkrBn,
      bars,
      simpleReturns,
      logReturns,
    };
  });

  const marketLogReturns = marketReturns;
  const marketSimpleReturns = marketLogReturns.map((r) => Math.exp(r) - 1);

  return {
    id: 'psx-kse100-sample',
    name: 'PSX Blue-Chip Multi-Sector Universe (10 Equities)',
    exchange: 'Pakistan Stock Exchange (PSX)',
    currency: 'PKR',
    sourceType: 'sample_demonstration',
    sourceLabel:
      'Sample Demonstration Data · Deterministic 504-day PSX Multi-Factor Model (Not a Live Feed)',
    lastUpdated: '2026-12-05T00:00:00Z',
    tradingDaysPerYear: 252,
    dates,
    securities,
    benchmark: {
      symbol: 'KSE100',
      name: 'KSE-100 Benchmark (Sample Model)',
      bars: marketBars,
      simpleReturns: marketSimpleReturns,
      logReturns: marketLogReturns,
    },
    missingValuesImputed: 0,
    notes:
      'Calibrated deterministic sample dataset representing 10 major PSX equities across Oil & Gas, Commercial Banks, Fertilizer, Cement, Technology, and Power sectors. Upload your own PSX CSV/Excel export in Market Intelligence to analyse live/historical vendor files.',
  };
}
