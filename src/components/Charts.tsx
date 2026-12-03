import React, { useRef, useState } from 'react';
import { EDITORIAL_FONTS, EDITORIAL_PALETTE } from '../engine/editorialTheme';
import { BOUNDARIES } from '../engine/referenceData';
import {
  CommodityResult,
  PathwayId,
  RegionCode,
  RegionalResult,
  TimeSeriesPoint,
} from '../engine/types';
import {
  EditorialCalloutPill,
  EditorialSvgChrome,
  FigureExportToolbar,
} from './EditorialFigureFrame';

export {
  BayesianIntervalPlot,
  BilateralTradeMatrix,
  LambdaSensitivityHeatmap,
  MrioHeatmap,
} from './EditorialMatrices';

/* ==========================================================================
   1. 9-Boundary Safe Operating Space Radar / Spider Figure
   ========================================================================== */
export const PlanetaryBoundaryRadar: React.FC<{ result: RegionalResult }> = ({ result }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const W = 540;
  const H = 456;
  const padX = 24;
  const cx = W / 2;
  const cy = 264;
  const maxR = 116;
  const scaleMax = 2.5;
  const safeRingR = (1.0 / scaleMax) * maxR;

  const angleFor = (idx: number) => -Math.PI / 2 + (idx * 2 * Math.PI) / BOUNDARIES.length;

  const pointAt = (idx: number, ratio: number) => {
    const clamped = Math.min(scaleMax, Math.max(0.05, ratio));
    const r = (clamped / scaleMax) * maxR;
    const a = angleFor(idx);
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  };

  const totalPoints = BOUNDARIES.map((b, i) => pointAt(i, result.boundaryOvershootRatio[b.id]));
  const flwPoints = BOUNDARIES.map((b, i) => {
    const flwRatio = result.boundaryPerCapitaFlw[b.id] / b.safeSpacePerCapita;
    return pointAt(i, flwRatio);
  });

  const toPoly = (pts: { x: number; y: number }[]) =>
    pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const anyOvershoot = BOUNDARIES.some((b) => result.boundaryOvershootRatio[b.id] > 1.0);
  const activeBoundary = hoveredIdx !== null ? BOUNDARIES[hoveredIdx] : null;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-mono text-[#64748b]">
          Panel A · EAT-Lancet 2.0 Safe Operating Space
        </span>
        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_${result.region.code.toLowerCase()}_radar`}
          grayscale={grayscale}
          onToggleGrayscale={() => setGrayscale((g) => !g)}
        />
      </div>

      <div className="relative flex-1 flex items-center justify-center">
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
            kicker="VERITROPH 3.0  ·  PLANETARY OPERATING SPACE"
            title={`Boundary Load: ${result.region.name} (${result.region.code})`}
            subtitle={`Per-capita load vs. 1.0× safe ceiling · Safe Pillar B = ${result.pillarBoundaries.toFixed(
              3
            )} [${result.uncertainty.pillarBoundaries.lo95.toFixed(2)}–${result.uncertainty.pillarBoundaries.hi95.toFixed(
              2
            )}]`}
            source="Source: VERITROPH 3.0 Physical MRIO · EAT-Lancet 2.0 Per-Capita Safe Ceilings"
            methodology="Scale: 0–2.5× ceiling · 300 DPI"
          />

          {/* Panel Title */}
          <text
            x={padX}
            y={82}
            fill={EDITORIAL_PALETTE.obsidian}
            fontFamily={EDITORIAL_FONTS.serif}
            fontSize={10.5}
            fontWeight={700}
          >
            A. Nine-Boundary Transgression &amp; Embodied FLW Share
          </text>

          {/* Unified Top-Center White Legend Box (#ffffff, #d6d3cb frame) */}
          <g>
            <rect
              x={W / 2 - 196}
              y={92}
              width={392}
              height={22}
              rx={2}
              fill={EDITORIAL_PALETTE.canvas}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth={0.85}
            />
            <line
              x1={W / 2 - 182}
              y1={103}
              x2={W / 2 - 164}
              y2={103}
              stroke={anyOvershoot ? EDITORIAL_PALETTE.burnishedGold : EDITORIAL_PALETTE.prussianBlue}
              strokeWidth={2}
            />
            <circle
              cx={W / 2 - 173}
              cy={103}
              r={2.8}
              fill={EDITORIAL_PALETTE.canvas}
              stroke={anyOvershoot ? EDITORIAL_PALETTE.burnishedGold : EDITORIAL_PALETTE.prussianBlue}
              strokeWidth={1.5}
            />
            <text
              x={W / 2 - 158}
              y={106}
              fill={EDITORIAL_PALETTE.obsidian}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={8.5}
            >
              Total Diet Load
            </text>

            <line
              x1={W / 2 - 64}
              y1={103}
              x2={W / 2 - 46}
              y2={103}
              stroke={EDITORIAL_PALETTE.imperialClaret}
              strokeWidth={2}
            />
            <text
              x={W / 2 - 40}
              y={106}
              fill={EDITORIAL_PALETTE.obsidian}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={8.5}
            >
              Embodied FLW
            </text>

            <line
              x1={W / 2 + 54}
              y1={103}
              x2={W / 2 + 72}
              y2={103}
              stroke={EDITORIAL_PALETTE.emeraldTeal}
              strokeWidth={1.6}
              strokeDasharray="3 2"
            />
            <text
              x={W / 2 + 78}
              y={106}
              fill={EDITORIAL_PALETTE.obsidian}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={8.5}
            >
              1.0× Safe Ceiling
            </text>
          </g>

          {/* Concentric Web Polygons */}
          {[0.5, 1.0, 1.5, 2.0, 2.5].map((lvl) => {
            const pts = BOUNDARIES.map((_, i) => pointAt(i, lvl));
            const isSafe = lvl === 1.0;
            return (
              <polygon
                key={lvl}
                points={toPoly(pts)}
                fill={isSafe ? 'rgba(15, 118, 110, 0.05)' : 'none'}
                stroke={isSafe ? EDITORIAL_PALETTE.emeraldTeal : EDITORIAL_PALETTE.gridLight}
                strokeWidth={isSafe ? 1.45 : 0.75}
                strokeDasharray={isSafe ? '4 3' : undefined}
              />
            );
          })}

          {/* Radial Spokes & Axis Vertex Labels */}
          {BOUNDARIES.map((b, i) => {
            const outer = pointAt(i, scaleMax);
            const labelPos = pointAt(i, scaleMax + 0.42);
            const ratio = result.boundaryOvershootRatio[b.id];
            const isOver = ratio > 1.0;
            return (
              <g
                key={b.id}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-crosshair"
              >
                <line
                  x1={cx}
                  y1={cy}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={EDITORIAL_PALETTE.spineSlate}
                  strokeWidth={0.8}
                  strokeOpacity={0.65}
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y - 3}
                  textAnchor="middle"
                  fill={EDITORIAL_PALETTE.obsidian}
                  fontFamily={EDITORIAL_FONTS.sans}
                  fontSize={9.6}
                  fontWeight={600}
                >
                  {b.shortLabel}
                </text>
                <text
                  x={labelPos.x}
                  y={labelPos.y + 10}
                  textAnchor="middle"
                  fill={isOver ? EDITORIAL_PALETTE.imperialClaret : EDITORIAL_PALETTE.emeraldTeal}
                  fontFamily={EDITORIAL_FONTS.mono}
                  fontSize={9.4}
                  fontWeight={700}
                >
                  {ratio.toFixed(2)}×
                </text>
              </g>
            );
          })}

          {/* Safe Ceiling Label with White Halo */}
          <text
            x={cx + 8}
            y={cy - safeRingR + 11}
            fill={EDITORIAL_PALETTE.emeraldTeal}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={8.2}
            fontWeight={600}
            paintOrder="stroke"
            stroke="#ffffff"
            strokeWidth={3}
          >
            1.0× Safe
          </text>

          {/* Total Diet Polygon */}
          <polygon
            points={toPoly(totalPoints)}
            fill={
              anyOvershoot
                ? 'rgba(176, 125, 43, 0.14)'
                : 'rgba(29, 78, 137, 0.14)'
            }
            stroke={anyOvershoot ? EDITORIAL_PALETTE.burnishedGold : EDITORIAL_PALETTE.prussianBlue}
            strokeWidth={2}
          />

          {/* Embodied FLW Polygon */}
          <polygon
            points={toPoly(flwPoints)}
            fill="rgba(159, 29, 53, 0.18)"
            stroke={EDITORIAL_PALETTE.imperialClaret}
            strokeWidth={1.6}
          />

          {/* White-Centered Line Markers (markerfacecolor="#ffffff", markeredgewidth=1.6) */}
          {totalPoints.map((p, i) => {
            const isOver = result.boundaryOvershootRatio[BOUNDARIES[i].id] > 1.0;
            return (
              <circle
                key={BOUNDARIES[i].id}
                cx={p.x}
                cy={p.y}
                r={hoveredIdx === i ? 5.2 : 3.8}
                fill={EDITORIAL_PALETTE.canvas}
                stroke={isOver ? EDITORIAL_PALETTE.imperialClaret : EDITORIAL_PALETTE.prussianBlue}
                strokeWidth={1.7}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-crosshair"
              />
            );
          })}
        </svg>
      </div>

      <div className="pt-2.5 flex items-center justify-between text-xs text-[#475569]">
        {activeBoundary ? (
          <span className="font-mono tabular-nums text-[#0f172a]">
            {activeBoundary.shortLabel}: {result.boundaryPerCapitaTotal[activeBoundary.id].toFixed(1)}{' '}
            {activeBoundary.unit}/cap (FLW:{' '}
            {result.boundaryPerCapitaFlw[activeBoundary.id].toFixed(1)})
          </span>
        ) : (
          <span>Hover any radial axis to inspect per-capita biophysical load &amp; FLW share.</span>
        )}
      </div>
    </div>
  );
};

/* ==========================================================================
   2. Safe & Just Cross-Regional Doughnut Scatter Plot
   ========================================================================== */
export const SafeJustDoughnutPlot: React.FC<{
  allRegions: RegionalResult[];
  selectedRegion: RegionCode;
  compareRegion?: RegionCode | null;
  onSelectRegion: (code: RegionCode) => void;
}> = ({ allRegions, selectedRegion, compareRegion, onSelectRegion }) => {
  const [hoveredCode, setHoveredCode] = useState<RegionCode | null>(null);
  const [macroFilter, setMacroFilter] = useState<string>('ALL');
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const W = 540;
  const H = 456;
  const padX = 24;
  const pad = { top: 122, right: 28, bottom: 68, left: 56 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const xScale = (a: number) => pad.left + a * plotW;
  const yScale = (b: number) => pad.top + (1 - b) * plotH;

  const macroOptions: Array<[string, string]> = [
    ['ALL', `All (${allRegions.length})`],
    ['Sub-Saharan Africa', 'Africa'],
    ['East & Southeast Asia', 'E/SE Asia'],
    ['South Asia', 'S. Asia'],
    ['Europe & Central Asia', 'Europe'],
    ['Latin America & Caribbean', 'LatAm'],
    ['Middle East & North Africa', 'MENA'],
    ['North America', 'N. America'],
    ['Oceania', 'Oceania'],
  ];

  const visibleRegions =
    macroFilter === 'ALL'
      ? allRegions
      : allRegions.filter(
          (r) =>
            r.region.macroRegion === macroFilter ||
            r.region.code === selectedRegion ||
            r.region.code === compareRegion
        );

  const anchorLabels = new Set(['USA', 'DEU', 'BRA', 'IND', 'CHN', 'GHA', 'EGY', 'JPN', 'NGA']);

  const orderedRegions = [...visibleRegions].sort((a, b) => {
    const rank = (code: string) =>
      code === hoveredCode ? 3 : code === selectedRegion ? 2 : code === compareRegion ? 1 : 0;
    return rank(a.region.code) - rank(b.region.code);
  });

  const hovered = allRegions.find((r) => r.region.code === hoveredCode) ?? null;
  const activeReg = allRegions.find((r) => r.region.code === selectedRegion) ?? allRegions[0];

  // Smart whitespace placement for the focus country callout pill
  const activeX = xScale(activeReg.pillarAffordability);
  const activeY = yScale(activeReg.pillarBoundaries);
  const calloutW = 148;
  const calloutH = 30;
  const calloutX = activeX > pad.left + plotW * 0.55 ? pad.left + 12 : W - pad.right - calloutW - 10;
  const calloutY = activeY < pad.top + plotH * 0.45 ? H - pad.bottom - calloutH - 12 : pad.top + 10;

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-1">
          {macroOptions.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMacroFilter(key)}
              className={`px-2 py-0.5 text-[10.5px] font-medium rounded-xs border transition-colors cursor-pointer ${
                macroFilter === key
                  ? 'bg-[#0f172a] text-white border-[#0f172a]'
                  : 'bg-white text-[#475569] border-[#d6d3cb] hover:bg-[#f9f8f4]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <FigureExportToolbar
          svgRef={svgRef}
          filename="veritroph_safe_just_corridor"
          grayscale={grayscale}
          onToggleGrayscale={() => setGrayscale((g) => !g)}
        />
      </div>

      <div className="relative flex-1 flex items-center justify-center">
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
            kicker="VERITROPH 3.0  ·  SAFE & JUST CORRIDOR"
            title={`Global Food Equilibrium (N = ${visibleRegions.length})`}
            subtitle="Pillar A (affordability) vs. Pillar B (safe space) · bubble area ∝ NLF"
            source="Source: VERITROPH 3.0 Global Panel · SOFI Affordability & EAT-Lancet 2.0 Boundaries"
            methodology="Click any country to focus · 300 DPI"
          />

          {/* Panel Title */}
          <text
            x={padX}
            y={82}
            fill={EDITORIAL_PALETTE.obsidian}
            fontFamily={EDITORIAL_FONTS.serif}
            fontSize={10.5}
            fontWeight={700}
          >
            B. Just Affordability Ceiling vs. Planetary Safe Operating Space
          </text>

          {/* Unified Horizontal Legend Frame */}
          <g>
            <rect
              x={pad.left}
              y={92}
              width={plotW}
              height={21}
              rx={2}
              fill={EDITORIAL_PALETTE.canvas}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth={0.8}
            />
            {[
              { x: pad.left + 12, color: EDITORIAL_PALETTE.prussianBlue, label: 'Focus Country' },
              { x: pad.left + 104, color: EDITORIAL_PALETTE.emeraldTeal, label: 'SJ-FSI ≥ 0.62' },
              { x: pad.left + 196, color: EDITORIAL_PALETTE.burnishedGold, label: '0.48–0.62' },
              { x: pad.left + 278, color: EDITORIAL_PALETTE.imperialClaret, label: '< 0.48 Strained' },
            ].map((item) => (
              <g key={item.label}>
                <circle
                  cx={item.x}
                  cy={102.5}
                  r={3.2}
                  fill={item.color}
                  stroke="#ffffff"
                  strokeWidth={0.8}
                />
                <text
                  x={item.x + 7}
                  y={105.5}
                  fill={EDITORIAL_PALETTE.obsidian}
                  fontFamily={EDITORIAL_FONTS.sans}
                  fontSize={8.2}
                >
                  {item.label}
                </text>
              </g>
            ))}
          </g>

          {/* Subtle Light Gridlines (#e2e8f0, lw=0.7) */}
          {[0, 0.25, 0.5, 0.75, 1.0].map((tick) => (
            <g key={tick}>
              {tick > 0 && (
                <line
                  x1={pad.left}
                  y1={yScale(tick)}
                  x2={W - pad.right}
                  y2={yScale(tick)}
                  stroke={EDITORIAL_PALETTE.gridLight}
                  strokeWidth={0.7}
                />
              )}
              {tick > 0 && (
                <line
                  x1={xScale(tick)}
                  y1={pad.top}
                  x2={xScale(tick)}
                  y2={H - pad.bottom}
                  stroke={EDITORIAL_PALETTE.gridLight}
                  strokeWidth={0.7}
                />
              )}
              <text
                x={pad.left - 8}
                y={yScale(tick) + 3}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.subtitleSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8.6}
              >
                {tick.toFixed(2)}
              </text>
              <text
                x={xScale(tick)}
                y={H - pad.bottom + 14}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.subtitleSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8.6}
              >
                {Math.round(tick * 100)}%
              </text>
            </g>
          ))}

          {/* Safe & Just Zone (top right quadrant) */}
          <rect
            x={xScale(0.75)}
            y={yScale(1.0)}
            width={xScale(1.0) - xScale(0.75)}
            height={yScale(0.75) - yScale(1.0)}
            fill="rgba(15, 118, 110, 0.07)"
            stroke={EDITORIAL_PALETTE.emeraldTeal}
            strokeWidth={0.95}
            strokeDasharray="3 3"
          />
          <text
            x={xScale(0.875)}
            y={yScale(0.92)}
            textAnchor="middle"
            fill={EDITORIAL_PALETTE.emeraldTeal}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={8.4}
            fontWeight={700}
            paintOrder="stroke"
            stroke="#ffffff"
            strokeWidth={2.5}
          >
            Safe &amp; Just Zone
          </text>

          {/* Left & Bottom Spines Only (#94a3b8, lw=0.85) */}
          <line
            x1={pad.left}
            y1={pad.top}
            x2={pad.left}
            y2={H - pad.bottom}
            stroke={EDITORIAL_PALETTE.spineSlate}
            strokeWidth={0.85}
          />
          <line
            x1={pad.left}
            y1={H - pad.bottom}
            x2={W - pad.right}
            y2={H - pad.bottom}
            stroke={EDITORIAL_PALETTE.spineSlate}
            strokeWidth={0.85}
          />

          {/* Axis Titles */}
          <text
            x={pad.left + plotW / 2}
            y={H - 36}
            textAnchor="middle"
            fill={EDITORIAL_PALETTE.obsidian}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={9.2}
            fontWeight={600}
          >
            Pillar 1 · Just Diet Affordability A (% households affording PHD)
          </text>
          <text
            x={16}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
            fill={EDITORIAL_PALETTE.obsidian}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={9.2}
            fontWeight={600}
          >
            Pillar 2 · Safe Planetary Space B
          </text>

          {/* Country Bubbles */}
          {orderedRegions.map((reg) => {
            const cx = xScale(reg.pillarAffordability);
            const cy = yScale(reg.pillarBoundaries);
            const isSelected = reg.region.code === selectedRegion;
            const isCompared = reg.region.code === compareRegion;
            const isHovered = reg.region.code === hoveredCode;
            const isDense = visibleRegions.length > 40;
            const baseR = isDense
              ? Math.max(3, Math.min(6, 2.5 + reg.nlfAdultEquivDaysPerCapita / 35))
              : Math.max(4.5, Math.min(9.5, 4 + reg.nlfAdultEquivDaysPerCapita / 22));
            const r = isSelected
              ? Math.max(7, baseR + 2)
              : isCompared || isHovered
              ? Math.max(6, baseR + 1.5)
              : baseR;

            const fillColor = isSelected
              ? EDITORIAL_PALETTE.prussianBlue
              : isCompared
              ? EDITORIAL_PALETTE.obsidian
              : reg.sjFsi >= 0.62
              ? EDITORIAL_PALETTE.emeraldTeal
              : reg.sjFsi >= 0.48
              ? EDITORIAL_PALETTE.burnishedGold
              : EDITORIAL_PALETTE.imperialClaret;

            const showLabel =
              isSelected ||
              isCompared ||
              isHovered ||
              (!isDense && visibleRegions.length <= 16) ||
              (isDense && anchorLabels.has(reg.region.code));

            return (
              <g
                key={reg.region.code}
                onClick={() => onSelectRegion(reg.region.code)}
                onMouseEnter={() => setHoveredCode(reg.region.code)}
                onMouseLeave={() => setHoveredCode(null)}
                className="cursor-pointer"
              >
                {(isSelected || isCompared) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r + 3.5}
                    fill="none"
                    stroke={isSelected ? EDITORIAL_PALETTE.hairlineGold : EDITORIAL_PALETTE.obsidian}
                    strokeWidth={1.4}
                    strokeDasharray="2.5 2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={fillColor}
                  fillOpacity={
                    isSelected || isCompared || isHovered ? 0.95 : isDense ? 0.52 : 0.72
                  }
                  stroke="#ffffff"
                  strokeWidth={isSelected || isCompared ? 1.5 : 0.7}
                />
                {showLabel && (
                  <text
                    x={cx}
                    y={cy - r - 3.5}
                    textAnchor="middle"
                    fill={
                      isSelected || isCompared || isHovered
                        ? EDITORIAL_PALETTE.obsidian
                        : EDITORIAL_PALETTE.subtitleSlate
                    }
                    fontFamily={EDITORIAL_FONTS.mono}
                    fontSize={8.2}
                    fontWeight={isSelected || isCompared || isHovered ? 700 : 500}
                    paintOrder="stroke"
                    stroke="#ffffff"
                    strokeWidth={3}
                    className="pointer-events-none"
                  >
                    {reg.region.code}
                  </text>
                )}
              </g>
            );
          })}

          {/* Gold-Edged Callout Pill for Active Country */}
          <EditorialCalloutPill
            boxX={calloutX}
            boxY={calloutY}
            boxW={calloutW}
            boxH={calloutH}
            targetX={activeX}
            targetY={activeY}
            title={`${activeReg.region.name} (${activeReg.region.code})`}
            detail={`SJ-FSI ${activeReg.sjFsi.toFixed(3)} · A ${(activeReg.pillarAffordability * 100).toFixed(0)}% · B ${activeReg.pillarBoundaries.toFixed(2)}`}
            accentColor={EDITORIAL_PALETTE.prussianBlue}
          />
        </svg>
      </div>

      <div className="pt-2.5 flex items-center justify-between text-xs text-[#475569]">
        {hovered ? (
          <span className="font-mono tabular-nums text-[#0f172a]">
            {hovered.region.name} ({hovered.region.code}): SJ-FSI {hovered.sjFsi.toFixed(3)} [
            {hovered.uncertainty.sjFsi.lo95.toFixed(2)}–{hovered.uncertainty.sjFsi.hi95.toFixed(2)}]
            · A {(hovered.pillarAffordability * 100).toFixed(1)}% · B{' '}
            {hovered.pillarBoundaries.toFixed(3)}
          </span>
        ) : (
          <span>
            Global equilibrium across {allRegions.length} countries &amp; territories · click any
            dot to switch focus.
          </span>
        )}
      </div>
    </div>
  );
};

/* ==========================================================================
   3. Historical & Projected Time-Series Trajectory Chart (2015–2035)
   ========================================================================== */
export const HistoricalTrajectoryChart: React.FC<{
  seriesByPathway: Record<PathwayId, TimeSeriesPoint[]>;
  activePathway: PathwayId;
  selectedYear: number;
  regionName: string;
  onSelectYear: (yr: number) => void;
}> = ({ seriesByPathway, activePathway, selectedYear, regionName, onSelectYear }) => {
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const W = 820;
  const H = 372;
  const padX = 24;
  const pad = { top: 122, right: 28, bottom: 56, left: 54 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const xScale = (yr: number) => pad.left + ((yr - 2015) / 20) * plotW;
  const yScale = (val: number) => pad.top + (1 - Math.min(1, Math.max(0, val))) * plotH;

  const activeSeries = seriesByPathway[activePathway];
  const ssp2Series = seriesByPathway.SSP2;
  const ssp5Series = seriesByPathway.SSP5;
  const sjSeries = seriesByPathway.SAFE_JUST;

  const toPath = (pts: TimeSeriesPoint[], getter: (p: TimeSeriesPoint) => number) =>
    pts
      .map(
        (p, i) =>
          `${i === 0 ? 'M' : 'L'} ${xScale(p.year).toFixed(1)} ${yScale(getter(p)).toFixed(1)}`
      )
      .join(' ');

  const ciPolygon = [
    ...activeSeries.map(
      (p) => `${xScale(p.year).toFixed(1)},${yScale(p.sjFsiHi95).toFixed(1)}`
    ),
    ...[...activeSeries]
      .reverse()
      .map((p) => `${xScale(p.year).toFixed(1)},${yScale(p.sjFsiLo95).toFixed(1)}`),
  ].join(' ');

  const displayPoint =
    activeSeries.find((p) => p.year === hoveredYear) ??
    activeSeries.reduce((best, cur) =>
      Math.abs(cur.year - selectedYear) < Math.abs(best.year - selectedYear) ? cur : best
    );

  const selPt =
    activeSeries.find((p) => p.year === selectedYear) ?? displayPoint;
  const selX = xScale(selPt.year);
  const selY = yScale(selPt.sjFsi);
  const pillW = 166;
  const pillH = 30;
  const pillX = selX > W * 0.62 ? selX - pillW - 18 : selX + 18;
  const pillY = selY < pad.top + plotH * 0.4 ? selY + 18 : Math.max(pad.top + 8, selY - 46);

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-mono text-[#64748b]">
          Temporal Horizon 2015–2035 · Click any year node to scrub simulation
        </span>
        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_${regionName.toLowerCase().replace(/\s+/g, '_')}_trajectory`}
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
          kicker="VERITROPH 3.0  ·  TEMPORAL PATHWAY DYNAMICS"
          title={`Safe & Just Food System Trajectory: ${regionName} (2015–2035)`}
          subtitle={`Active ${activePathway} pathway (solid Prussian Blue ± 95% CrI) vs. SSP2, SSP5 & Safe & Just transitions`}
          source="Source: VERITROPH 3.0 Dynamic Projection Engine · SSP Climate & Diet Pathways"
          methodology="White-centered nodes · 95% CrI ribbon · 300 DPI"
        />

        {/* Panel Title */}
        <text
          x={padX}
          y={84}
          fill={EDITORIAL_PALETTE.obsidian}
          fontFamily={EDITORIAL_FONTS.serif}
          fontSize={10.5}
          fontWeight={700}
        >
          A. Multi-Pathway SJ-FSI Evolution &amp; Pillar Decomposition
        </text>

        {/* Single Unified Horizontal Top-Center Legend Box */}
        <g>
          <rect
            x={pad.left}
            y={94}
            width={plotW}
            height={21}
            rx={2}
            fill={EDITORIAL_PALETTE.canvas}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.8}
          />
          {[
            { x: pad.left + 12, color: EDITORIAL_PALETTE.prussianBlue, dash: undefined, label: 'Active SJ-FSI (±95% CI)', marker: true },
            { x: pad.left + 168, color: EDITORIAL_PALETTE.emeraldTeal, dash: '4 2.5', label: 'Safe & Just', marker: false },
            { x: pad.left + 264, color: EDITORIAL_PALETTE.terracotta, dash: '4 2.5', label: 'SSP2 Base', marker: false },
            { x: pad.left + 356, color: EDITORIAL_PALETTE.imperialClaret, dash: '4 2.5', label: 'SSP5 Shock', marker: false },
            { x: pad.left + 452, color: EDITORIAL_PALETTE.velvetPlum, dash: undefined, label: 'Pillar A (Just)', marker: false },
            { x: pad.left + 562, color: EDITORIAL_PALETTE.burnishedGold, dash: undefined, label: 'Pillar B (Safe)', marker: false },
          ].map((item) => (
            <g key={item.label}>
              <line
                x1={item.x}
                y1={104.5}
                x2={item.x + 16}
                y2={104.5}
                stroke={item.color}
                strokeWidth={item.marker ? 2.2 : 1.5}
                strokeDasharray={item.dash}
              />
              {item.marker && (
                <circle
                  cx={item.x + 8}
                  cy={104.5}
                  r={2.8}
                  fill="#ffffff"
                  stroke={item.color}
                  strokeWidth={1.5}
                />
              )}
              <text
                x={item.x + 21}
                y={107.5}
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={8.2}
              >
                {item.label}
              </text>
            </g>
          ))}
        </g>

        {/* Subtle Alabaster Projection Zone Shading (2026–2035) */}
        <rect
          x={xScale(2026)}
          y={pad.top}
          width={xScale(2035) - xScale(2026)}
          height={plotH}
          fill={EDITORIAL_PALETTE.alabaster}
        />
        <line
          x1={xScale(2026)}
          y1={pad.top}
          x2={xScale(2026)}
          y2={H - pad.bottom}
          stroke={EDITORIAL_PALETTE.hairlineGold}
          strokeDasharray="3 3"
          strokeWidth={1}
        />
        <text
          x={xScale(2026) + 6}
          y={pad.top + 12}
          fill={EDITORIAL_PALETTE.kickerGold}
          fontFamily={EDITORIAL_FONTS.mono}
          fontSize={8.2}
          fontWeight={600}
        >
          2026 Present → Projections
        </text>

        {/* Light Horizontal Gridlines (#e2e8f0, lw=0.7) */}
        {[0, 0.2, 0.4, 0.6, 0.8, 1.0].map((v) => (
          <g key={v}>
            {v > 0 && (
              <line
                x1={pad.left}
                y1={yScale(v)}
                x2={W - pad.right}
                y2={yScale(v)}
                stroke={EDITORIAL_PALETTE.gridLight}
                strokeWidth={0.7}
              />
            )}
            <text
              x={pad.left - 8}
              y={yScale(v) + 3}
              textAnchor="end"
              fill={EDITORIAL_PALETTE.subtitleSlate}
              fontFamily={EDITORIAL_FONTS.mono}
              fontSize={8.6}
            >
              {v.toFixed(1)}
            </text>
          </g>
        ))}

        {/* X-Axis Year Ticks */}
        {[2015, 2019, 2023, 2026, 2030, 2035].map((yr) => (
          <g key={yr}>
            <line
              x1={xScale(yr)}
              y1={H - pad.bottom}
              x2={xScale(yr)}
              y2={H - pad.bottom + 4}
              stroke={EDITORIAL_PALETTE.spineSlate}
              strokeWidth={0.85}
            />
            <text
              x={xScale(yr)}
              y={H - pad.bottom + 15}
              textAnchor="middle"
              fill={EDITORIAL_PALETTE.subtitleSlate}
              fontFamily={EDITORIAL_FONTS.mono}
              fontSize={8.6}
            >
              {yr}
            </text>
          </g>
        ))}

        {/* Left & Bottom Spines Only (#94a3b8, lw=0.85) */}
        <line
          x1={pad.left}
          y1={pad.top}
          x2={pad.left}
          y2={H - pad.bottom}
          stroke={EDITORIAL_PALETTE.spineSlate}
          strokeWidth={0.85}
        />
        <line
          x1={pad.left}
          y1={H - pad.bottom}
          x2={W - pad.right}
          y2={H - pad.bottom}
          stroke={EDITORIAL_PALETTE.spineSlate}
          strokeWidth={0.85}
        />

        {/* Y-Axis Label */}
        <text
          x={16}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
          fill={EDITORIAL_PALETTE.obsidian}
          fontFamily={EDITORIAL_FONTS.sans}
          fontSize={9}
          fontWeight={600}
        >
          Composite Index Score (0–1)
        </text>

        {/* 95% Bayesian Credible Interval Ribbon */}
        <polygon points={ciPolygon} fill="rgba(29, 78, 137, 0.13)" />

        {/* Reference Pathways (dashed) */}
        <path
          d={toPath(sjSeries, (p) => p.sjFsi)}
          fill="none"
          stroke={EDITORIAL_PALETTE.emeraldTeal}
          strokeWidth={1.35}
          strokeDasharray="4 3"
        />
        <path
          d={toPath(ssp2Series, (p) => p.sjFsi)}
          fill="none"
          stroke={EDITORIAL_PALETTE.terracotta}
          strokeWidth={1.3}
          strokeDasharray="4 3"
        />
        <path
          d={toPath(ssp5Series, (p) => p.sjFsi)}
          fill="none"
          stroke={EDITORIAL_PALETTE.imperialClaret}
          strokeWidth={1.35}
          strokeDasharray="4 3"
        />

        {/* Pillar A & Pillar B thin curves */}
        <path
          d={toPath(activeSeries, (p) => p.pillarAffordability)}
          fill="none"
          stroke={EDITORIAL_PALETTE.velvetPlum}
          strokeWidth={1.25}
          strokeOpacity={0.78}
        />
        <path
          d={toPath(activeSeries, (p) => p.pillarBoundaries)}
          fill="none"
          stroke={EDITORIAL_PALETTE.burnishedGold}
          strokeWidth={1.25}
          strokeOpacity={0.82}
        />

        {/* Primary Active SJ-FSI Curve (Royal Prussian Blue) */}
        <path
          d={toPath(activeSeries, (p) => p.sjFsi)}
          fill="none"
          stroke={EDITORIAL_PALETTE.prussianBlue}
          strokeWidth={2.4}
        />

        {/* Selected Year Vertical Cursor */}
        <line
          x1={selX}
          y1={pad.top}
          x2={selX}
          y2={H - pad.bottom}
          stroke={EDITORIAL_PALETTE.prussianBlue}
          strokeWidth={0.95}
          strokeOpacity={0.5}
        />

        {/* White-Centered Interactive Line Markers (markerfacecolor="#ffffff", edge=1.6) */}
        {activeSeries.map((pt) => {
          const isCur = pt.year === selectedYear;
          return (
            <circle
              key={pt.year}
              cx={xScale(pt.year)}
              cy={yScale(pt.sjFsi)}
              r={isCur ? 5 : 3.4}
              fill={EDITORIAL_PALETTE.canvas}
              stroke={isCur ? EDITORIAL_PALETTE.obsidian : EDITORIAL_PALETTE.prussianBlue}
              strokeWidth={isCur ? 2.2 : 1.6}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredYear(pt.year)}
              onMouseLeave={() => setHoveredYear(null)}
              onClick={() => onSelectYear(pt.year)}
            />
          );
        })}

        {/* Callout Pill for Active Year */}
        <EditorialCalloutPill
          boxX={pillX}
          boxY={pillY}
          boxW={pillW}
          boxH={pillH}
          targetX={selX}
          targetY={selY}
          title={`${selPt.year} · SJ-FSI ${selPt.sjFsi.toFixed(3)}`}
          detail={`95% CI [${selPt.sjFsiLo95.toFixed(3)}–${selPt.sjFsiHi95.toFixed(3)}]`}
          accentColor={EDITORIAL_PALETTE.prussianBlue}
        />
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <span className="font-mono tabular-nums text-[#0f172a]">
          {displayPoint.year}: SJ-FSI {displayPoint.sjFsi.toFixed(3)} [
          {displayPoint.sjFsiLo95.toFixed(3)}–{displayPoint.sjFsiHi95.toFixed(3)}] · A{' '}
          {(displayPoint.pillarAffordability * 100).toFixed(0)}% · B{' '}
          {displayPoint.pillarBoundaries.toFixed(2)}
        </span>
      </div>
    </div>
  );
};

/* ==========================================================================
   4. Interactive Farm-to-Fork Proportional Sankey Diagram
   ========================================================================== */
export const FarmToForkSankey: React.FC<{ result: RegionalResult }> = ({ result }) => {
  const [hoveredStage, setHoveredStage] = useState<number | 'consumed' | null>(null);
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const W = 820;
  const H = 378;
  const padX = 24;
  const grossKt = Math.max(1, result.totalGrossKt);
  const maxThick = 112;
  const topY = 148;

  const xs = [54, 188, 322, 456, 590, 724];
  const trunkMass: number[] = [grossKt];
  let rem = grossKt;
  for (let i = 0; i < 5; i++) {
    rem = Math.max(0, rem - result.stages[i].wasteMassKt);
    trunkMass.push(rem);
  }

  const thick = (kt: number) => Math.max(3, (kt / grossKt) * maxThick);

  const ribbonPath = (
    x0: number,
    y0Top: number,
    h0: number,
    x1: number,
    y1Top: number,
    h1: number
  ) => {
    const mx = (x0 + x1) / 2;
    return [
      `M ${x0} ${y0Top}`,
      `C ${mx} ${y0Top}, ${mx} ${y1Top}, ${x1} ${y1Top}`,
      `L ${x1} ${y1Top + h1}`,
      `C ${mx} ${y1Top + h1}, ${mx} ${y0Top + h0}, ${x0} ${y0Top + h0}`,
      'Z',
    ].join(' ');
  };

  const activeStage =
    typeof hoveredStage === 'number' ? result.stages[hoveredStage] : null;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-xs font-mono text-[#64748b]">
          Hover any stage branch to inspect mass, embodied CO₂e &amp; iron attrition
        </span>
        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_${result.region.code.toLowerCase()}_sankey`}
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
          kicker="VERITROPH 3.0  ·  UNIFIED FARM-TO-FORK MASS BALANCE"
          title={`Supply-Chain Survival & Loss Flow: ${result.region.name} (${result.region.code})`}
          subtitle={`Gross agricultural supply (${(grossKt / 1000).toFixed(
            2
          )} Mt) partitioned into net human nutrition (${(
            result.aggregateSurvivalRate * 100
          ).toFixed(1)}%) vs. FAO pre-retail & UNEP retail/household losses`}
          source="Source: VERITROPH 3.0 Unified FLW-MRIO · FAOSTAT Food Loss & UNEP Food Waste Harmonization"
          methodology="Proportional Mass Flow · 300 DPI"
        />

        {/* Panel Title & Unified Legend */}
        <text
          x={padX}
          y={84}
          fill={EDITORIAL_PALETTE.obsidian}
          fontFamily={EDITORIAL_FONTS.serif}
          fontSize={10.5}
          fontWeight={700}
        >
          A. Stage-by-Stage Mass Attrition (S1 Harvest → S5 Household Consumption)
        </text>

        <g>
          <rect
            x={padX}
            y={94}
            width={W - padX * 2}
            height={21}
            rx={2}
            fill={EDITORIAL_PALETTE.canvas}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.8}
          />
          <rect x={padX + 12} y={100} width={14} height={9} fill={EDITORIAL_PALETTE.prussianBlue} fillOpacity={0.22} stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth={0.7} />
          <text x={padX + 32} y={107.5} fill={EDITORIAL_PALETTE.obsidian} fontFamily={EDITORIAL_FONTS.sans} fontSize={8.4}>
            Surviving Edible Flow
          </text>

          <rect x={padX + 178} y={100} width={14} height={9} fill={EDITORIAL_PALETTE.emeraldTeal} fillOpacity={0.62} />
          <text x={padX + 198} y={107.5} fill={EDITORIAL_PALETTE.obsidian} fontFamily={EDITORIAL_FONTS.sans} fontSize={8.4}>
            FAO Pre-Retail Losses (S1–S3)
          </text>

          <rect x={padX + 382} y={100} width={14} height={9} fill={EDITORIAL_PALETTE.terracotta} fillOpacity={0.68} />
          <text x={padX + 402} y={107.5} fill={EDITORIAL_PALETTE.obsidian} fontFamily={EDITORIAL_FONTS.sans} fontSize={8.4}>
            UNEP Retail &amp; Household Waste (S4–S5)
          </text>
        </g>

        {/* Main Trunk Segments & Loss Branches */}
        {result.stages.map((st, idx) => {
          const xStart = xs[idx] + 12;
          const xEnd = xs[idx + 1];
          const inH = thick(trunkMass[idx]);
          const outH = thick(trunkMass[idx + 1]);
          const lossH = Math.max(4, inH - outH);
          const isPreRetail = idx < 3;
          const lossColor = isPreRetail
            ? EDITORIAL_PALETTE.emeraldTeal
            : EDITORIAL_PALETTE.terracotta;
          const branchTargetX = xStart + (xEnd - xStart) * 0.72;
          const branchTargetY = topY + maxThick + 26;

          return (
            <g key={st.stageIndex}>
              {/* Surviving Trunk */}
              <path
                d={ribbonPath(xStart, topY, outH, xEnd, topY, outH)}
                fill={EDITORIAL_PALETTE.prussianBlue}
                fillOpacity={0.14}
              />
              {/* Loss Branch */}
              <path
                d={ribbonPath(
                  xStart,
                  topY + outH,
                  lossH,
                  branchTargetX,
                  branchTargetY,
                  Math.max(4, lossH * 0.88)
                )}
                fill={lossColor}
                fillOpacity={hoveredStage === idx ? 0.88 : 0.56}
                className="cursor-crosshair transition-opacity"
                onMouseEnter={() => setHoveredStage(idx)}
                onMouseLeave={() => setHoveredStage(null)}
              />
              <text
                x={branchTargetX + 4}
                y={branchTargetY + Math.max(12, lossH * 0.88) + 13}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8.6}
                fontWeight={700}
              >
                S{idx + 1}: {(st.wasteMassKt / 1000).toFixed(2)} Mt
              </text>
              <text
                x={branchTargetX + 4}
                y={branchTargetY + Math.max(12, lossH * 0.88) + 24}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.subtitleSlate}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={8.2}
              >
                {st.stageLabel.split(' ')[0]}
              </text>
            </g>
          );
        })}

        {/* Vertical Stage Node Bars */}
        {xs.map((x, idx) => {
          const h = thick(trunkMass[idx]);
          const isStart = idx === 0;
          const isEnd = idx === 5;
          const pct = (trunkMass[idx] / grossKt) * 100;
          return (
            <g
              key={idx}
              onMouseEnter={() => isEnd && setHoveredStage('consumed')}
              onMouseLeave={() => isEnd && setHoveredStage(null)}
              className={isEnd ? 'cursor-crosshair' : undefined}
            >
              <rect
                x={x}
                y={topY}
                width={12}
                height={h}
                rx={1}
                fill={
                  isEnd
                    ? EDITORIAL_PALETTE.emeraldTeal
                    : isStart
                    ? EDITORIAL_PALETTE.obsidian
                    : EDITORIAL_PALETTE.prussianBlue
                }
              />
              <text
                x={x + 6}
                y={topY - 15}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={9.2}
                fontWeight={700}
              >
                {isStart ? 'Gross Supply' : isEnd ? 'Consumed' : `Post-S${idx}`}
              </text>
              <text
                x={x + 6}
                y={topY - 4}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.kickerGold}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8.6}
                fontWeight={600}
              >
                {pct.toFixed(0)}%
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        {activeStage ? (
          <span className="font-mono tabular-nums text-[#0f172a]">
            S{activeStage.stageIndex + 1} {activeStage.stageLabel}:{' '}
            {activeStage.wasteMassKt.toFixed(1)} kt wasted · {activeStage.embodiedGhgKt.toFixed(1)}{' '}
            kt CO₂e · {activeStage.wastedIronTonnes.toFixed(1)} t Iron lost
          </span>
        ) : hoveredStage === 'consumed' ? (
          <span className="font-mono tabular-nums text-[#0f766e]">
            Net Consumed Nutrition: {(result.totalConsumedKt / 1000).toFixed(2)} Mt (
            {(result.aggregateSurvivalRate * 100).toFixed(1)}% farm-to-fork survival)
          </span>
        ) : (
          <span>
            Bridging FAO pre-retail losses and UNEP retail/household waste into a single mass
            balance.
          </span>
        )}
      </div>
    </div>
  );
};

/* ==========================================================================
   5. True Cost Accounting Market vs. Shadow Price Decomposition (300 DPI SVG)
   ========================================================================== */
export const TcaPriceWaterfall: React.FC<{
  commodities: CommodityResult[];
  regionCode?: string;
  regionName?: string;
}> = ({ commodities, regionCode = 'reg', regionName = 'Active Region' }) => {
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const sorted = [...commodities].sort((a, b) => b.truePriceKg - a.truePriceKg);
  const maxPrice = Math.max(
    1,
    ...sorted.map(
      (c) =>
        c.marketPriceKg +
        c.envShadowCostKg +
        Math.max(0, c.healthShadowCostKg) +
        c.wageGapCostKg
    )
  );
  const axisMax = Math.ceil(maxPrice / 5) * 5;

  const W = 820;
  const padX = 24;
  const rowH = 38;
  const plotTop = 126;
  const plotH = sorted.length * rowH;
  const H = plotTop + plotH + 56;
  const labelW = 152;
  const rightMetaW = 136;
  const barLeft = padX + labelW;
  const barAreaW = W - padX - rightMetaW - barLeft;

  const ticks = [0, 0.25, 0.5, 0.75, 1.0].map((t) => Math.round(t * axisMax * 10) / 10);

  return (
    <div>
      <div className="flex justify-end mb-2.5">
        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_${regionCode.toLowerCase()}_tca_waterfall`}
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
          kicker="VERITROPH 3.0  ·  TRUE COST ACCOUNTING (TCA)"
          title={`Market vs. True Social-Ecological Price: ${regionName} (${regionCode})`}
          subtitle="P_true = P_mkt + Σ τ_b(e_bᵀ L) + VSLY·ΔDALY + Ψ_soc · USD per kilogram across 8 harmonized food groups"
          source="Source: VERITROPH 3.0 TCA Shadow-Price Engine · FAO SOFA 2023/2026 & World Bank ICP"
          methodology="Stacked Shadow Decomposition · 300 DPI"
        />

        {/* Panel Title */}
        <text
          x={padX}
          y={84}
          fill={EDITORIAL_PALETTE.obsidian}
          fontFamily={EDITORIAL_FONTS.serif}
          fontSize={10.5}
          fontWeight={700}
        >
          A. Retail Sticker Price vs. Unpriced Environmental, Health &amp; Wage Externalities ($/kg)
        </text>

        {/* Single Unified Horizontal Top-Center Legend Frame */}
        <g>
          <rect
            x={padX}
            y={94}
            width={W - padX * 2}
            height={21}
            rx={2}
            fill={EDITORIAL_PALETTE.canvas}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.8}
          />
          {[
            { x: padX + 14, color: EDITORIAL_PALETTE.obsidian, label: 'Retail Market Price' },
            { x: padX + 178, color: EDITORIAL_PALETTE.burnishedGold, label: 'Environmental Shadow' },
            { x: padX + 358, color: EDITORIAL_PALETTE.imperialClaret, label: 'Health DALY Cost' },
            { x: padX + 514, color: EDITORIAL_PALETTE.prussianBlue, label: 'Living-Wage Gap' },
          ].map((item) => (
            <g key={item.label}>
              <rect x={item.x} y={100} width={13} height={9} fill={item.color} />
              <text
                x={item.x + 19}
                y={107.5}
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={8.4}
              >
                {item.label}
              </text>
            </g>
          ))}
        </g>

        {/* Light Vertical Gridlines (#e2e8f0, lw=0.7) */}
        {ticks.map((val) => {
          const x = barLeft + (val / axisMax) * barAreaW;
          return (
            <g key={val}>
              {val > 0 && (
                <line
                  x1={x}
                  y1={plotTop}
                  x2={x}
                  y2={plotTop + plotH}
                  stroke={EDITORIAL_PALETTE.gridLight}
                  strokeWidth={0.7}
                />
              )}
              <line
                x1={x}
                y1={plotTop + plotH}
                x2={x}
                y2={plotTop + plotH + 4}
                stroke={EDITORIAL_PALETTE.spineSlate}
                strokeWidth={0.85}
              />
              <text
                x={x}
                y={plotTop + plotH + 15}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.subtitleSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8.4}
              >
                ${val.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Left & Bottom Spines (#94a3b8, lw=0.85) */}
        <line
          x1={barLeft}
          y1={plotTop}
          x2={barLeft}
          y2={plotTop + plotH}
          stroke={EDITORIAL_PALETTE.spineSlate}
          strokeWidth={0.85}
        />
        <line
          x1={barLeft}
          y1={plotTop + plotH}
          x2={barLeft + barAreaW}
          y2={plotTop + plotH}
          stroke={EDITORIAL_PALETTE.spineSlate}
          strokeWidth={0.85}
        />

        {/* Commodity Rows */}
        {sorted.map((c, idx) => {
          const y = plotTop + idx * rowH + 6;
          const mktW = (c.marketPriceKg / axisMax) * barAreaW;
          const envW = (c.envShadowCostKg / axisMax) * barAreaW;
          const hlthPosW = (Math.max(0, c.healthShadowCostKg) / axisMax) * barAreaW;
          const wageW = (c.wageGapCostKg / axisMax) * barAreaW;
          const protectiveCredit =
            c.healthShadowCostKg < 0 ? Math.abs(c.healthShadowCostKg) : 0;

          return (
            <g key={c.commodityId}>
              <text
                x={padX}
                y={y + 13}
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={9.6}
                fontWeight={700}
              >
                {c.shortLabel}
              </text>
              <text
                x={padX}
                y={y + 24}
                fill={
                  protectiveCredit > 0.01
                    ? EDITORIAL_PALETTE.emeraldTeal
                    : EDITORIAL_PALETTE.footerSlate
                }
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={8}
              >
                {protectiveCredit > 0.01
                  ? `Health credit −$${protectiveCredit.toFixed(2)}/kg`
                  : c.group}
              </text>

              <rect
                x={barLeft}
                y={y + 3}
                width={barAreaW}
                height={18}
                fill={EDITORIAL_PALETTE.alabaster}
                rx={1}
              />
              <rect
                x={barLeft}
                y={y + 3}
                width={mktW}
                height={18}
                fill={EDITORIAL_PALETTE.obsidian}
              />
              <rect
                x={barLeft + mktW}
                y={y + 3}
                width={envW}
                height={18}
                fill={EDITORIAL_PALETTE.burnishedGold}
              />
              {hlthPosW > 0 && (
                <rect
                  x={barLeft + mktW + envW}
                  y={y + 3}
                  width={hlthPosW}
                  height={18}
                  fill={EDITORIAL_PALETTE.imperialClaret}
                />
              )}
              <rect
                x={barLeft + mktW + envW + hlthPosW}
                y={y + 3}
                width={wageW}
                height={18}
                fill={EDITORIAL_PALETTE.prussianBlue}
              />

              <text
                x={W - padX}
                y={y + 13}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={9.6}
                fontWeight={700}
              >
                ${c.truePriceKg.toFixed(2)} ({c.trueCostRatio.toFixed(1)}×)
              </text>
              <text
                x={W - padX}
                y={y + 24}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.footerSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8}
              >
                mkt ${c.marketPriceKg.toFixed(2)}/kg
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
