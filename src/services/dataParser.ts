import type { MarketDataset, OhlcvBar, SecuritySeries } from '../types/quant';

type XlsxModule = typeof import('xlsx');

export interface ParsedUploadSummary {
  dataset: MarketDataset;
  warnings: string[];
}

/**
 * Normalizes date strings into YYYY-MM-DD when possible.
 */
function normalizeDateValue(raw: unknown, XLSX: XlsxModule): string {
  if (typeof raw === 'number') {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${m}-${d}`;
    }
  }
  const str = String(raw ?? '').trim();
  if (!str) return '';
  const dt = new Date(str);
  if (!Number.isNaN(dt.getTime())) {
    return dt.toISOString().slice(0, 10);
  }
  return str;
}

/**
 * Parses uploaded CSV or Excel (.xlsx/.xls) files into QUANTIX's standardized MarketDataset.
 * Supports two formats automatically:
 * 1. Wide Price Matrix: Date | SYM1 | SYM2 | SYM3 ...
 * 2. Long OHLCV Table: Date | Symbol | Open | High | Low | Close | Volume
 */
export async function parseMarketUploadFile(file: File): Promise<ParsedUploadSummary> {
  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('File exceeds 15 MB limit. Please upload a smaller CSV or Excel workbook.');
  }

  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded workbook does not contain any readable sheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  if (rows.length < 15) {
    throw new Error('Dataset must contain at least 15 trading observations for statistical estimation.');
  }

  const headers = Object.keys(rows[0] ?? {});
  const lowerMap = new Map(headers.map((h) => [h.trim().toLowerCase(), h]));

  const dateCol =
    lowerMap.get('date') ??
    lowerMap.get('timestamp') ??
    lowerMap.get('time') ??
    headers[0];

  const symbolCol = lowerMap.get('symbol') ?? lowerMap.get('ticker');
  const closeCol = lowerMap.get('close') ?? lowerMap.get('adj close') ?? lowerMap.get('price');

  const warnings: string[] = [];
  let missingImputed = 0;

  if (symbolCol && closeCol) {
    // Format 2: Long OHLCV table
    const openCol = lowerMap.get('open');
    const highCol = lowerMap.get('high');
    const lowCol = lowerMap.get('low');
    const volCol = lowerMap.get('volume');
    const sectorCol = lowerMap.get('sector');

    const grouped = new Map<string, { sector: string; byDate: Map<string, OhlcvBar> }>();
    const allDatesSet = new Set<string>();

    for (const row of rows) {
      const sym = String(row[symbolCol] ?? '').trim().toUpperCase();
      const dateStr = normalizeDateValue(row[dateCol], XLSX);
      const closeVal = Number(row[closeCol]);
      if (!sym || !dateStr || !Number.isFinite(closeVal) || closeVal <= 0) continue;

      allDatesSet.add(dateStr);
      if (!grouped.has(sym)) {
        grouped.set(sym, {
          sector: sectorCol && row[sectorCol] ? String(row[sectorCol]).trim() : 'Uploaded Equity',
          byDate: new Map(),
        });
      }
      const existing = grouped.get(sym);
      if (existing?.byDate.has(dateStr)) {
        throw new Error(
          `Duplicate observation for ${sym} on ${dateStr}. Remove duplicate Symbol + Date rows and upload again.`
        );
      }

      const openVal = openCol && Number.isFinite(Number(row[openCol])) ? Number(row[openCol]) : closeVal;
      const highVal = highCol && Number.isFinite(Number(row[highCol])) ? Number(row[highCol]) : Math.max(openVal, closeVal);
      const lowVal = lowCol && Number.isFinite(Number(row[lowCol])) ? Number(row[lowCol]) : Math.min(openVal, closeVal);
      const volVal = volCol && Number.isFinite(Number(row[volCol])) ? Number(row[volCol]) : 0;

      grouped.get(sym)!.byDate.set(dateStr, {
        date: dateStr,
        open: openVal,
        high: highVal,
        low: lowVal,
        close: closeVal,
        volume: volVal,
      });
    }

    const sortedDates = Array.from(allDatesSet).sort();
    if (grouped.size < 2) {
      throw new Error('Portfolio analysis requires at least 2 distinct security symbols in the uploaded file.');
    }

    const securities: SecuritySeries[] = [];
    for (const [sym, info] of grouped.entries()) {
      const bars: OhlcvBar[] = [];
      let lastBar: OhlcvBar | null = null;
      for (const dt of sortedDates) {
        const found = info.byDate.get(dt);
        if (found) {
          bars.push(found);
          lastBar = found;
        } else if (lastBar) {
          missingImputed++;
          bars.push({ ...lastBar, date: dt, volume: 0 });
        }
      }
      if (bars.length < sortedDates.length) {
        // Backfill leading missing observations with first available price
        const firstValid = bars[0];
        if (!firstValid) continue;
        while (bars.length < sortedDates.length) {
          missingImputed++;
          bars.unshift({ ...firstValid, date: sortedDates[sortedDates.length - bars.length - 1], volume: 0 });
        }
      }

      const simpleReturns: number[] = [];
      const logReturns: number[] = [];
      for (let i = 1; i < bars.length; i++) {
        const r = bars[i].close / bars[i - 1].close - 1;
        simpleReturns.push(r);
        logReturns.push(Math.log(bars[i].close / bars[i - 1].close));
      }

      securities.push({
        symbol: sym,
        name: sym,
        sector: info.sector,
        marketCapPkrBn: null,
        bars,
        simpleReturns,
        logReturns,
      });
    }

    if (missingImputed > 0) {
      warnings.push(
        `${missingImputed} missing price observations were forward-filled or backfilled. ` +
        `These imputed prices can create artificial zero returns; review the source data before relying on risk estimates.`
      );
    }

    return buildFinalUploadedDataset(file.name, sortedDates, securities, missingImputed, warnings);
  }

  // Format 1: Wide price matrix (Date, Asset1, Asset2, ...)
  const assetCols = headers.filter((h) => h !== dateCol);
  const numericAssetCols = assetCols.filter((col) => {
    const validCount = rows.filter((r) => Number.isFinite(Number(r[col])) && Number(r[col]) > 0).length;
    return validCount >= Math.floor(rows.length * 0.5);
  });

  if (numericAssetCols.length < 2) {
    throw new Error(
      'Could not detect at least 2 numeric asset price columns. Expected columns like Date, OGDC, MEBL, LUCK... or Date, Symbol, Close.'
    );
  }

  const parsedRows = rows
    .map((r) => ({ date: normalizeDateValue(r[dateCol], XLSX), raw: r }))
    .filter((r) => r.date.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const dates = parsedRows.map((r) => r.date);
  if (new Set(dates).size !== dates.length) {
    throw new Error(
      'Duplicate dates were found in the wide price matrix. Keep exactly one row per trading date.'
    );
  }

  const securities: SecuritySeries[] = numericAssetCols.map((col) => {
    const rawPrices = parsedRows.map((r) => {
      const v = Number(r.raw[col]);
      return Number.isFinite(v) && v > 0 ? v : null;
    });

    // Forward-fill then back-fill missing values transparently
    let lastValid = rawPrices.find((v) => v !== null) ?? 100;
    const filled: number[] = [];
    for (const p of rawPrices) {
      if (p === null) {
        missingImputed++;
        filled.push(lastValid);
      } else {
        lastValid = p;
        filled.push(p);
      }
    }

    const bars: OhlcvBar[] = filled.map((close, idx) => ({
      date: dates[idx],
      open: idx === 0 ? close : filled[idx - 1],
      high: close,
      low: close,
      close,
      volume: 0,
    }));

    const simpleReturns: number[] = [];
    const logReturns: number[] = [];
    for (let i = 1; i < filled.length; i++) {
      simpleReturns.push(filled[i] / filled[i - 1] - 1);
      logReturns.push(Math.log(filled[i] / filled[i - 1]));
    }

    return {
      symbol: col.trim().toUpperCase(),
      name: col.trim(),
      sector: 'Uploaded Series',
      marketCapPkrBn: null,
      bars,
      simpleReturns,
      logReturns,
    };
  });

  if (missingImputed > 0) {
    warnings.push(`${missingImputed} missing observations were forward-filled to maintain aligned return series.`);
  }

  return buildFinalUploadedDataset(file.name, dates, securities, missingImputed, warnings);
}

function buildFinalUploadedDataset(
  fileName: string,
  dates: string[],
  securities: SecuritySeries[],
  missingImputed: number,
  warnings: string[]
): ParsedUploadSummary {
  // Construct equal-weighted market index proxy from uploaded assets
  const nDays = dates.length;
  const nAssets = securities.length;

  if (nDays < 2) {
    throw new Error('Uploaded dataset must contain at least two distinct trading dates.');
  }
  if (nAssets < 2) {
    throw new Error('Uploaded dataset must contain at least two valid securities.');
  }
  for (const security of securities) {
    if (
      security.bars.length !== nDays ||
      security.simpleReturns.length !== nDays - 1 ||
      security.logReturns.length !== nDays - 1
    ) {
      throw new Error(
        `Inconsistent date/return lengths for ${security.symbol}. Check the uploaded observations.`
      );
    }
  }

  const benchmarkSimple: number[] = [];
  const benchmarkLog: number[] = [];
  const benchmarkBars: OhlcvBar[] = [];
  let idxLevel = 1000;

  benchmarkBars.push({
    date: dates[0],
    open: idxLevel,
    high: idxLevel,
    low: idxLevel,
    close: idxLevel,
    volume: 0,
  });

  for (let t = 1; t < nDays; t++) {
    let avgR = 0;
    for (let i = 0; i < nAssets; i++) {
      avgR += securities[i].simpleReturns[t - 1] ?? 0;
    }
    avgR /= nAssets;
    benchmarkSimple.push(avgR);
    benchmarkLog.push(Math.log(1 + avgR));
    idxLevel = idxLevel * (1 + avgR);
    benchmarkBars.push({
      date: dates[t],
      open: Number((idxLevel / (1 + avgR)).toFixed(2)),
      high: Number(idxLevel.toFixed(2)),
      low: Number(idxLevel.toFixed(2)),
      close: Number(idxLevel.toFixed(2)),
      volume: 0,
    });
  }

  return {
    dataset: {
      id: `upload-${Date.now()}`,
      name: fileName.replace(/\.(csv|xlsx|xls)$/i, ''),
      exchange: 'Uploaded Dataset',
      currency: 'PKR',
      sourceType: 'uploaded_user_data',
      sourceLabel: `Uploaded User Data · ${fileName}`,
      lastUpdated: new Date().toISOString(),
      tradingDaysPerYear: 252,
      dates,
      securities,
      benchmark: {
        symbol: 'EW-IDX',
        name: 'Equal-Weight Uploaded Universe Proxy',
        bars: benchmarkBars,
        simpleReturns: benchmarkSimple,
        logReturns: benchmarkLog,
      },
      missingValuesImputed: missingImputed,
      notes: 'Market capitalization fundamentals are omitted because only price/volume series were uploaded.',
    },
    warnings,
  };
}
