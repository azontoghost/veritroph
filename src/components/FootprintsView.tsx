import React, { useMemo, useState } from 'react';
import { ComputeExtras, computeLambdaSensitivity } from '../engine/model';
import { NUTRIENTS } from '../engine/referenceData';
import { ModelParameters, MrioComputation, RegionalResult } from '../engine/types';
import {
  BilateralTradeMatrix,
  FarmToForkSankey,
  LambdaSensitivityHeatmap,
  MrioHeatmap,
} from './Charts';
import { MrioLeakageMap } from './MrioLeakageMap';

type StageMetric = 'mass' | 'ghg' | 'water' | 'cropland' | 'iron' | 'vitA';
type StageVizMode = 'sankey' | 'bars';
type MrioViewMode = 'A' | 'L' | 'F_ghg' | 'F_water';
type SensitivityDisplayMode = 'deltaSafe' | 'elasticity';

const PERTURBATION_OPTIONS: { value: number; label: string }[] = [
  { value: -0.5, label: '-50% Halve Loss' },
  { value: -0.25, label: '-25% Cut' },
  { value: 0.25, label: '+25% Shock' },
  { value: 0.5, label: '+50% Disruption' },
];

interface FootprintsViewProps {
  result: RegionalResult;
  mrio: MrioComputation;
  params: ModelParameters;
  extras?: ComputeExtras;
}

export const FootprintsView: React.FC<FootprintsViewProps> = ({
  result,
  mrio,
  params,
  extras,
}) => {
  const [stageVizMode, setStageVizMode] = useState<StageVizMode>('sankey');
  const [stageMetric, setStageMetric] = useState<StageMetric>('ghg');
  const [mrioMode, setMrioMode] = useState<MrioViewMode>('F_ghg');
  const [deltaFraction, setDeltaFraction] = useState<number>(-0.5);
  const [sensitivityDisplay, setSensitivityDisplay] =
    useState<SensitivityDisplayMode>('deltaSafe');

  const sensitivity = useMemo(
    () => computeLambdaSensitivity(result.region.code, params, deltaFraction, extras),
    [result.region.code, params, deltaFraction, extras]
  );

  const metricMeta: Record<
    StageMetric,
    { label: string; unit: string; getVal: (s: RegionalResult['stages'][0]) => number }
  > = {
    mass: { label: 'Physical Mass', unit: 'kt', getVal: (s) => s.wasteMassKt },
    ghg: { label: 'Embodied GHG', unit: 'kt CO₂e', getVal: (s) => s.embodiedGhgKt },
    water: { label: 'Blue Water', unit: 'Mm³', getVal: (s) => s.embodiedWaterMm3 },
    cropland: { label: 'Cropland', unit: 'kha', getVal: (s) => s.embodiedCroplandKha },
    iron: { label: 'Iron (Fe)', unit: 'tonnes', getVal: (s) => s.wastedIronTonnes },
    vitA: { label: 'Vitamin A', unit: 'kg RAE', getVal: (s) => s.wastedVitAKg },
  };

  const activeMeta = metricMeta[stageMetric];
  const stageVals = result.stages.map((s) => activeMeta.getVal(s));
  const totalStageVal = stageVals.reduce((a, b) => a + b, 0);
  const maxStageVal = Math.max(0.001, ...stageVals);

  const preRetailTotal = stageVals[0] + stageVals[1] + stageVals[2];
  const preRetailShare = (preRetailTotal / Math.max(0.001, totalStageVal)) * 100;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Unified Farm-to-Fork Bilateral MRIO · {result.region.name} ({result.region.code}) ·{' '}
            {params.selectedYear} ({params.pathway})
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            Physical MRIO, Bilateral Flows &amp; Nutrient-Loss Footprints
          </h1>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600">
          FAO Pre-Retail {preRetailShare.toFixed(1)}% · UNEP Retail &amp; Household{' '}
          {(100 - preRetailShare).toFixed(1)}%
        </div>
      </div>

      {/* Section 1: Unified Farm-to-Fork Sankey Diagram + 5-Stage Cascade Toggle */}
      <section className="bg-white border border-slate-200 rounded-md p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              01. Unified Farm-to-Fork Flow &amp; Stage Cascade
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bridges FAO pre-retail losses (S1–S3) and UNEP retail/household waste (S4–S5) across
              mass flow, planetary boundaries, and wasted micronutrients
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setStageVizMode('sankey')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageVizMode === 'sankey'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sankey Flow
              </button>
              <button
                type="button"
                onClick={() => setStageVizMode('bars')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageVizMode === 'bars'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Metric Cascade
              </button>
            </div>
          </div>
        </div>

        {stageVizMode === 'sankey' ? (
          <FarmToForkSankey result={result} />
        ) : (
          <div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md w-fit mb-5">
              {(Object.keys(metricMeta) as StageMetric[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStageMetric(k)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stageMetric === k
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {metricMeta[k].label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {result.stages.map((st, idx) => {
                const val = stageVals[idx];
                const pctOfTotal = (val / Math.max(0.001, totalStageVal)) * 100;
                const barWidth = (val / maxStageVal) * 100;
                const isPreRetail = idx < 3;

                return (
                  <div key={st.stageIndex} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-slate-500 mr-2">
                          S{st.stageIndex + 1}
                        </span>
                        <span className="font-semibold text-slate-900">{st.stageLabel}</span>
                        <span className="text-slate-400 ml-2">· {st.silo}</span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-800 flex items-center gap-3">
                        <span className="text-slate-500">
                          λ = {(st.lambdaMean * 100).toFixed(1)}%
                        </span>
                        <span className="font-semibold">
                          {val >= 100 ? val.toFixed(0) : val.toFixed(2)} {activeMeta.unit}
                        </span>
                        <span className="text-slate-500 w-12 text-right">
                          {pctOfTotal.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="h-4 w-full bg-[#f9f8f4] border border-[#e2e8f0] rounded-xs overflow-hidden">
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${Math.max(1, barWidth)}%`,
                          backgroundColor: isPreRetail ? '#0f766e' : '#c86d2d',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-5 text-[#475569]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 bg-[#0f766e] inline-block" /> FAO Pre-Retail Loss (S1–S3)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 bg-[#c86d2d] inline-block" /> UNEP Retail &amp; Household Waste (S4–S5)
                </span>
              </div>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                Total {activeMeta.label}:{' '}
                {totalStageVal >= 100 ? totalStageVal.toFixed(0) : totalStageVal.toFixed(2)}{' '}
                {activeMeta.unit}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Geospatial MRIO Leakage Flow Map & Bilateral Origin Tracer */}
      <section className="bg-white border border-slate-200 rounded-md p-6 space-y-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            02. Global Geospatial MRIO Leakage Map &amp; Bilateral Tracer (L_r,s)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Maps {result.region.name}&apos;s trade-linked food waste leakage across upstream
            producing basins (Brazil, Ukraine/Black Sea, India, USA, EU-27) in Equal Earth
            projection (EPSG:8857)
          </p>
        </div>

        <MrioLeakageMap result={result} />

        <div className="pt-4 border-t border-[#e2e8f0]">
          <BilateralTradeMatrix
            regionName={result.region.name}
            flows={result.bilateralFlows}
          />
        </div>
      </section>

      {/* Section 3: Supply-Chain Survival (lambda) Sensitivity Analysis Heatmap */}
      <section className="bg-white border border-slate-200 rounded-md p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              03. Supply-Chain Survival (λ) Sensitivity Analysis Heatmap
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perturbs each stage loss rate λ_k individually to quantify marginal relief or
              transgression across all five planetary boundaries (percentage points of safe ceiling)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {PERTURBATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDeltaFraction(opt.value)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    deltaFraction === opt.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setSensitivityDisplay('deltaSafe')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sensitivityDisplay === 'deltaSafe'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Δ Safe Space (pp)
              </button>
              <button
                type="button"
                onClick={() => setSensitivityDisplay('elasticity')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sensitivityDisplay === 'elasticity'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Elasticity (ε)
              </button>
            </div>
          </div>
        </div>

        <LambdaSensitivityHeatmap
          sensitivity={sensitivity}
          displayMode={sensitivityDisplay}
          regionName={result.region.name}
          regionCode={result.region.code}
        />
      </section>

      {/* Section 4: Deficiency-Weighted Nutrient-Loss Footprint (NLF) */}
      <section className="bg-white border border-slate-200 rounded-md p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              04. Deficiency-Weighted Nutrient-Loss Footprint (NLF)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Translates edible wasted tonnage into Adult-Equivalent RDA Days Lost per Capita,
              weighted by {result.region.name}&apos;s micronutrient deficiency profile
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-teal-800">
            NLF = {result.nlfAdultEquivDaysPerCapita.toFixed(1)} [
            {result.uncertainty.nlfDays.lo95.toFixed(1)}–{result.uncertainty.nlfDays.hi95.toFixed(1)}
            ] days / cap·yr
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Essential Nutrient</th>
                <th className="py-2.5 px-3 font-medium text-right">Adult RDA / day</th>
                <th className="py-2.5 px-3 font-medium text-right">Deficiency Weight (ω)</th>
                <th className="py-2.5 px-3 font-medium text-right">Days Lost / Cap·Yr</th>
                <th className="py-2.5 px-3 font-medium text-right">Weighted Contribution</th>
                <th className="py-2.5 pl-4 font-medium w-44">Relative Burden</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {NUTRIENTS.map((nDef) => {
                const days = result.nutrientDaysLostPerCapita[nDef.id];
                const weight = result.region.deficiencyWeights[nDef.id];
                const contrib = days * weight;
                const maxDays = Math.max(
                  1,
                  ...NUTRIENTS.map((x) => result.nutrientDaysLostPerCapita[x.id])
                );
                return (
                  <tr key={nDef.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{nDef.label}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {nDef.rdaPerDay.toLocaleString()} {nDef.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {(weight * 100).toFixed(0)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {days.toFixed(1)} d
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-800">
                      {contrib.toFixed(2)} d
                    </td>
                    <td className="py-2.5 pl-4">
                      <div className="h-2 w-full bg-slate-100 rounded-xs overflow-hidden">
                        <div
                          className="h-full bg-blue-600"
                          style={{ width: `${Math.min(100, (days / maxDays) * 100)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 5: Physical MRIO & Leontief Inverse Matrix Inspector */}
      <section className="bg-white border border-slate-200 rounded-md p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              05. Physical MRIO &amp; Leontief Inverse Matrix Inspector
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Solved via exact Gauss-Jordan inversion L = (I − A)⁻¹ capturing feed-crop and seed
              supply-chain cascades into animal-source and processed foods
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                ['F_ghg', 'Embodied GHG (F_GHG)'],
                ['F_water', 'Embodied Water (F_H2O)'],
                ['L', 'Leontief Inverse L'],
                ['A', 'Tech Coefficients A'],
              ] as [MrioViewMode, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMrioMode(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mrioMode === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <MrioHeatmap mrio={mrio} mode={mrioMode} regionCode={result.region.code} />
      </section>
    </div>
  );
};
