import React, { useState } from 'react';
import type { FrontierPoint, OhlcvBar } from '../../types/quant';

export interface SeriesLine {
  name: string;
  color: string;
  values: number[];
  dashed?: boolean;
}

interface TimeSeriesChartProps {
  labels: string[];
  series: SeriesLine[];
  height?: number;
  valueFormatter?: (v: number) => string;
  zeroLine?: boolean;
  areaFillColor?: string;
}

export const TimeSeriesChart: React.FC<TimeSeriesChartProps> = ({
  labels,
  series,
  height = 240,
  valueFormatter = (v) => v.toFixed(2),
  zeroLine = false,
  areaFillColor,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 720;
  const h = height;
  const padL = 62;
  const padR = 24;
  const padT = 16;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const allVals = series.flatMap((s) => s.values).filter(Number.isFinite);
  if (allVals.length === 0 || labels.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-slate-500">
        No series observations available.
      </div>
    );
  }

  let minY = Math.min(...allVals);
  let maxY = Math.max(...allVals);
  if (zeroLine) {
    minY = Math.min(minY, 0);
    maxY = Math.max(maxY, 0);
  }
  if (Math.abs(maxY - minY) < 1e-9) {
    minY -= 1;
    maxY += 1;
  }
  const margin = (maxY - minY) * 0.08;
  minY -= margin;
  maxY += margin;

  const n = labels.length;
  const xAt = (i: number) => padL + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const yAt = (v: number) => padT + ((maxY - v) / (maxY - minY)) * plotH;

  const yTicks = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const xTickIndices = [0, Math.floor((n - 1) * 0.33), Math.floor((n - 1) * 0.66), n - 1].filter(
    (v, idx, a) => v >= 0 && v < n && a.indexOf(v) === idx
  );

  const inspectClientX = (svgEl: SVGSVGElement, clientX: number) => {
    const rect = svgEl.getBoundingClientRect();
    if (!rect.width) return;
    const relX = ((clientX - rect.left) / rect.width) * w;
    const clamped = Math.max(padL, Math.min(w - padR, relX));
    const idx = Math.round(((clamped - padL) / plotW) * (n - 1));
    setHoverIdx(Math.max(0, Math.min(n - 1, idx)));
  };

  return (
    <div className="relative w-full min-w-0 select-none">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5 text-slate-300">
              <span className="h-0.5 w-3.5 inline-block" style={{ backgroundColor: s.color }} />
              <span>{s.name}</span>
            </span>
          ))}
        </div>
        {hoverIdx !== null && (
          <div className="font-mono text-[11px] text-slate-300 tabular-nums flex flex-wrap gap-x-2.5 gap-y-0.5">
            <span className="text-slate-400">{labels[hoverIdx]}</span>
            {series.map((s) => (
              <span key={s.name} style={{ color: s.color }}>
                {s.name}: {valueFormatter(s.values[hoverIdx] ?? 0)}
              </span>
            ))}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto block"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => inspectClientX(e.currentTarget, e.clientX)}
        onTouchStart={(e) => {
          if (e.touches[0]) inspectClientX(e.currentTarget, e.touches[0].clientX);
        }}
        onTouchMove={(e) => {
          if (e.touches[0]) inspectClientX(e.currentTarget, e.touches[0].clientX);
        }}
        onTouchEnd={() => setHoverIdx(null)}
      >
        {yTicks.map((tick, i) => {
          const y = yAt(tick);
          return (
            <g key={i}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="#1E293B" strokeWidth={1} />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[12px] font-mono"
              >
                {valueFormatter(tick)}
              </text>
            </g>
          );
        })}

        {zeroLine && minY < 0 && maxY > 0 && (
          <line
            x1={padL}
            x2={w - padR}
            y1={yAt(0)}
            y2={yAt(0)}
            stroke="#475569"
            strokeDasharray="4 4"
            strokeWidth={1}
          />
        )}

        {areaFillColor && series[0] && (
          <path
            d={`M ${xAt(0)} ${yAt(zeroLine ? 0 : minY)} ${series[0].values
              .map((v, i) => `L ${xAt(i)} ${yAt(v)}`)
              .join(' ')} L ${xAt(n - 1)} ${yAt(zeroLine ? 0 : minY)} Z`}
            fill={areaFillColor}
          />
        )}

        {series.map((s) => {
          const d = s.values
            .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={s.name}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth={1.85}
              strokeDasharray={s.dashed ? '4 4' : undefined}
            />
          );
        })}

        {xTickIndices.map((idx, pos) => (
          <text
            key={idx}
            x={xAt(idx)}
            y={h - 8}
            textAnchor={pos === 0 ? 'start' : pos === xTickIndices.length - 1 ? 'end' : 'middle'}
            className="fill-slate-400 text-[11px] font-mono"
          >
            {labels[idx]}
          </text>
        ))}

        {hoverIdx !== null && (
          <g>
            <line
              x1={xAt(hoverIdx)}
              x2={xAt(hoverIdx)}
              y1={padT}
              y2={h - padB}
              stroke="#64748B"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            {series.map((s) => (
              <circle
                key={s.name}
                cx={xAt(hoverIdx)}
                cy={yAt(s.values[hoverIdx] ?? 0)}
                r={3.5}
                fill={s.color}
                stroke="#090D16"
                strokeWidth={1.5}
              />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
};

interface CandlestickChartProps {
  bars: OhlcvBar[];
  currency: string;
  height?: number;
}

export const CandlestickVolumeChart: React.FC<CandlestickChartProps> = ({
  bars,
  currency,
  height = 280,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const viewBars = bars.slice(-120); // Last ~6 months for crisp OHLC readability
  const n = viewBars.length;
  if (n === 0) return null;

  const w = 740;
  const h = height;
  const padL = 58;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const priceH = (h - padT - padB) * 0.72;
  const volH = (h - padT - padB) * 0.22;
  const volTop = padT + priceH + 10;
  const plotW = w - padL - padR;

  const minP = Math.min(...viewBars.map((b) => b.low));
  const maxP = Math.max(...viewBars.map((b) => b.high));
  const pPad = Math.max(0.5, (maxP - minP) * 0.06);
  const loP = minP - pPad;
  const hiP = maxP + pPad;
  const maxV = Math.max(1, ...viewBars.map((b) => b.volume));

  const xAt = (i: number) => padL + ((i + 0.5) / n) * plotW;
  const yP = (p: number) => padT + ((hiP - p) / (hiP - loP)) * priceH;
  const candleW = Math.max(2, Math.min(6, (plotW / n) * 0.65));

  const activeBar = hoverIdx !== null ? viewBars[hoverIdx] : viewBars[n - 1];
  const inspectCandleX = (svgEl: SVGSVGElement, clientX: number) => {
    const rect = svgEl.getBoundingClientRect();
    if (!rect.width) return;
    const relX = ((clientX - rect.left) / rect.width) * w;
    const idx = Math.floor(((relX - padL) / plotW) * n);
    if (idx >= 0 && idx < n) setHoverIdx(idx);
  };

  return (
    <div className="w-full min-w-0 select-none">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs font-mono tabular-nums text-slate-300">
        <span className="break-words">
          {activeBar.date} · O: {currency} {activeBar.open.toFixed(2)} · H: {activeBar.high.toFixed(2)} · L:{' '}
          {activeBar.low.toFixed(2)} · C: <span className="text-teal-400">{activeBar.close.toFixed(2)}</span>
        </span>
        <span className="text-slate-400">Vol: {activeBar.volume.toLocaleString()}</span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto block"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => inspectCandleX(e.currentTarget, e.clientX)}
        onTouchStart={(e) => {
          if (e.touches[0]) inspectCandleX(e.currentTarget, e.touches[0].clientX);
        }}
        onTouchMove={(e) => {
          if (e.touches[0]) inspectCandleX(e.currentTarget, e.touches[0].clientX);
        }}
        onTouchEnd={() => setHoverIdx(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f, idx) => {
          const val = loP + (hiP - loP) * f;
          const y = yP(val);
          return (
            <g key={idx}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="#1E293B" strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[12px] font-mono">
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {viewBars.map((b, i) => {
          const x = xAt(i);
          const up = b.close >= b.open;
          const color = up ? '#10B981' : '#EF4444';
          const yTop = yP(Math.max(b.open, b.close));
          const yBot = yP(Math.min(b.open, b.close));
          const bodyH = Math.max(1.5, yBot - yTop);
          const vh = (b.volume / maxV) * volH;

          return (
            <g key={b.date}>
              <line x1={x} x2={x} y1={yP(b.high)} y2={yP(b.low)} stroke={color} strokeWidth={1} />
              <rect x={x - candleW / 2} y={yTop} width={candleW} height={bodyH} fill={color} />
              <rect
                x={x - candleW / 2}
                y={volTop + volH - vh}
                width={candleW}
                height={Math.max(1, vh)}
                fill={up ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}
              />
            </g>
          );
        })}

        {hoverIdx !== null && (
          <line
            x1={xAt(hoverIdx)}
            x2={xAt(hoverIdx)}
            y1={padT}
            y2={h - padB}
            stroke="#64748B"
            strokeDasharray="3 3"
          />
        )}

        {[0, Math.floor(n / 2), n - 1].map((idx) => (
          <text
            key={idx}
            x={xAt(idx)}
            y={h - 6}
            textAnchor="middle"
            className="fill-slate-500 text-[10px] font-mono"
          >
            {viewBars[idx].date}
          </text>
        ))}
      </svg>
    </div>
  );
};

interface EfficientFrontierChartProps {
  frontier: FrontierPoint[];
  gmvp: FrontierPoint;
  tangency: FrontierPoint;
  currentPortfolio: { expectedReturn: number; volatility: number; sharpeRatio: number };
  riskFreeRate: number;
  riskAversion: number;
  assets: { symbol: string; annualReturn: number; annualVolatility: number }[];
  feasibleCloud: { expectedReturn: number; volatility: number }[];
  twoAssetCurve?: FrontierPoint[];
}

export const EfficientFrontierChart: React.FC<EfficientFrontierChartProps> = ({
  frontier,
  gmvp,
  tangency,
  currentPortfolio,
  riskFreeRate,
  riskAversion,
  assets,
  feasibleCloud,
  twoAssetCurve,
}) => {
  const w = 720;
  const h = 320;
  const padL = 56;
  const padR = 24;
  const padT = 20;
  const padB = 38;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const allVols = [
    ...frontier.map((p) => p.volatility),
    ...assets.map((a) => a.annualVolatility),
    currentPortfolio.volatility,
    0,
  ];
  const allRets = [
    ...frontier.map((p) => p.expectedReturn),
    ...assets.map((a) => a.annualReturn),
    currentPortfolio.expectedReturn,
    riskFreeRate,
  ];

  const minX = 0;
  const maxX = Math.max(...allVols) * 1.12;
  const minY = Math.min(...allRets) - 0.03;
  const maxY = Math.max(...allRets) + 0.04;

  const xAt = (v: number) => padL + ((v - minX) / Math.max(1e-6, maxX - minX)) * plotW;
  const yAt = (r: number) => padT + ((maxY - r) / Math.max(1e-6, maxY - minY)) * plotH;

  // Capital Market Line from (0, Rf) through Tangency
  const cmlEndVol = maxX * 0.95;
  const cmlSlope = tangency.volatility > 1e-6 ? (tangency.expectedReturn - riskFreeRate) / tangency.volatility : 0;
  const cmlEndRet = riskFreeRate + cmlSlope * cmlEndVol;

  // Indifference Curve passing through current portfolio U = E(Rp) - 0.5 * A * sigma^2
  const utilLevel = currentPortfolio.expectedReturn - 0.5 * riskAversion * currentPortfolio.volatility ** 2;
  const indiffPath = Array.from({ length: 30 }, (_, k) => {
    const vol = (maxX * 0.88 * k) / 29;
    const ret = utilLevel + 0.5 * riskAversion * vol * vol;
    return { vol, ret };
  })
    .filter((pt) => pt.ret >= minY && pt.ret <= maxY)
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xAt(pt.vol).toFixed(1)} ${yAt(pt.ret).toFixed(1)}`)
    .join(' ');

  return (
    <div className="w-full min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 bg-teal-400 inline-block" /> Efficient Frontier
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 bg-amber-400 inline-block" /> Capital Market Line
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 bg-sky-400 inline-block" /> Indifference Curve (U)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 inline-block" /> Active Portfolio
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400 inline-block" /> Tangency (Max Sharpe)
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block">
        {[0, 0.25, 0.5, 0.75, 1].map((f, idx) => {
          const r = minY + (maxY - minY) * f;
          const y = yAt(r);
          const v = minX + (maxX - minX) * f;
          const x = xAt(v);
          return (
            <g key={idx}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="#1E293B" strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[12px] font-mono">
                {(r * 100).toFixed(1)}%
              </text>
              <line x1={x} x2={x} y1={padT} y2={h - padB} stroke="#131C2E" strokeWidth={1} />
              <text x={x} y={h - 14} textAnchor="middle" className="fill-slate-400 text-[11px] font-mono">
                {(v * 100).toFixed(1)}%
              </text>
            </g>
          );
        })}

        {/* Feasible cloud */}
        {feasibleCloud.map((pt, i) => (
          <circle
            key={i}
            cx={xAt(pt.volatility)}
            cy={yAt(pt.expectedReturn)}
            r={2}
            fill="rgba(100, 116, 139, 0.28)"
          />
        ))}

        {/* Two-asset analytical curve */}
        {twoAssetCurve && twoAssetCurve.length > 1 && (
          <path
            d={twoAssetCurve
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(p.volatility).toFixed(1)} ${yAt(p.expectedReturn).toFixed(1)}`)
              .join(' ')}
            fill="none"
            stroke="#64748B"
            strokeWidth={1.25}
            strokeDasharray="3 3"
          />
        )}

        {/* Capital Market Line */}
        <line
          x1={xAt(0)}
          y1={yAt(riskFreeRate)}
          x2={xAt(cmlEndVol)}
          y2={yAt(Math.min(maxY, cmlEndRet))}
          stroke="#F59E0B"
          strokeWidth={1.5}
          strokeDasharray="5 4"
        />

        {/* Indifference curve */}
        {indiffPath && <path d={indiffPath} fill="none" stroke="#38BDF8" strokeWidth={1.3} strokeDasharray="3 3" />}

        {/* Efficient Frontier */}
        <path
          d={frontier
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(p.volatility).toFixed(1)} ${yAt(p.expectedReturn).toFixed(1)}`)
            .join(' ')}
          fill="none"
          stroke="#14B8A6"
          strokeWidth={2.5}
        />

        {/* Individual Assets */}
        {assets.map((a) => (
          <g key={a.symbol}>
            <circle cx={xAt(a.annualVolatility)} cy={yAt(a.annualReturn)} r={3.5} fill="#94A3B8" />
            <text
              x={xAt(a.annualVolatility) + 6}
              y={yAt(a.annualReturn) + 3}
              className="fill-slate-300 text-[10px] font-mono"
            >
              {a.symbol}
            </text>
          </g>
        ))}

        {/* GMVP */}
        <circle cx={xAt(gmvp.volatility)} cy={yAt(gmvp.expectedReturn)} r={5} fill="#38BDF8" stroke="#090D16" strokeWidth={1.5} />
        <text x={xAt(gmvp.volatility) + 7} y={yAt(gmvp.expectedReturn) - 5} className="fill-sky-300 text-[10px] font-semibold">
          GMVP
        </text>

        {/* Tangency */}
        <circle cx={xAt(tangency.volatility)} cy={yAt(tangency.expectedReturn)} r={5.5} fill="#F59E0B" stroke="#090D16" strokeWidth={1.5} />
        <text x={xAt(tangency.volatility) + 7} y={yAt(tangency.expectedReturn) - 6} className="fill-amber-300 text-[10px] font-semibold">
          Tangency
        </text>

        {/* Active Portfolio */}
        <circle
          cx={xAt(currentPortfolio.volatility)}
          cy={yAt(currentPortfolio.expectedReturn)}
          r={6}
          fill="#10B981"
          stroke="#F8FAFC"
          strokeWidth={1.8}
        />

        <text x={padL + plotW / 2} y={h - 2} textAnchor="middle" className="fill-slate-400 text-[10px]">
          Annualized Volatility (σ)
        </text>
      </svg>
    </div>
  );
};

interface CorrelationHeatmapProps {
  symbols: string[];
  matrix: number[][];
}

export const CorrelationHeatmap: React.FC<CorrelationHeatmapProps> = ({ symbols, matrix }) => {
  const cellColor = (val: number) => {
    if (val >= 0.7) return 'bg-teal-600/55 text-teal-100';
    if (val >= 0.4) return 'bg-teal-700/35 text-teal-200';
    if (val >= 0.1) return 'bg-slate-800/80 text-slate-200';
    if (val >= -0.1) return 'bg-slate-900 text-slate-300';
    return 'bg-rose-800/40 text-rose-200';
  };

  return (
    <div className="w-full min-w-0 overflow-x-auto">
      <table className="w-full min-w-[340px] border-collapse text-xs font-mono tabular-nums">
        <thead>
          <tr>
            <th className="p-1.5 text-left text-slate-400 font-medium">Asset</th>
            {symbols.map((s) => (
              <th key={s} className="p-1.5 text-center text-slate-300 font-medium">
                {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {symbols.map((rowSym, i) => (
            <tr key={rowSym} className="border-t border-slate-800/70">
              <td className="p-1.5 font-medium text-slate-200">{rowSym}</td>
              {symbols.map((colSym, j) => {
                const v = matrix[i]?.[j] ?? 0;
                return (
                  <td key={colSym} className="p-0.5 text-center">
                    <div className={`rounded px-1.5 py-1.5 ${cellColor(v)}`}>{v.toFixed(2)}</div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

interface StochasticPathsChartProps {
  timeGrid: number[];
  samplePaths: number[][];
  percentileBands: { t: number; p05: number; p25: number; p50: number; p75: number; p95: number; mean: number }[];
  yLabel?: string;
  currency?: string;
}

export const StochasticPathsChart: React.FC<StochasticPathsChartProps> = ({
  timeGrid,
  samplePaths,
  percentileBands,
  currency = '',
}) => {
  const w = 720;
  const h = 280;
  const padL = 62;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const allVals = [
    ...percentileBands.map((b) => b.p95),
    ...percentileBands.map((b) => b.p05),
    ...samplePaths.slice(0, 12).flat(),
  ];
  const minY = Math.min(...allVals) * 0.96;
  const maxY = Math.max(...allVals) * 1.04;
  const n = timeGrid.length;
  const xAt = (i: number) => padL + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const yAt = (v: number) => padT + ((maxY - v) / Math.max(1e-6, maxY - minY)) * plotH;

  // Subsample time grid for smooth rendering if > 140 points
  const step = Math.max(1, Math.floor(n / 120));
  const idxs = timeGrid.map((_, i) => i).filter((i) => i % step === 0 || i === n - 1);

  const band90Path =
    `M ${idxs.map((i) => `${xAt(i).toFixed(1)} ${yAt(percentileBands[i].p95).toFixed(1)}`).join(' L ')} ` +
    `L ${idxs
      .slice()
      .reverse()
      .map((i) => `${xAt(i).toFixed(1)} ${yAt(percentileBands[i].p05).toFixed(1)}`)
      .join(' L ')} Z`;

  const band50Path =
    `M ${idxs.map((i) => `${xAt(i).toFixed(1)} ${yAt(percentileBands[i].p75).toFixed(1)}`).join(' L ')} ` +
    `L ${idxs
      .slice()
      .reverse()
      .map((i) => `${xAt(i).toFixed(1)} ${yAt(percentileBands[i].p25).toFixed(1)}`)
      .join(' L ')} Z`;

  return (
    <div className="w-full min-w-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-3.5 bg-teal-500/20 border border-teal-500/40 inline-block" /> 5%–95% Confidence Fan
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 bg-emerald-400 inline-block" /> Median (P50)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 bg-amber-400 inline-block" /> Sample Mean E[S(t)]
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 bg-slate-400/60 inline-block" /> Individual SDE Trajectories
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block">
        {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
          const val = minY + (maxY - minY) * f;
          const y = yAt(val);
          return (
            <g key={i}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="#1E293B" strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="fill-slate-400 text-[12px] font-mono">
                {currency ? `${currency} ` : ''}
                {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(1)}
              </text>
            </g>
          );
        })}

        <path d={band90Path} fill="rgba(20, 184, 166, 0.12)" />
        <path d={band50Path} fill="rgba(20, 184, 166, 0.22)" />

        {samplePaths.slice(0, 14).map((path, pIdx) => (
          <path
            key={pIdx}
            d={idxs.map((i, k) => `${k === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(path[i]).toFixed(1)}`).join(' ')}
            fill="none"
            stroke="rgba(148, 163, 184, 0.32)"
            strokeWidth={1}
          />
        ))}

        <path
          d={idxs.map((i, k) => `${k === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(percentileBands[i].p50).toFixed(1)}`).join(' ')}
          fill="none"
          stroke="#10B981"
          strokeWidth={2.2}
        />
        <path
          d={idxs.map((i, k) => `${k === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(percentileBands[i].mean).toFixed(1)}`).join(' ')}
          fill="none"
          stroke="#F59E0B"
          strokeWidth={1.75}
          strokeDasharray="4 3"
        />

        {[0, Math.floor((n - 1) * 0.25), Math.floor((n - 1) * 0.5), Math.floor((n - 1) * 0.75), n - 1].map((idx, pos) => (
          <text
            key={idx}
            x={xAt(idx)}
            y={h - 6}
            textAnchor={pos === 0 ? 'start' : pos === 4 ? 'end' : 'middle'}
            className="fill-slate-400 text-[11px] font-mono"
          >
            t={timeGrid[idx].toFixed(2)}y
          </text>
        ))}
      </svg>
    </div>
  );
};

interface HistogramBin {
  binStart: number;
  binEnd: number;
  value: number;
  overlayValue?: number;
  highlight?: boolean;
}

interface HistogramChartProps {
  bins: HistogramBin[];
  height?: number;
  xFormatter?: (v: number) => string;
  thresholdMarker?: { xValue: number; label: string; color: string };
}

export const HistogramChart: React.FC<HistogramChartProps> = ({
  bins,
  height = 220,
  xFormatter = (v) => v.toFixed(1),
  thresholdMarker,
}) => {
  if (bins.length === 0) return null;
  const w = 720;
  const h = height;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxY = Math.max(
    1e-9,
    ...bins.map((b) => Math.max(b.value, b.overlayValue ?? 0))
  ) * 1.1;
  const minX = bins[0].binStart;
  const maxX = bins[bins.length - 1].binEnd;
  const barW = plotW / bins.length;
  const yAt = (v: number) => padT + ((maxY - v) / maxY) * plotH;
  const xAt = (x: number) => padL + ((x - minX) / Math.max(1e-9, maxX - minX)) * plotW;

  const hasOverlay = bins.some((b) => b.overlayValue !== undefined);

  return (
    <div className="w-full min-w-0">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto block">
        {[0, 0.33, 0.66, 1].map((f, i) => {
          const y = yAt(maxY * f);
          return <line key={i} x1={padL} x2={w - padR} y1={y} y2={y} stroke="#1E293B" strokeWidth={1} />;
        })}

        {bins.map((b, i) => {
          const bh = plotH - (yAt(b.value) - padT);
          return (
            <rect
              key={i}
              x={padL + i * barW + 1}
              y={yAt(b.value)}
              width={Math.max(1, barW - 2)}
              height={Math.max(0, bh)}
              fill={b.highlight ? 'rgba(239, 68, 68, 0.65)' : 'rgba(20, 184, 166, 0.45)'}
              stroke={b.highlight ? '#EF4444' : '#14B8A6'}
              strokeWidth={0.75}
            />
          );
        })}

        {hasOverlay && (
          <path
            d={bins
              .map((b, i) => {
                const cx = padL + (i + 0.5) * barW;
                const cy = yAt(b.overlayValue ?? 0);
                return `${i === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
              })
              .join(' ')}
            fill="none"
            stroke="#F59E0B"
            strokeWidth={2}
          />
        )}

        {thresholdMarker && (
          <g>
            <line
              x1={xAt(thresholdMarker.xValue)}
              x2={xAt(thresholdMarker.xValue)}
              y1={padT}
              y2={h - padB}
              stroke={thresholdMarker.color}
              strokeWidth={1.75}
              strokeDasharray="4 3"
            />
            <text
              x={Math.min(w - 110, xAt(thresholdMarker.xValue) + 6)}
              y={padT + 12}
              className="text-[11px] font-mono font-semibold"
              fill={thresholdMarker.color}
            >
              {thresholdMarker.label}
            </text>
          </g>
        )}

        {[0, Math.floor(bins.length / 2), bins.length - 1].map((idx) => (
          <text
            key={idx}
            x={padL + (idx + 0.5) * barW}
            y={h - 6}
            textAnchor="middle"
            className="fill-slate-400 text-[11px] font-mono"
          >
            {xFormatter(bins[idx].binStart)}
          </text>
        ))}
      </svg>
    </div>
  );
};

interface HorizontalBarItem {
  label: string;
  value: number;
  secondaryValue?: number;
}

export const HorizontalBarChart: React.FC<{
  items: HorizontalBarItem[];
  valueFormatter?: (v: number) => string;
  primaryLabel?: string;
  secondaryLabel?: string;
  allowNegative?: boolean;
}> = ({
  items,
  valueFormatter = (v) => `${(v * 100).toFixed(1)}%`,
  primaryLabel,
  secondaryLabel,
  allowNegative = false,
}) => {
  const maxAbs = Math.max(
    1e-6,
    ...items.flatMap((i) => [Math.abs(i.value), Math.abs(i.secondaryValue ?? 0)])
  );

  return (
    <div className="space-y-2.5 min-w-0">
      {(primaryLabel || secondaryLabel) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
          {primaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2.5 bg-teal-500 inline-block" /> {primaryLabel}
            </span>
          )}
          {secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2.5 bg-slate-500 inline-block" /> {secondaryLabel}
            </span>
          )}
        </div>
      )}
      {items.map((item) => {
        const pct = Math.min(100, (Math.abs(item.value) / maxAbs) * 100);
        const secPct =
          item.secondaryValue !== undefined
            ? Math.min(100, (Math.abs(item.secondaryValue) / maxAbs) * 100)
            : null;
        const isNeg = allowNegative && item.value < 0;

        return (
          <div key={item.label} className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-200 truncate max-w-[60%]">{item.label}</span>
              <span className="font-mono tabular-nums text-slate-300">
                {valueFormatter(item.value)}
                {item.secondaryValue !== undefined && (
                  <span className="text-slate-500 ml-2">({valueFormatter(item.secondaryValue)})</span>
                )}
              </span>
            </div>
            <div className="h-2 w-full rounded bg-slate-800/90 overflow-hidden">
              <div
                className={`h-full rounded transition-all ${
                  isNeg ? 'bg-rose-500' : 'bg-teal-500'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            {secPct !== null && (
              <div className="h-1 w-full rounded bg-slate-900 overflow-hidden">
                <div className="h-full rounded bg-slate-500" style={{ width: `${secPct}%` }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
