import React, { useMemo, useRef, useState } from 'react';
import { geoEqualEarth, geoGraticule10, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import {
  EDITORIAL_FONTS,
  EDITORIAL_PALETTE,
  sampleHeatRamp,
  sampleSjFsiColor,
} from '../engine/editorialTheme';
import { ModelParameters, RegionCode, RegionalResult } from '../engine/types';
import { WORLD_REGISTRY } from '../engine/worldRegistry';
import {
  EditorialCalloutPill,
  EditorialSvgChrome,
  FigureExportToolbar,
} from './EditorialFigureFrame';

type MapMetric = 'sjFsi' | 'trueCost' | 'nlf' | 'unaffordability';

interface GeoFeature {
  type: 'Feature';
  id?: string | number;
  properties: { name?: string };
  geometry: GeoJSON.Geometry;
}

const M49_TO_ISO3 = new Map<string, string>(
  WORLD_REGISTRY.map((meta) => [meta.m49.padStart(3, '0'), meta.code])
);

/**
 * Generates horizontal parallel line GeoJSON (for Equator 0° and Tropics ±23.436°).
 */
function buildParallelLine(latDeg: number): GeoJSON.LineString {
  const coords: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += 4) {
    coords.push([lon, latDeg]);
  }
  return { type: 'LineString', coordinates: coords };
}

const EQUATOR_LINE = buildParallelLine(0);
const TROPIC_N_LINE = buildParallelLine(23.436);
const TROPIC_S_LINE = buildParallelLine(-23.436);

export const GlobalEqualEarthMap: React.FC<{
  allRegions: RegionalResult[];
  selectedRegion: RegionCode;
  params: ModelParameters;
  onSelectRegion: (code: RegionCode) => void;
}> = ({ allRegions, selectedRegion, params, onSelectRegion }) => {
  const [metric, setMetric] = useState<MapMetric>('sjFsi');
  const [hoveredCode, setHoveredCode] = useState<RegionCode | null>(null);
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const W = 960;
  const H = 560;
  const padX = 28;
  const mapTop = 86;
  const mapBottom = 434;
  const mapW = W - padX * 2;
  const mapH = mapBottom - mapTop;

  const regionByCode = useMemo(
    () => new Map(allRegions.map((r) => [r.region.code, r])),
    [allRegions]
  );

  // Build Equal Earth (EPSG:8857) projection & Natural Earth 110m paths excluding Antarctica (010)
  const {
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

    const projection = geoEqualEarth().fitExtent(
      [
        [padX + 10, mapTop + 8],
        [W - padX - 10, mapBottom - 8],
      ],
      { type: 'Sphere' }
    );
    const pathGen = geoPath(projection);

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
        m49,
        iso3,
        name: f.properties?.name ?? iso3 ?? 'Territory',
        d,
      };
    });

    return {
      spherePath: pathGen({ type: 'Sphere' }) ?? '',
      graticulePath: pathGen(geoGraticule10()) ?? '',
      equatorPath: pathGen(EQUATOR_LINE) ?? '',
      tropicNPath: pathGen(TROPIC_N_LINE) ?? '',
      tropicSPath: pathGen(TROPIC_S_LINE) ?? '',
      countries: parsedCountries,
      centroidByIso3: centroids,
    };
  }, [mapBottom, mapTop]);

  // Global aggregate KPIs for Dock Module 3
  const globalStats = useMemo(() => {
    let popSum = 0;
    let weightedSjFsi = 0;
    let totalTrueCostBusd = 0;
    let maxTrueCostRegion = allRegions[0];

    for (const r of allRegions) {
      const pop = r.region.populationMillions;
      popSum += pop;
      weightedSjFsi += r.sjFsi * pop;
      totalTrueCostBusd += r.totalTrueCostFlwBillionUsd;
      if (r.totalTrueCostFlwBillionUsd > maxTrueCostRegion.totalTrueCostFlwBillionUsd) {
        maxTrueCostRegion = r;
      }
    }

    const sortedBySjFsi = [...allRegions].sort((a, b) => b.sjFsi - a.sjFsi);
    const activeRank = sortedBySjFsi.findIndex((r) => r.region.code === selectedRegion) + 1;

    return {
      popWeightedSjFsi: popSum > 0 ? weightedSjFsi / popSum : 0,
      totalTrueCostTrillionUsd: totalTrueCostBusd / 1000,
      maxTrueCostRegion,
      activeRank,
    };
  }, [allRegions, selectedRegion]);

  // Top 18 proportional bubbles (True Cost of FLW $B/yr)
  const bubbleRegions = useMemo(() => {
    return [...allRegions]
      .filter((r) => centroidByIso3.has(r.region.code))
      .sort((a, b) => b.totalTrueCostFlwBillionUsd - a.totalTrueCostFlwBillionUsd)
      .slice(0, 18);
  }, [allRegions, centroidByIso3]);

  const maxBubbleCost = Math.max(
    50,
    ...bubbleRegions.map((r) => r.totalTrueCostFlwBillionUsd)
  );
  const bubbleRadius = (costBusd: number) =>
    Math.max(3.2, Math.min(16, Math.sqrt(costBusd / maxBubbleCost) * 16));

  const metricConfig: Record<
    MapMetric,
    {
      label: string;
      title: string;
      subtitle: string;
      unit: string;
      stops: string[];
      ticks: string[];
      fillFor: (r: RegionalResult) => string;
    }
  > = {
    sjFsi: {
      label: 'SJ-FSI Score',
      title: 'Global Safe & Just Food Sustainability Atlas',
      subtitle: `Equal Earth (EPSG:8857) · N = ${allRegions.length} countries & territories · ${params.selectedYear} (${params.pathway}) · Proportional circles denote annual True Cost of FLW ($B/yr)`,
      unit: 'SJ-FSI Composite (0–1)',
      stops: ['#7a1632', '#b5383c', '#d99252', '#e5cca3', '#6ca69e', '#0f766e', '#1d4e89'],
      ticks: ['0.15', '0.30', '0.45', '0.60', '0.75+'],
      fillFor: (r) => sampleSjFsiColor(r.sjFsi),
    },
    trueCost: {
      label: 'True Cost Risk',
      title: 'Global True Cost Intensity of Food Loss & Waste',
      subtitle: `Equal Earth (EPSG:8857) · Hidden environmental, health DALY & living-wage cost per capita · ${params.selectedYear} (${params.pathway})`,
      unit: 'True Cost FLW ($ / cap·yr)',
      stops: [...EDITORIAL_PALETTE.heatRamp],
      ticks: ['$20', '$120', '$260', '$450', '$700+'],
      fillFor: (r) => {
        const perCap =
          (r.totalTrueCostFlwBillionUsd * 1000) / Math.max(0.01, r.region.populationMillions);
        return sampleHeatRamp(Math.min(1, perCap / 700));
      },
    },
    nlf: {
      label: 'Nutrient-Loss (NLF)',
      title: 'Global Deficiency-Weighted Nutrient-Loss Footprint',
      subtitle: `Equal Earth (EPSG:8857) · Adult-equivalent RDA micronutrient days destroyed per capita per year · ${params.selectedYear} (${params.pathway})`,
      unit: 'NLF (Adult RDA days / cap·yr)',
      stops: [...EDITORIAL_PALETTE.heatRamp],
      ticks: ['20 d', '55 d', '90 d', '130 d', '175+ d'],
      fillFor: (r) => sampleHeatRamp(Math.min(1, (r.nlfAdultEquivDaysPerCapita - 15) / 160)),
    },
    unaffordability: {
      label: 'Diet Unaffordability',
      title: 'Share of Population Unable to Afford a Planetary Health Diet',
      subtitle: `Equal Earth (EPSG:8857) · Households exceeding affordability ceiling θ = ${Math.round(params.thetaAffordabilityCap * 100)}% of disposable income · ${params.selectedYear}`,
      unit: 'Unaffordable Share (% pop.)',
      stops: [...EDITORIAL_PALETTE.heatRamp],
      ticks: ['0%', '20%', '40%', '65%', '90%+'],
      fillFor: (r) => sampleHeatRamp(Math.min(1, 1 - r.pillarAffordability)),
    },
  };

  const activeCfg = metricConfig[metric];
  const activeRegionResult = regionByCode.get(selectedRegion) ?? allRegions[0];
  const hoveredResult = hoveredCode ? regionByCode.get(hoveredCode) ?? null : null;
  const activeCentroid = centroidByIso3.get(selectedRegion) ?? null;
  const peakCentroid = centroidByIso3.get(globalStats.maxTrueCostRegion.region.code) ?? null;

  // Dock geometry (3 modules across bottom of figure)
  const dockY = 446;
  const dockH = 82;
  const mod1X = padX;
  const mod1W = 282;
  const mod2X = mod1X + mod1W + 16;
  const mod2W = 248;
  const mod3X = mod2X + mod2W + 16;
  const mod3W = W - padX - mod3X;

  return (
    <div className="flex flex-col">
      {/* Interactive Metric Switcher & 300-DPI Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded-sm">
          {(Object.keys(metricConfig) as MapMetric[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setMetric(k)}
              className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
                metric === k
                  ? 'bg-[#0f172a] text-white'
                  : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              {metricConfig[k].label}
            </button>
          ))}
        </div>

        <FigureExportToolbar
          svgRef={svgRef}
          filename={`veritroph_world_equal_earth_${metric}`}
          grayscale={grayscale}
          onToggleGrayscale={() => setGrayscale((g) => !g)}
        />
      </div>

      {/* Pure-SVG Equal Earth World Map */}
      <div className="w-full overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className={`w-full h-auto select-none border border-[#e2e8f0] ${
            grayscale ? 'grayscale' : ''
          }`}
        >
          <defs>
            <linearGradient id={`map-cbar-${metric}`} x1="0%" y1="0%" x2="100%" y2="0%">
              {activeCfg.stops.map((hex, i) => (
                <stop
                  key={hex + i}
                  offset={`${(i / (activeCfg.stops.length - 1)) * 100}%`}
                  stopColor={hex}
                />
              ))}
            </linearGradient>
            <clipPath id="equal-earth-sphere-clip">
              <path d={spherePath} />
            </clipPath>
          </defs>

          <EditorialSvgChrome
            width={W}
            height={H}
            padX={padX}
            kicker="VERITROPH 3.0  ·  GLOBAL SPATIAL OBSERVATORY  ·  EQUAL EARTH (EPSG:8857)"
            title={activeCfg.title}
            subtitle={activeCfg.subtitle}
            source="Source: Natural Earth 110m vector boundaries · VERITROPH 3.0 Unified MRIO · FAOSTAT · World Bank WDI (Antarctica excluded)"
            methodology={`Projection: Equal Earth (EPSG:8857) · τ_GHG=$${params.carbonShadowPriceUsd}/t · 300 DPI`}
          />

          {/* Curved Equal Earth Globe Ocean */}
          <path
            d={spherePath}
            fill={EDITORIAL_PALETTE.oceanPearl}
            stroke={EDITORIAL_PALETTE.graticuleSlate}
            strokeWidth={0.9}
          />

          <g clipPath="url(#equal-earth-sphere-clip)">
            {/* Subtle Graticules (#cbd5e1) */}
            <path
              d={graticulePath}
              fill="none"
              stroke={EDITORIAL_PALETTE.graticuleSlate}
              strokeWidth={0.45}
              strokeOpacity={0.75}
            />

            {/* Dotted Antique-Gold Equator & Tropics (#b08d57) */}
            <path
              d={tropicNPath}
              fill="none"
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth={0.7}
              strokeDasharray="2.5 2.5"
              strokeOpacity={0.72}
            />
            <path
              d={equatorPath}
              fill="none"
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth={0.85}
              strokeDasharray="3.5 2.5"
              strokeOpacity={0.85}
            />
            <path
              d={tropicSPath}
              fill="none"
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth={0.7}
              strokeDasharray="2.5 2.5"
              strokeOpacity={0.72}
            />

            {/* Real Natural Earth Vector Country Polygons */}
            {countries.map((c) => {
              const reg = c.iso3 ? regionByCode.get(c.iso3) : undefined;
              const isSelected = c.iso3 === selectedRegion;
              const isHovered = c.iso3 === hoveredCode;
              const fill = reg ? activeCfg.fillFor(reg) : EDITORIAL_PALETTE.noDataLand;

              return (
                <path
                  key={c.key}
                  d={c.d}
                  fill={fill}
                  stroke={
                    isSelected
                      ? EDITORIAL_PALETTE.obsidian
                      : isHovered
                      ? EDITORIAL_PALETTE.hairlineGold
                      : EDITORIAL_PALETTE.canvas
                  }
                  strokeWidth={isSelected ? 1.45 : isHovered ? 1.15 : 0.52}
                  className={c.iso3 ? 'cursor-pointer transition-opacity' : undefined}
                  onMouseEnter={() => c.iso3 && setHoveredCode(c.iso3)}
                  onMouseLeave={() => setHoveredCode(null)}
                  onClick={() => c.iso3 && onSelectRegion(c.iso3)}
                />
              );
            })}

            {/* Proportional True Cost of FLW Bubbles (top 18 global food-waste hotspots) */}
            {bubbleRegions.map((r) => {
              const pt = centroidByIso3.get(r.region.code);
              if (!pt) return null;
              const rad = bubbleRadius(r.totalTrueCostFlwBillionUsd);
              const isSel = r.region.code === selectedRegion;
              return (
                <circle
                  key={`bub-${r.region.code}`}
                  cx={pt[0]}
                  cy={pt[1]}
                  r={rad}
                  fill={isSel ? EDITORIAL_PALETTE.burnishedGold : EDITORIAL_PALETTE.obsidian}
                  fillOpacity={isSel ? 0.34 : 0.16}
                  stroke={isSel ? EDITORIAL_PALETTE.burnishedGold : EDITORIAL_PALETTE.obsidian}
                  strokeWidth={isSel ? 1.4 : 0.85}
                  className="pointer-events-none"
                />
              );
            })}
          </g>

          {/* Outer Crisp Equal Earth Sphere Rim */}
          <path
            d={spherePath}
            fill="none"
            stroke={EDITORIAL_PALETTE.spineSlate}
            strokeWidth={0.85}
          />

          {/* Discreet Gold Latitude Labels in Pacific Ocean Whitespace */}
          <text
            x={padX + 108}
            y={mapTop + mapH * 0.5 - 3}
            fill={EDITORIAL_PALETTE.kickerGold}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={7.2}
            fontWeight={600}
          >
            0° Equator
          </text>
          <text
            x={padX + 124}
            y={mapTop + mapH * 0.34 - 3}
            fill={EDITORIAL_PALETTE.kickerGold}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={6.8}
            opacity={0.85}
          >
            23.4°N
          </text>
          <text
            x={padX + 124}
            y={mapTop + mapH * 0.66 - 3}
            fill={EDITORIAL_PALETTE.kickerGold}
            fontFamily={EDITORIAL_FONTS.mono}
            fontSize={6.8}
            opacity={0.85}
          >
            23.4°S
          </text>

          {/* Callout Pill 1: Active Focus Country placed in open ocean whitespace */}
          {activeCentroid && (
            <EditorialCalloutPill
              boxX={activeCentroid[0] > W * 0.5 ? padX + 16 : W - padX - 186}
              boxY={mapBottom - 56}
              boxW={170}
              boxH={32}
              targetX={activeCentroid[0]}
              targetY={activeCentroid[1]}
              title={`Focus: ${activeRegionResult.region.name} (${activeRegionResult.region.code})`}
              detail={`SJ-FSI ${activeRegionResult.sjFsi.toFixed(3)} · $${activeRegionResult.totalTrueCostFlwBillionUsd.toFixed(1)}B FLW`}
              accentColor={EDITORIAL_PALETTE.prussianBlue}
            />
          )}

          {/* Callout Pill 2: Global Peak True Cost Emitter in opposite ocean corner */}
          {peakCentroid &&
            globalStats.maxTrueCostRegion.region.code !== selectedRegion && (
              <EditorialCalloutPill
                boxX={activeCentroid && activeCentroid[0] > W * 0.5 ? W - padX - 186 : padX + 16}
                boxY={mapBottom - 56}
                boxW={170}
                boxH={32}
                targetX={peakCentroid[0]}
                targetY={peakCentroid[1]}
                title={`Peak FLW Cost: ${globalStats.maxTrueCostRegion.region.name}`}
                detail={`$${globalStats.maxTrueCostRegion.totalTrueCostFlwBillionUsd.toFixed(0)}B/yr · NLF ${globalStats.maxTrueCostRegion.nlfAdultEquivDaysPerCapita.toFixed(0)}d`}
                accentColor={EDITORIAL_PALETTE.imperialClaret}
              />
            )}

          {/* ================================================================
              3-MODULE LUXURY EDITORIAL BOTTOM DOCK
             ================================================================ */}

          {/* Dock Module 1: Slim Horizontal Colorbar */}
          <g>
            <rect
              x={mod1X}
              y={dockY}
              width={mod1W}
              height={dockH}
              rx={3}
              fill={EDITORIAL_PALETTE.canvas}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth={0.85}
            />
            <text
              x={mod1X + 12}
              y={dockY + 18}
              fill={EDITORIAL_PALETTE.kickerGold}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={7.8}
              fontWeight={700}
              letterSpacing={1.1}
            >
              CHOROPLETH SCALE · {activeCfg.unit.toUpperCase()}
            </text>
            <rect
              x={mod1X + 12}
              y={dockY + 30}
              width={mod1W - 24}
              height={11}
              rx={1.5}
              fill={`url(#map-cbar-${metric})`}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth={0.6}
            />
            {activeCfg.ticks.map((tick, i) => {
              const tx = mod1X + 12 + (i / (activeCfg.ticks.length - 1)) * (mod1W - 24);
              const anchor =
                i === 0 ? 'start' : i === activeCfg.ticks.length - 1 ? 'end' : 'middle';
              return (
                <g key={tick}>
                  <line
                    x1={tx}
                    y1={dockY + 41}
                    x2={tx}
                    y2={dockY + 45}
                    stroke={EDITORIAL_PALETTE.spineSlate}
                    strokeWidth={0.75}
                  />
                  <text
                    x={tx}
                    y={dockY + 56}
                    textAnchor={anchor}
                    fill={EDITORIAL_PALETTE.subtitleSlate}
                    fontFamily={EDITORIAL_FONTS.mono}
                    fontSize={8}
                  >
                    {tick}
                  </text>
                </g>
              );
            })}
            <text
              x={mod1X + 12}
              y={dockY + 72}
              fill={EDITORIAL_PALETTE.footerSlate}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={7.5}
            >
              Click any country polygon to recalibrate model
            </text>
          </g>

          {/* Dock Module 2: Proportional Bubble Legend */}
          <g>
            <rect
              x={mod2X}
              y={dockY}
              width={mod2W}
              height={dockH}
              rx={3}
              fill={EDITORIAL_PALETTE.canvas}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth={0.85}
            />
            <text
              x={mod2X + 12}
              y={dockY + 18}
              fill={EDITORIAL_PALETTE.kickerGold}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={7.8}
              fontWeight={700}
              letterSpacing={1.1}
            >
              TRUE COST OF FLW ($B / YR)
            </text>
            {[
              { val: 25, label: '$25B', cx: mod2X + 40 },
              { val: 120, label: '$120B', cx: mod2X + 104 },
              { val: 350, label: '$350B', cx: mod2X + 184 },
            ].map((item) => {
              const r = bubbleRadius(item.val);
              const baseLine = dockY + 58;
              return (
                <g key={item.label}>
                  <circle
                    cx={item.cx}
                    cy={baseLine - r}
                    r={r}
                    fill={EDITORIAL_PALETTE.obsidian}
                    fillOpacity={0.14}
                    stroke={EDITORIAL_PALETTE.obsidian}
                    strokeWidth={0.9}
                  />
                  <text
                    x={item.cx}
                    y={dockY + 72}
                    textAnchor="middle"
                    fill={EDITORIAL_PALETTE.subtitleSlate}
                    fontFamily={EDITORIAL_FONTS.mono}
                    fontSize={8}
                  >
                    {item.label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Dock Module 3: Warm Alabaster Ivory 3-Metric KPI Card (#f9f8f4) */}
          <g>
            <rect
              x={mod3X}
              y={dockY}
              width={mod3W}
              height={dockH}
              rx={3}
              fill={EDITORIAL_PALETTE.alabaster}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth={0.9}
            />
            <text
              x={mod3X + 12}
              y={dockY + 18}
              fill={EDITORIAL_PALETTE.kickerGold}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={7.8}
              fontWeight={700}
              letterSpacing={1.1}
            >
              GLOBAL PANEL SUMMARY (N = {allRegions.length})
            </text>

            {/* KPI 1 */}
            <text
              x={mod3X + 12}
              y={dockY + 35}
              fill={EDITORIAL_PALETTE.footerSlate}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={7.6}
            >
              Pop-Wtd SJ-FSI
            </text>
            <text
              x={mod3X + 12}
              y={dockY + 55}
              fill={EDITORIAL_PALETTE.prussianBlue}
              fontFamily={EDITORIAL_FONTS.mono}
              fontSize={15}
              fontWeight={700}
            >
              {globalStats.popWeightedSjFsi.toFixed(3)}
            </text>
            <text
              x={mod3X + 12}
              y={dockY + 70}
              fill={EDITORIAL_PALETTE.footerSlate}
              fontFamily={EDITORIAL_FONTS.mono}
              fontSize={7.3}
            >
              target ≥ 0.750
            </text>

            {/* Vertical hairline divider */}
            <line
              x1={mod3X + 114}
              y1={dockY + 26}
              x2={mod3X + 114}
              y2={dockY + dockH - 10}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth={0.75}
            />

            {/* KPI 2 */}
            <text
              x={mod3X + 126}
              y={dockY + 35}
              fill={EDITORIAL_PALETTE.footerSlate}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={7.6}
            >
              Global FLW Cost
            </text>
            <text
              x={mod3X + 126}
              y={dockY + 55}
              fill={EDITORIAL_PALETTE.imperialClaret}
              fontFamily={EDITORIAL_FONTS.mono}
              fontSize={15}
              fontWeight={700}
            >
              ${globalStats.totalTrueCostTrillionUsd.toFixed(2)}T
            </text>
            <text
              x={mod3X + 126}
              y={dockY + 70}
              fill={EDITORIAL_PALETTE.footerSlate}
              fontFamily={EDITORIAL_FONTS.mono}
              fontSize={7.3}
            >
              hidden + retail / yr
            </text>

            {/* Vertical hairline divider */}
            <line
              x1={mod3X + 232}
              y1={dockY + 26}
              x2={mod3X + 232}
              y2={dockY + dockH - 10}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth={0.75}
            />

            {/* KPI 3 */}
            <text
              x={mod3X + 244}
              y={dockY + 35}
              fill={EDITORIAL_PALETTE.footerSlate}
              fontFamily={EDITORIAL_FONTS.sans}
              fontSize={7.6}
            >
              Focus Rank ({activeRegionResult.region.code})
            </text>
            <text
              x={mod3X + 244}
              y={dockY + 55}
              fill={EDITORIAL_PALETTE.emeraldTeal}
              fontFamily={EDITORIAL_FONTS.mono}
              fontSize={15}
              fontWeight={700}
            >
              #{globalStats.activeRank}
            </text>
            <text
              x={mod3X + 244}
              y={dockY + 70}
              fill={EDITORIAL_PALETTE.footerSlate}
              fontFamily={EDITORIAL_FONTS.mono}
              fontSize={7.3}
            >
              SJ-FSI {activeRegionResult.sjFsi.toFixed(3)}
            </text>
          </g>
        </svg>
      </div>

      {/* Live Hover Inspection Strip */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        {hoveredResult ? (
          <span className="font-mono tabular-nums text-[#0f172a]">
            {hoveredResult.region.name} ({hoveredResult.region.code}) · SJ-FSI{' '}
            {hoveredResult.sjFsi.toFixed(3)} [{hoveredResult.uncertainty.sjFsi.lo95.toFixed(2)}–
            {hoveredResult.uncertainty.sjFsi.hi95.toFixed(2)}] · Affordability{' '}
            {(hoveredResult.pillarAffordability * 100).toFixed(1)}% · NLF{' '}
            {hoveredResult.nlfAdultEquivDaysPerCapita.toFixed(1)} d · True Cost FLW $
            {hoveredResult.totalTrueCostFlwBillionUsd.toFixed(2)}B/yr
          </span>
        ) : (
          <span>
            Hover any country to inspect calibrated 95% credible intervals, or click to set as active
            focus system.
          </span>
        )}
        <span className="font-mono text-[11px] text-[#64748b]">
          Equal Earth (EPSG:8857) · Natural Earth 110m
        </span>
      </div>
    </div>
  );
};
