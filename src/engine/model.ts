import {
  BOUNDARIES,
  BOUNDARY_IDS,
  COMMODITIES,
  COMMODITY_ORDER,
  NUTRIENTS,
  NUTRIENT_IDS,
  PHYSICAL_MRIO_A,
  REGIONS,
  REGION_ORDER,
  STAGES,
  getBilateralTradeSpec,
  getProducerProfile,
} from './referenceData';
import {
  BayesianStagePosterior,
  BilateralOriginFlow,
  BoundaryId,
  CommodityId,
  CommodityResult,
  CustomRegionOverride,
  LambdaSensitivityResult,
  ModelParameters,
  MrioComputation,
  NutrientId,
  PathwayId,
  PolicyCounterfactualResult,
  PolicyRecommendation,
  ProducerOriginCode,
  RegionCode,
  RegionalResult,
  SensitivityCell,
  SensitivityStageRow,
  ShockForecastResult,
  SparseSurveyPoint,
  StageFlowResult,
  StageIndex,
  StagePanelRow,
  TimeSeriesPoint,
} from './types';

export interface ComputeExtras {
  extraSurveys?: Partial<Record<RegionCode, SparseSurveyPoint[]>>;
  customOverrides?: Partial<Record<RegionCode, CustomRegionOverride>>;
}

export function invertMatrix(matrix: number[][]): number[][] {
  const n = matrix.length;
  const aug: number[][] = matrix.map((row, i) => {
    const idRow = Array.from({ length: n }, (_, j) => (i === j ? 1 : 0));
    return [...row, ...idRow];
  });

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > maxVal) {
        maxVal = Math.abs(aug[r][col]);
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }

    const pivot = aug[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] /= pivot;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (Math.abs(factor) < 1e-15) continue;
      for (let j = 0; j < 2 * n; j++) {
        aug[r][j] -= factor * aug[col][j];
      }
    }
  }

  return aug.map((row) => row.slice(n));
}

export function computeBaseMrio(): {
  A: number[][];
  L: number[][];
  upstreamIntensityPerTonne: Record<BoundaryId, Record<CommodityId, number>>;
} {
  const n = COMMODITY_ORDER.length;
  const iMinusA: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0) - PHYSICAL_MRIO_A[i][j])
  );
  const L = invertMatrix(iMinusA);

  const upstreamIntensityPerTonne = {} as Record<BoundaryId, Record<CommodityId, number>>;
  for (const b of BOUNDARY_IDS) {
    const eVec = COMMODITY_ORDER.map((cid) => COMMODITIES[cid].directIntensity[b]);
    const rec = {} as Record<CommodityId, number>;
    for (let j = 0; j < n; j++) {
      let sum = 0;
      for (let i = 0; i < n; i++) {
        sum += eVec[i] * L[i][j];
      }
      rec[COMMODITY_ORDER[j]] = sum;
    }
    upstreamIntensityPerTonne[b] = rec;
  }

  return { A: PHYSICAL_MRIO_A, L, upstreamIntensityPerTonne };
}

const CACHED_MRIO = computeBaseMrio();

function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function inverseNormalApprox(p: number): number {
  const clamped = Math.min(0.999, Math.max(0.001, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2,
    -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return (
    -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

export function computeAffordability(
  meanIncome: number,
  gini: number,
  phdCost: number,
  theta: number
): number {
  const sigma = Math.max(0.25, Math.SQRT2 * inverseNormalApprox((gini + 1) / 2));
  const mu = Math.log(Math.max(100, meanIncome)) - 0.5 * sigma * sigma;
  const requiredIncome = phdCost / Math.max(0.15, theta);
  const z = (Math.log(Math.max(1, requiredIncome)) - mu) / sigma;
  return Math.min(0.998, Math.max(0.01, 1 - normalCdf(z)));
}

/**
 * Temporal scaling factors relative to 2026 baseline under SSP2, SSP5, or Safe & Just pathways.
 * Smoothly models historical 2015-2025 evolution and 2027-2035 projections.
 */
function getTemporalModifiers(year: number, pathway: PathwayId, incomeGroup: string) {
  const dt = year - 2026; // negative for history (2015..2025), positive for projections (2027..2035)
  if (dt <= 0) {
    // Historical trajectory (2015->2026): slight income growth, rising PHD costs post-2021, slightly higher historical losses
    const histScale = dt / 11; // -1 at 2015, 0 at 2026
    return {
      incomeMult: Math.max(0.74, 1 + histScale * (incomeGroup === 'High' ? 0.12 : 0.22)),
      phdCostMult: Math.max(0.78, 1 + histScale * 0.18),
      animalDietMult: Math.max(0.86, 1 + histScale * (incomeGroup === 'High' ? -0.04 : 0.12)),
      stageLossMult: Math.min(1.16, 1 - histScale * 0.09),
      marDelta: histScale * 0.035,
    };
  }

  // Projections (2027..2035): dt in [1..9]
  const frac = dt / 9; // 0 at 2026, 1 at 2035
  if (pathway === 'SSP5') {
    // Fossil-fueled growth: higher income, severe climate food inflation, higher meat consumption, worse waste
    return {
      incomeMult: 1 + frac * (incomeGroup === 'High' ? 0.22 : 0.34),
      phdCostMult: 1 + frac * 0.28,
      animalDietMult: 1 + frac * (incomeGroup === 'High' ? 0.10 : 0.28),
      stageLossMult: 1 + frac * 0.11,
      marDelta: -frac * 0.015,
    };
  }
  if (pathway === 'SAFE_JUST') {
    // EAT-Lancet Safe & Just Transition: steady inclusive income, cold-chain + SDG 12.3 halving, plant shift
    return {
      incomeMult: 1 + frac * (incomeGroup === 'High' ? 0.14 : 0.32),
      phdCostMult: 1 - frac * 0.08,
      animalDietMult: 1 - frac * (incomeGroup === 'High' ? 0.38 : 0.12),
      stageLossMult: 1 - frac * 0.36,
      marDelta: frac * 0.075,
    };
  }
  // SSP2 Middle of the Road
  return {
    incomeMult: 1 + frac * (incomeGroup === 'High' ? 0.13 : 0.24),
    phdCostMult: 1 + frac * 0.11,
    animalDietMult: 1 + frac * (incomeGroup === 'High' ? -0.03 : 0.11),
    stageLossMult: 1 - frac * 0.06,
    marDelta: frac * 0.025,
  };
}

function computeShockForecast(
  region: RegionalResult['region'],
  params: ModelParameters,
  coldChainCostMitigation: number,
  temporalIncomeMult: number,
  temporalPhdMult: number
): ShockForecastResult {
  const fertilizerPassThroughPct =
    params.dapFertilizerShockPct * (0.14 + 0.24 * region.fertilizerImportDep);

  const climateYieldImpactPct =
    Math.abs(Math.min(0, params.elNinoYieldAnomalyPct)) * (0.38 + 0.52 * region.elNinoExposure);

  const fxPassThroughPct =
    params.fxDepreciationPct * (0.16 + 0.42 * region.cerealImportDep + 0.18 * region.fertilizerImportDep);

  const rawInflationPct = fertilizerPassThroughPct + climateYieldImpactPct + fxPassThroughPct;
  const phdCostInflationPct = Math.max(-15, rawInflationPct - coldChainCostMitigation);

  const baselinePhdCostUsd = region.phdAnnualCostUsd * temporalPhdMult;
  const shockedPhdCostUsd = baselinePhdCostUsd * (1 + phdCostInflationPct / 100);
  const effIncome = region.meanDisposableIncomeUsd * temporalIncomeMult;

  const baselineAffordability = computeAffordability(
    effIncome,
    region.incomeGini,
    baselinePhdCostUsd,
    params.thetaAffordabilityCap
  );

  const shockedAffordability = computeAffordability(
    effIncome,
    region.incomeGini,
    shockedPhdCostUsd,
    params.thetaAffordabilityCap
  );

  const newlyUnaffordableMillions = Math.max(
    0,
    (baselineAffordability - shockedAffordability) * region.populationMillions
  );

  const structuralVuln =
    0.36 * region.fertilizerImportDep +
    0.34 * region.cerealImportDep +
    0.30 * region.elNinoExposure;
  const activeStress = Math.min(1, Math.max(0, phdCostInflationPct / 35));
  const vulnerabilityIndex = Math.min(100, Math.round((structuralVuln * 55 + activeStress * 45) * 10) / 10);

  const riskClassification: ShockForecastResult['riskClassification'] =
    vulnerabilityIndex >= 70
      ? 'Severe'
      : vulnerabilityIndex >= 50
      ? 'Elevated'
      : vulnerabilityIndex >= 30
      ? 'Moderate'
      : 'Low';

  const leadTimeMonths = region.cerealImportDep > 0.4 ? 3 : 5;

  return {
    baselinePhdCostUsd,
    shockedPhdCostUsd,
    phdCostInflationPct,
    fertilizerPassThroughPct,
    climateYieldImpactPct,
    fxPassThroughPct,
    baselineAffordability,
    shockedAffordability,
    newlyUnaffordableMillions,
    leadTimeMonths,
    vulnerabilityIndex,
    riskClassification,
  };
}

function computeBayesianPosteriors(
  region: RegionalResult['region'],
  stageMeans: number[],
  extraPoints: SparseSurveyPoint[] = []
): BayesianStagePosterior[] {
  const combinedSurveys = [...region.sparseSurveys, ...extraPoints];

  return STAGES.map((stage) => {
    const priorMean = stageMeans[stage.index];
    const priorStrength = 18;
    const obs = combinedSurveys.filter((pt) => pt.stage === stage.index);

    const totalObsN = obs.reduce((acc, o) => acc + o.sampleSize, 0);
    const obsWeightedMean =
      totalObsN > 0
        ? obs.reduce((acc, o) => acc + o.observedPct * o.sampleSize, 0) / totalObsN
        : priorMean;

    const shrinkageWeight = totalObsN / (totalObsN + priorStrength);
    const posteriorMean =
      (1 - shrinkageWeight) * priorMean + shrinkageWeight * obsWeightedMean;

    const effN = priorStrength + totalObsN;
    const variance = ((posteriorMean * (1 - posteriorMean)) / (effN + 1)) * 1.45;
    const sd = Math.sqrt(Math.max(1e-6, variance));

    const ciLow = Math.max(0.004, posteriorMean - 1.96 * sd);
    const ciHigh = Math.min(0.45, posteriorMean + 1.96 * sd);

    return {
      stageIndex: stage.index,
      stageLabel: stage.label,
      silo: stage.silo,
      priorMeanPct: priorMean * 100,
      observedPoints: obs,
      posteriorMeanPct: posteriorMean * 100,
      ciLow95Pct: ciLow * 100,
      ciHigh95Pct: ciHigh * 100,
      effectiveSampleSize: effN,
      shrinkageWeight,
    };
  });
}

/**
 * Bilateral Cross-Border Multi-Regional MRIO (L_{r,s}) Footprint Tracer:
 * Decomposes the active consuming region's embodied FLW GHG, cropland, and blue water
 * back to producing origin countries (including Brazil, Ukraine/Black Sea, India, USA, EU, Domestic).
 */
function computeBilateralFlows(
  regionCode: RegionCode,
  commodities: CommodityResult[]
): BilateralOriginFlow[] {
  const tradeSpec = getBilateralTradeSpec(regionCode);
  const accMap = new Map<
    ProducerOriginCode,
    { ghgKt: number; croplandKha: number; waterMm3: number; comms: Set<string> }
  >();

  let totalGhgKt = 0;
  let totalCroplandKha = 0;

  for (const comm of commodities) {
    const bucket: 'staples' | 'produce' | 'animal_feed' =
      comm.group === 'Animal-Source'
        ? 'animal_feed'
        : comm.group === 'Nutrient-Dense Plant'
        ? 'produce'
        : 'staples';

    const ghgKt = comm.embodiedFlwFootprint.ghg / 1e6;
    const croplandKha = comm.embodiedFlwFootprint.cropland / 1e7;
    const waterMm3 = comm.embodiedFlwFootprint.blueWater / 1e6;

    totalGhgKt += ghgKt;
    totalCroplandKha += croplandKha;

    for (const [origin, share] of tradeSpec[bucket]) {
      const entry = accMap.get(origin) ?? {
        ghgKt: 0,
        croplandKha: 0,
        waterMm3: 0,
        comms: new Set<string>(),
      };
      const originProf = getProducerProfile(origin);
      entry.ghgKt += ghgKt * share;
      entry.croplandKha += croplandKha * share;
      entry.waterMm3 += waterMm3 * share * originProf.waterStressMultiplier;
      if (share >= 0.1) entry.comms.add(comm.shortLabel);
      accMap.set(origin, entry);
    }
  }

  const flows: BilateralOriginFlow[] = [];
  for (const [originCode, vals] of accMap.entries()) {
    const prof = getProducerProfile(originCode);
    flows.push({
      originCode,
      originName: prof.name,
      isDomestic: originCode === regionCode,
      primaryCommodities: Array.from(vals.comms).slice(0, 3).join(', ') || 'Mixed basket',
      embodiedGhgKt: vals.ghgKt,
      embodiedCroplandKha: vals.croplandKha,
      embodiedBlueWaterMm3: vals.waterMm3,
      deforestationRiskIndex: prof.deforestationRisk,
      waterStressMultiplier: prof.waterStressMultiplier,
      shareOfFlwGhgPct: (vals.ghgKt / Math.max(1e-6, totalGhgKt)) * 100,
      shareOfFlwCroplandPct: (vals.croplandKha / Math.max(1e-6, totalCroplandKha)) * 100,
    });
  }

  return flows.sort((a, b) => b.embodiedCroplandKha - a.embodiedCroplandKha);
}

/**
 * True Cost Accounting Policy Recommendation Engine:
 * Analyzes market-vs-true-price wedges (Environmental, Dietary Health DALY, Wage Gap),
 * stage-loss concentration, and affordability shortfalls to synthesize ranked, quantified
 * intervention strategies with direct simulator apply patches.
 */
function computePolicyRecommendations(
  region: RegionalResult['region'],
  commodities: CommodityResult[],
  stages: StageFlowResult[],
  pillarAffordability: number,
  pillarBoundaries: number,
  totalTrueCostFlwBillionUsd: number,
  totalMarketValueFlwBillionUsd: number,
  params: ModelParameters
): PolicyRecommendation[] {
  const recs: PolicyRecommendation[] = [];

  // Aggregate externality wedges weighted by waste mass
  const totalEnvFlwB =
    commodities.reduce((acc, c) => acc + c.wasteMassKt * c.envShadowCostKg, 0) / 1000;
  const totalHealthFlwB =
    commodities.reduce((acc, c) => acc + c.wasteMassKt * Math.max(0, c.healthShadowCostKg), 0) / 1000;
  const totalWageFlwB =
    commodities.reduce((acc, c) => acc + c.wasteMassKt * c.wageGapCostKg, 0) / 1000;

  const beefComm = commodities.find((c) => c.commodityId === 'beef')!;
  const beefDeltaKg = beefComm.truePriceKg - beefComm.marketPriceKg;
  const preRetailShare =
    (stages[0].wasteMassKt + stages[1].wasteMassKt + stages[2].wasteMassKt) /
    Math.max(1e-6, stages.reduce((a, s) => a + s.wasteMassKt, 0));
  const retailHhShare = 1 - preRetailShare;

  // 1. Cold-Chain & Hermetic Storage Subsidies (highest impact where cold-chain gap & pre-retail loss are high)
  const coldChainGap = 1 - region.coldChainIndex;
  if (coldChainGap > 0.15 || preRetailShare > 0.45) {
    const costB = Math.max(0.18, region.currentAgSubsidiesBillionUsd * 0.30);
    const avoidedB = totalTrueCostFlwBillionUsd * (0.14 + 0.18 * coldChainGap);
    recs.push({
      id: 'cold_chain_subsidy',
      rank: 0,
      title: 'Solar Cold-Chain & Hermetic Storage Subsidies',
      instrument: 'Redirect 30% of fertilizer subsidies -> post-harvest storage grants',
      targetExternalities: 'Pre-retail micronutrient loss + embodied cropland/water',
      rationale: `${(preRetailShare * 100).toFixed(0)}% of ${region.name}'s food loss occurs pre-retail with only ${Math.round(
        region.coldChainIndex * 100
      )}% cold-chain coverage. Cutting S2 storage losses delivers rapid nutrient and climate savings.`,
      tcaTriggerValue: `Pre-retail FLW = ${(preRetailShare * 100).toFixed(0)}% · Cold-chain gap = ${Math.round(
        coldChainGap * 100
      )}%`,
      estimatedAnnualCostBillionUsd: costB,
      avoidedTrueCostBillionUsd: avoidedB,
      estimatedDeltaSjFsi: Number((0.025 + 0.045 * coldChainGap).toFixed(3)),
      bcr: avoidedB / Math.max(0.05, costB),
      priority: coldChainGap > 0.45 ? 'Immediate' : 'High',
      applyPatch: {
        coldChainInvestmentPct: 70,
        subsidyShiftToColdChainPct: 30,
        stageMultipliers: [0.88, 0.62, 0.92, 0.88, 0.96],
      },
    });
  }

  // 2. Ruminant True-Cost Tax Shift -> Legume & Horticulture Rebate
  if (beefDeltaKg > 3.5 || pillarBoundaries < 0.72) {
    const costB = Math.max(0.25, region.currentAgSubsidiesBillionUsd * 0.25);
    const avoidedB = totalEnvFlwB * 0.34 + totalHealthFlwB * 0.42;
    recs.push({
      id: 'ruminant_tax_legume_shift',
      rank: 0,
      title: 'Ruminant Externality Fee + Legume/Produce Subsidy Shift',
      instrument: 'Revenue-neutral fiscal shift from high-GHG beef to N-fixing pulses & greens',
      targetExternalities: `Embodied GHG ($${totalEnvFlwB.toFixed(2)}B) + Diet DALY burden ($${totalHealthFlwB.toFixed(2)}B)`,
      rationale: `Beef carries a +$${beefDeltaKg.toFixed(2)}/kg hidden shadow-price wedge (${beefComm.trueCostRatio.toFixed(
        1
      )}× retail price), whereas legumes and leafy greens generate net protective health credits. Repricing closes planetary boundary overshoot.`,
      tcaTriggerValue: `Beef TCA wedge = +$${beefDeltaKg.toFixed(2)}/kg · Safe Pillar B = ${pillarBoundaries.toFixed(2)}`,
      estimatedAnnualCostBillionUsd: costB,
      avoidedTrueCostBillionUsd: Math.max(0.35, avoidedB),
      estimatedDeltaSjFsi: Number((0.028 + (1 - pillarBoundaries) * 0.08).toFixed(3)),
      bcr: Math.max(0.35, avoidedB) / Math.max(0.05, costB),
      priority: pillarBoundaries < 0.65 ? 'Immediate' : 'High',
      applyPatch: {
        subsidyShiftToLegumesPct: 30,
        carbonShadowPriceUsd: Math.max(params.carbonShadowPriceUsd, 215),
      },
    });
  }

  // 3. Targeted Planetary Health Diet Vouchers (Just Affordability lever)
  if (pillarAffordability < 0.82) {
    const unaffordablePct = (1 - pillarAffordability) * 100;
    const costB = Math.max(0.22, region.currentAgSubsidiesBillionUsd * 0.25);
    const avoidedB = Math.max(0.4, totalTrueCostFlwBillionUsd * 0.16 + (unaffordablePct / 100) * 1.4);
    recs.push({
      id: 'phd_vouchers',
      rank: 0,
      title: 'Targeted Planetary Health Diet (PHD) Vouchers',
      instrument: 'Conditional fresh-produce & pulse vouchers funded by input subsidy reform',
      targetExternalities: 'Micronutrient stunting DALYs + affordability shortfall',
      rationale: `${unaffordablePct.toFixed(1)}% of households in ${region.name} cannot afford a healthy diet within the ${Math.round(
        params.thetaAffordabilityCap * 100
      )}% income cap. Direct vouchers lift Pillar 1 (Just) without inflating ecological footprints.`,
      tcaTriggerValue: `Unaffordable share = ${unaffordablePct.toFixed(1)}% · Affordability A = ${pillarAffordability.toFixed(2)}`,
      estimatedAnnualCostBillionUsd: costB,
      avoidedTrueCostBillionUsd: avoidedB,
      estimatedDeltaSjFsi: Number((0.032 + (1 - pillarAffordability) * 0.095).toFixed(3)),
      bcr: avoidedB / Math.max(0.05, costB),
      priority: pillarAffordability < 0.55 ? 'Immediate' : 'High',
      applyPatch: {
        subsidyShiftToDietVouchersPct: 30,
        subsidyShiftToLegumesPct: 20,
      },
    });
  }

  // 4. Retail Date-Labeling & Household Waste Pricing (crucial for high-income / urban systems)
  if (retailHhShare > 0.38 || region.incomeGroup === 'High') {
    const costB = Math.max(0.15, totalMarketValueFlwBillionUsd * 0.04);
    const avoidedB = totalTrueCostFlwBillionUsd * (retailHhShare * 0.42);
    recs.push({
      id: 'retail_household_mandate',
      rank: 0,
      title: 'Standardized Date-Labeling & Pay-As-You-Throw Organics',
      instrument: 'Mandatory retail markdown/donation rules + municipal food-waste pricing',
      targetExternalities: `S4–S5 downstream waste (${(retailHhShare * 100).toFixed(0)}% of total FLW)`,
      rationale: `${(retailHhShare * 100).toFixed(0)}% of ${region.name}'s waste occurs at retail and household stages where upstream embodied GHG and water are already sunk. Cutting S4–S5 waste halves total externality load.`,
      tcaTriggerValue: `S4+S5 share = ${(retailHhShare * 100).toFixed(0)}% · Hidden FLW cost = $${totalTrueCostFlwBillionUsd.toFixed(2)}B`,
      estimatedAnnualCostBillionUsd: costB,
      avoidedTrueCostBillionUsd: avoidedB,
      estimatedDeltaSjFsi: Number((0.022 + retailHhShare * 0.055).toFixed(3)),
      bcr: avoidedB / Math.max(0.05, costB),
      priority: retailHhShare > 0.55 ? 'Immediate' : 'Strategic',
      applyPatch: {
        stageMultipliers: [0.92, 0.9, 0.88, 0.55, 0.55],
      },
    });
  }

  // 5. Living-Wage Supply-Chain Floor (when embodied wage gap is a major TCA driver)
  if (totalWageFlwB > 0.25 && params.includeWageGap) {
    const costB = Math.max(0.18, totalWageFlwB * 0.55);
    const avoidedB = totalWageFlwB * 1.35;
    recs.push({
      id: 'living_wage_floor',
      rank: 0,
      title: 'Farmgate Living-Wage Floor & Cooperative Procurement',
      instrument: 'Public procurement price floors + living-wage certification in export chains',
      targetExternalities: `Embodied living-wage gap ($${totalWageFlwB.toFixed(2)}B/yr wasted labor value)`,
      rationale: `Underpaid agricultural labor accounts for $${totalWageFlwB.toFixed(
        2
      )}B/yr in hidden social costs embedded in ${region.name}'s food losses. Closing the living-wage gap raises rural household affordability directly.`,
      tcaTriggerValue: `Embodied Wage Gap Ψ = $${totalWageFlwB.toFixed(2)}B/yr`,
      estimatedAnnualCostBillionUsd: costB,
      avoidedTrueCostBillionUsd: avoidedB,
      estimatedDeltaSjFsi: 0.024,
      bcr: avoidedB / Math.max(0.05, costB),
      priority: 'Strategic',
      applyPatch: {
        subsidyShiftToLegumesPct: 20,
        subsidyShiftToDietVouchersPct: 20,
      },
    });
  }

  return recs
    .sort((a, b) => b.estimatedDeltaSjFsi * Math.min(8, b.bcr) - a.estimatedDeltaSjFsi * Math.min(8, a.bcr))
    .slice(0, 4)
    .map((r, idx) => ({ ...r, rank: idx + 1 }));
}

function evaluateCoreMetrics(
  region: RegionalResult['region'],
  params: ModelParameters,
  stageScaleOverrides: [number, number, number, number, number],
  customOverride: CustomRegionOverride | undefined,
  temporal: ReturnType<typeof getTemporalModifiers>,
  shockForecast: ShockForecastResult
) {
  const pop = region.populationMillions * 1e6;
  const coldChainClosure = (params.coldChainInvestmentPct / 100) * (1 - region.coldChainIndex);

  const boundaryShadowPrices: Record<BoundaryId, number> = {
    ghg: params.carbonShadowPriceUsd / 1000,
    cropland: BOUNDARIES.find((b) => b.id === 'cropland')!.defaultShadowPrice,
    blueWater: BOUNDARIES.find((b) => b.id === 'blueWater')!.defaultShadowPrice,
    npRunoff: BOUNDARIES.find((b) => b.id === 'npRunoff')!.defaultShadowPrice,
    biodiversity: BOUNDARIES.find((b) => b.id === 'biodiversity')!.defaultShadowPrice,
    novelEntities: BOUNDARIES.find((b) => b.id === 'novelEntities')!.defaultShadowPrice,
    oceanAcidification: BOUNDARIES.find((b) => b.id === 'oceanAcidification')!.defaultShadowPrice,
    aerosolLoading: BOUNDARIES.find((b) => b.id === 'aerosolLoading')!.defaultShadowPrice,
    ozoneDepletion: BOUNDARIES.find((b) => b.id === 'ozoneDepletion')!.defaultShadowPrice,
  };

  const commodities: CommodityResult[] = COMMODITY_ORDER.map((cid) => {
    const comm = COMMODITIES[cid];
    const baseLambdas = region.stageLossBase[cid];

    const stageLambdas: [number, number, number, number, number] = [0, 1, 2, 3, 4].map(
      (k) => {
        const customMean = customOverride?.stageLossMeanOverride?.[k as StageIndex];
        let lam = (customMean !== undefined ? customMean : baseLambdas[k]) *
          params.stageMultipliers[k] *
          temporal.stageLossMult *
          stageScaleOverrides[k];

        if (k === 1) {
          lam *= 1 - 0.55 * coldChainClosure * comm.coldChainSensitivity;
        } else if (k === 3) {
          lam *= 1 - 0.25 * coldChainClosure * comm.coldChainSensitivity;
        }
        return Math.min(0.45, Math.max(0.002, lam));
      }
    ) as [number, number, number, number, number];

    const survivalRate = stageLambdas.reduce((acc, l) => acc * (1 - l), 1);

    const baseKg =
      customOverride?.consumedKgPerCapita?.[cid] !== undefined
        ? customOverride.consumedKgPerCapita[cid]!
        : region.consumedKgPerCapita[cid];
    const dietMult = comm.group === 'Animal-Source' ? temporal.animalDietMult : 1.0;
    const consumedMassKt = (baseKg * dietMult * pop) / 1e6;
    const grossMassKt = consumedMassKt / survivalRate;

    const stageWasteKt: [number, number, number, number, number] = [0, 0, 0, 0, 0];
    let runningSurvival = 1;
    for (let k = 0; k < 5; k++) {
      stageWasteKt[k] = grossMassKt * stageLambdas[k] * runningSurvival;
      runningSurvival *= 1 - stageLambdas[k];
    }
    const wasteMassKt = stageWasteKt.reduce((a, b) => a + b, 0);

    const embodiedFlwFootprint = {} as Record<BoundaryId, number>;
    const embodiedTotalFootprint = {} as Record<BoundaryId, number>;
    for (const b of BOUNDARY_IDS) {
      const intensityPerTonne = CACHED_MRIO.upstreamIntensityPerTonne[b][cid];
      embodiedFlwFootprint[b] = wasteMassKt * 1000 * intensityPerTonne;
      embodiedTotalFootprint[b] = grossMassKt * 1000 * intensityPerTonne;
    }

    const shockPriceMultiplier =
      1 +
      (shockForecast.fertilizerPassThroughPct * comm.fertilizerSensitivity +
        shockForecast.climateYieldImpactPct * 0.7 +
        shockForecast.fxPassThroughPct * 0.65) /
        100;

    const basePrice =
      customOverride?.marketPriceKg?.[cid] !== undefined
        ? customOverride.marketPriceKg[cid]!
        : comm.baseMarketPriceKg * region.priceLevelIndex;
    const marketPriceKg = basePrice * shockPriceMultiplier;

    let envShadowCostKg = 0;
    for (const b of BOUNDARY_IDS) {
      const intensityPerKg = CACHED_MRIO.upstreamIntensityPerTonne[b][cid] / 1000;
      envShadowCostKg += boundaryShadowPrices[b] * intensityPerKg;
    }

    const healthShadowCostKg = params.includeHealthExternalities
      ? (region.vslyUsd * comm.dalyPerKg) / 100
      : 0;

    const commIdx = COMMODITY_ORDER.indexOf(cid);
    const leontiefColSum = CACHED_MRIO.L.reduce((acc, row) => acc + row[commIdx], 0);
    const wageGapCostKg = params.includeWageGap
      ? comm.baseWageGapKg * region.wageGapMultiplier * (0.7 + 0.3 * leontiefColSum)
      : 0;

    const truePriceKg = Math.max(
      0.15,
      marketPriceKg + envShadowCostKg + healthShadowCostKg + wageGapCostKg
    );

    const trueCostRatio = truePriceKg / Math.max(0.05, marketPriceKg);
    const totalTrueCostFlwMillionUsd = wasteMassKt * truePriceKg;

    const nutrientLosses = {} as Record<NutrientId, number>;
    for (const n of NUTRIENT_IDS) {
      nutrientLosses[n] = comm.edibleFraction * comm.nutrientsPerTonne[n] * (wasteMassKt * 1000);
    }

    return {
      commodityId: cid,
      label: comm.label,
      shortLabel: comm.shortLabel,
      group: comm.group,
      consumedMassKt,
      grossMassKt,
      wasteMassKt,
      survivalRate,
      flwShareOfGross: wasteMassKt / grossMassKt,
      stageLambdas,
      stageWasteKt,
      embodiedFlwFootprint,
      embodiedTotalFootprint,
      marketPriceKg,
      envShadowCostKg,
      healthShadowCostKg,
      wageGapCostKg,
      truePriceKg,
      trueCostRatio,
      totalTrueCostFlwMillionUsd,
      nutrientLosses,
    };
  });

  const totalConsumedKt = commodities.reduce((a, c) => a + c.consumedMassKt, 0);
  const totalGrossKt = commodities.reduce((a, c) => a + c.grossMassKt, 0);
  const totalFlwKt = commodities.reduce((a, c) => a + c.wasteMassKt, 0);
  const aggregateSurvivalRate = totalConsumedKt / Math.max(1e-6, totalGrossKt);

  const stages: StageFlowResult[] = STAGES.map((st) => {
    let wasteMassKt = 0;
    let embodiedGhgKt = 0;
    let embodiedWaterMm3 = 0;
    let embodiedCroplandKha = 0;
    let wastedIronTonnes = 0;
    let wastedVitAKg = 0;
    let weightedLambdaNum = 0;
    let weightedLambdaDen = 0;

    for (const c of commodities) {
      const swKt = c.stageWasteKt[st.index];
      wasteMassKt += swKt;
      const frac = swKt / Math.max(1e-9, c.wasteMassKt);
      embodiedGhgKt += (c.embodiedFlwFootprint.ghg * frac) / 1e6;
      embodiedWaterMm3 += (c.embodiedFlwFootprint.blueWater * frac) / 1e6;
      embodiedCroplandKha += (c.embodiedFlwFootprint.cropland * frac) / 1e7;
      wastedIronTonnes += (c.nutrientLosses.iron * frac) / 1e9;
      wastedVitAKg += (c.nutrientLosses.vitA * frac) / 1e9;
      weightedLambdaNum += c.stageLambdas[st.index] * c.grossMassKt;
      weightedLambdaDen += c.grossMassKt;
    }

    return {
      stageIndex: st.index,
      stageLabel: st.label,
      silo: st.silo,
      lambdaMean: weightedLambdaNum / Math.max(1e-6, weightedLambdaDen),
      wasteMassKt,
      embodiedGhgKt,
      embodiedWaterMm3,
      embodiedCroplandKha,
      wastedIronTonnes,
      wastedVitAKg,
    };
  });

  const boundaryPerCapitaTotal = {} as Record<BoundaryId, number>;
  const boundaryPerCapitaFlw = {} as Record<BoundaryId, number>;
  const boundaryOvershootRatio = {} as Record<BoundaryId, number>;

  let boundaryPenaltySum = 0;
  for (const bDef of BOUNDARIES) {
    const b = bDef.id;
    const totalB = commodities.reduce((acc, c) => acc + c.embodiedTotalFootprint[b], 0);
    const flwB = commodities.reduce((acc, c) => acc + c.embodiedFlwFootprint[b], 0);

    const pcTotal = totalB / pop;
    const pcFlw = flwB / pop;
    boundaryPerCapitaTotal[b] = pcTotal;
    boundaryPerCapitaFlw[b] = pcFlw;

    const ratio = pcTotal / bDef.safeSpacePerCapita;
    boundaryOvershootRatio[b] = ratio;

    const excess = Math.max(0, ratio - 1);
    boundaryPenaltySum += bDef.severityWeight * Math.pow(excess, params.alphaOvershootPenalty);
  }

  const pillarBoundaries = Math.exp(-boundaryPenaltySum / BOUNDARIES.length);
  const pillarAffordability = shockForecast.shockedAffordability;

  const marShockPenalty = Math.max(
    0,
    (shockForecast.baselineAffordability - shockForecast.shockedAffordability) * 0.28
  );
  const effectiveMar = Math.max(
    0.35,
    Math.min(0.99, region.baselineMar + temporal.marDelta - marShockPenalty)
  );
  const pillarQuality =
    Math.pow(effectiveMar, params.betaMarWeight) *
    Math.pow(aggregateSurvivalRate, 1 - params.betaMarWeight);

  const wA = params.pillarWeights.affordability;
  const wB = params.pillarWeights.boundaries;
  const wQ = params.pillarWeights.quality;
  const sjFsi = Math.pow(
    Math.pow(Math.max(1e-4, pillarAffordability), wA) *
      Math.pow(Math.max(1e-4, pillarBoundaries), wB) *
      Math.pow(Math.max(1e-4, pillarQuality), wQ),
    1 / (wA + wB + wQ)
  );

  const nutrientDaysLostPerCapita = {} as Record<NutrientId, number>;
  let nlfAdultEquivDaysPerCapita = 0;
  for (const nDef of NUTRIENTS) {
    const n = nDef.id;
    const totalLoss = commodities.reduce((acc, c) => acc + c.nutrientLosses[n], 0);
    const daysLostPerCap = totalLoss / (nDef.rdaPerDay * pop);
    nutrientDaysLostPerCapita[n] = daysLostPerCap;
    nlfAdultEquivDaysPerCapita += region.deficiencyWeights[n] * daysLostPerCap;
  }

  const totalMarketValueFlwBillionUsd =
    commodities.reduce((acc, c) => acc + c.wasteMassKt * c.marketPriceKg, 0) / 1000;
  const totalTrueCostFlwBillionUsd =
    commodities.reduce((acc, c) => acc + c.totalTrueCostFlwMillionUsd, 0) / 1000;

  return {
    commodities,
    stages,
    totalConsumedKt,
    totalGrossKt,
    totalFlwKt,
    aggregateSurvivalRate,
    boundaryPerCapitaTotal,
    boundaryPerCapitaFlw,
    boundaryOvershootRatio,
    pillarAffordability,
    pillarBoundaries,
    pillarQuality,
    effectiveMar,
    sjFsi,
    nutrientDaysLostPerCapita,
    nlfAdultEquivDaysPerCapita,
    totalMarketValueFlwBillionUsd,
    totalTrueCostFlwBillionUsd,
  };
}

export function computeRegionResult(
  regionCode: RegionCode,
  params: ModelParameters,
  extras?: ComputeExtras
): RegionalResult {
  const region = REGIONS[regionCode];
  const customOverride = extras?.customOverrides?.[regionCode];
  const extraSurveyPts = extras?.extraSurveys?.[regionCode] ?? [];

  const temporal = getTemporalModifiers(params.selectedYear, params.pathway, region.incomeGroup);
  const coldChainClosure = (params.coldChainInvestmentPct / 100) * (1 - region.coldChainIndex);
  const coldChainCostMitigation = coldChainClosure * 6.5;

  const shockForecast = computeShockForecast(
    region,
    params,
    coldChainCostMitigation,
    temporal.incomeMult,
    temporal.phdCostMult
  );

  const meanEval = evaluateCoreMetrics(
    region,
    params,
    [1, 1, 1, 1, 1],
    customOverride,
    temporal,
    shockForecast
  );

  // Bayesian Hierarchical FLW Harmonizer (incorporating any user-contributed field studies!)
  const bayesianPosteriors = computeBayesianPosteriors(
    region,
    meanEval.stages.map((s) => s.lambdaMean),
    extraSurveyPts
  );

  // End-to-End Uncertainty Propagation:
  // Propagate Bayesian 95% stage-loss credible interval ratios (lo95/mean, hi95/mean)
  // through Survival S, MRIO, NLF, TCA True Cost, Safe Boundaries B, and composite SJ-FSI.
  const lowLossScale = bayesianPosteriors.map((p) =>
    Math.max(0.4, p.ciLow95Pct / Math.max(0.2, p.posteriorMeanPct))
  ) as [number, number, number, number, number];
  const highLossScale = bayesianPosteriors.map((p) =>
    Math.min(1.8, p.ciHigh95Pct / Math.max(0.2, p.posteriorMeanPct))
  ) as [number, number, number, number, number];

  // Lower stage loss -> higher survival, higher SJ-FSI, lower NLF & lower True Cost
  const lowLossEval = evaluateCoreMetrics(
    region,
    params,
    lowLossScale,
    customOverride,
    temporal,
    shockForecast
  );
  // Higher stage loss -> lower survival, lower SJ-FSI, higher NLF & higher True Cost
  const highLossEval = evaluateCoreMetrics(
    region,
    params,
    highLossScale,
    customOverride,
    temporal,
    shockForecast
  );

  // Also include ±2.5% structural affordability uncertainty in SJ-FSI credible band
  const sjLo = Math.max(0.01, Math.min(highLossEval.sjFsi, meanEval.sjFsi) * 0.982);
  const sjHi = Math.min(0.999, Math.max(lowLossEval.sjFsi, meanEval.sjFsi) * 1.018);

  const uncertainty: RegionalResult['uncertainty'] = {
    sjFsi: { mean: meanEval.sjFsi, lo95: sjLo, hi95: sjHi },
    survivalRatePct: {
      mean: meanEval.aggregateSurvivalRate * 100,
      lo95: Math.min(highLossEval.aggregateSurvivalRate, meanEval.aggregateSurvivalRate) * 100,
      hi95: Math.max(lowLossEval.aggregateSurvivalRate, meanEval.aggregateSurvivalRate) * 100,
    },
    nlfDays: {
      mean: meanEval.nlfAdultEquivDaysPerCapita,
      lo95: Math.min(lowLossEval.nlfAdultEquivDaysPerCapita, meanEval.nlfAdultEquivDaysPerCapita),
      hi95: Math.max(highLossEval.nlfAdultEquivDaysPerCapita, meanEval.nlfAdultEquivDaysPerCapita),
    },
    trueCostFlwBillionUsd: {
      mean: meanEval.totalTrueCostFlwBillionUsd,
      lo95: Math.min(lowLossEval.totalTrueCostFlwBillionUsd, meanEval.totalTrueCostFlwBillionUsd),
      hi95: Math.max(highLossEval.totalTrueCostFlwBillionUsd, meanEval.totalTrueCostFlwBillionUsd),
    },
    pillarBoundaries: {
      mean: meanEval.pillarBoundaries,
      lo95: Math.min(highLossEval.pillarBoundaries, meanEval.pillarBoundaries),
      hi95: Math.max(lowLossEval.pillarBoundaries, meanEval.pillarBoundaries),
    },
  };

  const bottleneckPillar: RegionalResult['bottleneckPillar'] =
    meanEval.pillarAffordability <= meanEval.pillarBoundaries &&
    meanEval.pillarAffordability <= meanEval.pillarQuality
      ? 'Affordability (Just)'
      : meanEval.pillarBoundaries <= meanEval.pillarAffordability &&
        meanEval.pillarBoundaries <= meanEval.pillarQuality
      ? 'Planetary Boundaries (Safe)'
      : 'Nutrition & Circularity';

  const hiddenExternalityMultiplier =
    meanEval.totalTrueCostFlwBillionUsd / Math.max(0.01, meanEval.totalMarketValueFlwBillionUsd);

  const policyCounterfactual = computePolicyCounterfactual(
    region,
    params,
    meanEval.sjFsi,
    meanEval.pillarAffordability,
    meanEval.pillarBoundaries,
    meanEval.pillarQuality,
    meanEval.aggregateSurvivalRate,
    meanEval.effectiveMar,
    meanEval.totalTrueCostFlwBillionUsd,
    shockForecast.shockedPhdCostUsd,
    temporal.incomeMult
  );

  const policyRecommendations = computePolicyRecommendations(
    region,
    meanEval.commodities,
    meanEval.stages,
    meanEval.pillarAffordability,
    meanEval.pillarBoundaries,
    meanEval.totalTrueCostFlwBillionUsd,
    meanEval.totalMarketValueFlwBillionUsd,
    params
  );

  const bilateralFlows = computeBilateralFlows(regionCode, meanEval.commodities);

  return {
    region,
    commodities: meanEval.commodities,
    stages: meanEval.stages,
    totalConsumedKt: meanEval.totalConsumedKt,
    totalGrossKt: meanEval.totalGrossKt,
    totalFlwKt: meanEval.totalFlwKt,
    aggregateSurvivalRate: meanEval.aggregateSurvivalRate,
    boundaryPerCapitaTotal: meanEval.boundaryPerCapitaTotal,
    boundaryPerCapitaFlw: meanEval.boundaryPerCapitaFlw,
    boundaryOvershootRatio: meanEval.boundaryOvershootRatio,
    nlfAdultEquivDaysPerCapita: meanEval.nlfAdultEquivDaysPerCapita,
    nutrientDaysLostPerCapita: meanEval.nutrientDaysLostPerCapita,
    totalMarketValueFlwBillionUsd: meanEval.totalMarketValueFlwBillionUsd,
    totalTrueCostFlwBillionUsd: meanEval.totalTrueCostFlwBillionUsd,
    hiddenExternalityMultiplier,
    pillarAffordability: meanEval.pillarAffordability,
    pillarBoundaries: meanEval.pillarBoundaries,
    pillarQuality: meanEval.pillarQuality,
    sjFsi: meanEval.sjFsi,
    bottleneckPillar,
    uncertainty,
    bayesianPosteriors,
    shockForecast,
    policyCounterfactual,
    policyRecommendations,
    bilateralFlows,
    hasCustomOverride: Boolean(customOverride),
  };
}

function computePolicyCounterfactual(
  region: RegionalResult['region'],
  params: ModelParameters,
  baselineSjFsi: number,
  baselineAffordability: number,
  baselineBoundaries: number,
  _baselineQuality: number,
  baselineSurvival: number,
  effectiveMar: number,
  totalTrueCostFlwBillionUsd: number,
  currentPhdCostUsd: number,
  temporalIncomeMult: number
): PolicyCounterfactualResult {
  const totalShiftPct = Math.min(
    100,
    params.subsidyShiftToColdChainPct +
      params.subsidyShiftToLegumesPct +
      params.subsidyShiftToDietVouchersPct
  );
  const reallocatedBillionUsd = (region.currentAgSubsidiesBillionUsd * totalShiftPct) / 100;

  const coldChainGain =
    (params.subsidyShiftToColdChainPct / 50) * (1 - region.coldChainIndex) * 0.24;
  const legumePhdCutPct = (params.subsidyShiftToLegumesPct / 50) * 7.5;
  const legumeBoundaryBoost = (params.subsidyShiftToLegumesPct / 50) * 0.085;
  const voucherPhdCutPct = (params.subsidyShiftToDietVouchersPct / 50) * 11.2;

  const newPhdCost = currentPhdCostUsd * (1 - (legumePhdCutPct + voucherPhdCutPct) / 100);
  const policyAffordability = computeAffordability(
    region.meanDisposableIncomeUsd * temporalIncomeMult,
    region.incomeGini,
    newPhdCost,
    params.thetaAffordabilityCap
  );

  const flwReductionPct = Math.min(
    45,
    (coldChainGain + (params.subsidyShiftToLegumesPct / 50) * 0.04) * 100
  );
  const newSurvival = Math.min(
    0.95,
    baselineSurvival + (1 - baselineSurvival) * (flwReductionPct / 100)
  );
  const newMar = Math.min(
    0.99,
    effectiveMar +
      ((params.subsidyShiftToLegumesPct + params.subsidyShiftToDietVouchersPct) / 100) * 0.055
  );
  const policyBoundaries = Math.min(
    0.99,
    baselineBoundaries +
      (1 - baselineBoundaries) * (legumeBoundaryBoost + flwReductionPct / 450)
  );
  const policyQuality =
    Math.pow(newMar, params.betaMarWeight) * Math.pow(newSurvival, 1 - params.betaMarWeight);

  const wA = params.pillarWeights.affordability;
  const wB = params.pillarWeights.boundaries;
  const wQ = params.pillarWeights.quality;
  const policySjFsi = Math.pow(
    Math.pow(policyAffordability, wA) *
      Math.pow(policyBoundaries, wB) *
      Math.pow(policyQuality, wQ),
    1 / (wA + wB + wQ)
  );

  const avoidedFlwCost = totalTrueCostFlwBillionUsd * (flwReductionPct / 100);
  const avoidedDietHealthCost =
    ((region.populationMillions *
      0.008 *
      (params.subsidyShiftToLegumesPct + params.subsidyShiftToDietVouchersPct)) /
      100) *
    (region.vslyUsd / 50000);
  const avoidedHiddenCostBillionUsd = avoidedFlwCost + avoidedDietHealthCost;

  const benefitCostRatio =
    reallocatedBillionUsd > 0.001 ? avoidedHiddenCostBillionUsd / reallocatedBillionUsd : 0;

  return {
    reallocatedBillionUsd,
    baselineSjFsi,
    policySjFsi,
    deltaSjFsi: policySjFsi - baselineSjFsi,
    baselineAffordability,
    policyAffordability,
    deltaAffordabilityPctPts: (policyAffordability - baselineAffordability) * 100,
    flwReductionPct,
    avoidedHiddenCostBillionUsd,
    benefitCostRatio,
  };
}

/**
 * Compute Historical (2015–2026) and Projected (2027–2035) Time Series under a given Pathway.
 */
export function computeTimeSeriesTrajectory(
  regionCode: RegionCode,
  params: ModelParameters,
  pathwayOverride?: PathwayId,
  extras?: ComputeExtras
): TimeSeriesPoint[] {
  const years = [2015, 2017, 2019, 2021, 2023, 2025, 2026, 2028, 2030, 2032, 2035];
  const pw = pathwayOverride ?? params.pathway;
  return years.map((yr) => {
    const res = computeRegionResult(
      regionCode,
      { ...params, selectedYear: yr, pathway: pw },
      extras
    );
    return {
      year: yr,
      sjFsi: res.sjFsi,
      sjFsiLo95: res.uncertainty.sjFsi.lo95,
      sjFsiHi95: res.uncertainty.sjFsi.hi95,
      pillarAffordability: res.pillarAffordability,
      pillarBoundaries: res.pillarBoundaries,
      pillarQuality: res.pillarQuality,
      nlfDays: res.nlfAdultEquivDaysPerCapita,
      trueCostFlwBillionUsd: res.totalTrueCostFlwBillionUsd,
    };
  });
}

export function computeRegionalMrio(regionResult: RegionalResult): MrioComputation {
  const n = COMMODITY_ORDER.length;
  const wTonnes = COMMODITY_ORDER.map((cid) => {
    const c = regionResult.commodities.find((x) => x.commodityId === cid)!;
    return c.wasteMassKt * 1000;
  });

  const embodiedMatrixByBoundary = {} as Record<BoundaryId, number[][]>;

  for (const b of BOUNDARY_IDS) {
    const eVec = COMMODITY_ORDER.map((cid) => COMMODITIES[cid].directIntensity[b]);
    const mat: number[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => eVec[i] * CACHED_MRIO.L[i][j] * wTonnes[j])
    );
    embodiedMatrixByBoundary[b] = mat;
  }

  return {
    commodityOrder: COMMODITY_ORDER,
    A: CACHED_MRIO.A,
    L: CACHED_MRIO.L,
    embodiedMatrixByBoundary,
    upstreamIntensityPerTonne: CACHED_MRIO.upstreamIntensityPerTonne,
  };
}

export function computeAllRegions(
  params: ModelParameters,
  extras?: ComputeExtras
): RegionalResult[] {
  return REGION_ORDER.map((code) => computeRegionResult(code, params, extras));
}

export function buildStagePanel(allRegions: RegionalResult[]): StagePanelRow[] {
  const rows: StagePanelRow[] = [];

  for (const reg of allRegions) {
    for (const comm of reg.commodities) {
      for (const st of STAGES) {
        const post = reg.bayesianPosteriors[st.index];
        const lam = comm.stageLambdas[st.index];
        const relHalfWidth =
          (post.ciHigh95Pct - post.ciLow95Pct) / Math.max(0.5, 2 * post.posteriorMeanPct);
        const ciLo = Math.max(0.1, lam * 100 * (1 - relHalfWidth));
        const ciHi = Math.min(48, lam * 100 * (1 + relHalfWidth));

        const swKt = comm.stageWasteKt[st.index];
        const frac = swKt / Math.max(1e-9, comm.wasteMassKt);

        rows.push({
          regionCode: reg.region.code,
          regionName: reg.region.name,
          incomeGroup: reg.region.incomeGroup,
          commodityId: comm.commodityId,
          commodityLabel: comm.label,
          stageCode: st.code,
          stageLabel: st.shortLabel,
          silo: st.silo,
          lambdaMeanPct: lam * 100,
          lambdaCiLo95Pct: ciLo,
          lambdaCiHi95Pct: ciHi,
          wasteMassKt: swKt,
          embodiedGhgKt: (comm.embodiedFlwFootprint.ghg * frac) / 1e6,
          embodiedBlueWaterMm3: (comm.embodiedFlwFootprint.blueWater * frac) / 1e6,
          embodiedCroplandKha: (comm.embodiedFlwFootprint.cropland * frac) / 1e7,
          trueCostFlwMillionUsd: comm.totalTrueCostFlwMillionUsd * frac,
        });
      }
    }
  }

  return rows;
}

export function computeLambdaSensitivity(
  regionCode: RegionCode,
  params: ModelParameters,
  deltaFraction: number,
  extras?: ComputeExtras
): LambdaSensitivityResult {
  const baseline = computeRegionResult(regionCode, params, extras);
  const eps = 0.05;

  const rows: SensitivityStageRow[] = STAGES.map((stage) => {
    const k = stage.index;
    const baseMult = params.stageMultipliers[k];
    const perturbedMult = Math.max(0.05, baseMult * (1 + deltaFraction));

    const perturbedMults = [...params.stageMultipliers] as ModelParameters['stageMultipliers'];
    perturbedMults[k] = perturbedMult;
    const perturbed = computeRegionResult(
      regionCode,
      { ...params, stageMultipliers: perturbedMults },
      extras
    );

    const upMults = [...params.stageMultipliers] as ModelParameters['stageMultipliers'];
    upMults[k] = baseMult * (1 + eps);
    const downMults = [...params.stageMultipliers] as ModelParameters['stageMultipliers'];
    downMults[k] = Math.max(0.05, baseMult * (1 - eps));

    const upRes = computeRegionResult(regionCode, { ...params, stageMultipliers: upMults }, extras);
    const downRes = computeRegionResult(regionCode, { ...params, stageMultipliers: downMults }, extras);

    const cells = {} as Record<BoundaryId, SensitivityCell>;
    let rowMaxAbs = 0;

    for (const b of BOUNDARY_IDS) {
      const baseRatio = baseline.boundaryOvershootRatio[b];
      const pertRatio = perturbed.boundaryOvershootRatio[b];
      const deltaRatio = pertRatio - baseRatio;
      const deltaPctOfSafeSpace = deltaRatio * 100;
      const deltaPctOfBaseline = (deltaRatio / Math.max(1e-6, baseRatio)) * 100;

      const upR = upRes.boundaryOvershootRatio[b];
      const downR = downRes.boundaryOvershootRatio[b];
      const elasticity =
        (Math.log(Math.max(1e-9, upR)) - Math.log(Math.max(1e-9, downR))) /
        (Math.log(1 + eps) - Math.log(1 - eps));

      rowMaxAbs = Math.max(rowMaxAbs, Math.abs(deltaPctOfSafeSpace));

      cells[b] = {
        stageIndex: k,
        boundaryId: b,
        baselineRatio: baseRatio,
        perturbedRatio: pertRatio,
        deltaRatio,
        deltaPctOfSafeSpace,
        deltaPctOfBaseline,
        elasticity,
      };
    }

    return {
      stageIndex: k,
      stageCode: stage.code,
      stageLabel: stage.shortLabel,
      silo: stage.silo,
      baselineLambdaPct: baseline.stages[k].lambdaMean * 100,
      perturbedLambdaPct: perturbed.stages[k].lambdaMean * 100,
      cells,
      deltaPillarBoundaries: perturbed.pillarBoundaries - baseline.pillarBoundaries,
      deltaSjFsi: perturbed.sjFsi - baseline.sjFsi,
      maxAbsDeltaPctOfSafe: rowMaxAbs,
    };
  });

  const highestLeverageStage = [...rows].sort(
    (a, b) =>
      Math.abs(b.deltaPillarBoundaries) - Math.abs(a.deltaPillarBoundaries) ||
      b.maxAbsDeltaPctOfSafe - a.maxAbsDeltaPctOfSafe
  )[0];

  const maxAbsDeltaPctOfSafe = Math.max(0.1, ...rows.map((r) => r.maxAbsDeltaPctOfSafe));
  const maxAbsElasticity = Math.max(
    0.01,
    ...rows.flatMap((r) => BOUNDARY_IDS.map((b) => Math.abs(r.cells[b].elasticity)))
  );

  return {
    regionCode,
    deltaFraction,
    baselinePillarBoundaries: baseline.pillarBoundaries,
    baselineSjFsi: baseline.sjFsi,
    rows,
    highestLeverageStage,
    maxAbsDeltaPctOfSafe,
    maxAbsElasticity,
  };
}
