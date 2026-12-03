export type RegionCode = string;

export type ProducerOriginCode =
  | RegionCode
  | 'UKR_BLK' // Ukraine & Black Sea Grain Belt
  | 'ROW'; // Rest of World

export type CommodityId =
  | 'cereals'
  | 'legumes'
  | 'greens'
  | 'fruits'
  | 'roots'
  | 'dairy'
  | 'poultry_fish'
  | 'beef';

export type StageIndex = 0 | 1 | 2 | 3 | 4;

export type NutrientId = 'calories' | 'protein' | 'iron' | 'zinc' | 'vitA' | 'folate';

export type BoundaryId =
  | 'ghg'
  | 'cropland'
  | 'blueWater'
  | 'npRunoff'
  | 'biodiversity'
  | 'novelEntities'
  | 'oceanAcidification'
  | 'aerosolLoading'
  | 'ozoneDepletion';

export type PathwayId = 'SSP2' | 'SSP5' | 'SAFE_JUST';

export type AudienceMode = 'researcher' | 'policymaker';

export interface UncertaintyInterval {
  mean: number;
  lo95: number;
  hi95: number;
}

export interface StageDefinition {
  index: StageIndex;
  code: string;
  label: string;
  shortLabel: string;
  silo: 'FAO Pre-Retail Loss' | 'UNEP Retail & Household Waste';
}

export interface NutrientDefinition {
  id: NutrientId;
  label: string;
  unit: string;
  rdaPerDay: number;
}

export interface BoundaryDefinition {
  id: BoundaryId;
  label: string;
  shortLabel: string;
  unit: string;
  safeSpacePerCapita: number;
  severityWeight: number;
  defaultShadowPrice: number;
}

export interface CommodityData {
  id: CommodityId;
  label: string;
  shortLabel: string;
  group: 'Plant Staple' | 'Nutrient-Dense Plant' | 'Animal-Source';
  edibleFraction: number;
  nutrientsPerTonne: Record<NutrientId, number>;
  directIntensity: Record<BoundaryId, number>;
  baseMarketPriceKg: number;
  dalyPerKg: number;
  baseWageGapKg: number;
  coldChainSensitivity: number;
  fertilizerSensitivity: number;
}

export interface SparseSurveyPoint {
  stage: StageIndex;
  observedPct: number; // 0..1
  sampleSize: number;
  sourceYear: number;
  citation: string;
  commodityId?: CommodityId;
  doi?: string;
  isUserContributed?: boolean;
}

export interface CustomRegionOverride {
  label: string;
  uploadedAt: string;
  rowCount: number;
  consumedKgPerCapita?: Partial<Record<CommodityId, number>>;
  marketPriceKg?: Partial<Record<CommodityId, number>>;
  stageLossMeanOverride?: Partial<Record<StageIndex, number>>;
}

export interface RegionProfile {
  code: RegionCode;
  name: string;
  macroRegion: string;
  aezZone: string;
  incomeGroup: 'Low' | 'Low-Middle' | 'Upper-Middle' | 'High';
  populationMillions: number;
  meanDisposableIncomeUsd: number;
  incomeGini: number;
  phdAnnualCostUsd: number;
  priceLevelIndex: number;
  vslyUsd: number;
  wageGapMultiplier: number;
  coldChainIndex: number;
  fertilizerImportDep: number;
  cerealImportDep: number;
  elNinoExposure: number;
  baselineMar: number;
  consumedKgPerCapita: Record<CommodityId, number>;
  stageLossBase: Record<CommodityId, [number, number, number, number, number]>;
  deficiencyWeights: Record<NutrientId, number>;
  currentAgSubsidiesBillionUsd: number;
  sparseSurveys: SparseSurveyPoint[];
}

export interface ModelParameters {
  selectedRegion: RegionCode;
  selectedYear: number; // 2015..2035
  pathway: PathwayId;
  stageMultipliers: [number, number, number, number, number];
  thetaAffordabilityCap: number;
  alphaOvershootPenalty: number;
  betaMarWeight: number;
  pillarWeights: {
    affordability: number;
    boundaries: number;
    quality: number;
  };
  carbonShadowPriceUsd: number;
  includeHealthExternalities: boolean;
  includeWageGap: boolean;
  dapFertilizerShockPct: number;
  elNinoYieldAnomalyPct: number;
  fxDepreciationPct: number;
  coldChainInvestmentPct: number;
  subsidyShiftToColdChainPct: number;
  subsidyShiftToLegumesPct: number;
  subsidyShiftToDietVouchersPct: number;
}

export type PinnableParamKey =
  | 'dapFertilizerShockPct'
  | 'elNinoYieldAnomalyPct'
  | 'fxDepreciationPct'
  | 'coldChainInvestmentPct'
  | 'thetaAffordabilityCap'
  | 'alphaOvershootPenalty'
  | 'betaMarWeight'
  | 'carbonShadowPriceUsd';

export interface ScenarioPreset {
  id: string;
  label: string;
  shortDesc: string;
  patch: Partial<ModelParameters>;
}

export interface StageFlowResult {
  stageIndex: StageIndex;
  stageLabel: string;
  silo: StageDefinition['silo'];
  lambdaMean: number;
  wasteMassKt: number;
  embodiedGhgKt: number;
  embodiedWaterMm3: number;
  embodiedCroplandKha: number;
  wastedIronTonnes: number;
  wastedVitAKg: number;
}

export interface CommodityResult {
  commodityId: CommodityId;
  label: string;
  shortLabel: string;
  group: CommodityData['group'];
  consumedMassKt: number;
  grossMassKt: number;
  wasteMassKt: number;
  survivalRate: number;
  flwShareOfGross: number;
  stageLambdas: [number, number, number, number, number];
  stageWasteKt: [number, number, number, number, number];
  embodiedFlwFootprint: Record<BoundaryId, number>;
  embodiedTotalFootprint: Record<BoundaryId, number>;
  marketPriceKg: number;
  envShadowCostKg: number;
  healthShadowCostKg: number;
  wageGapCostKg: number;
  truePriceKg: number;
  trueCostRatio: number;
  totalTrueCostFlwMillionUsd: number;
  nutrientLosses: Record<NutrientId, number>;
}

export interface BayesianStagePosterior {
  stageIndex: StageIndex;
  stageLabel: string;
  silo: StageDefinition['silo'];
  priorMeanPct: number;
  observedPoints: SparseSurveyPoint[];
  posteriorMeanPct: number;
  ciLow95Pct: number;
  ciHigh95Pct: number;
  effectiveSampleSize: number;
  shrinkageWeight: number;
}

export interface ShockForecastResult {
  baselinePhdCostUsd: number;
  shockedPhdCostUsd: number;
  phdCostInflationPct: number;
  fertilizerPassThroughPct: number;
  climateYieldImpactPct: number;
  fxPassThroughPct: number;
  baselineAffordability: number;
  shockedAffordability: number;
  newlyUnaffordableMillions: number;
  leadTimeMonths: number;
  vulnerabilityIndex: number;
  riskClassification: 'Low' | 'Moderate' | 'Elevated' | 'Severe';
}

export interface PolicyCounterfactualResult {
  reallocatedBillionUsd: number;
  baselineSjFsi: number;
  policySjFsi: number;
  deltaSjFsi: number;
  baselineAffordability: number;
  policyAffordability: number;
  deltaAffordabilityPctPts: number;
  flwReductionPct: number;
  avoidedHiddenCostBillionUsd: number;
  benefitCostRatio: number;
}

export interface PolicyRecommendation {
  id: string;
  rank: number;
  title: string;
  instrument: string;
  targetExternalities: string;
  rationale: string;
  tcaTriggerValue: string;
  estimatedAnnualCostBillionUsd: number;
  avoidedTrueCostBillionUsd: number;
  estimatedDeltaSjFsi: number;
  bcr: number;
  priority: 'Immediate' | 'High' | 'Strategic';
  applyPatch: Partial<ModelParameters>;
}

export interface BilateralOriginFlow {
  originCode: ProducerOriginCode;
  originName: string;
  isDomestic: boolean;
  primaryCommodities: string;
  embodiedGhgKt: number;
  embodiedCroplandKha: number;
  embodiedBlueWaterMm3: number;
  deforestationRiskIndex: number; // 0..100
  waterStressMultiplier: number; // 0.5..3.0
  shareOfFlwGhgPct: number;
  shareOfFlwCroplandPct: number;
}

export interface TimeSeriesPoint {
  year: number;
  sjFsi: number;
  sjFsiLo95: number;
  sjFsiHi95: number;
  pillarAffordability: number;
  pillarBoundaries: number;
  pillarQuality: number;
  nlfDays: number;
  trueCostFlwBillionUsd: number;
}

export interface RegionalResult {
  region: RegionProfile;
  commodities: CommodityResult[];
  stages: StageFlowResult[];
  totalConsumedKt: number;
  totalGrossKt: number;
  totalFlwKt: number;
  aggregateSurvivalRate: number;
  boundaryPerCapitaTotal: Record<BoundaryId, number>;
  boundaryPerCapitaFlw: Record<BoundaryId, number>;
  boundaryOvershootRatio: Record<BoundaryId, number>;
  nlfAdultEquivDaysPerCapita: number;
  nutrientDaysLostPerCapita: Record<NutrientId, number>;
  totalMarketValueFlwBillionUsd: number;
  totalTrueCostFlwBillionUsd: number;
  hiddenExternalityMultiplier: number;
  pillarAffordability: number;
  pillarBoundaries: number;
  pillarQuality: number;
  sjFsi: number;
  bottleneckPillar: 'Affordability (Just)' | 'Planetary Boundaries (Safe)' | 'Nutrition & Circularity';
  // End-to-End Propagated 95% Bayesian Credible Intervals
  uncertainty: {
    sjFsi: UncertaintyInterval;
    survivalRatePct: UncertaintyInterval;
    nlfDays: UncertaintyInterval;
    trueCostFlwBillionUsd: UncertaintyInterval;
    pillarBoundaries: UncertaintyInterval;
  };
  bayesianPosteriors: BayesianStagePosterior[];
  shockForecast: ShockForecastResult;
  policyCounterfactual: PolicyCounterfactualResult;
  policyRecommendations: PolicyRecommendation[];
  bilateralFlows: BilateralOriginFlow[];
  hasCustomOverride: boolean;
}

export interface MrioComputation {
  commodityOrder: CommodityId[];
  A: number[][];
  L: number[][];
  embodiedMatrixByBoundary: Record<BoundaryId, number[][]>;
  upstreamIntensityPerTonne: Record<BoundaryId, Record<CommodityId, number>>;
}

export interface StagePanelRow {
  regionCode: RegionCode;
  regionName: string;
  incomeGroup: string;
  commodityId: CommodityId;
  commodityLabel: string;
  stageCode: string;
  stageLabel: string;
  silo: string;
  lambdaMeanPct: number;
  lambdaCiLo95Pct: number;
  lambdaCiHi95Pct: number;
  wasteMassKt: number;
  embodiedGhgKt: number;
  embodiedBlueWaterMm3: number;
  embodiedCroplandKha: number;
  trueCostFlwMillionUsd: number;
}

export interface SensitivityCell {
  stageIndex: StageIndex;
  boundaryId: BoundaryId;
  baselineRatio: number;
  perturbedRatio: number;
  deltaRatio: number;
  deltaPctOfSafeSpace: number;
  deltaPctOfBaseline: number;
  elasticity: number;
}

export interface SensitivityStageRow {
  stageIndex: StageIndex;
  stageCode: string;
  stageLabel: string;
  silo: StageDefinition['silo'];
  baselineLambdaPct: number;
  perturbedLambdaPct: number;
  cells: Record<BoundaryId, SensitivityCell>;
  deltaPillarBoundaries: number;
  deltaSjFsi: number;
  maxAbsDeltaPctOfSafe: number;
}

export interface LambdaSensitivityResult {
  regionCode: RegionCode;
  deltaFraction: number;
  baselinePillarBoundaries: number;
  baselineSjFsi: number;
  rows: SensitivityStageRow[];
  highestLeverageStage: SensitivityStageRow;
  maxAbsDeltaPctOfSafe: number;
  maxAbsElasticity: number;
}

export interface SavedScenarioSnapshot {
  id: string;
  name: string;
  savedAt: string;
  regionCode: RegionCode;
  regionName: string;
  params: ModelParameters;
  sjFsi: number;
  sjFsiLo95: number;
  sjFsiHi95: number;
  pillarAffordability: number;
  pillarBoundaries: number;
  pillarQuality: number;
  nlfDays: number;
  trueCostFlwBillionUsd: number;
  survivalRatePct: number;
}

export interface LiveApiStatus {
  regionCode: RegionCode;
  source: 'live' | 'partial_live' | 'cached_fallback';
  fetchedAt: string;
  cacheHit: boolean;
  worldBank: {
    live: boolean;
    gdpPerCapitaPppUsd: number;
    populationMillions: number;
    cpiIndex: number;
    latestYear: number;
  };
  faostat: {
    live: boolean;
    preRetailLossSharePct: number;
    observedLossKt: number | null;
    latestYear: number;
  };
}

export interface ProvenanceConstant {
  category: string;
  parameter: string;
  value: string;
  source: string;
  year: string;
  uncertaintyTier: 'Low (±5%)' | 'Moderate (±15%)' | 'High (±30%+)';
}
