import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import {
  buildCommodityCsv,
  buildRegionalCsv,
  buildStageCsv,
  generatePolyglotCode,
  triggerTextDownload,
} from '../engine/polyglotGenerator';
import { REGIONS, REGION_ORDER } from '../engine/referenceData';
import { ModelParameters, RegionCode, RegionalResult, StagePanelRow } from '../engine/types';
import { WorldMacroRegion } from '../engine/worldRegistry';

const PAGE_SIZE = 50;

const MACRO_REGION_OPTIONS: WorldMacroRegion[] = [
  'Sub-Saharan Africa',
  'East & Southeast Asia',
  'South Asia',
  'Europe & Central Asia',
  'Latin America & Caribbean',
  'Middle East & North Africa',
  'North America',
  'Oceania',
];

type Granularity = 'regional' | 'commodity' | 'stage';

interface DatabankViewProps {
  params: ModelParameters;
  activeRegion: RegionalResult;
  allRegions: RegionalResult[];
  stageRows: StagePanelRow[];
}

export const DatabankView: React.FC<DatabankViewProps> = ({
  params,
  activeRegion,
  allRegions,
  stageRows,
}) => {
  const [granularity, setGranularity] = useState<Granularity>('regional');
  const [macroFilter, setMacroFilter] = useState<'ALL' | WorldMacroRegion>('ALL');
  const [regionFilter, setRegionFilter] = useState<'ALL' | RegionCode>('ALL');
  const [query, setQuery] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [granularity, macroFilter, regionFilter, query, sortAsc]);

  const commodityRows = useMemo(() => {
    const out: Array<{
      regionCode: RegionCode;
      regionName: string;
      macroRegion: string;
      commodityLabel: string;
      group: string;
      wasteKt: number;
      survivalPct: number;
      marketPrice: number;
      truePrice: number;
      ratio: number;
      trueCostMusd: number;
      ghgKt: number;
    }> = [];
    for (const r of allRegions) {
      for (const c of r.commodities) {
        out.push({
          regionCode: r.region.code,
          regionName: r.region.name,
          macroRegion: r.region.macroRegion,
          commodityLabel: c.label,
          group: c.group,
          wasteKt: c.wasteMassKt,
          survivalPct: c.survivalRate * 100,
          marketPrice: c.marketPriceKg,
          truePrice: c.truePriceKg,
          ratio: c.trueCostRatio,
          trueCostMusd: c.totalTrueCostFlwMillionUsd,
          ghgKt: c.embodiedFlwFootprint.ghg / 1e6,
        });
      }
    }
    return out;
  }, [allRegions]);

  const filteredRegional = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRegions
      .filter((r) => {
        if (macroFilter !== 'ALL' && r.region.macroRegion !== macroFilter) return false;
        if (regionFilter !== 'ALL' && r.region.code !== regionFilter) return false;
        if (!q) return true;
        return (
          r.region.name.toLowerCase().includes(q) ||
          r.region.code.toLowerCase().includes(q) ||
          r.region.macroRegion.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (sortAsc ? a.sjFsi - b.sjFsi : b.sjFsi - a.sjFsi));
  }, [allRegions, macroFilter, regionFilter, query, sortAsc]);

  const filteredCommodity = useMemo(() => {
    const q = query.trim().toLowerCase();
    return commodityRows
      .filter((row) => {
        if (macroFilter !== 'ALL' && row.macroRegion !== macroFilter) return false;
        if (regionFilter !== 'ALL' && row.regionCode !== regionFilter) return false;
        if (!q) return true;
        return (
          row.regionName.toLowerCase().includes(q) ||
          row.regionCode.toLowerCase().includes(q) ||
          row.commodityLabel.toLowerCase().includes(q) ||
          row.group.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortAsc ? a.trueCostMusd - b.trueCostMusd : b.trueCostMusd - a.trueCostMusd
      );
  }, [commodityRows, macroFilter, regionFilter, query, sortAsc]);

  const filteredStage = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stageRows
      .filter((row) => {
        if (macroFilter !== 'ALL' && REGIONS[row.regionCode]?.macroRegion !== macroFilter) {
          return false;
        }
        if (regionFilter !== 'ALL' && row.regionCode !== regionFilter) return false;
        if (!q) return true;
        return (
          row.regionName.toLowerCase().includes(q) ||
          row.regionCode.toLowerCase().includes(q) ||
          row.commodityLabel.toLowerCase().includes(q) ||
          row.stageLabel.toLowerCase().includes(q) ||
          row.silo.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortAsc ? a.embodiedGhgKt - b.embodiedGhgKt : b.embodiedGhgKt - a.embodiedGhgKt
      );
  }, [stageRows, macroFilter, regionFilter, query, sortAsc]);

  const handleDownloadCsv = () => {
    if (granularity === 'regional') {
      triggerTextDownload('databank_regional_sjfsi.csv', buildRegionalCsv(allRegions), 'text/csv');
    } else if (granularity === 'commodity') {
      triggerTextDownload('databank_commodity_tca.csv', buildCommodityCsv(allRegions), 'text/csv');
    } else {
      triggerTextDownload('databank_stage_flw.csv', buildStageCsv(stageRows), 'text/csv');
    }
  };

  const handleDownloadJson = () => {
    const payload =
      granularity === 'regional'
        ? filteredRegional.map((r) => ({
            region_code: r.region.code,
            region_name: r.region.name,
            sj_fsi: Number(r.sjFsi.toFixed(4)),
            pillar_affordability: Number(r.pillarAffordability.toFixed(4)),
            pillar_boundaries: Number(r.pillarBoundaries.toFixed(4)),
            pillar_quality: Number(r.pillarQuality.toFixed(4)),
            nlf_days_pc: Number(r.nlfAdultEquivDaysPerCapita.toFixed(2)),
            true_cost_flw_busd: Number(r.totalTrueCostFlwBillionUsd.toFixed(3)),
          }))
        : granularity === 'commodity'
        ? filteredCommodity
        : filteredStage;

    triggerTextDownload(
      `veritroph_${granularity}_panel.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  const handleDownloadParquetSchema = () => {
    const { parquetSchemaJson } = generatePolyglotCode(params, activeRegion);
    triggerTextDownload('parquet_schema.json', parquetSchemaJson, 'application/json');
  };

  const activeCount =
    granularity === 'regional'
      ? filteredRegional.length
      : granularity === 'commodity'
      ? filteredCommodity.length
      : filteredStage.length;

  const totalPages = Math.max(1, Math.ceil(activeCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageStart = safePage * PAGE_SIZE;
  const pageEnd = Math.min(activeCount, pageStart + PAGE_SIZE);

  const pagedRegional = filteredRegional.slice(pageStart, pageEnd);
  const pagedCommodity = filteredCommodity.slice(pageStart, pageEnd);
  const pagedStage = filteredStage.slice(pageStart, pageEnd);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Live Calculated Panel · Recomputes on every calibration adjustment
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            Harmonized Food Systems Databank
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-teal-700 text-white hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            JSON
          </button>
          <button
            type="button"
            onClick={handleDownloadParquetSchema}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            Parquet Schema
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <section className="bg-white border border-slate-200 rounded-md p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(
            [
              ['regional', `Regional SJ-FSI (${allRegions.length})`],
              ['commodity', `Commodity TCA (${commodityRows.length})`],
              ['stage', `Stage FLW + 95% CI (${stageRows.length})`],
            ] as [Granularity, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setGranularity(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                granularity === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter region, commodity, stage..."
              className="h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 w-56 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700"
            />
          </div>

          <select
            value={macroFilter}
            onChange={(e) => {
              setMacroFilter(e.target.value as 'ALL' | WorldMacroRegion);
              setRegionFilter('ALL');
            }}
            aria-label="Filter by macro-region"
            className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          >
            <option value="ALL">All Macro-Regions</option>
            {MACRO_REGION_OPTIONS.map((mr) => (
              <option key={mr} value={mr}>
                {mr}
              </option>
            ))}
          </select>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as 'ALL' | RegionCode)}
            aria-label="Filter by country or territory"
            className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 max-w-[210px] focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          >
            <option value="ALL">All {allRegions.length} Countries &amp; Territories</option>
            {REGION_ORDER.filter(
              (code) => macroFilter === 'ALL' || REGIONS[code].macroRegion === macroFilter
            ).map((code) => (
              <option key={code} value={code}>
                {REGIONS[code].name} ({code})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            className="h-9 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            {sortAsc ? 'Asc' : 'Desc'}
          </button>
        </div>
      </section>

      {/* High-Density Tabular Data Grid */}
      <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong className="font-mono text-slate-800">{activeCount}</strong> harmonized
            records
          </span>
          <span className="font-mono tabular-nums">
            θ={params.thetaAffordabilityCap.toFixed(2)} · α={params.alphaOvershootPenalty.toFixed(2)} ·
            τ_GHG=${params.carbonShadowPriceUsd}/t
          </span>
        </div>

        <div className="overflow-x-auto max-h-[560px]">
          {granularity === 'regional' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Region</th>
                  <th className="py-2.5 px-3 font-medium text-right">SJ-FSI</th>
                  <th className="py-2.5 px-3 font-medium text-right">Just (A)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Safe (B)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Quality (Q)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Survival S</th>
                  <th className="py-2.5 px-3 font-medium text-right">NLF (d/cap)</th>
                  <th className="py-2.5 px-3 font-medium text-right">True Cost FLW</th>
                  <th className="py-2.5 px-4 font-medium text-right">Policy ΔSJ-FSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedRegional.map((r) => (
                  <tr key={r.region.code} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {r.region.name}{' '}
                      <span className="text-slate-400 font-mono">({r.region.code})</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {r.sjFsi.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {(r.pillarAffordability * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {r.pillarBoundaries.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {r.pillarQuality.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {(r.aggregateSurvivalRate * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {r.nlfAdultEquivDaysPerCapita.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      ${r.totalTrueCostFlwBillionUsd.toFixed(2)}B
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-teal-700 font-medium">
                      +{r.policyCounterfactual.deltaSjFsi.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {granularity === 'commodity' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Region</th>
                  <th className="py-2.5 px-3 font-medium">Commodity</th>
                  <th className="py-2.5 px-3 font-medium text-right">FLW (kt)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Survival</th>
                  <th className="py-2.5 px-3 font-medium text-right">Market $/kg</th>
                  <th className="py-2.5 px-3 font-medium text-right">True $/kg</th>
                  <th className="py-2.5 px-3 font-medium text-right">Ratio</th>
                  <th className="py-2.5 px-3 font-medium text-right">FLW GHG (kt)</th>
                  <th className="py-2.5 px-4 font-medium text-right">True Cost FLW</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedCommodity.map((row, idx) => (
                  <tr key={`${row.regionCode}-${row.commodityLabel}-${idx}`} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {row.regionCode} · {row.regionName}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {row.commodityLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.wasteKt.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.survivalPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      ${row.marketPrice.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      ${row.truePrice.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.ratio.toFixed(2)}×
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.ghgKt.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      ${row.trueCostMusd.toFixed(1)}M
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {granularity === 'stage' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Region</th>
                  <th className="py-2.5 px-3 font-medium">Commodity</th>
                  <th className="py-2.5 px-3 font-medium">Stage</th>
                  <th className="py-2.5 px-3 font-medium text-right">λ Mean</th>
                  <th className="py-2.5 px-3 font-medium text-right">95% Bayesian CI</th>
                  <th className="py-2.5 px-3 font-medium text-right">Waste (kt)</th>
                  <th className="py-2.5 px-3 font-medium text-right">GHG (kt CO₂e)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Water (Mm³)</th>
                  <th className="py-2.5 px-4 font-medium text-right">True Cost ($M)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedStage.map((row, idx) => (
                  <tr
                    key={`${row.regionCode}-${row.commodityId}-${row.stageCode}-${idx}`}
                    className="hover:bg-slate-50/80"
                  >
                    <td className="py-2 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {row.regionCode}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {row.commodityLabel}
                    </td>
                    <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                      <span className="font-mono text-slate-500 mr-1">{row.stageCode}</span>
                      {row.stageLabel}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.lambdaMeanPct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                      [{row.lambdaCiLo95Pct.toFixed(1)}–{row.lambdaCiHi95Pct.toFixed(1)}%]
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.wasteMassKt.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                      {row.embodiedGhgKt.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.embodiedBlueWaterMm3.toFixed(2)}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-900">
                      ${row.trueCostFlwMillionUsd.toFixed(1)}M
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeCount === 0 && (
            <div className="py-12 text-center text-sm text-slate-500">
              No records match the current filter. Clear the search query or switch region filter.
            </div>
          )}
        </div>
        {activeCount > 0 && (
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono tabular-nums">
              Rows {pageStart + 1}–{pageEnd} of {activeCount.toLocaleString()} · Page{' '}
              {safePage + 1} / {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={safePage + 1 >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
