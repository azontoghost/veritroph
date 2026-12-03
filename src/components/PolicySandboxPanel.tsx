import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import { EDITORIAL_FONTS, EDITORIAL_PALETTE } from '../engine/editorialTheme';
import { computeAffordability } from '../engine/model';
import { ModelParameters, RegionalResult } from '../engine/types';
import {
  EditorialCalloutPill,
  EditorialSvgChrome,
  FigureExportToolbar,
} from './EditorialFigureFrame';

export type SandboxPolicyId =
  | 'cold_chain_subsidy'
  | 'retail_waste_regulation'
  | 'ruminant_externality_pricing'
  | 'phd_diet_vouchers'
  | 'precision_fertilizer_water'
  | 'payt_municipal_organics';

interface SandboxPolicyDef {
  id: SandboxPolicyId;
  title: string;
  category: 'Supply Chain' | 'Regulatory' | 'Fiscal & Diet' | 'Biophysical';
  mechanism: string;
  targetTag: string;
  // Full-adoption structural levers at 100% intensity (ramped smoothly via S-curve 2026->2040)
  flwCutFraction: number; // fraction of remaining FLW eliminated (weighted by region profile)
  usesColdChainGap?: boolean;
  phdCostCutPct: number; // % reduction in effective Planetary Health Diet basket cost
  boundaryReliefFraction: number; // % reduction in planetary overshoot penalty sum
  marGain: number; // absolute MAR lift
  annualBudgetSharePctGdp: number; // illustrative fiscal mobilization %
}

const SANDBOX_POLICIES: SandboxPolicyDef[] = [
  {
    id: 'cold_chain_subsidy',
    title: 'Subsidize Cold-Chain Infrastructure',
    category: 'Supply Chain',
    mechanism:
      'Solar-powered rural cold rooms & refrigerated transit cutting S2 post-harvest spoilage by up to 45% and lowering perishable price volatility.',
    targetTag: 'Stage S2 · LMIC Priority',
    flwCutFraction: 0.28,
    usesColdChainGap: true,
    phdCostCutPct: 4.5,
    boundaryReliefFraction: 0.11,
    marGain: 0.025,
    annualBudgetSharePctGdp: 0.18,
  },
  {
    id: 'retail_waste_regulation',
    title: 'Regulate Food Retail Waste',
    category: 'Regulatory',
    mechanism:
      'Mandatory date-labeling harmonization, supermarket surplus donation law & cosmetic grading reform cutting S4 retail and upstream S5 waste.',
    targetTag: 'Stage S4–S5 · SDG 12.3',
    flwCutFraction: 0.19,
    phdCostCutPct: 2.0,
    boundaryReliefFraction: 0.09,
    marGain: 0.012,
    annualBudgetSharePctGdp: 0.04,
  },
  {
    id: 'ruminant_externality_pricing',
    title: 'Ruminant Externality Pricing & Legume Shift',
    category: 'Fiscal & Diet',
    mechanism:
      'Revenue-neutral carbon/nitrogen shadow fee on ruminant meat recycled into legume, pulse & horticulture producer subsidies.',
    targetTag: 'Pillar B · Climate & Land',
    flwCutFraction: 0.04,
    phdCostCutPct: 6.5,
    boundaryReliefFraction: 0.36,
    marGain: 0.032,
    annualBudgetSharePctGdp: 0.05,
  },
  {
    id: 'phd_diet_vouchers',
    title: 'Targeted Planetary Health Diet Vouchers',
    category: 'Fiscal & Diet',
    mechanism:
      'Means-tested digital produce & legume vouchers protecting lower-quintile households below the 52% food-expenditure affordability cap.',
    targetTag: 'Pillar A · Social Justice',
    flwCutFraction: 0.02,
    phdCostCutPct: 12.5,
    boundaryReliefFraction: 0.05,
    marGain: 0.055,
    annualBudgetSharePctGdp: 0.24,
  },
  {
    id: 'precision_fertilizer_water',
    title: 'Precision Fertilizer & Agroecological Runoff Controls',
    category: 'Biophysical',
    mechanism:
      'Variable-rate nitrogen application, drip irrigation & riparian buffers cutting reactive N/P runoff (-28%) and blue-water stress (-22%).',
    targetTag: 'Pillar B · Water & N/P',
    flwCutFraction: 0.03,
    phdCostCutPct: 1.5,
    boundaryReliefFraction: 0.24,
    marGain: 0.008,
    annualBudgetSharePctGdp: 0.14,
  },
  {
    id: 'payt_municipal_organics',
    title: 'Pay-As-You-Throw Organics & Consumer Nudges',
    category: 'Regulatory',
    mechanism:
      'Volume-based municipal organic waste fees, smart-fridge date alerts & cafeteria portion standardization cutting S5 household waste.',
    targetTag: 'Stage S5 · HIC Priority',
    flwCutFraction: 0.17,
    phdCostCutPct: 1.2,
    boundaryReliefFraction: 0.10,
    marGain: 0.006,
    annualBudgetSharePctGdp: 0.06,
  },
];

interface HorizonPoint {
  year: number;
  baseSjFsi: number;
  policySjFsi: number;
  policyLo95: number;
  policyHi95: number;
  baseA: number;
  policyA: number;
  baseB: number;
  policyB: number;
  policyFlwPct: number;
  annualAvoidedTrueCostBn: number;
}

const TIMELINE_YEARS = [2025, 2028, 2030, 2035, 2040, 2045, 2050];

function computeSandboxTimeline(
  result: RegionalResult,
  params: ModelParameters,
  activeIds: Set<SandboxPolicyId>,
  intensityScale: number
): HorizonPoint[] {
  const reg = result.region;
  const activePolicies = SANDBOX_POLICIES.filter((p) => activeIds.has(p.id));
  const wA = params.pillarWeights.affordability;
  const wB = params.pillarWeights.boundaries;
  const wQ = params.pillarWeights.quality;
  const wSum = wA + wB + wQ;

  // Recover current log-penalty from baseline B = exp(-penalty)
  const basePenalty2026 = -Math.log(Math.max(1e-4, result.pillarBoundaries));
  const baseSurvival2026 = result.aggregateSurvivalRate;
  const baseMar2026 = Math.min(
    0.98,
    Math.pow(
      result.pillarQuality / Math.pow(Math.max(0.1, baseSurvival2026), 1 - params.betaMarWeight),
      1 / Math.max(0.1, params.betaMarWeight)
    )
  );
  const relCiHalfWidth =
    (result.uncertainty.sjFsi.hi95 - result.uncertainty.sjFsi.lo95) /
    Math.max(0.08, 2 * result.sjFsi);

  // Aggregate diminishing-returns policy strength at full adoption (t -> 2050)
  const coldGap = 1 - reg.coldChainIndex; // ~0.78 in LICs, ~0.08 in HICs
  let remFlwKeep = 1;
  let remBoundaryKeep = 1;
  let totalPhdCut = 0;
  let totalMarGain = 0;

  for (const pol of activePolicies) {
    const regionalFactor = pol.usesColdChainGap ? 0.35 + 1.15 * coldGap : 1.0;
    const effFlw = Math.min(0.65, pol.flwCutFraction * regionalFactor * intensityScale);
    const effBound = Math.min(0.65, pol.boundaryReliefFraction * intensityScale);
    remFlwKeep *= 1 - effFlw;
    remBoundaryKeep *= 1 - effBound;
    totalPhdCut += pol.phdCostCutPct * (pol.usesColdChainGap ? 0.5 + coldGap : 1) * intensityScale;
    totalMarGain += pol.marGain * intensityScale;
  }
  const fullFlwReduction = Math.min(0.68, 1 - remFlwKeep);
  const fullBoundaryRelief = Math.min(0.76, 1 - remBoundaryKeep);
  const fullPhdCutPct = Math.min(34, totalPhdCut);

  return TIMELINE_YEARS.map((year) => {
    const dt = year - 2025; // 0..25
    const progress = dt / 25; // 0 at 2025, 1 at 2050

    // Baseline trajectory under active pathway (extended smoothly from 2025 to 2050)
    const incomeGrowthRate =
      params.pathway === 'SSP5'
        ? reg.incomeGroup === 'High'
          ? 0.42
          : 0.72
        : params.pathway === 'SAFE_JUST'
        ? reg.incomeGroup === 'High'
          ? 0.28
          : 0.68
        : reg.incomeGroup === 'High'
        ? 0.26
        : 0.52;
    const phdInflationRate =
      params.pathway === 'SSP5' ? 0.56 : params.pathway === 'SAFE_JUST' ? -0.10 : 0.22;
    const boundaryDriftRate =
      params.pathway === 'SSP5' ? 0.38 : params.pathway === 'SAFE_JUST' ? -0.34 : 0.08;
    const flwDrift =
      params.pathway === 'SSP5' ? 0.14 : params.pathway === 'SAFE_JUST' ? -0.32 : -0.05;

    const baseIncome = reg.meanDisposableIncomeUsd * (1 + incomeGrowthRate * progress);
    const basePhdCost = result.shockForecast.shockedPhdCostUsd * (1 + phdInflationRate * progress);
    const baseA = computeAffordability(
      baseIncome,
      reg.incomeGini,
      basePhdCost,
      params.thetaAffordabilityCap
    );
    const basePenalty = Math.max(0.01, basePenalty2026 * (1 + boundaryDriftRate * progress));
    const baseB = Math.min(0.995, Math.exp(-basePenalty));
    const baseFlwFrac = Math.min(0.55, Math.max(0.06, (1 - baseSurvival2026) * (1 + flwDrift * progress)));
    const baseSurv = 1 - baseFlwFrac;
    const baseMar = Math.min(
      0.99,
      Math.max(0.4, baseMar2026 + (params.pathway === 'SSP5' ? -0.02 : 0.04) * progress)
    );
    const baseQ = Math.pow(baseMar, params.betaMarWeight) * Math.pow(baseSurv, 1 - params.betaMarWeight);
    const baseSjFsi = Math.pow(
      Math.pow(Math.max(1e-4, baseA), wA) *
        Math.pow(Math.max(1e-4, baseB), wB) *
        Math.pow(Math.max(1e-4, baseQ), wQ),
      1 / wSum
    );

    // Smooth logistic S-curve policy rollout (0% in 2025 -> ~55% by 2032 -> ~95% by 2042 -> 100% by 2050)
    const adoption =
      year <= 2025 ? 0 : Math.min(1, 1 / (1 + Math.exp(-0.28 * (year - 2032))) * 1.07 - 0.07);
    const effAdopt = Math.max(0, adoption);

    const policyPhdCost = basePhdCost * (1 - (fullPhdCutPct / 100) * effAdopt);
    const policyA = computeAffordability(
      baseIncome,
      reg.incomeGini,
      policyPhdCost,
      params.thetaAffordabilityCap
    );

    const policyFlwFrac = Math.max(0.04, baseFlwFrac * (1 - fullFlwReduction * effAdopt));
    const policySurv = 1 - policyFlwFrac;
    const flwReliefBonus = (baseFlwFrac - policyFlwFrac) * 0.48;
    const policyPenalty = Math.max(
      0.008,
      basePenalty * (1 - Math.min(0.84, fullBoundaryRelief * effAdopt + flwReliefBonus))
    );
    const policyB = Math.min(0.995, Math.exp(-policyPenalty));
    const policyMar = Math.min(0.992, baseMar + totalMarGain * effAdopt);
    const policyQ =
      Math.pow(policyMar, params.betaMarWeight) * Math.pow(policySurv, 1 - params.betaMarWeight);
    const policySjFsi = Math.pow(
      Math.pow(Math.max(1e-4, policyA), wA) *
        Math.pow(Math.max(1e-4, policyB), wB) *
        Math.pow(Math.max(1e-4, policyQ), wQ),
      1 / wSum
    );

    const horizonSpread = relCiHalfWidth * (1 + 0.18 * progress);
    const policyLo95 = Math.max(0.01, policySjFsi * (1 - horizonSpread));
    const policyHi95 = Math.min(0.998, policySjFsi * (1 + horizonSpread));

    const avoidedFlwShare = Math.max(0, (baseFlwFrac - policyFlwFrac) / Math.max(0.01, baseFlwFrac));
    const annualAvoidedTrueCostBn =
      result.totalTrueCostFlwBillionUsd * (avoidedFlwShare + fullBoundaryRelief * effAdopt * 0.22);

    return {
      year,
      baseSjFsi,
      policySjFsi,
      policyLo95,
      policyHi95,
      baseA,
      policyA,
      baseB,
      policyB,
      policyFlwPct: policyFlwFrac * 100,
      annualAvoidedTrueCostBn,
    };
  });
}

export const PolicySandboxPanel: React.FC<{
  result: RegionalResult;
  params: ModelParameters;
}> = ({ result, params }) => {
  const [activePolicies, setActivePolicies] = useState<Set<SandboxPolicyId>>(
    () => new Set<SandboxPolicyId>(['cold_chain_subsidy', 'retail_waste_regulation'])
  );
  const [intensity, setIntensity] = useState<number>(1.0);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [grayscale, setGrayscale] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const togglePolicy = (id: SandboxPolicyId) => {
    setActivePolicies((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyBundle = (ids: SandboxPolicyId[]) => {
    setActivePolicies(new Set(ids));
  };

  const timeline = useMemo(
    () => computeSandboxTimeline(result, params, activePolicies, intensity),
    [result, params, activePolicies, intensity]
  );

  const pt2050 = timeline[timeline.length - 1];
  const delta2050 = pt2050.policySjFsi - pt2050.baseSjFsi;
  const cumulativeAvoidedBn = useMemo(() => {
    // Trapezoidal integral of annual avoided True Cost across 2025-2050
    let sum = 0;
    for (let i = 1; i < timeline.length; i++) {
      const yrs = timeline[i].year - timeline[i - 1].year;
      sum += ((timeline[i].annualAvoidedTrueCostBn + timeline[i - 1].annualAvoidedTrueCostBn) / 2) * yrs;
    }
    return sum;
  }, [timeline]);

  const reachesCorridor2050 = pt2050.policyA >= 0.75 && pt2050.policyB >= 0.75;
  const inspectPt = timeline.find((p) => p.year === hoveredYear) ?? pt2050;

  // Editorial Monograph SVG geometry (860 x 386)
  const W = 860;
  const H = 386;
  const padX = 24;
  const pad = { top: 122, right: 32, bottom: 58, left: 54 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const xAt = (yr: number) => pad.left + ((yr - 2025) / 25) * plotW;
  const yAt = (v: number) => pad.top + (1 - Math.min(1, Math.max(0, v))) * plotH;

  const toLinePath = (getter: (p: HorizonPoint) => number) =>
    timeline
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(p.year).toFixed(1)} ${yAt(getter(p)).toFixed(1)}`)
      .join(' ');

  const ciPolygon = [
    ...timeline.map((p) => `${xAt(p.year).toFixed(1)},${yAt(p.policyHi95).toFixed(1)}`),
    ...[...timeline].reverse().map((p) => `${xAt(p.year).toFixed(1)},${yAt(p.policyLo95).toFixed(1)}`),
  ].join(' ');

  const deltaPolygon = [
    ...timeline.map((p) => `${xAt(p.year).toFixed(1)},${yAt(p.policySjFsi).toFixed(1)}`),
    ...[...timeline].reverse().map((p) => `${xAt(p.year).toFixed(1)},${yAt(p.baseSjFsi).toFixed(1)}`),
  ].join(' ');

  const endX = xAt(2050);
  const endY = yAt(pt2050.policySjFsi);
  const calloutW = 176;
  const calloutH = 34;
  const calloutX = endX - calloutW - 28;
  const calloutY = endY < pad.top + plotH * 0.45 ? endY + 20 : Math.max(pad.top + 10, endY - 52);

  return (
    <div className="space-y-5">
      {/* Header & Quick Bundles */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-4 border-b border-[#e2e8f0]">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#9a7332]">
            Interactive Counterfactual Simulator · 2025–2050 Horizon
          </p>
          <h2 className="text-base sm:text-lg font-semibold text-[#0f172a] mt-0.5">
            Policy Sandbox: Agricultural Intervention Portfolio ({result.region.name})
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Toggle agricultural, regulatory, and fiscal levers to simulate long-run SJ-FSI
            convergence through 2050 relative to the {params.pathway} baseline
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => applyBundle(['cold_chain_subsidy', 'phd_diet_vouchers', 'precision_fertilizer_water'])}
            className="px-2.5 py-1 bg-[#f9f8f4] border border-[#d6d3cb] text-[#0f172a] hover:border-[#b08d57] rounded-xs cursor-pointer"
          >
            LMIC Package
          </button>
          <button
            type="button"
            onClick={() =>
              applyBundle(['retail_waste_regulation', 'ruminant_externality_pricing', 'payt_municipal_organics'])
            }
            className="px-2.5 py-1 bg-[#f9f8f4] border border-[#d6d3cb] text-[#0f172a] hover:border-[#b08d57] rounded-xs cursor-pointer"
          >
            HIC Package
          </button>
          <button
            type="button"
            onClick={() => applyBundle(SANDBOX_POLICIES.map((p) => p.id))}
            className="px-2.5 py-1 bg-[#1d4e89] text-white hover:bg-[#163d6b] rounded-xs cursor-pointer"
          >
            Full Stack (6)
          </button>
          <button
            type="button"
            onClick={() => applyBundle([])}
            className="inline-flex items-center gap-1 px-2 py-1 bg-white border border-[#d6d3cb] text-[#475569] hover:text-[#0f172a] rounded-xs cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      {/* Policy Toggle Grid + Intensity Control */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {SANDBOX_POLICIES.map((pol) => {
          const isOn = activePolicies.has(pol.id);
          return (
            <button
              key={pol.id}
              type="button"
              onClick={() => togglePolicy(pol.id)}
              aria-pressed={isOn}
              className={`text-left p-3.5 rounded-xs border transition-colors cursor-pointer ${
                isOn
                  ? 'bg-[#f9f8f4] border-[#1d4e89] ring-1 ring-[#1d4e89]/20'
                  : 'bg-white border-[#d6d3cb] hover:bg-[#f9f8f4]/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#9a7332]">
                    {pol.category} · {pol.targetTag}
                  </div>
                  <div className="text-xs font-semibold text-[#0f172a] mt-0.5">{pol.title}</div>
                </div>
                <span
                  className={`mt-0.5 inline-flex items-center justify-center w-9 h-5 rounded-full transition-colors shrink-0 ${
                    isOn ? 'bg-[#1d4e89]' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs transform transition-transform ${
                      isOn ? 'translate-x-2' : '-translate-x-2'
                    }`}
                  />
                </span>
              </div>
              <p className="text-[11px] text-[#475569] leading-relaxed mt-2">{pol.mechanism}</p>
            </button>
          );
        })}
      </div>

      {/* Rollout Ambition Bar + Alabaster Outcome Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        <div className="p-3.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#9a7332]">
              <Sliders className="w-3 h-3" /> Rollout Ambition
            </span>
            <span className="font-mono font-bold text-[#0f172a]">{Math.round(intensity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.1}
            value={intensity}
            onChange={(e) => setIntensity(Number(e.target.value))}
            aria-label="Policy rollout ambition scale"
            className="w-full accent-[#1d4e89] mt-2 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-[#64748b] mt-1">
            <span>50% Moderate</span>
            <span>100% Standard</span>
            <span>150% Ambitious</span>
          </div>
        </div>

        <div className="p-3.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded-xs">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9a7332]">
            2050 Projected SJ-FSI
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-mono tabular-nums font-semibold text-[#1d4e89]">
              {pt2050.policySjFsi.toFixed(3)}
            </span>
            <span
              className={`text-xs font-mono tabular-nums font-semibold ${
                delta2050 >= 0 ? 'text-[#0f766e]' : 'text-[#9f1d35]'
              }`}
            >
              {delta2050 >= 0 ? '+' : ''}
              {delta2050.toFixed(3)} vs base
            </span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#475569] mt-0.5">
            A {(pt2050.policyA * 100).toFixed(0)}% · B {pt2050.policyB.toFixed(2)} · FLW{' '}
            {pt2050.policyFlwPct.toFixed(1)}%
          </div>
        </div>

        <div className="p-3.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded-xs">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9a7332]">
            Avoided True Cost (2025–2050)
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-2xl font-mono tabular-nums font-semibold text-[#0f766e]">
              ${cumulativeAvoidedBn >= 1000 ? `${(cumulativeAvoidedBn / 1000).toFixed(2)}T` : `${cumulativeAvoidedBn.toFixed(1)}B`}
            </span>
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">
            Cumulative externality savings ({activePolicies.size}/6 levers active)
          </div>
        </div>

        <div className="p-3.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded-xs">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#9a7332]">
            2050 Safe &amp; Just Corridor
          </div>
          <div
            className={`mt-1 text-lg font-mono font-semibold ${
              reachesCorridor2050 ? 'text-[#0f766e]' : 'text-[#b07d2b]'
            }`}
          >
            {reachesCorridor2050 ? 'Corridor Achieved' : 'In Transition'}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">
            Target: A ≥ 75% &amp; B ≥ 0.75 ({reachesCorridor2050 ? 'both satisfied' : 'add levers or ambition'})
          </div>
        </div>
      </div>

      {/* 300-DPI Editorial SVG Projection Chart (2025–2050) */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-mono text-[#64748b]">
            Hover any milestone node (2025–2050) to inspect Pillar A, Pillar B &amp; avoided FLW cost
          </span>
          <FigureExportToolbar
            svgRef={svgRef}
            filename={`veritroph_${result.region.code.toLowerCase()}_policy_sandbox_2025_2050`}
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
            kicker="VERITROPH 3.0  ·  POLICY SANDBOX PROJECTION (2025–2050)"
            title={`Long-Horizon SJ-FSI Impact: ${result.region.name} (${activePolicies.size} Active Levers)`}
            subtitle={`Logistic S-curve adoption at ${Math.round(intensity * 100)}% ambition vs. ${params.pathway} baseline · shaded 95% Bayesian CrI`}
            source="Source: VERITROPH 3.0 Dynamic Policy Counterfactual Engine (2025–2050)"
            methodology="White-centered milestones · 300 DPI"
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
            A. Projected SJ-FSI Convergence (2025–2050) Under Selected Agricultural Interventions
          </text>

          {/* Unified Top-Center Legend Box */}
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
              { x: pad.left + 12, color: EDITORIAL_PALETTE.prussianBlue, dash: undefined, label: 'Policy Sandbox SJ-FSI (±95% CI)', marker: true },
              { x: pad.left + 214, color: EDITORIAL_PALETTE.terracotta, dash: '4 3', label: `${params.pathway} Baseline`, marker: false },
              { x: pad.left + 332, color: EDITORIAL_PALETTE.emeraldTeal, dash: '3 2.5', label: '0.75 Safe & Just Target', marker: false },
              { x: pad.left + 496, color: EDITORIAL_PALETTE.velvetPlum, dash: undefined, label: 'Policy Pillar A', marker: false },
              { x: pad.left + 606, color: EDITORIAL_PALETTE.burnishedGold, dash: undefined, label: 'Policy Pillar B', marker: false },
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

          {/* Light Horizontal Gridlines */}
          {[0, 0.25, 0.5, 0.75, 1.0].map((v) => (
            <g key={v}>
              {v > 0 && (
                <line
                  x1={pad.left}
                  y1={yAt(v)}
                  x2={W - pad.right}
                  y2={yAt(v)}
                  stroke={v === 0.75 ? EDITORIAL_PALETTE.emeraldTeal : EDITORIAL_PALETTE.gridLight}
                  strokeWidth={v === 0.75 ? 1.15 : 0.7}
                  strokeDasharray={v === 0.75 ? '4 3' : undefined}
                />
              )}
              <text
                x={pad.left - 8}
                y={yAt(v) + 3}
                textAnchor="end"
                fill={v === 0.75 ? EDITORIAL_PALETTE.emeraldTeal : EDITORIAL_PALETTE.subtitleSlate}
                fontFamily={EDITORIAL_FONTS.mono}
                fontSize={8.5}
                fontWeight={v === 0.75 ? 700 : 400}
              >
                {v.toFixed(2)}
              </text>
            </g>
          ))}

          {/* X-Axis Year Ticks (2025..2050) */}
          {[2025, 2030, 2035, 2040, 2045, 2050].map((yr) => (
            <g key={yr}>
              <line
                x1={xAt(yr)}
                y1={H - pad.bottom}
                x2={xAt(yr)}
                y2={H - pad.bottom + 4}
                stroke={EDITORIAL_PALETTE.spineSlate}
                strokeWidth={0.85}
              />
              <text
                x={xAt(yr)}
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

          {/* Left & Bottom Spines Only */}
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

          {/* Y-Axis Title */}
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
            Projected SJ-FSI Score (0–1)
          </text>

          {/* Policy Gain Dividend Area & 95% CrI Ribbon */}
          <polygon points={ciPolygon} fill="rgba(29, 78, 137, 0.11)" />
          {activePolicies.size > 0 && (
            <polygon points={deltaPolygon} fill="rgba(15, 118, 110, 0.14)" />
          )}

          {/* Policy Pillar A & B secondary trajectories */}
          <path
            d={toLinePath((p) => p.policyA)}
            fill="none"
            stroke={EDITORIAL_PALETTE.velvetPlum}
            strokeWidth={1.15}
            strokeOpacity={0.7}
          />
          <path
            d={toLinePath((p) => p.policyB)}
            fill="none"
            stroke={EDITORIAL_PALETTE.burnishedGold}
            strokeWidth={1.15}
            strokeOpacity={0.75}
          />

          {/* Baseline SJ-FSI (Dashed Warm Terracotta) */}
          <path
            d={toLinePath((p) => p.baseSjFsi)}
            fill="none"
            stroke={EDITORIAL_PALETTE.terracotta}
            strokeWidth={1.75}
            strokeDasharray="5 3.5"
          />

          {/* Policy Sandbox SJ-FSI (Solid Royal Prussian Blue) */}
          <path
            d={toLinePath((p) => p.policySjFsi)}
            fill="none"
            stroke={EDITORIAL_PALETTE.prussianBlue}
            strokeWidth={2.5}
          />

          {/* White-Centered Milestone Nodes */}
          {timeline.map((pt) => {
            const isHov = hoveredYear === pt.year;
            return (
              <g
                key={pt.year}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredYear(pt.year)}
                onMouseLeave={() => setHoveredYear(null)}
              >
                <circle
                  cx={xAt(pt.year)}
                  cy={yAt(pt.baseSjFsi)}
                  r={isHov ? 3.8 : 2.6}
                  fill="#ffffff"
                  stroke={EDITORIAL_PALETTE.terracotta}
                  strokeWidth={1.4}
                />
                <circle
                  cx={xAt(pt.year)}
                  cy={yAt(pt.policySjFsi)}
                  r={isHov ? 5.2 : 3.8}
                  fill="#ffffff"
                  stroke={isHov ? EDITORIAL_PALETTE.obsidian : EDITORIAL_PALETTE.prussianBlue}
                  strokeWidth={isHov ? 2.2 : 1.7}
                />
              </g>
            );
          })}

          {/* Whitespace Callout Pill pointing to 2050 Outcome */}
          <EditorialCalloutPill
            boxX={calloutX}
            boxY={calloutY}
            boxW={calloutW}
            boxH={calloutH}
            targetX={endX}
            targetY={endY}
            title={`2050 Sandbox: ${pt2050.policySjFsi.toFixed(3)}`}
            detail={`Net ${delta2050 >= 0 ? '+' : ''}${delta2050.toFixed(3)} vs ${params.pathway} (${pt2050.baseSjFsi.toFixed(3)})`}
            accentColor={EDITORIAL_PALETTE.prussianBlue}
          />
        </svg>

        <div className="mt-2 px-3.5 py-2 bg-[#f9f8f4] border border-[#d6d3cb] rounded-xs flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-[#0f172a]">
          <span>
            Year {inspectPt.year}: Sandbox SJ-FSI <strong>{inspectPt.policySjFsi.toFixed(3)}</strong> [
            {inspectPt.policyLo95.toFixed(3)}–{inspectPt.policyHi95.toFixed(3)}] vs Base{' '}
            {inspectPt.baseSjFsi.toFixed(3)}
          </span>
          <span className="text-[#475569]">
            A {(inspectPt.policyA * 100).toFixed(0)}% · B {inspectPt.policyB.toFixed(2)} · Avoided
            True Cost ${inspectPt.annualAvoidedTrueCostBn.toFixed(1)}B/yr
          </span>
        </div>
      </div>
    </div>
  );
};
