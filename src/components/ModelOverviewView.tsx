import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import {
  AudienceMode,
  ModelParameters,
  PathwayId,
  RegionCode,
  RegionalResult,
  SavedScenarioSnapshot,
  SparseSurveyPoint,
  TimeSeriesPoint,
} from '../engine/types';
import {
  BayesianIntervalPlot,
  HistoricalTrajectoryChart,
  PlanetaryBoundaryRadar,
  SafeJustDoughnutPlot,
} from './Charts';
import { GlobalEqualEarthMap } from './GlobalEqualEarthMap';
import { PolicySandboxPanel } from './PolicySandboxPanel';
import {
  CommunitySurveyForm,
  CountryDiffPanel,
  PolicymakerBriefPanel,
  ScenarioLedgerPanel,
} from './ResearchPanels';

interface ModelOverviewViewProps {
  result: RegionalResult;
  compareResult: RegionalResult | null;
  allRegions: RegionalResult[];
  params: ModelParameters;
  audienceMode: AudienceMode;
  trajectoryByPathway: Record<PathwayId, TimeSeriesPoint[]>;
  savedScenarios: SavedScenarioSnapshot[];
  onSelectRegion: (code: RegionCode) => void;
  onClearCompare: () => void;
  onSelectYear: (yr: number) => void;
  onApplyRecommendation: (patch: Partial<ModelParameters>) => void;
  onAddSurveyPoint: (pt: SparseSurveyPoint) => void;
  onSaveScenario: (name: string) => void;
  onDeleteScenario: (id: string) => void;
  onLoadScenario: (snap: SavedScenarioSnapshot) => void;
  onDownloadScorecard: () => void;
}

export const ModelOverviewView: React.FC<ModelOverviewViewProps> = ({
  result,
  compareResult,
  allRegions,
  params,
  audienceMode,
  trajectoryByPathway,
  savedScenarios,
  onSelectRegion,
  onClearCompare,
  onSelectYear,
  onApplyRecommendation,
  onAddSurveyPoint,
  onSaveScenario,
  onDeleteScenario,
  onLoadScenario,
  onDownloadScorecard,
}) => {
  const [showEquations, setShowEquations] = useState(false);
  const [showSurveyForm, setShowSurveyForm] = useState(false);

  const shock = result.shockForecast;
  const ci = result.uncertainty;
  const riskTextTone =
    shock.riskClassification === 'Severe'
      ? 'text-rose-700'
      : shock.riskClassification === 'Elevated'
      ? 'text-amber-700'
      : shock.riskClassification === 'Moderate'
      ? 'text-slate-800'
      : 'text-teal-700';

  return (
    <div className="space-y-8">
      {/* Header context strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {result.region.macroRegion} · {result.region.incomeGroup} income ·{' '}
            {result.region.aezZone} ·{' '}
            {result.region.populationMillions >= 1
              ? `${result.region.populationMillions.toFixed(1)}M`
              : result.region.populationMillions * 1000 >= 1
              ? `${(result.region.populationMillions * 1000).toFixed(
                  result.region.populationMillions * 1000 >= 10 ? 0 : 1
                )}k`
              : Math.max(50, Math.round(result.region.populationMillions * 1_000_000)).toLocaleString()}{' '}
            pop · {params.selectedYear} ({params.pathway})
            {result.hasCustomOverride ? ' · Custom CSV Active' : ''}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            {audienceMode === 'policymaker'
              ? `${result.region.name} Executive Policy Brief`
              : `${result.region.name} Food System Synthesis`}
          </h1>
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums">
          Bottleneck:{' '}
          <span className="font-semibold text-slate-900">{result.bottleneckPillar}</span>
        </div>
      </div>

      {/* 4-Column Warm Alabaster KPI Telemetry Strip (#f9f8f4, #d6d3cb border) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[#d6d3cb] bg-[#f9f8f4] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#d6d3cb]">
        <div className="p-5">
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#9a7332]">
            Safe &amp; Just Index (SJ-FSI)
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono tabular-nums font-semibold text-[#1d4e89]">
              {result.sjFsi.toFixed(3)}
            </span>
            <span className="text-xs font-mono text-[#64748b]">/ 1.000</span>
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-[#0f766e]">
            95% CI [{ci.sjFsi.lo95.toFixed(3)} – {ci.sjFsi.hi95.toFixed(3)}]
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-[#475569]">
            A {(result.pillarAffordability * 100).toFixed(0)}% · B{' '}
            {result.pillarBoundaries.toFixed(2)} · Q {result.pillarQuality.toFixed(2)}
          </div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#9a7332]">
            Farm-to-Fork Survival (S)
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono tabular-nums font-semibold text-[#0f766e]">
              {(result.aggregateSurvivalRate * 100).toFixed(1)}
            </span>
            <span className="text-xs font-mono text-[#64748b]">% retained</span>
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-[#0f766e]">
            95% CI [{ci.survivalRatePct.lo95.toFixed(1)}% –{' '}
            {ci.survivalRatePct.hi95.toFixed(1)}%]
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-[#475569]">
            FLW {(result.totalFlwKt / 1000).toFixed(2)} Mt / yr (
            {((1 - result.aggregateSurvivalRate) * 100).toFixed(1)}% gross)
          </div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#9a7332]">
            Nutrient-Loss Footprint (NLF)
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono tabular-nums font-semibold text-[#b07d2b]">
              {result.nlfAdultEquivDaysPerCapita.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-[#64748b]">days / cap·yr</span>
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-[#475569]">
            95% CI [{ci.nlfDays.lo95.toFixed(1)} – {ci.nlfDays.hi95.toFixed(1)} d]
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-[#475569]">
            Fe {result.nutrientDaysLostPerCapita.iron.toFixed(0)}d · Vit A{' '}
            {result.nutrientDaysLostPerCapita.vitA.toFixed(0)}d lost
          </div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#9a7332]">
            True Cost of Food Waste
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono tabular-nums font-semibold text-[#9f1d35]">
              ${result.totalTrueCostFlwBillionUsd.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-[#64748b]">B / yr</span>
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-[#475569]">
            95% CI [${ci.trueCostFlwBillionUsd.lo95.toFixed(2)}B – $
            {ci.trueCostFlwBillionUsd.hi95.toFixed(2)}B]
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-[#475569]">
            {result.hiddenExternalityMultiplier.toFixed(2)}× retail value ($
            {result.totalMarketValueFlwBillionUsd.toFixed(2)}B mkt)
          </div>
        </div>
      </section>

      {compareResult && (
        <CountryDiffPanel
          result={result}
          compareResult={compareResult}
          params={params}
          onClearCompare={onClearCompare}
        />
      )}

      {audienceMode === 'policymaker' ? (
        <>
          <PolicymakerBriefPanel
            result={result}
            params={params}
            trajectoryByPathway={trajectoryByPathway}
            onSelectYear={onSelectYear}
            onApplyRecommendation={onApplyRecommendation}
            onDownloadScorecard={onDownloadScorecard}
          />
          <section className="bg-white border border-[#e2e8f0] rounded-md p-5">
            <PolicySandboxPanel result={result} params={params} />
          </section>
        </>
      ) : (
        <>
          {/* Global Equal Earth (EPSG:8857) Vector Atlas — Hero Spatial Figure */}
          <section className="bg-white border border-[#e2e8f0] rounded-md p-5">
            <GlobalEqualEarthMap
              allRegions={allRegions}
              selectedRegion={params.selectedRegion}
              params={params}
              onSelectRegion={onSelectRegion}
            />
          </section>

          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
            <div className="bg-white border border-[#e2e8f0] rounded-md p-5 flex flex-col">
              <PlanetaryBoundaryRadar result={result} />
            </div>
            <div className="bg-white border border-[#e2e8f0] rounded-md p-5 flex flex-col">
              <SafeJustDoughnutPlot
                allRegions={allRegions}
                selectedRegion={params.selectedRegion}
                compareRegion={compareResult?.region.code ?? null}
                onSelectRegion={onSelectRegion}
              />
            </div>
          </section>

          <section className="bg-white border border-[#e2e8f0] rounded-md p-5">
            <HistoricalTrajectoryChart
              seriesByPathway={trajectoryByPathway}
              activePathway={params.pathway}
              selectedYear={params.selectedYear}
              regionName={result.region.name}
              onSelectYear={onSelectYear}
            />
          </section>

          {/* Interactive Policy Sandbox (2025–2050 Long-Horizon Counterfactual Simulator) */}
          <section className="bg-white border border-[#e2e8f0] rounded-md p-5">
            <PolicySandboxPanel result={result} params={params} />
          </section>

          <section className="bg-white border border-slate-200 rounded-md p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  01. Non-Compensatory Pillar Decomposition
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Weighted geometric mean penalizes severe shortfalls in any single pillar (θ ={' '}
                  {params.thetaAffordabilityCap.toFixed(2)}, α ={' '}
                  {params.alphaOvershootPenalty.toFixed(2)}, β = {params.betaMarWeight.toFixed(2)})
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-600">
                SJ-FSI = (A · B · Q)^(1/3) = {result.sjFsi.toFixed(4)} [{ci.sjFsi.lo95.toFixed(3)}–
                {ci.sjFsi.hi95.toFixed(3)}]
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <PillarBar
                title="Pillar 1 · Just Affordability (A)"
                value={result.pillarAffordability}
                detail={`${(result.pillarAffordability * 100).toFixed(
                  1
                )}% of households can afford a Planetary Health Diet ($${shock.shockedPhdCostUsd.toFixed(
                  0
                )}/yr) within ${Math.round(params.thetaAffordabilityCap * 100)}% of disposable income.`}
              />
              <PillarBar
                title="Pillar 2 · Safe Planetary Space (B)"
                value={result.pillarBoundaries}
                detail={`Exponential overshoot score across climate, cropland, blue water, N/P runoff, and biodiversity (95% CI ${ci.pillarBoundaries.lo95.toFixed(
                  2
                )}–${ci.pillarBoundaries.hi95.toFixed(2)}).`}
              />
              <PillarBar
                title="Pillar 3 · Nutrition & Circularity (Q)"
                value={result.pillarQuality}
                detail={`Combines population Mean Adequacy Ratio (${(
                  result.region.baselineMar * 100
                ).toFixed(0)}%) with farm-to-fork mass retention (${(
                  result.aggregateSurvivalRate * 100
                ).toFixed(1)}%).`}
              />
            </div>
          </section>

          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
            <div className="bg-white border border-slate-200 rounded-md p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      02. Telecoupled Shock Nowcaster
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Propagates DAP fertilizer, El Niño rainfall, and FX stress via import exposure
                    </p>
                  </div>
                  <span className={`text-xs font-mono font-semibold shrink-0 ${riskTextTone}`}>
                    {shock.riskClassification} risk · {shock.vulnerabilityIndex}/100
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-4 py-4 border-y border-slate-100">
                  <div>
                    <div className="text-xs text-slate-500">PHD Basket Inflation</div>
                    <div className="text-xl font-mono tabular-nums font-semibold text-slate-900 mt-1">
                      {shock.phdCostInflationPct >= 0 ? '+' : ''}
                      {shock.phdCostInflationPct.toFixed(1)}%
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      ${shock.baselinePhdCostUsd.toFixed(0)} → ${shock.shockedPhdCostUsd.toFixed(0)}
                      /yr
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Newly Unaffordable</div>
                    <div className="text-xl font-mono tabular-nums font-semibold text-rose-700 mt-1">
                      +{shock.newlyUnaffordableMillions.toFixed(2)}M
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      people pushed below θ
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Nowcast Lead Time</div>
                    <div className="text-xl font-mono tabular-nums font-semibold text-slate-900 mt-1">
                      {shock.leadTimeMonths} mo
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      ahead of household survey
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 text-xs">
                  <TransmissionRow
                    label="DAP Fertilizer Import Channel"
                    exposure={`${Math.round(result.region.fertilizerImportDep * 100)}% import dep.`}
                    impactPct={shock.fertilizerPassThroughPct}
                  />
                  <TransmissionRow
                    label="El Niño Agro-Climatic Yield Channel"
                    exposure={`${Math.round(result.region.elNinoExposure * 100)}% exposure`}
                    impactPct={shock.climateYieldImpactPct}
                  />
                  <TransmissionRow
                    label="Exchange-Rate Cereal Pass-Through"
                    exposure={`${Math.round(result.region.cerealImportDep * 100)}% cereal import`}
                    impactPct={shock.fxPassThroughPct}
                  />
                </div>
              </div>

              <p className="mt-5 pt-3 border-t border-slate-100 text-xs text-slate-500">
                Adjust DAP fertilizer, El Niño, and FX sliders in the calibration rail (or select
                the{' '}
                <span className="font-medium text-slate-700">
                  2026 DAP Fertilizer + El Niño Shock
                </span>{' '}
                preset) to stress-test bilateral vulnerability.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-6 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      03. Bayesian Hierarchical FLW Harmonizer
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pools sparse FAO/UNEP &amp; field surveys toward AEZ hyperpriors
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSurveyForm((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 border border-teal-200 bg-teal-50 hover:bg-teal-100 rounded-sm transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showSurveyForm ? 'Close Form' : 'Contribute Field Study'}
                  </button>
                </div>

                {showSurveyForm && (
                  <CommunitySurveyForm
                    regionName={result.region.name}
                    regionCode={result.region.code}
                    selectedYear={params.selectedYear}
                    onSubmit={(pt) => {
                      onAddSurveyPoint(pt);
                      setShowSurveyForm(false);
                    }}
                  />
                )}

                <BayesianIntervalPlot
                  posteriors={result.bayesianPosteriors}
                  regionName={result.region.name}
                  regionCode={result.region.code}
                />
              </div>

              <p className="mt-4 text-xs text-slate-500">
                Contributing a new field study immediately updates the precision-weighted posterior
                mean and visibly narrows the 95% credible intervals across SJ-FSI, NLF, and True
                Cost outputs.
              </p>
            </div>
          </section>

          <ScenarioLedgerPanel
            result={result}
            allRegions={allRegions}
            params={params}
            savedScenarios={savedScenarios}
            onSaveScenario={onSaveScenario}
            onDeleteScenario={onDeleteScenario}
            onLoadScenario={onLoadScenario}
          />

          <section className="bg-white border border-slate-200 rounded-md">
            <button
              type="button"
              onClick={() => setShowEquations((v) => !v)}
              className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
            >
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Mathematical Formulation &amp; Live Evaluated Equations ({result.region.code})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Inspect exact Bilateral MRIO Leontief, Stage Survival, NLF, TCA Shadow-Price, and
                  SJ-FSI equations
                </p>
              </div>
              {showEquations ? (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              )}
            </button>

            {showEquations && (
              <div className="px-6 pb-6 pt-2 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <EquationBlock
                  title="Eq. 1 — Bilateral Physical MRIO & Stage Survival"
                  formula="L_{r,s,t} = (I - A_{r,s,t})^(-1)   |   S_{s,i,t} = Π_{k=1..5}(1 - λ_{s,i,k,t})"
                  evaluated={`Gross = ${(result.totalGrossKt / 1000).toFixed(2)} Mt, Consumed = ${(
                    result.totalConsumedKt / 1000
                  ).toFixed(2)} Mt, Aggregate S = ${(result.aggregateSurvivalRate * 100).toFixed(
                    2
                  )}% [${ci.survivalRatePct.lo95.toFixed(1)}–${ci.survivalRatePct.hi95.toFixed(
                    1
                  )}%]`}
                />
                <EquationBlock
                  title="Eq. 2 — Embodied Environmental Footprint of FLW"
                  formula="F_{b,t}^{FLW} = diag(e_{b,t}) · L_t · diag(w_t)"
                  evaluated={`Per-capita FLW GHG = ${result.boundaryPerCapitaFlw.ghg.toFixed(
                    1
                  )} kg CO₂e/yr, Blue Water = ${result.boundaryPerCapitaFlw.blueWater.toFixed(
                    1
                  )} m³/yr`}
                />
                <EquationBlock
                  title="Eq. 3 — Deficiency-Weighted Nutrient-Loss Footprint"
                  formula="NLF_{s,t} = Σ_n ω_{s,n,t} · (N_{s,n,t}^{loss} / (RDA_n · P_{s,t}))"
                  evaluated={`NLF = ${result.nlfAdultEquivDaysPerCapita.toFixed(
                    2
                  )} [${ci.nlfDays.lo95.toFixed(1)}–${ci.nlfDays.hi95.toFixed(
                    1
                  )}] days/cap·yr (Iron ω_Fe = ${(result.region.deficiencyWeights.iron * 100).toFixed(
                    0
                  )}%)`}
                />
                <EquationBlock
                  title="Eq. 4 — True Cost Accounting Shadow Price"
                  formula="P^{true} = P^{mkt} + Σ_b τ_b(e_b^T L) + VSLY·ΔDALY + Ψ^{soc}"
                  evaluated={`τ_GHG = $${params.carbonShadowPriceUsd}/tCO₂e · TC_FLW = $${result.totalTrueCostFlwBillionUsd.toFixed(
                    2
                  )}B/yr [${ci.trueCostFlwBillionUsd.lo95.toFixed(
                    2
                  )}–${ci.trueCostFlwBillionUsd.hi95.toFixed(2)}B]`}
                />
                <EquationBlock
                  title="Eq. 5 — Non-Compensatory SJ-FSI Geometric Mean"
                  formula="SJ-FSI = (A_{s,t}^{w_A} · B_{s,t}^{w_B} · Q_{s,t}^{w_Q})^(1 / Σw)"
                  evaluated={`(${result.pillarAffordability.toFixed(3)} · ${result.pillarBoundaries.toFixed(
                    3
                  )} · ${result.pillarQuality.toFixed(3)})^(1/3) = ${result.sjFsi.toFixed(
                    4
                  )} [${ci.sjFsi.lo95.toFixed(3)}–${ci.sjFsi.hi95.toFixed(3)}]`}
                />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

const PillarBar: React.FC<{ title: string; value: number; detail: string }> = ({
  title,
  value,
  detail,
}) => {
  const tone =
    value >= 0.72
      ? { bar: 'bg-teal-700', text: 'text-teal-800', label: 'Within target' }
      : value >= 0.48
      ? { bar: 'bg-amber-500', text: 'text-amber-700', label: 'Strained' }
      : { bar: 'bg-rose-600', text: 'text-rose-700', label: 'Critical shortfall' };

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">{title}</span>
        <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
          {value.toFixed(3)}
        </span>
      </div>
      <div className="h-2 w-full bg-slate-100 rounded-xs overflow-hidden">
        <div
          className={`h-full ${tone.bar} transition-all duration-200`}
          style={{ width: `${Math.min(100, Math.max(2, value * 100))}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className={`font-medium ${tone.text}`}>{tone.label}</span>
        <span className="font-mono tabular-nums text-slate-400">
          {(value * 100).toFixed(1)} / 100
        </span>
      </div>
      <p className="text-xs text-slate-500 leading-relaxed">{detail}</p>
    </div>
  );
};

const TransmissionRow: React.FC<{
  label: string;
  exposure: string;
  impactPct: number;
}> = ({ label, exposure, impactPct }) => {
  const barW = Math.min(100, Math.max(0, (impactPct / 25) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-700 font-medium">{label}</span>
        <span className="font-mono tabular-nums text-slate-600">
          {exposure} ·{' '}
          <span className={impactPct > 4 ? 'text-rose-700 font-semibold' : 'text-slate-900'}>
            +{impactPct.toFixed(1)}%
          </span>
        </span>
      </div>
      <div className="h-1.5 w-full bg-slate-100 rounded-xs overflow-hidden">
        <div
          className="h-full bg-amber-600 transition-all duration-200"
          style={{ width: `${barW}%` }}
        />
      </div>
    </div>
  );
};

const EquationBlock: React.FC<{
  title: string;
  formula: string;
  evaluated: string;
}> = ({ title, formula, evaluated }) => (
  <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-sm space-y-1.5">
    <div className="font-semibold text-slate-800">{title}</div>
    <div className="font-mono text-[11px] text-slate-700 bg-white px-2.5 py-1.5 border border-slate-200 rounded-xs overflow-x-auto">
      {formula}
    </div>
    <div className="font-mono tabular-nums text-[11px] text-teal-800">{evaluated}</div>
  </div>
);
