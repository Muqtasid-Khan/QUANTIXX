import React, { useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Download, RotateCcw, Upload } from 'lucide-react';
import type { MarketDataset } from '../../types/quant';
import { parseMarketUploadFile } from '../../services/dataParser';
import { downloadCsvFile } from '../../services/reportGenerator';
import { computeCovarianceAndCorrelation } from '../../engines/portfolioEngine';
import { mean, stdDev } from '../../engines/mathUtils';
import { CandlestickVolumeChart, CorrelationHeatmap } from '../charts/QuantCharts';

interface MarketIntelligenceProps {
  dataset: MarketDataset;
  selectedSymbols: string[];
  onToggleSymbol: (symbol: string) => void;
  onSelectSymbols: (symbols: string[]) => void;
  onUploadDataset: (dataset: MarketDataset) => void;
  onResetSampleDataset: () => void;
  onSaveDatasetToCloud?: () => void;
}

export const MarketIntelligence: React.FC<MarketIntelligenceProps> = ({
  dataset,
  selectedSymbols,
  onToggleSymbol,
  onSelectSymbols,
  onUploadDataset,
  onResetSampleDataset,
  onSaveDatasetToCloud,
}) => {
  const [sectorFilter, setSectorFilter] = useState<string>('All Sectors');
  const [focusedSymbol, setFocusedSymbol] = useState<string>(dataset.securities[0]?.symbol ?? '');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sectors = useMemo(
    () => ['All Sectors', ...Array.from(new Set(dataset.securities.map((s) => s.sector)))],
    [dataset]
  );

  const filteredSecurities = useMemo(
    () =>
      sectorFilter === 'All Sectors'
        ? dataset.securities
        : dataset.securities.filter((s) => s.sector === sectorFilter),
    [dataset, sectorFilter]
  );

  const activeSecurities = useMemo(
    () => dataset.securities.filter((s) => selectedSymbols.includes(s.symbol)),
    [dataset, selectedSymbols]
  );

  const { corrMatrix } = useMemo(
    () =>
      activeSecurities.length >= 2
        ? computeCovarianceAndCorrelation(
            activeSecurities.map((s) => s.simpleReturns),
            dataset.tradingDaysPerYear
          )
        : { corrMatrix: [] },
    [activeSecurities, dataset.tradingDaysPerYear]
  );

  const inspectedSecurity =
    dataset.securities.find((s) => s.symbol === focusedSymbol) ?? dataset.securities[0];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadNotice(null);
    try {
      const parsed = await parseMarketUploadFile(file);
      onUploadDataset(parsed.dataset);
      setFocusedSymbol(parsed.dataset.securities[0]?.symbol ?? '');
      setSectorFilter('All Sectors');
      setUploadNotice(
        `Loaded "${parsed.dataset.name}" (${parsed.dataset.securities.length} securities, ${parsed.dataset.dates.length} sessions).${
          parsed.warnings.length > 0 ? ' ' + parsed.warnings.join(' ') : ''
        }`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse uploaded file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportMarketCsv = () => {
    const headers = ['Date', ...dataset.securities.map((s) => s.symbol)];
    const rows = dataset.dates.map((dt, idx) => [
      dt,
      ...dataset.securities.map((s) => s.bars[idx]?.close ?? ''),
    ]);
    downloadCsvFile(`${dataset.id}_closes.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* Data Source Provenance & Upload Bar */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-semibold text-slate-200">{dataset.name}</div>
          <div className="text-xs text-slate-400 break-words">
            <span>{dataset.sourceLabel}</span>
            <span aria-hidden="true" className="mx-2">·</span>
            <span>Updated {dataset.lastUpdated.slice(0, 10)}</span>
          </div>
          <p className="text-[11px] text-slate-500 max-w-2xl">{dataset.notes}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-500 transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload CSV / Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportMarketCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Prices CSV</span>
          </button>
          {onSaveDatasetToCloud && (
            <button
              type="button"
              onClick={onSaveDatasetToCloud}
              className="inline-flex items-center gap-2 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-3.5 py-2 text-xs font-medium text-[#C5A66A] hover:bg-[#1E324B] transition-colors whitespace-nowrap"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save Dataset to Cloud</span>
            </button>
          )}
          {dataset.sourceType === 'uploaded_user_data' && (
            <button
              type="button"
              onClick={() => {
                onResetSampleDataset();
                setUploadNotice(null);
                setUploadError(null);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restore PSX Sample</span>
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <div className="rounded-lg border border-rose-800/60 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          Upload Error: {uploadError}
        </div>
      )}
      {uploadNotice && (
        <div className="rounded-lg border border-teal-800/60 bg-teal-950/30 px-4 py-3 text-xs text-teal-200">
          {uploadNotice}
        </div>
      )}

      {/* Sector Filter & Universe Selection */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {sectors.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSectorFilter(sec)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                sectorFilter === sec
                  ? 'bg-teal-600/20 text-teal-300 border border-teal-500/40'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onSelectSymbols(dataset.securities.map((s) => s.symbol))}
            className="text-teal-400 hover:text-teal-300 font-medium whitespace-nowrap"
          >
            Select All
          </button>
          <span className="text-slate-600">|</span>
          <button
            type="button"
            onClick={() => onSelectSymbols(dataset.securities.slice(0, 5).map((s) => s.symbol))}
            className="text-slate-400 hover:text-slate-200 font-medium whitespace-nowrap"
          >
            Top 5 Core
          </button>
        </div>
      </div>

      {/* Securities Table */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0F1623] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-[#151E2E] text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5 font-medium">Active</th>
                <th className="px-4 py-2.5 font-medium">Symbol</th>
                <th className="px-4 py-2.5 font-medium">Company</th>
                <th className="px-4 py-2.5 font-medium">Sector</th>
                <th className="px-4 py-2.5 font-medium text-right">Last Close</th>
                <th className="px-4 py-2.5 font-medium text-right">1D Return</th>
                <th className="px-4 py-2.5 font-medium text-right">Ann. Return</th>
                <th className="px-4 py-2.5 font-medium text-right">Ann. Vol</th>
                <th className="px-4 py-2.5 font-medium text-right">Mkt Cap ({dataset.currency} Bn)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredSecurities.map((sec) => {
                const isSelected = selectedSymbols.includes(sec.symbol);
                const lastBar = sec.bars[sec.bars.length - 1];
                const lastRet = sec.simpleReturns[sec.simpleReturns.length - 1] ?? 0;
                const annRet = mean(sec.simpleReturns) * dataset.tradingDaysPerYear;
                const annVol = stdDev(sec.simpleReturns) * Math.sqrt(dataset.tradingDaysPerYear);
                const isFocused = inspectedSecurity?.symbol === sec.symbol;

                return (
                  <tr
                    key={sec.symbol}
                    onClick={() => setFocusedSymbol(sec.symbol)}
                    className={`cursor-pointer transition-colors ${
                      isFocused ? 'bg-slate-800/60' : 'hover:bg-slate-900/60'
                    }`}
                  >
                    <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isSelected && selectedSymbols.length <= 2}
                        onChange={() => onToggleSymbol(sec.symbol)}
                        className="h-3.5 w-3.5 accent-teal-500 rounded cursor-pointer"
                        aria-label={`Include ${sec.symbol} in active universe`}
                      />
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-100">{sec.symbol}</td>
                    <td className="px-4 py-2.5 text-slate-300">{sec.name}</td>
                    <td className="px-4 py-2.5 text-slate-400">{sec.sector}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-200">
                      {lastBar.close.toFixed(2)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                        lastRet >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {lastRet >= 0 ? '+' : ''}
                      {(lastRet * 100).toFixed(2)}%
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                        annRet >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {(annRet * 100).toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {(annVol * 100).toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-400">
                      {sec.marketCapPkrBn !== null ? sec.marketCapPkrBn.toFixed(1) : 'N/A'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* OHLCV Candlestick + Cross-Asset Correlation */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                {inspectedSecurity.symbol} — OHLCV & Volume Analysis
              </h2>
              <p className="text-xs text-slate-400">{inspectedSecurity.name} · Trailing 120 Sessions</p>
            </div>
            <select
              value={inspectedSecurity.symbol}
              onChange={(e) => setFocusedSymbol(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
            >
              {dataset.securities.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol}
                </option>
              ))}
            </select>
          </div>
          <CandlestickVolumeChart bars={inspectedSecurity.bars} currency={dataset.currency} />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Active Universe Return Correlation Matrix
            </h2>
            <p className="text-xs text-slate-400">
              Pairwise Pearson correlation across {activeSecurities.length} selected securities
            </p>
          </div>
          <CorrelationHeatmap
            symbols={activeSecurities.map((s) => s.symbol)}
            matrix={corrMatrix}
          />
        </div>
      </div>
    </div>
  );
};
