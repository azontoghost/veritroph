import React, { useState } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { ModelParameters, PolicyRecommendation, RegionalResult } from '../engine/types';
import { TcaPriceWaterfall } from './Charts';

interface TrueCostViewProps {
  result: RegionalResult;
  params: ModelParameters;
  onChangeParams: (next: ModelParameters) => void;
}

export const TrueCostView: React.FC<TrueCostViewProps> = ({
  result,
  params,
  onChangeParams,
}) => {
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const pol = result.policyCounterfactual;
  const totalShiftPct =
    params.subsidyShiftToColdChainPct +
    params.subsidyShiftToLegumesPct +
    params.subsidyShiftToDietVouchersPct;

  const hiddenWedge = Math.max(
    0,
    result.totalTrueCostFlwBillionUsd - result.totalMarketValueFlwBillionUsd
  );

  const handleApplyRecommendation = (rec: PolicyRecommendation) => {
    onChangeParams({
      ...params,
      ...rec.applyPatch,
    });
    setAppliedId(rec.id);
    setTimeout(() => setAppliedId((cur) => (cur === rec.id ? null : cur)), 2400);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            True Cost Accounting (TCA) · {result.region.name} ({result.region.code}) ·{' '}
            {params.selectedYear} ({params.pathway}) · VSLY ${result.region.vslyUsd.toLocaleString()}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            Shadow-Price Engine &amp; Policy Recommendations
          </h1>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600">
          τ_GHG = ${params.carbonShadowPriceUsd}/tCO₂e · Externality Ratio{' '}
          <span className="font-semibold text-slate-900">
            {result.hiddenExternalityMultiplier.toFixed(2)}×
          </span>
        </div>
      </div>

      {/* Top TCA Warm Alabaster KPI Strip (#f9f8f4, #d6d3cb border) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 border border-[#d6d3cb] bg-[#f9f8f4] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[#d6d3cb]">
        <div className="p-5">
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#9a7332]">
            Retail Value of Wasted Food
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono tabular-nums font-semibold text-[#0f172a]">
              ${result.totalMarketValueFlwBillionUsd.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-[#64748b]">B / yr</span>
          </div>
          <p className="mt-1.5 text-xs text-[#475569]">
            Observed market expenditure lost across S1–S5
          </p>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#9a7332]">
            Total True Social-Ecological Cost
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono tabular-nums font-semibold text-[#9f1d35]">
              ${result.totalTrueCostFlwBillionUsd.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-[#64748b]">B / yr</span>
          </div>
          <p className="mt-1.5 text-xs font-mono tabular-nums text-[#475569]">
            95% CI [${result.uncertainty.trueCostFlwBillionUsd.lo95.toFixed(2)}B – $
            {result.uncertainty.trueCostFlwBillionUsd.hi95.toFixed(2)}B]
          </p>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-semibold tracking-wider uppercase text-[#9a7332]">
            Hidden Externality Wedge (ΔP)
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono tabular-nums font-semibold text-[#b07d2b]">
              +${hiddenWedge.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-[#64748b]">B / yr</span>
          </div>
          <p className="mt-1.5 text-xs text-[#475569]">
            Unpriced social-ecological cost driving policy triggers below
          </p>
        </div>
      </section>

      {/* Section 01: Automated TCA Policy Recommendation Engine */}
      <section className="bg-white border border-slate-200 rounded-md p-6">
        <div className="flex flex-col md:flex-row md:items-baseline justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              01. True Cost Policy Recommendation Engine
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synthesizes ranked fiscal, infrastructure, and regulatory interventions directly from{' '}
              {result.region.name}&apos;s live market-vs-true price delta (P_true − P_mkt)
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {result.policyRecommendations.length} ranked levers · ordered by priority &amp; BCR
          </span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {result.policyRecommendations.map((rec, idx) => {
            const isApplied = appliedId === rec.id;
            const priorityTone =
              rec.priority === 'Immediate'
                ? 'text-rose-700'
                : rec.priority === 'High'
                ? 'text-amber-700'
                : 'text-teal-800';

            return (
              <div
                key={rec.id}
                className="border border-slate-200 rounded-sm p-4 bg-slate-50/40 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-mono text-slate-500">
                        <span className={`font-semibold ${priorityTone}`}>
                          #{idx + 1} · {rec.priority} Priority
                        </span>{' '}
                        · {rec.instrument}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{rec.title}</h3>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-sm font-semibold text-teal-800">
                        {rec.bcr.toFixed(1)}× BCR
                      </div>
                      <div className="text-[10px] text-slate-500">
                        +{rec.estimatedDeltaSjFsi.toFixed(3)} SJ-FSI
                      </div>
                    </div>
                  </div>

                  <div className="px-2.5 py-1.5 bg-white border border-slate-200/80 rounded-xs text-[11px] font-mono tabular-nums text-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <span>Targets: {rec.targetExternalities}</span>
                    <span className="font-semibold text-amber-800">{rec.tcaTriggerValue}</span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{rec.rationale}</p>
                </div>

                <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-[11px] font-mono tabular-nums text-slate-600">
                    Cost ${rec.estimatedAnnualCostBillionUsd.toFixed(2)}B/yr · Avoids{' '}
                    <span className="font-semibold text-slate-900">
                      ${rec.avoidedTrueCostBillionUsd.toFixed(2)}B/yr
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyRecommendation(rec)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isApplied
                        ? 'bg-teal-700 text-white'
                        : 'bg-white border border-slate-300 text-slate-800 hover:border-teal-700 hover:text-teal-800'
                    }`}
                  >
                    {isApplied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Applied to Simulator
                      </>
                    ) : (
                      <>
                        Apply Strategy
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 02: Commodity Price Decomposition (Exportable SVG Waterfall) */}
      <section className="bg-white border border-slate-200 rounded-md p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              02. Market Price vs. True Social-Ecological Price per Kilogram
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              P_true = P_mkt + Σ τ_b(e_bᵀ L) + VSLY·ΔDALY + Ψ_soc (protective foods receive negative
              health DALY credits)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={params.includeHealthExternalities}
                onChange={(e) =>
                  onChangeParams({ ...params, includeHealthExternalities: e.target.checked })
                }
                className="h-4 w-4 accent-teal-700 rounded"
              />
              Health DALYs
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={params.includeWageGap}
                onChange={(e) => onChangeParams({ ...params, includeWageGap: e.target.checked })}
                className="h-4 w-4 accent-teal-700 rounded"
              />
              Living-Wage Gap
            </label>
          </div>
        </div>

        <TcaPriceWaterfall
          commodities={result.commodities}
          regionCode={result.region.code}
          regionName={result.region.name}
        />
      </section>

      {/* Section 03: Policy Counterfactual: Agricultural Subsidy Redirection Simulator */}
      <section className="bg-white border border-slate-200 rounded-md p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              03. Subsidy Redirection Counterfactual Simulator
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Reallocate {result.region.name}&apos;s existing agricultural input subsidies ($
              {result.region.currentAgSubsidiesBillionUsd.toFixed(2)}B/yr) toward loss prevention
              and healthy diet affordability
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-600">
            Total Redirected: {Math.min(100, totalShiftPct)}% ($
            {pol.reallocatedBillionUsd.toFixed(2)}B/yr)
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-5">
            <PolicySlider
              label="Redirect to Cold-Chain & Hermetic Storage"
              value={params.subsidyShiftToColdChainPct}
              dollarAmount={
                (result.region.currentAgSubsidiesBillionUsd * params.subsidyShiftToColdChainPct) /
                100
              }
              onChange={(v) => onChangeParams({ ...params, subsidyShiftToColdChainPct: v })}
            />
            <PolicySlider
              label="Redirect to Legumes & Micronutrient Crops"
              value={params.subsidyShiftToLegumesPct}
              dollarAmount={
                (result.region.currentAgSubsidiesBillionUsd * params.subsidyShiftToLegumesPct) / 100
              }
              onChange={(v) => onChangeParams({ ...params, subsidyShiftToLegumesPct: v })}
            />
            <PolicySlider
              label="Redirect to Targeted Healthy Diet Vouchers"
              value={params.subsidyShiftToDietVouchersPct}
              dollarAmount={
                (result.region.currentAgSubsidiesBillionUsd *
                  params.subsidyShiftToDietVouchersPct) /
                100
              }
              onChange={(v) => onChangeParams({ ...params, subsidyShiftToDietVouchersPct: v })}
            />
            {totalShiftPct > 100 && (
              <p className="text-xs text-amber-700 font-medium">
                Combined reallocation capped at 100% of current subsidy envelope ($
                {result.region.currentAgSubsidiesBillionUsd.toFixed(2)}B/yr).
              </p>
            )}
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <OutcomeMetric
              label="Counterfactual SJ-FSI"
              value={pol.policySjFsi.toFixed(3)}
              delta={`+${pol.deltaSjFsi.toFixed(3)} vs baseline (${pol.baselineSjFsi.toFixed(3)})`}
              positive
            />
            <OutcomeMetric
              label="Healthy Diet Affordability (A)"
              value={`${(pol.policyAffordability * 100).toFixed(1)}%`}
              delta={`+${pol.deltaAffordabilityPctPts.toFixed(1)} pp households reached`}
              positive
            />
            <OutcomeMetric
              label="Avoided Hidden Social-Ecological Cost"
              value={`$${pol.avoidedHiddenCostBillionUsd.toFixed(2)}B`}
              delta={`FLW cut by ${pol.flwReductionPct.toFixed(1)}% across supply chain`}
              positive
            />
            <OutcomeMetric
              label="Social Benefit-Cost Ratio (BCR)"
              value={`${pol.benefitCostRatio.toFixed(2)}×`}
              delta="Return per $1 redirected (Stata counterfactual ready)"
              positive={pol.benefitCostRatio >= 1}
            />
          </div>
        </div>
      </section>
    </div>
  );
};

const PolicySlider: React.FC<{
  label: string;
  value: number;
  dollarAmount: number;
  onChange: (val: number) => void;
}> = ({ label, value, dollarAmount, onChange }) => (
  <div>
    <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5">
      <span className="font-medium text-slate-800">{label}</span>
      <span className="font-mono tabular-nums text-slate-600 shrink-0">
        {value}% (${dollarAmount.toFixed(2)}B)
      </span>
    </div>
    <input
      type="range"
      min={0}
      max={50}
      step={5}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full"
    />
  </div>
);

const OutcomeMetric: React.FC<{
  label: string;
  value: string;
  delta: string;
  positive: boolean;
}> = ({ label, value, delta, positive }) => (
  <div className="p-4 bg-slate-50 border border-slate-200 rounded-sm flex flex-col justify-between">
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div className="mt-2 text-2xl font-mono tabular-nums font-semibold text-slate-900">
      {value}
    </div>
    <div
      className={`mt-1.5 text-xs font-mono tabular-nums ${
        positive ? 'text-teal-700' : 'text-slate-500'
      }`}
    >
      {delta}
    </div>
  </div>
);
