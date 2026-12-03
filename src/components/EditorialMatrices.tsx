import React, { useRef, useState } from 'react';
import {
  EDITORIAL_FONTS,
  EDITORIAL_PALETTE,
  sampleHeatRamp,
} from '../engine/editorialTheme';
import { BOUNDARIES, COMMODITIES, COMMODITY_ORDER } from '../engine/referenceData';
import {
  BayesianStagePosterior,
  BilateralOriginFlow,
  BoundaryId,
  LambdaSensitivityResult,
  MrioComputation,
} from '../engine/types';
import { EditorialSvgChrome, FigureExportToolbar } from './EditorialFigureFrame';

/* ==========================================================================
   1. Bilateral Cross-Border Multi-Regional MRIO (L_{r,s}) Flow Table
   ========================================================================== */
export const BilateralTradeMatrix: React.FC<{
  regionName: string;
  flows: BilateralOriginFlow[];
}> = ({ regionName, flows }) => {
  const maxLand = Math.max(1, ...flows.map((f) => f.embodiedCroplandKha));
  const foreignShareCropland = flows
    .filter((f) => !f.isDomestic)
    .reduce((acc, f) => acc + f.shareOfFlwCroplandPct, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-[#475569]">
        <span>
          Tracing upstream cropland, deforestation risk, GHG, and scarcity-weighted blue water
          triggered in producer regions by food wasted inside{' '}
          <strong className="text-[#0f172a]">{regionName}</strong>
        </span>
        <span className="font-mono tabular-nums text-[#0f172a]">
          Cross-Border Displaced Cropland:{' '}
          <strong
            style={{
              color:
                foreignShareCropland > 35
                  ? EDITORIAL_PALETTE.imperialClaret
                  : EDITORIAL_PALETTE.emeraldTeal,
            }}
          >
            {foreignShareCropland.toFixed(1)}%
          </strong>
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#d6d3cb] text-[#64748b]">
              <th className="py-2.5 pr-4 font-medium">Producing Origin (r)</th>
              <th className="py-2.5 px-3 font-medium">Primary Traded Sectors</th>
              <th className="py-2.5 px-3 font-medium text-right">Embodied GHG (kt)</th>
              <th className="py-2.5 px-3 font-medium text-right">Cropland (kha)</th>
              <th className="py-2.5 px-3 font-medium text-right">Scarcity Water (Mm³)</th>
              <th className="py-2.5 px-3 font-medium text-right">Deforest. Risk</th>
              <th className="py-2.5 pl-4 font-medium w-40">Cropland Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {flows.map((f) => {
              const barW = (f.embodiedCroplandKha / maxLand) * 100;
              const defColor =
                f.deforestationRiskIndex >= 70
                  ? EDITORIAL_PALETTE.imperialClaret
                  : f.deforestationRiskIndex >= 45
                  ? EDITORIAL_PALETTE.terracotta
                  : EDITORIAL_PALETTE.subtitleSlate;

              return (
                <tr key={f.originCode} className="hover:bg-[#f9f8f4]">
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    <span className="font-medium text-[#0f172a]">{f.originName}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-[#64748b]">
                      {f.isDomestic ? 'Domestic' : 'Imported'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[#475569]">{f.primaryCommodities}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0f172a]">
                    {f.embodiedGhgKt.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#0f172a]">
                    {f.embodiedCroplandKha.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#475569]">
                    {f.embodiedBlueWaterMm3.toFixed(1)}{' '}
                    <span className="text-[10px] text-[#64748b]">
                      ({f.waterStressMultiplier.toFixed(1)}×)
                    </span>
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold"
                    style={{ color: defColor }}
                  >
                    {f.deforestationRiskIndex}/100
                  </td>
                  <td className="py-2.5 pl-4">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-[#f1efe9] rounded-xs overflow-hidden">
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.max(2, barW)}%`,
                            backgroundColor: f.isDomestic
                              ? EDITORIAL_PALETTE.prussianBlue
                              : EDITORIAL_PALETTE.terracotta,
                          }}
                        />
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-[#475569] w-10 text-right">
                        {f.shareOfFlwCroplandPct.toFixed(0)}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ==========================================================================
   2. Bayesian Hierarchical FLW Posterior Intervals — Pure SVG Editorial Figure
   ========================================================================== */
export const BayesianIntervalPlot: React.FC<{
  posteriors: BayesianStagePosterior[];
  regionName?: string;
  regionCode?: string;
}> = ({ posteriors, regionName = 'Active Food System', regionCode = 'reg' }) => {
  const [grayscale, setGrayscale] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const W = 620;
  const H = 342;
  const padX = 24;
  const labelW = 196;
  const rightMetaW = 104;
  const plotLeft = padX + labelW;
  const plotRight = W - padX - rightMetaW;
  const plotW = plotRight - plotLeft;
  const plotTop = 108;
  const rowH = 34;

  const maxPct = Math.max(
    18,
    ...posteriors.map((p) => Math.ceil(p.ciHigh95Pct / 5) * 5 + 2)
  );
  const xAt = (pct: number) => plotLeft + (Math.min(maxPct, Math.max(0, pct)) / maxPct) * plotW;

  const tickStep = maxPct > 24 ? 10 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= maxPct; t += tickStep) ticks.push(t);

  const active = hoveredIdx !== null ? posteriors[hoveredIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_${regionCode.toLowerCase()}_bayesian_flw`}
          grayscale={grayscale}
          onToggleGrayscale={() => setGrayscale((g) => !g)}
        />
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full h-auto select-none border border-[#e2e8f0] ${
          grayscale ? 'grayscale' : ''
        }`}
      >
        <EditorialSvgChrome
          width={W}
          height={H}
          padX={padX}
          compact
          kicker="VERITROPH 3.0  ·  BAYESIAN HIERARCHICAL SHRINKAGE"
          title={`Stage Loss Posteriors: ${regionName}`}
          subtitle="Precision-weighted 95% credible intervals pooling FAO/UNEP surveys with AEZ hyperpriors"
          source="Source: VERITROPH 3.0 Beta-Binomial Hierarchical Model (brms/cmdstanr)"
          methodology="Posterior Mean · 95% CrI · 300 DPI"
        />

        {/* Unified Horizontal Legend Box */}
        <g>
          <rect
            x={padX}
            y={72}
            width={W - padX * 2}
            height={22}
            rx={2}
            fill={EDITORIAL_PALETTE.canvas}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.8}
          />
          <rect x={padX + 12} y={79} width={14} height={7} fill={EDITORIAL_PALETTE.prussianBlue} fillOpacity={0.22} stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth={0.8} />
          <text x={padX + 31} y={86} fill={EDITORIAL_PALETTE.obsidian} fontFamily={EDITORIAL_FONTS.sans} fontSize={8.2}>
            95% Credible Interval
          </text>

          <circle cx={padX + 156} cy={83} r={3.5} fill={EDITORIAL_PALETTE.canvas} stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth={1.6} />
          <text x={padX + 165} y={86} fill={EDITORIAL_PALETTE.obsidian} fontFamily={EDITORIAL_FONTS.sans} fontSize={8.2}>
            Posterior Mean
          </text>

          <line x1={padX + 266} y1={78} x2={padX + 266} y2={88} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={1.6} strokeDasharray="2 1" />
          <text x={padX + 273} y={86} fill={EDITORIAL_PALETTE.subtitleSlate} fontFamily={EDITORIAL_FONTS.sans} fontSize={8.2}>
            AEZ Prior
          </text>

          <circle cx={padX + 344} cy={83} r={3} fill={EDITORIAL_PALETTE.burnishedGold} stroke={EDITORIAL_PALETTE.canvas} strokeWidth={0.8} />
          <text x={padX + 352} y={86} fill={EDITORIAL_PALETTE.subtitleSlate} fontFamily={EDITORIAL_FONTS.sans} fontSize={8.2}>
            Literature
          </text>

          <circle cx={padX + 432} cy={83} r={3} fill={EDITORIAL_PALETTE.velvetPlum} stroke={EDITORIAL_PALETTE.canvas} strokeWidth={0.8} />
          <text x={padX + 440} y={86} fill={EDITORIAL_PALETTE.subtitleSlate} fontFamily={EDITORIAL_FONTS.sans} fontSize={8.2}>
            Field Study
          </text>
        </g>

        {/* Subtle vertical gridlines */}
        {ticks.map((t) => {
          const x = xAt(t);
          return (
            <g key={t}>
              <line
                x1={x}
                y1={plotTop}
                x2={x}
                y2={plotTop + posteriors.length * rowH}
                stroke={EDITORIAL_PALETTE.gridLight}
                strokeWidth={0.7}
              />
              <text
                x={x}
                y={plotTop + posteriors.length * rowH + 14}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.subtitleSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8.2}
              >
                {t}%
              </text>
            </g>
          );
        })}

        {/* Left & Bottom Spines (#94a3b8, lw=0.85) — Top & Right Removed */}
        <line
          x1={plotLeft}
          y1={plotTop}
          x2={plotLeft}
          y2={plotTop + posteriors.length * rowH}
          stroke={EDITORIAL_PALETTE.spineSlate}
          strokeWidth={0.85}
        />
        <line
          x1={plotLeft}
          y1={plotTop + posteriors.length * rowH}
          x2={plotRight}
          y2={plotTop + posteriors.length * rowH}
          stroke={EDITORIAL_PALETTE.spineSlate}
          strokeWidth={0.85}
        />

        {/* Rows */}
        {posteriors.map((p, idx) => {
          const cy = plotTop + idx * rowH + rowH / 2;
          const xLo = xAt(p.ciLow95Pct);
          const xHi = xAt(p.ciHigh95Pct);
          const xMean = xAt(p.posteriorMeanPct);
          const xPrior = xAt(p.priorMeanPct);
          const isHov = hoveredIdx === idx;

          return (
            <g
              key={p.stageIndex}
              className="cursor-crosshair"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {isHov && (
                <rect
                  x={padX}
                  y={plotTop + idx * rowH + 2}
                  width={W - padX * 2}
                  height={rowH - 4}
                  fill={EDITORIAL_PALETTE.alabaster}
                />
              )}

              {/* Stage Label */}
              <text
                x={padX + 2}
                y={cy - 2}
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={9.2}
                fontWeight={600}
              >
                S{p.stageIndex + 1}. {p.stageLabel}
              </text>
              <text
                x={padX + 2}
                y={cy + 9}
                fill={EDITORIAL_PALETTE.footerSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={7.6}
              >
                {p.observedPoints.length > 0
                  ? `${p.observedPoints.length} survey${p.observedPoints.length > 1 ? 's' : ''}`
                  : 'AEZ hyperprior'}
              </text>

              {/* 95% Credible Interval Band */}
              <rect
                x={xLo}
                y={cy - 5}
                width={Math.max(4, xHi - xLo)}
                height={10}
                rx={1.5}
                fill={EDITORIAL_PALETTE.prussianBlue}
                fillOpacity={0.2}
                stroke={EDITORIAL_PALETTE.prussianBlue}
                strokeWidth={0.85}
              />

              {/* Prior vertical tick */}
              <line
                x1={xPrior}
                y1={cy - 8}
                x2={xPrior}
                y2={cy + 8}
                stroke={EDITORIAL_PALETTE.spineSlate}
                strokeWidth={1.3}
                strokeDasharray="2 1"
              />

              {/* Empirical Study Dots */}
              {p.observedPoints.map((pt, pIdx) => (
                <circle
                  key={pIdx}
                  cx={xAt(pt.observedPct * 100)}
                  cy={cy}
                  r={3.1}
                  fill={
                    pt.isUserContributed
                      ? EDITORIAL_PALETTE.velvetPlum
                      : EDITORIAL_PALETTE.burnishedGold
                  }
                  stroke={EDITORIAL_PALETTE.canvas}
                  strokeWidth={0.9}
                />
              ))}

              {/* White-Centered Posterior Mean Marker */}
              <circle
                cx={xMean}
                cy={cy}
                r={4.2}
                fill={EDITORIAL_PALETTE.canvas}
                stroke={EDITORIAL_PALETTE.prussianBlue}
                strokeWidth={1.8}
              />

              {/* Right-aligned exact numeric summary */}
              <text
                x={W - padX}
                y={cy - 1}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8.8}
                fontWeight={600}
              >
                {p.posteriorMeanPct.toFixed(1)}%
              </text>
              <text
                x={W - padX}
                y={cy + 9.5}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.footerSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={7.6}
              >
                [{p.ciLow95Pct.toFixed(1)}–{p.ciHigh95Pct.toFixed(1)}%]
              </text>
            </g>
          );
        })}

        {/* Axis title */}
        <text
          x={plotLeft + plotW / 2}
          y={H - 34}
          textAnchor="middle"
          fill={EDITORIAL_PALETTE.subtitleSlate}
          fontFamily={EDITORIAL_FONTS.sans}
          fontSize={8.5}
          fontWeight={500}
        >
          Stage Loss Rate λ_k (% of mass entering stage)
        </text>
      </svg>

      {active && (
        <div className="text-xs font-mono tabular-nums text-[#0f172a]">
          S{active.stageIndex + 1} {active.stageLabel}: Posterior {active.posteriorMeanPct.toFixed(2)}%
          (Prior {active.priorMeanPct.toFixed(2)}%) · 95% CrI [{active.ciLow95Pct.toFixed(1)}%–
          {active.ciHigh95Pct.toFixed(1)}%]
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   3. Physical MRIO Matrix & Embodied Footprint Heatmap (Pure SVG @ 300 DPI)
   ========================================================================== */
export const MrioHeatmap: React.FC<{
  mrio: MrioComputation;
  mode: 'A' | 'L' | 'F_ghg' | 'F_water';
  regionCode?: string;
}> = ({ mrio, mode, regionCode = 'reg' }) => {
  const [hoveredCell, setHoveredCell] = useState<{ i: number; j: number } | null>(null);
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const matrix =
    mode === 'A'
      ? mrio.A
      : mode === 'L'
      ? mrio.L
      : mode === 'F_ghg'
      ? mrio.embodiedMatrixByBoundary.ghg.map((r) => r.map((v) => v / 1e6))
      : mrio.embodiedMatrixByBoundary.blueWater.map((r) => r.map((v) => v / 1e6));

  const modeMeta: Record<typeof mode, { title: string; unit: string }> = {
    A: { title: 'Technical Inter-Sector Coefficient Matrix (A)', unit: 't input / t output' },
    L: { title: 'Physical Leontief Inverse Matrix L = (I − A)⁻¹', unit: 't total req / t final' },
    F_ghg: { title: 'Embodied GHG Supply-Chain Propagation (F_GHG)', unit: 'kt CO₂e embodied' },
    F_water: { title: 'Embodied Blue Water Propagation (F_H2O)', unit: 'Mm³ blue water' },
  };

  const flatVals = matrix.flat();
  const maxVal = Math.max(0.0001, ...flatVals);

  const formatCell = (val: number) => {
    if (mode === 'A' || mode === 'L') return val.toFixed(2);
    if (val >= 100) return val.toFixed(0);
    if (val >= 10) return val.toFixed(1);
    return val.toFixed(2);
  };

  const W = 780;
  const H = 438;
  const padX = 24;
  const rowLabelW = 114;
  const gridLeft = padX + rowLabelW;
  const gridTop = 116;
  const n = COMMODITY_ORDER.length;
  const cellW = (W - padX - gridLeft) / n;
  const cellH = 31;

  return (
    <div>
      <div className="flex justify-end mb-2.5">
        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_${regionCode.toLowerCase()}_mrio_${mode.toLowerCase()}`}
          grayscale={grayscale}
          onToggleGrayscale={() => setGrayscale((g) => !g)}
        />
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full h-auto select-none border border-[#e2e8f0] ${
          grayscale ? 'grayscale' : ''
        }`}
      >
        <defs>
          <linearGradient id="mrio-heat-ramp" x1="0%" y1="0%" x2="100%" y2="0%">
            {EDITORIAL_PALETTE.heatRamp.map((hex, i) => (
              <stop
                key={hex}
                offset={`${(i / (EDITORIAL_PALETTE.heatRamp.length - 1)) * 100}%`}
                stopColor={hex}
              />
            ))}
          </linearGradient>
        </defs>

        <EditorialSvgChrome
          width={W}
          height={H}
          padX={padX}
          kicker="VERITROPH 3.0  ·  PHYSICAL INPUT-OUTPUT STRUCTURE"
          title={modeMeta[mode].title}
          subtitle={`Upstream sector rows → destination commodity columns · units: ${modeMeta[mode].unit} · exact Gauss-Jordan inversion`}
          source="Source: VERITROPH 3.0 Physical MRIO Engine (8-sector agricultural-livestock feed & seed cascade)"
          methodology="Sequential Risk Ramp · 300 DPI"
        />

        {/* Panel Title */}
        <text
          x={padX}
          y={90}
          fill={EDITORIAL_PALETTE.obsidian}
          fontFamily={EDITORIAL_FONTS.serif}
          fontSize={10.5}
          fontWeight={700}
        >
          A. Inter-Commodity Propagation Matrix ({modeMeta[mode].unit})
        </text>

        {/* Column Headers (human-readable multi-line, never rotated snake_case) */}
        {COMMODITY_ORDER.map((cid, j) => {
          const x = gridLeft + j * cellW + cellW / 2;
          const parts = COMMODITIES[cid].shortLabel.split(' ');
          return (
            <text
              key={cid}
              x={x}
              y={parts.length > 1 ? gridTop - 13 : gridTop - 6}
              textAnchor="middle"
              fill={EDITORIAL_PALETTE.obsidian}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={8.5}
              fontWeight={600}
            >
              {parts.length > 1 ? (
                <>
                  <tspan x={x} dy="0">
                    {parts[0]}
                  </tspan>
                  <tspan x={x} dy="9.5">
                    {parts.slice(1).join(' ')}
                  </tspan>
                </>
              ) : (
                COMMODITIES[cid].shortLabel
              )}
            </text>
          );
        })}

        {/* Matrix Cells */}
        {COMMODITY_ORDER.map((rowCid, i) => {
          const y = gridTop + i * cellH;
          return (
            <g key={rowCid}>
              <text
                x={gridLeft - 8}
                y={y + cellH / 2 + 3}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={8.8}
                fontWeight={600}
              >
                {COMMODITIES[rowCid].shortLabel}
              </text>
              {COMMODITY_ORDER.map((colCid, j) => {
                const val = matrix[i][j];
                const norm = Math.sqrt(Math.max(0, val) / maxVal);
                const bg = norm < 0.015 ? EDITORIAL_PALETTE.alabaster : sampleHeatRamp(norm);
                const fg = norm >= 0.56 ? '#ffffff' : EDITORIAL_PALETTE.obsidian;
                const isActive = hoveredCell?.i === i && hoveredCell?.j === j;

                return (
                  <g
                    key={colCid}
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredCell({ i, j })}
                    onMouseLeave={() => setHoveredCell(null)}
                  >
                    <rect
                      x={gridLeft + j * cellW}
                      y={y}
                      width={cellW}
                      height={cellH}
                      fill={bg}
                      stroke={isActive ? EDITORIAL_PALETTE.obsidian : EDITORIAL_PALETTE.canvas}
                      strokeWidth={isActive ? 1.8 : 1.1}
                    />
                    <text
                      x={gridLeft + j * cellW + cellW / 2}
                      y={y + cellH / 2 + 3.5}
                      textAnchor="middle"
                      fill={fg}
                      fontFamily={EDITORIAL_FONTS.mono}
                      fontSize={9}
                      fontWeight={norm >= 0.4 ? 600 : 400}
                    >
                      {formatCell(val)}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* Bottom Colorbar Dock */}
        <g transform={`translate(${gridLeft}, ${gridTop + n * cellH + 16})`}>
          <text
            x={0}
            y={9}
            fill={EDITORIAL_PALETTE.subtitleSlate}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={8.2}
          >
            0
          </text>
          <rect
            x={16}
            y={1}
            width={180}
            height={10}
            rx={1.5}
            fill="url(#mrio-heat-ramp)"
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.6}
          />
          <text
            x={204}
            y={9}
            fill={EDITORIAL_PALETTE.subtitleSlate}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={8.2}
          >
            {formatCell(maxVal)} {modeMeta[mode].unit}
          </text>
        </g>
      </svg>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        {hoveredCell ? (
          <span className="font-mono tabular-nums text-[#0f172a]">
            [{COMMODITIES[COMMODITY_ORDER[hoveredCell.i]].shortLabel} →{' '}
            {COMMODITIES[COMMODITY_ORDER[hoveredCell.j]].shortLabel}] ={' '}
            {matrix[hoveredCell.i][hoveredCell.j].toFixed(3)} {modeMeta[mode].unit}
          </span>
        ) : (
          <span>
            Hover any matrix cell to inspect upstream-to-final supply-chain propagation (
            {modeMeta[mode].unit}).
          </span>
        )}
      </div>
    </div>
  );
};

/* ==========================================================================
   4. Supply-Chain Survival (lambda) Sensitivity Analysis Heatmap (SVG 300 DPI)
   ========================================================================== */
export const LambdaSensitivityHeatmap: React.FC<{
  sensitivity: LambdaSensitivityResult;
  displayMode: 'deltaSafe' | 'elasticity';
  regionName?: string;
  regionCode?: string;
}> = ({ sensitivity, displayMode, regionName = 'Focus Region', regionCode = 'reg' }) => {
  const [hovered, setHovered] = useState<{
    stageIdx: number;
    boundaryId: BoundaryId;
  } | null>(null);
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const cellStyle = (val: number, maxAbs: number, isElasticity: boolean) => {
    const norm = Math.min(1, Math.abs(val) / Math.max(1e-6, maxAbs));
    if (norm < 0.06) return { bg: EDITORIAL_PALETTE.alabaster, fg: EDITORIAL_PALETTE.subtitleSlate };

    if (isElasticity) {
      return {
        bg: sampleHeatRamp(norm),
        fg: norm >= 0.56 ? '#ffffff' : EDITORIAL_PALETTE.obsidian,
      };
    }

    if (val < 0) {
      // Relief -> Emerald Teal ramp
      const stops = ['#eef6f5', '#b8d8d4', '#4f9d95', '#0f766e'];
      const idx = Math.min(stops.length - 1, Math.floor(norm * stops.length));
      return { bg: stops[idx], fg: idx >= 2 ? '#ffffff' : EDITORIAL_PALETTE.obsidian };
    } else {
      // Worsening -> Sequential Heat/Claret ramp
      return {
        bg: sampleHeatRamp(norm),
        fg: norm >= 0.56 ? '#ffffff' : EDITORIAL_PALETTE.obsidian,
      };
    }
  };

  const W = 820;
  const H = 376;
  const padX = 24;
  const leftLabelW = 200;
  const rightColsW = 144;
  const gridLeft = padX + leftLabelW;
  const gridW = W - padX - rightColsW - gridLeft;
  const cellW = gridW / BOUNDARIES.length;
  const gridTop = 122;
  const rowH = 38;

  const hoveredRow = hovered !== null ? sensitivity.rows[hovered.stageIdx] : null;
  const hoveredCell =
    hovered !== null && hoveredRow ? hoveredRow.cells[hovered.boundaryId] : null;
  const hoveredBoundaryDef =
    hovered !== null ? BOUNDARIES.find((b) => b.id === hovered.boundaryId) : null;

  const isElas = displayMode === 'elasticity';

  return (
    <div>
      <div className="flex justify-end mb-2.5">
        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_${regionCode.toLowerCase()}_lambda_sensitivity_${displayMode}`}
          grayscale={grayscale}
          onToggleGrayscale={() => setGrayscale((g) => !g)}
        />
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className={`w-full h-auto select-none border border-[#e2e8f0] ${
          grayscale ? 'grayscale' : ''
        }`}
      >
        <EditorialSvgChrome
          width={W}
          height={H}
          padX={padX}
          kicker="VERITROPH 3.0  ·  SUPPLY-CHAIN SENSITIVITY ANALYSIS"
          title={`Stage Survival (λ) Leverage Matrix: ${regionName}`}
          subtitle={
            isElas
              ? 'Marginal boundary elasticity (ε = ∂ln Overshoot / ∂ln λ_k) across all five EAT-Lancet 2.0 boundaries'
              : `Boundary safe-space shift (pp) under ${Math.round(
                  sensitivity.deltaFraction * 100
                )}% perturbation to each stage loss rate λ_k`
          }
          source="Source: VERITROPH 3.0 Structural Perturbation Engine · Physical MRIO Inverse"
          methodology="Peak Leverage Highlighted · 300 DPI"
        />

        {/* Panel Title */}
        <text
          x={padX}
          y={90}
          fill={EDITORIAL_PALETTE.obsidian}
          fontFamily={EDITORIAL_FONTS.serif}
          fontSize={10.5}
          fontWeight={700}
        >
          A. Stage-by-Boundary Transgression Response ({isElas ? 'Elasticity ε' : 'Δ Safe Space pp'})
        </text>

        {/* Column Headers */}
        <text
          x={padX}
          y={gridTop - 8}
          fill={EDITORIAL_PALETTE.subtitleSlate}
          fontFamily={EDITORIAL_FONTS.sans}
          fontSize={8.5}
          fontWeight={600}
        >
          Supply-Chain Stage (λ_k)
        </text>

        {BOUNDARIES.map((b, idx) => (
          <text
            key={b.id}
            x={gridLeft + idx * cellW + cellW / 2}
            y={gridTop - 8}
            textAnchor="middle"
            fill={EDITORIAL_PALETTE.obsidian}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={8.6}
            fontWeight={600}
          >
            {b.shortLabel}
          </text>
        ))}

        <text
          x={W - padX - 72}
          y={gridTop - 8}
          textAnchor="end"
          fill={EDITORIAL_PALETTE.obsidian}
          fontFamily={EDITORIAL_FONTS.sans}
          fontSize={8.5}
          fontWeight={600}
        >
          Δ Safe (B)
        </text>
        <text
          x={W - padX}
          y={gridTop - 8}
          textAnchor="end"
          fill={EDITORIAL_PALETTE.obsidian}
          fontFamily={EDITORIAL_FONTS.sans}
          fontSize={8.5}
          fontWeight={600}
        >
          Δ SJ-FSI
        </text>

        {/* Top header rule */}
        <line
          x1={padX}
          y1={gridTop - 2}
          x2={W - padX}
          y2={gridTop - 2}
          stroke={EDITORIAL_PALETTE.spineSlate}
          strokeWidth={0.85}
        />

        {/* Rows */}
        {sensitivity.rows.map((row, rIdx) => {
          const y = gridTop + rIdx * rowH;
          const isTop = row.stageIndex === sensitivity.highestLeverageStage.stageIndex;

          return (
            <g key={row.stageCode}>
              {isTop && (
                <rect
                  x={padX}
                  y={y + 1}
                  width={leftLabelW - 4}
                  height={rowH - 2}
                  fill={EDITORIAL_PALETTE.alabaster}
                  stroke={EDITORIAL_PALETTE.hairlineGold}
                  strokeWidth={0.7}
                />
              )}

              <text
                x={padX + 6}
                y={y + 16}
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={9}
                fontWeight={600}
              >
                {row.stageCode} · {row.stageLabel}
              </text>
              <text
                x={padX + 6}
                y={y + 28}
                fill={isTop ? EDITORIAL_PALETTE.kickerGold : EDITORIAL_PALETTE.footerSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={7.6}
                fontWeight={isTop ? 600 : 400}
              >
                {row.baselineLambdaPct.toFixed(1)}% → {row.perturbedLambdaPct.toFixed(1)}%
                {isTop ? ' · Peak leverage' : ''}
              </text>

              {BOUNDARIES.map((b, cIdx) => {
                const cell = row.cells[b.id];
                const val = isElas ? cell.elasticity : cell.deltaPctOfSafeSpace;
                const maxAbs = isElas
                  ? sensitivity.maxAbsElasticity
                  : sensitivity.maxAbsDeltaPctOfSafe;
                const st = cellStyle(val, maxAbs, isElas);
                const isActive =
                  hovered?.stageIdx === row.stageIndex && hovered?.boundaryId === b.id;

                const txt = isElas
                  ? cell.elasticity.toFixed(3)
                  : `${cell.deltaPctOfSafeSpace > 0 ? '+' : ''}${cell.deltaPctOfSafeSpace.toFixed(
                      1
                    )} pp`;

                return (
                  <g
                    key={b.id}
                    className="cursor-crosshair"
                    onMouseEnter={() =>
                      setHovered({ stageIdx: row.stageIndex, boundaryId: b.id })
                    }
                    onMouseLeave={() => setHovered(null)}
                  >
                    <rect
                      x={gridLeft + cIdx * cellW}
                      y={y + 1}
                      width={cellW}
                      height={rowH - 2}
                      fill={st.bg}
                      stroke={isActive ? EDITORIAL_PALETTE.obsidian : EDITORIAL_PALETTE.canvas}
                      strokeWidth={isActive ? 1.8 : 1.1}
                    />
                    <text
                      x={gridLeft + cIdx * cellW + cellW / 2}
                      y={y + rowH / 2 + 3.5}
                      textAnchor="middle"
                      fill={st.fg}
                      fontFamily={EDITORIAL_FONTS.mono}
                      fontSize={9}
                      fontWeight={600}
                    >
                      {txt}
                    </text>
                  </g>
                );
              })}

              {/* Summary Delta Columns */}
              <text
                x={W - padX - 72}
                y={y + rowH / 2 + 3.5}
                textAnchor="end"
                fill={
                  row.deltaPillarBoundaries > 0.0005
                    ? EDITORIAL_PALETTE.emeraldTeal
                    : row.deltaPillarBoundaries < -0.0005
                    ? EDITORIAL_PALETTE.imperialClaret
                    : EDITORIAL_PALETTE.footerSlate
                }
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={9}
                fontWeight={600}
              >
                {row.deltaPillarBoundaries >= 0 ? '+' : ''}
                {row.deltaPillarBoundaries.toFixed(4)}
              </text>

              <text
                x={W - padX}
                y={y + rowH / 2 + 3.5}
                textAnchor="end"
                fill={
                  row.deltaSjFsi > 0.0005
                    ? EDITORIAL_PALETTE.emeraldTeal
                    : row.deltaSjFsi < -0.0005
                    ? EDITORIAL_PALETTE.imperialClaret
                    : EDITORIAL_PALETTE.footerSlate
                }
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={9}
                fontWeight={600}
              >
                {row.deltaSjFsi >= 0 ? '+' : ''}
                {row.deltaSjFsi.toFixed(4)}
              </text>
            </g>
          );
        })}

        {/* Legend Strip */}
        <g transform={`translate(${padX}, ${gridTop + sensitivity.rows.length * rowH + 14})`}>
          {isElas ? (
            <>
              <text x={0} y={9} fill={EDITORIAL_PALETTE.subtitleSlate} fontFamily={EDITORIAL_FONTS.mono} fontSize={8}>
                Elasticity ε: 0.00
              </text>
              {EDITORIAL_PALETTE.heatRamp.map((hex, i) => (
                <rect
                  key={hex}
                  x={92 + i * 20}
                  y={1}
                  width={18}
                  height={9}
                  fill={hex}
                  stroke={EDITORIAL_PALETTE.alabasterBorder}
                  strokeWidth={0.5}
                />
              ))}
              <text x={218} y={9} fill={EDITORIAL_PALETTE.subtitleSlate} fontFamily={EDITORIAL_FONTS.mono} fontSize={8}>
                {sensitivity.maxAbsElasticity.toFixed(3)} (max sensitivity)
              </text>
            </>
          ) : (
            <>
              <text x={0} y={9} fill={EDITORIAL_PALETTE.emeraldTeal} fontFamily={EDITORIAL_FONTS.mono} fontSize={8} fontWeight={600}>
                Boundary Relief
              </text>
              {EDITORIAL_PALETTE.divergingRamp.map((hex, i) => (
                <rect
                  key={hex}
                  x={86 + i * 20}
                  y={1}
                  width={18}
                  height={9}
                  fill={hex}
                  stroke={EDITORIAL_PALETTE.alabasterBorder}
                  strokeWidth={0.5}
                />
              ))}
              <text x={232} y={9} fill={EDITORIAL_PALETTE.imperialClaret} fontFamily={EDITORIAL_FONTS.mono} fontSize={8} fontWeight={600}>
                Transgression Worsening
              </text>
            </>
          )}
        </g>
      </svg>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        {hoveredCell && hoveredRow && hoveredBoundaryDef ? (
          <span className="font-mono tabular-nums text-[#0f172a]">
            [{hoveredRow.stageCode} {hoveredRow.stageLabel} → {hoveredBoundaryDef.shortLabel}]
            Ratio: {hoveredCell.baselineRatio.toFixed(2)}× → {hoveredCell.perturbedRatio.toFixed(2)}× (
            {hoveredCell.deltaPctOfSafeSpace >= 0 ? '+' : ''}
            {hoveredCell.deltaPctOfSafeSpace.toFixed(2)} pp · ε = {hoveredCell.elasticity.toFixed(3)})
          </span>
        ) : (
          <span>
            Highest leverage stage:{' '}
            <strong className="text-[#0f172a]">
              {sensitivity.highestLeverageStage.stageCode}{' '}
              {sensitivity.highestLeverageStage.stageLabel}
            </strong>{' '}
            (ΔB = {sensitivity.highestLeverageStage.deltaPillarBoundaries >= 0 ? '+' : ''}
            {sensitivity.highestLeverageStage.deltaPillarBoundaries.toFixed(4)}).
          </span>
        )}
      </div>
    </div>
  );
};
