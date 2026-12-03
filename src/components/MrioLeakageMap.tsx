import React, { useMemo, useRef, useState } from 'react';
import { geoEqualEarth, geoGraticule10, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import {
  EDITORIAL_FONTS,
  EDITORIAL_PALETTE,
  sampleHeatRamp,
} from '../engine/editorialTheme';
import { BilateralOriginFlow, ProducerOriginCode, RegionalResult } from '../engine/types';
import { WORLD_REGISTRY } from '../engine/worldRegistry';
import {
  EditorialCalloutPill,
  EditorialSvgChrome,
  FigureExportToolbar,
} from './EditorialFigureFrame';

type LeakageMetric = 'cropland' | 'ghg' | 'water' | 'deforestation';

interface GeoFeature {
  type: 'Feature';
  id?: string | number;
  properties: { name?: string };
  geometry: GeoJSON.Geometry;
}

const M49_TO_ISO3 = new Map<string, string>(
  WORLD_REGISTRY.map((meta) => [meta.m49.padStart(3, '0'), meta.code])
);

function buildParallelLine(latDeg: number): GeoJSON.LineString {
  const coords: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += 4) coords.push([lon, latDeg]);
  return { type: 'LineString', coordinates: coords };
}

const EQUATOR_LINE = buildParallelLine(0);
const TROPIC_N_LINE = buildParallelLine(23.436);
const TROPIC_S_LINE = buildParallelLine(-23.436);

// Fallback lon/lat for composite/non-polygon trade origins and small territories
const ORIGIN_FALLBACK_LONLAT: Record<string, [number, number]> = {
  UKR_BLK: [32.0, 48.6], // Ukraine & Black Sea Grain Belt
  ROW: [76.0, -18.0], // Rest-of-World Maritime Trade Hub (Indian Ocean whitespace)
  GHA: [-1.2, 7.9],
  KEN: [37.9, 0.2],
  IND: [78.9, 22.0],
  VNM: [106.3, 15.9],
  EGY: [30.8, 26.8],
  BRA: [-51.9, -14.2],
  DEU: [10.4, 51.2],
  USA: [-98.5, 39.8],
  CHN: [104.2, 35.8],
  JPN: [138.2, 36.2],
  NGA: [8.7, 9.1],
};

// Map composite origin codes onto real country polygons for choropleth highlighting
function originMatchesIso3(originCode: ProducerOriginCode, iso3: string | null): boolean {
  if (!iso3) return false;
  if (originCode === iso3) return true;
  if (originCode === 'UKR_BLK' && (iso3 === 'UKR' || iso3 === 'ROU' || iso3 === 'BGR')) return true;
  if (originCode === 'DEU' && (iso3 === 'DEU' || iso3 === 'FRA' || iso3 === 'POL' || iso3 === 'ESP' || iso3 === 'NLD')) {
    return true;
  }
  return false;
}

export const MrioLeakageMap: React.FC<{
  result: RegionalResult;
}> = ({ result }) => {
  const [metric, setMetric] = useState<LeakageMetric>('cropland');
  const [hoveredOrigin, setHoveredOrigin] = useState<ProducerOriginCode | null>(null);
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const W = 960;
  const H = 548;
  const padX = 28;
  const mapTop = 86;
  const mapBottom = 424;
  const mapW = W - padX * 2;

  const {
    projection,
    spherePath,
    graticulePath,
    equatorPath,
    tropicNPath,
    tropicSPath,
    countries,
    centroidByIso3,
  } = useMemo(() => {
    const topo = countriesAtlas as unknown as Topology<{
      countries: GeometryCollection<{ name?: string }>;
    }>;
    const fc = feature(topo, topo.objects.countries) as unknown as {
      type: 'FeatureCollection';
      features: GeoFeature[];
    };
    const filtered = fc.features.filter((f) => String(f.id ?? '').padStart(3, '0') !== '010');

    const proj = geoEqualEarth().fitExtent(
      [
        [padX + 10, mapTop + 8],
        [W - padX - 10, mapBottom - 8],
      ],
      { type: 'Sphere' }
    );
    const pathGen = geoPath(proj);

    const centroids = new Map<string, [number, number]>();
    const parsedCountries = filtered.map((f, idx) => {
      const m49 = String(f.id ?? '').padStart(3, '0');
      const iso3 = M49_TO_ISO3.get(m49) ?? null;
      const d = pathGen(f as unknown as GeoPermissibleObjects) ?? '';
      if (iso3) {
        const c = pathGen.centroid(f as unknown as GeoPermissibleObjects);
        if (Number.isFinite(c[0]) && Number.isFinite(c[1])) {
          centroids.set(iso3, [c[0], c[1]]);
        }
      }
      return {
        key: `${m49}_${idx}`,
        iso3,
        name: f.properties?.name ?? iso3 ?? 'Territory',
        d,
      };
    });

    return {
      projection: proj,
      spherePath: pathGen({ type: 'Sphere' } as GeoPermissibleObjects) ?? '',
      graticulePath: pathGen(geoGraticule10() as unknown as GeoPermissibleObjects) ?? '',
      equatorPath: pathGen(EQUATOR_LINE as unknown as GeoPermissibleObjects) ?? '',
      tropicNPath: pathGen(TROPIC_N_LINE as unknown as GeoPermissibleObjects) ?? '',
      tropicSPath: pathGen(TROPIC_S_LINE as unknown as GeoPermissibleObjects) ?? '',
      countries: parsedCountries,
      centroidByIso3: centroids,
    };
  }, []);

  const getPointForCode = (code: string): [number, number] => {
    const existing = centroidByIso3.get(code);
    if (existing) return existing;
    const fb = ORIGIN_FALLBACK_LONLAT[code];
    if (fb) {
      const p = projection(fb);
      if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) return [p[0], p[1]];
    }
    // Deterministic fallback inside map bounds for micro-islands
    const idx = Math.max(0, WORLD_REGISTRY.findIndex((w) => w.code === code));
    const lon = ((idx * 37) % 300) - 150;
    const lat = ((idx * 19) % 90) - 45;
    const p = projection([lon, lat]);
    return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : [W / 2, (mapTop + mapBottom) / 2];
  };

  const flows = result.bilateralFlows;
  const foreignFlows = flows.filter((f) => !f.isDomestic);
  const domesticFlow = flows.find((f) => f.isDomestic) ?? null;

  const getMetricValue = (f: BilateralOriginFlow): number => {
    if (metric === 'cropland') return f.embodiedCroplandKha;
    if (metric === 'ghg') return f.embodiedGhgKt;
    if (metric === 'water') return f.embodiedBlueWaterMm3;
    return f.deforestationRiskIndex;
  };

  const metricMeta: Record<LeakageMetric, { label: string; unit: string }> = {
    cropland: { label: 'Embodied Cropland', unit: 'kha' },
    ghg: { label: 'Embodied GHG', unit: 'kt CO₂e' },
    water: { label: 'Scarcity Water', unit: 'Mm³' },
    deforestation: { label: 'Deforestation Risk', unit: '/ 100' },
  };

  const maxForeignVal = Math.max(1e-6, ...foreignFlows.map(getMetricValue));
  const totalForeignLandPct = foreignFlows.reduce((s, f) => s + f.shareOfFlwCroplandPct, 0);
  const totalForeignGhgKt = foreignFlows.reduce((s, f) => s + f.embodiedGhgKt, 0);
  const topForeign = [...foreignFlows].sort((a, b) => getMetricValue(b) - getMetricValue(a))[0] ?? null;

  const targetPt = getPointForCode(result.region.code);

  const arcColor = (f: BilateralOriginFlow) =>
    f.deforestationRiskIndex >= 65
      ? EDITORIAL_PALETTE.imperialClaret
      : f.deforestationRiskIndex >= 40
      ? EDITORIAL_PALETTE.terracotta
      : EDITORIAL_PALETTE.burnishedGold;

  const buildArcPath = (src: [number, number], dst: [number, number], bendSign = 1) => {
    const dx = dst[0] - src[0];
    const dy = dst[1] - src[1];
    const dist = Math.hypot(dx, dy);
    const lift = Math.min(96, Math.max(26, dist * 0.24));
    const mx = (src[0] + dst[0]) / 2;
    const my = (src[1] + dst[1]) / 2;
    // Curve gently poleward / perpendicular to chord
    const nx = dist > 1 ? (-dy / dist) * lift * bendSign : 0;
    const ny = dist > 1 ? (dx / dist) * lift * bendSign : -lift;
    const cx = mx + nx * 0.35;
    const cy = Math.max(mapTop + 14, Math.min(mapBottom - 14, my - Math.abs(lift * 0.55) + ny * 0.25));
    return `M ${src[0].toFixed(1)} ${src[1].toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${dst[0].toFixed(1)} ${dst[1].toFixed(1)}`;
  };

  const activeFlow =
    flows.find((f) => f.originCode === hoveredOrigin) ?? topForeign ?? domesticFlow;

  // Dock geometry
  const dockTop = 434;
  const dockH = 82;
  const mod1W = 286;
  const mod2W = 286;
  const mod3W = mapW - mod1W - mod2W - 20;
  const mod1X = padX;
  const mod2X = mod1X + mod1W + 10;
  const mod3X = mod2X + mod2W + 10;

  const rampGradientId = `mrio-leak-grad-${result.region.code}`;
  const arrowId = `mrio-arrow-${result.region.code}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded-xs">
          {(Object.keys(metricMeta) as LeakageMetric[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer ${
                metric === m
                  ? 'bg-[#0f172a] text-white'
                  : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              {metricMeta[m].label}
            </button>
          ))}
        </div>

        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_${result.region.code.toLowerCase()}_mrio_leakage_map`}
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
          <clipPath id={`mrio-sphere-clip-${result.region.code}`}>
            <path d={spherePath} />
          </clipPath>
          <linearGradient id={rampGradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            {EDITORIAL_PALETTE.heatRamp.map((stop, idx) => (
              <stop
                key={stop}
                offset={`${(idx / (EDITORIAL_PALETTE.heatRamp.length - 1)) * 100}%`}
                stopColor={stop}
              />
            ))}
          </linearGradient>
          <marker
            id={arrowId}
            viewBox="0 0 10 10"
            refX="7.5"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill={EDITORIAL_PALETTE.imperialClaret} />
          </marker>
        </defs>

        <EditorialSvgChrome
          width={W}
          height={H}
          padX={padX}
          kicker="VERITROPH 3.0  ·  TELECOUPLED BILATERAL MRIO (L_r,s)"
          title={`Global Embodied Food-Waste Leakage Map: ${result.region.name} (${result.region.code})`}
          subtitle={`Cross-border upstream ${metricMeta[metric].label.toLowerCase()} displaced onto producer basins via trade-linked FLW (${totalForeignLandPct.toFixed(1)}% foreign cropland)`}
          source="Source: VERITROPH 3.0 Bilateral MRIO (L_r,s) · Natural Earth 110m (Equal Earth EPSG:8857)"
          methodology="Hover any trade arc or producer basin · 300 DPI"
        />

        {/* Curved Equal Earth Globe Ocean */}
        <path
          d={spherePath}
          fill={EDITORIAL_PALETTE.oceanPearl}
          stroke={EDITORIAL_PALETTE.spineSlate}
          strokeWidth={0.95}
        />

        <g clipPath={`url(#mrio-sphere-clip-${result.region.code})`}>
          {/* Graticules */}
          <path
            d={graticulePath}
            fill="none"
            stroke={EDITORIAL_PALETTE.graticuleSlate}
            strokeWidth={0.45}
            strokeOpacity={0.75}
          />
          {/* Dotted Antique-Gold Equator & Tropics */}
          <path
            d={equatorPath}
            fill="none"
            stroke={EDITORIAL_PALETTE.hairlineGold}
            strokeWidth={0.8}
            strokeDasharray="2.5 3"
            strokeOpacity={0.78}
          />
          <path
            d={tropicNPath}
            fill="none"
            stroke={EDITORIAL_PALETTE.hairlineGold}
            strokeWidth={0.6}
            strokeDasharray="1.8 3.2"
            strokeOpacity={0.55}
          />
          <path
            d={tropicSPath}
            fill="none"
            stroke={EDITORIAL_PALETTE.hairlineGold}
            strokeWidth={0.6}
            strokeDasharray="1.8 3.2"
            strokeOpacity={0.55}
          />

          {/* Natural Earth Country Polygons */}
          {countries.map((c) => {
            const isFocus = c.iso3 === result.region.code;
            const matchedFlow = foreignFlows.find((f) => originMatchesIso3(f.originCode, c.iso3));
            let fill: string = EDITORIAL_PALETTE.noDataLand;
            if (isFocus) {
              fill = EDITORIAL_PALETTE.prussianBlue;
            } else if (matchedFlow) {
              const norm = Math.min(1, Math.max(0.15, getMetricValue(matchedFlow) / maxForeignVal));
              fill = sampleHeatRamp(norm);
            }
            const isHov = matchedFlow && hoveredOrigin === matchedFlow.originCode;

            return (
              <path
                key={c.key}
                d={c.d}
                fill={fill}
                stroke={isFocus || isHov ? EDITORIAL_PALETTE.obsidian : '#ffffff'}
                strokeWidth={isFocus ? 1.1 : isHov ? 0.9 : 0.42}
                className={matchedFlow ? 'cursor-pointer transition-opacity' : ''}
                onMouseEnter={() => {
                  if (matchedFlow) setHoveredOrigin(matchedFlow.originCode);
                }}
                onMouseLeave={() => setHoveredOrigin(null)}
              />
            );
          })}

          {/* Curved Geodesic Bilateral Leakage Trade Arcs */}
          {foreignFlows.map((f, idx) => {
            const src = getPointForCode(f.originCode);
            const val = getMetricValue(f);
            const norm = val / maxForeignVal;
            const strokeW = 1.4 + norm * 3.8;
            const isHov = hoveredOrigin === f.originCode;
            const color = arcColor(f);
            const pathD = buildArcPath(src, targetPt, idx % 2 === 0 ? 1 : -1);

            return (
              <g
                key={f.originCode}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredOrigin(f.originCode)}
                onMouseLeave={() => setHoveredOrigin(null)}
              >
                {/* White halo under arc for high-contrast monograph legibility */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={strokeW + 2}
                  strokeOpacity={isHov ? 0.92 : 0.65}
                  strokeLinecap="round"
                />
                <path
                  d={pathD}
                  fill="none"
                  stroke={color}
                  strokeWidth={isHov ? strokeW + 0.9 : strokeW}
                  strokeOpacity={hoveredOrigin && !isHov ? 0.35 : 0.92}
                  strokeLinecap="round"
                  markerEnd={`url(#${arrowId})`}
                />
              </g>
            );
          })}

          {/* Upstream Producer Origin Nodes */}
          {foreignFlows.map((f) => {
            const [x, y] = getPointForCode(f.originCode);
            const norm = getMetricValue(f) / maxForeignVal;
            const r = 4.2 + norm * 5.2;
            const isHov = hoveredOrigin === f.originCode;
            const color = arcColor(f);
            return (
              <g
                key={`node-${f.originCode}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredOrigin(f.originCode)}
                onMouseLeave={() => setHoveredOrigin(null)}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={isHov ? r + 1.4 : r}
                  fill={EDITORIAL_PALETTE.canvas}
                  stroke={color}
                  strokeWidth={2}
                />
                <circle cx={x} cy={y} r={Math.max(2, r * 0.42)} fill={color} />
                <text
                  x={x}
                  y={y - r - 4}
                  textAnchor="middle"
                  fill={EDITORIAL_PALETTE.obsidian}
                  fontFamily={EDITORIAL_FONTS.mono}
                  fontSize={7.8}
                  fontWeight={700}
                  paintOrder="stroke"
                  stroke="#ffffff"
                  strokeWidth={2.6}
                >
                  {f.originCode === 'UKR_BLK' ? 'UKR/BLK' : f.originCode} · {f.shareOfFlwCroplandPct.toFixed(0)}%
                </text>
              </g>
            );
          })}

          {/* Consuming Focus Country Beacon */}
          <g>
            <circle
              cx={targetPt[0]}
              cy={targetPt[1]}
              r={10.5}
              fill="none"
              stroke={EDITORIAL_PALETTE.prussianBlue}
              strokeWidth={1.2}
              strokeDasharray="2 2"
            />
            <circle
              cx={targetPt[0]}
              cy={targetPt[1]}
              r={5.5}
              fill={EDITORIAL_PALETTE.canvas}
              stroke={EDITORIAL_PALETTE.prussianBlue}
              strokeWidth={2.4}
            />
            <text
              x={targetPt[0]}
              y={targetPt[1] + 18}
              textAnchor="middle"
              fill={EDITORIAL_PALETTE.prussianBlue}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={8.8}
              fontWeight={700}
              paintOrder="stroke"
              stroke="#ffffff"
              strokeWidth={3}
            >
              {result.region.name} (Sink)
            </text>
          </g>
        </g>

        {/* Ocean Whitespace Callout Pill pointing to Top Foreign Origin */}
        {topForeign && (
          <EditorialCalloutPill
            boxX={padX + 12}
            boxY={mapBottom - 54}
            boxW={206}
            boxH={34}
            targetX={getPointForCode(topForeign.originCode)[0]}
            targetY={getPointForCode(topForeign.originCode)[1]}
            title={`Primary Leak: ${topForeign.originName.slice(0, 22)}`}
            detail={`${topForeign.embodiedCroplandKha.toFixed(1)} kha · ${topForeign.embodiedGhgKt.toFixed(0)} kt CO₂e · Defor ${topForeign.deforestationRiskIndex}/100`}
            accentColor={arcColor(topForeign)}
          />
        )}

        {/* 3-Module Editorial Bottom Dock */}
        {/* Module 1: Slim Horizontal Leakage Colorbar */}
        <g>
          <rect
            x={mod1X}
            y={dockTop}
            width={mod1W}
            height={dockH}
            rx={2}
            fill={EDITORIAL_PALETTE.canvas}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.8}
          />
          <text
            x={mod1X + 12}
            y={dockTop + 17}
            fill={EDITORIAL_PALETTE.kickerGold}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={7.8}
            fontWeight={700}
            letterSpacing="0.08em"
          >
            PRODUCER BASIN INTENSITY
          </text>
          <rect
            x={mod1X + 12}
            y={dockTop + 28}
            width={mod1W - 24}
            height={10}
            rx={1.5}
            fill={`url(#${rampGradientId})`}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.6}
          />
          <text
            x={mod1X + 12}
            y={dockTop + 51}
            fill={EDITORIAL_PALETTE.subtitleSlate}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={7.8}
          >
            0 {metricMeta[metric].unit}
          </text>
          <text
            x={mod1X + mod1W - 12}
            y={dockTop + 51}
            textAnchor="end"
            fill={EDITORIAL_PALETTE.obsidian}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={7.8}
            fontWeight={600}
          >
            {maxForeignVal.toFixed(1)} {metricMeta[metric].unit}
          </text>
          <text
            x={mod1X + 12}
            y={dockTop + 69}
            fill={EDITORIAL_PALETTE.footerSlate}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={7.5}
          >
            Prussian Blue = Consuming Sink · Alabaster = Minor/No Flow
          </text>
        </g>

        {/* Module 2: Trade Arc Risk & Width Legend */}
        <g>
          <rect
            x={mod2X}
            y={dockTop}
            width={mod2W}
            height={dockH}
            rx={2}
            fill={EDITORIAL_PALETTE.canvas}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.8}
          />
          <text
            x={mod2X + 12}
            y={dockTop + 17}
            fill={EDITORIAL_PALETTE.kickerGold}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={7.8}
            fontWeight={700}
            letterSpacing="0.08em"
          >
            FLOW WIDTH &amp; DEFORESTATION RISK
          </text>
          {[
            { y: dockTop + 34, w: 4.5, col: EDITORIAL_PALETTE.imperialClaret, lbl: 'High Deforestation Risk (≥65/100)' },
            { y: dockTop + 50, w: 3.0, col: EDITORIAL_PALETTE.terracotta, lbl: 'Elevated Ecosystem Stress (40–64)' },
            { y: dockTop + 66, w: 1.8, col: EDITORIAL_PALETTE.burnishedGold, lbl: 'Moderate / Temperate Basin (<40)' },
          ].map((item) => (
            <g key={item.lbl}>
              <line
                x1={mod2X + 12}
                y1={item.y}
                x2={mod2X + 38}
                y2={item.y}
                stroke={item.col}
                strokeWidth={item.w}
                strokeLinecap="round"
              />
              <text
                x={mod2X + 46}
                y={item.y + 3}
                fill={EDITORIAL_PALETTE.obsidian}
                fontFamily={EDITORIAL_FONTS.sans}
                fontSize={8}
              >
                {item.lbl}
              </text>
            </g>
          ))}
        </g>

        {/* Module 3: Warm Alabaster 3-Metric Leakage KPI Card */}
        <g>
          <rect
            x={mod3X}
            y={dockTop}
            width={mod3W}
            height={dockH}
            rx={2}
            fill={EDITORIAL_PALETTE.alabaster}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.9}
          />
          <text
            x={mod3X + 12}
            y={dockTop + 17}
            fill={EDITORIAL_PALETTE.kickerGold}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={7.8}
            fontWeight={700}
            letterSpacing="0.08em"
          >
            CROSS-BORDER LEAKAGE SUMMARY
          </text>
          <text
            x={mod3X + 12}
            y={dockTop + 42}
            fill={EDITORIAL_PALETTE.imperialClaret}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={16}
            fontWeight={700}
          >
            {totalForeignLandPct.toFixed(1)}%
          </text>
          <text
            x={mod3X + 12}
            y={dockTop + 57}
            fill={EDITORIAL_PALETTE.subtitleSlate}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={7.6}
          >
            Foreign Cropland
          </text>

          <line
            x1={mod3X + 106}
            y1={dockTop + 26}
            x2={mod3X + 106}
            y2={dockTop + 72}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.8}
          />

          <text
            x={mod3X + 116}
            y={dockTop + 42}
            fill={EDITORIAL_PALETTE.obsidian}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={14.5}
            fontWeight={700}
          >
            {totalForeignGhgKt.toFixed(0)} kt
          </text>
          <text
            x={mod3X + 116}
            y={dockTop + 57}
            fill={EDITORIAL_PALETTE.subtitleSlate}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={7.6}
          >
            Displaced CO₂e
          </text>

          <line
            x1={mod3X + 212}
            y1={dockTop + 26}
            x2={mod3X + 212}
            y2={dockTop + 72}
            stroke={EDITORIAL_PALETTE.alabasterBorder}
            strokeWidth={0.8}
          />

          <text
            x={mod3X + 222}
            y={dockTop + 42}
            fill={EDITORIAL_PALETTE.prussianBlue}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={14}
            fontWeight={700}
          >
            {topForeign ? topForeign.originCode.replace('_BLK', '') : 'DOM'}
          </text>
          <text
            x={mod3X + 222}
            y={dockTop + 57}
            fill={EDITORIAL_PALETTE.subtitleSlate}
            fontFamily={EDITORIAL_FONTS.sans}
            fontSize={7.6}
          >
            Top Leak Basin
          </text>
        </g>
      </svg>

      {activeFlow && (
        <div className="px-4 py-2.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded-xs flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#0f172a]">
            <strong className="font-semibold">{activeFlow.originName}</strong> →{' '}
            {result.region.name} ({activeFlow.primaryCommodities})
          </span>
          <span className="font-mono tabular-nums text-[#475569]">
            Cropland {activeFlow.embodiedCroplandKha.toFixed(1)} kha ({activeFlow.shareOfFlwCroplandPct.toFixed(1)}%) ·
            GHG {activeFlow.embodiedGhgKt.toFixed(1)} kt · Water {activeFlow.embodiedBlueWaterMm3.toFixed(1)} Mm³ ·
            Deforest. {activeFlow.deforestationRiskIndex}/100
          </span>
        </div>
      )}
    </div>
  );
};
