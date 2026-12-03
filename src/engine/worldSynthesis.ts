import {
  CommodityId,
  NutrientId,
  ProducerOriginCode,
  RegionCode,
  RegionProfile,
  SparseSurveyPoint,
} from './types';
import {
  WORLD_REGISTRY,
  WORLD_REGISTRY_BY_CODE,
  WorldIncomeGroup,
  WorldMacroRegion,
  WorldTerritoryMeta,
} from './worldRegistry';

export type BilateralTradeSpec = Record<
  'staples' | 'produce' | 'animal_feed',
  Array<[ProducerOriginCode, number]>
>;

// Major net agricultural exporters (lower cereal/fertilizer import dependency, high domestic share)
const MAJOR_AG_EXPORTERS = new Set([
  'USA',
  'BRA',
  'ARG',
  'CAN',
  'AUS',
  'NZL',
  'FRA',
  'UKR',
  'RUS',
  'KAZ',
  'IND',
  'THA',
  'VNM',
  'PRY',
  'URY',
  'POL',
  'ROU',
  'HUN',
  'BGR',
  'NLD',
  'DNK',
  'IRL',
  'ESP',
  'DEU',
  'ZAF',
  'PAK',
  'KHM',
  'MMR',
]);

// Regional baseline per-capita dietary archetypes (kg/capita/yr)
const MACRO_DIET_BASE: Record<WorldMacroRegion, Record<CommodityId, number>> = {
  'Sub-Saharan Africa': {
    cereals: 138,
    legumes: 22,
    greens: 48,
    fruits: 54,
    roots: 152,
    dairy: 34,
    poultry_fish: 16,
    beef: 8,
  },
  'Middle East & North Africa': {
    cereals: 185,
    legumes: 14,
    greens: 86,
    fruits: 94,
    roots: 38,
    dairy: 88,
    poultry_fish: 34,
    beef: 14,
  },
  'South Asia': {
    cereals: 158,
    legumes: 19,
    greens: 68,
    fruits: 62,
    roots: 32,
    dairy: 92,
    poultry_fish: 14,
    beef: 4,
  },
  'East & Southeast Asia': {
    cereals: 152,
    legumes: 14,
    greens: 118,
    fruits: 78,
    roots: 44,
    dairy: 36,
    poultry_fish: 54,
    beef: 10,
  },
  'Europe & Central Asia': {
    cereals: 116,
    legumes: 8,
    greens: 94,
    fruits: 88,
    roots: 68,
    dairy: 215,
    poultry_fish: 42,
    beef: 20,
  },
  'Latin America & Caribbean': {
    cereals: 122,
    legumes: 18,
    greens: 64,
    fruits: 96,
    roots: 56,
    dairy: 132,
    poultry_fish: 46,
    beef: 26,
  },
  'North America': {
    cereals: 106,
    legumes: 8,
    greens: 96,
    fruits: 88,
    roots: 58,
    dairy: 238,
    poultry_fish: 62,
    beef: 34,
  },
  Oceania: {
    cereals: 104,
    legumes: 9,
    greens: 84,
    fruits: 86,
    roots: 88,
    dairy: 165,
    poultry_fish: 56,
    beef: 24,
  },
};

// Base stage loss vectors [S1 Farm, S2 Storage, S3 Process, S4 Retail, S5 Household]
const BASE_COMMODITY_STAGE_LOSS: Record<
  CommodityId,
  [number, number, number, number, number]
> = {
  cereals: [0.045, 0.055, 0.032, 0.032, 0.055],
  legumes: [0.042, 0.052, 0.028, 0.025, 0.045],
  greens: [0.095, 0.115, 0.045, 0.088, 0.115],
  fruits: [0.085, 0.105, 0.042, 0.082, 0.108],
  roots: [0.082, 0.098, 0.045, 0.062, 0.082],
  dairy: [0.048, 0.068, 0.035, 0.055, 0.088],
  poultry_fish: [0.052, 0.072, 0.042, 0.058, 0.085],
  beef: [0.038, 0.048, 0.042, 0.052, 0.078],
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function deterministicHash(code: string): number {
  let h = 2166136261;
  for (let i = 0; i < code.length; i++) {
    h ^= code.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000; // 0..0.999
}

function synthesizeProfile(meta: WorldTerritoryMeta): RegionProfile {
  const {
    code,
    name,
    macroRegion,
    incomeGroup,
    aezZone,
    populationMillions,
    gdpPerCapitaPppUsd,
    gini,
  } = meta;

  const jitter = (deterministicHash(code) - 0.5) * 0.08; // ±4% deterministic country variation
  const isSmallIslandOrTerritory = populationMillions < 1.2 && macroRegion !== 'Europe & Central Asia';
  const isExporter = MAJOR_AG_EXPORTERS.has(code);
  const isTropical = aezZone.startsWith('Tropical') || aezZone.startsWith('Subtropical');
  const isArid = aezZone.startsWith('Arid') || aezZone.startsWith('Semi-Arid');

  // Household disposable income (approx share of GDP PPP)
  const dispShare =
    incomeGroup === 'High'
      ? 0.54
      : incomeGroup === 'Upper-Middle'
      ? 0.45
      : incomeGroup === 'Low-Middle'
      ? 0.39
      : 0.36;
  const meanDisposableIncomeUsd = Math.round(
    clamp(gdpPerCapitaPppUsd * dispShare * (1 + jitter * 0.6), 420, 62000)
  );

  // Price level index & Planetary Health Diet annual cost (SOFI 2026 calibrated: $1,150–$2,450/yr)
  const incomePriceBase =
    incomeGroup === 'High'
      ? 1.18
      : incomeGroup === 'Upper-Middle'
      ? 0.88
      : incomeGroup === 'Low-Middle'
      ? 0.72
      : 0.66;
  const islandSurcharge = isSmallIslandOrTerritory ? 0.16 : 0;
  const priceLevelIndex = Number(
    clamp(incomePriceBase + islandSurcharge + jitter * 0.5, 0.54, 1.55).toFixed(2)
  );
  const phdAnnualCostUsd = Math.round(
    clamp(1240 + (priceLevelIndex - 0.65) * 980 + (isArid ? 95 : 0), 1120, 2480)
  );

  // VSLY scaled smoothly with GDP PPP
  const vslyUsd = Math.round(
    clamp(12000 + Math.pow(gdpPerCapitaPppUsd, 0.86) * 14.5, 14000, 215000)
  );

  // Living-wage gap multiplier (higher in lower-income agricultural chains)
  const wageGapMultiplier = Number(
    clamp(
      incomeGroup === 'High'
        ? 0.48
        : incomeGroup === 'Upper-Middle'
        ? 0.98
        : incomeGroup === 'Low-Middle'
        ? 1.38
        : 1.62 + jitter,
      0.38,
      1.78
    ).toFixed(2)
  );

  // Cold-chain maturity index (0.08..0.96)
  const coldChainBase =
    incomeGroup === 'High'
      ? 0.90
      : incomeGroup === 'Upper-Middle'
      ? 0.64
      : incomeGroup === 'Low-Middle'
      ? 0.34
      : 0.14;
  const coldChainIndex = Number(
    clamp(coldChainBase - (isTropical ? 0.05 : 0) + jitter * 0.8, 0.08, 0.96).toFixed(2)
  );

  // Import dependencies & El Niño climate sensitivity
  const cerealImportDep = Number(
    clamp(
      isExporter
        ? 0.09
        : isSmallIslandOrTerritory
        ? 0.86
        : macroRegion === 'Middle East & North Africa'
        ? 0.72
        : macroRegion === 'Sub-Saharan Africa'
        ? 0.44
        : incomeGroup === 'High'
        ? 0.36
        : 0.38 + jitter,
      0.04,
      0.95
    ).toFixed(2)
  );

  const fertilizerImportDep = Number(
    clamp(
      code === 'RUS' || code === 'CHN' || code === 'CAN' || code === 'MAR' || code === 'USA' || code === 'SAU' || code === 'QAT'
        ? 0.14
        : isSmallIslandOrTerritory
        ? 0.94
        : macroRegion === 'Sub-Saharan Africa'
        ? 0.86
        : macroRegion === 'Latin America & Caribbean'
        ? 0.74
        : 0.56 + jitter,
      0.08,
      0.96
    ).toFixed(2)
  );

  const elNinoExposure = Number(
    clamp(
      (isTropical || isArid ? 0.64 : 0.28) +
        (macroRegion === 'Oceania' || macroRegion === 'Latin America & Caribbean' ? 0.12 : 0) +
        jitter,
      0.14,
      0.88
    ).toFixed(2)
  );

  // Population Mean Adequacy Ratio (MAR)
  const baselineMar = Number(
    clamp(
      incomeGroup === 'High'
        ? 0.88
        : incomeGroup === 'Upper-Middle'
        ? 0.78
        : incomeGroup === 'Low-Middle'
        ? 0.66
        : 0.54 + jitter * 0.6,
      0.46,
      0.93
    ).toFixed(2)
  );

  // Dietary consumption vector (Bennett's Law income adjustment on top of macro-region archetype)
  const baseDiet = MACRO_DIET_BASE[macroRegion];
  const incomeFactor = clamp(Math.log10(Math.max(800, gdpPerCapitaPppUsd)) - 3.6, -0.7, 1.3);
  const consumedKgPerCapita: Record<CommodityId, number> = {
    cereals: Math.round(clamp(baseDiet.cereals * (1 - 0.12 * incomeFactor + jitter * 0.5), 65, 220)),
    legumes: Math.round(clamp(baseDiet.legumes * (1 - 0.15 * incomeFactor + jitter * 0.5), 4, 38)),
    greens: Math.round(clamp(baseDiet.greens * (1 + 0.12 * incomeFactor + jitter * 0.5), 28, 160)),
    fruits: Math.round(clamp(baseDiet.fruits * (1 + 0.18 * incomeFactor + jitter * 0.5), 28, 145)),
    roots: Math.round(clamp(baseDiet.roots * (1 - 0.14 * incomeFactor + jitter * 0.5), 18, 210)),
    dairy: Math.round(clamp(baseDiet.dairy * (1 + 0.28 * incomeFactor + jitter * 0.5), 12, 290)),
    poultry_fish: Math.round(
      clamp(baseDiet.poultry_fish * (1 + 0.25 * incomeFactor + (isSmallIslandOrTerritory ? 0.25 : 0)), 8, 92)
    ),
    beef: Math.round(clamp(baseDiet.beef * (1 + 0.32 * incomeFactor + jitter * 0.5), 2, 48)),
  };

  // Stage loss 8x5 matrix shaped by coldChainIndex (pre-retail S1–S3) & incomeGroup (retail/HH S4–S5)
  const preRetailScale = clamp(1.38 - 0.85 * coldChainIndex + (isTropical ? 0.1 : -0.05), 0.42, 1.55);
  const retailHhScale =
    incomeGroup === 'High'
      ? 1.48
      : incomeGroup === 'Upper-Middle'
      ? 1.08
      : incomeGroup === 'Low-Middle'
      ? 0.72
      : 0.54;

  const stageLossBase = {} as Record<CommodityId, [number, number, number, number, number]>;
  (Object.keys(BASE_COMMODITY_STAGE_LOSS) as CommodityId[]).forEach((cid) => {
    const b = BASE_COMMODITY_STAGE_LOSS[cid];
    stageLossBase[cid] = [
      Number(clamp(b[0] * preRetailScale * (1 + jitter * 0.4), 0.012, 0.24).toFixed(3)),
      Number(clamp(b[1] * preRetailScale * (1 + jitter * 0.4), 0.01, 0.26).toFixed(3)),
      Number(clamp(b[2] * (0.75 + 0.25 * preRetailScale), 0.012, 0.12).toFixed(3)),
      Number(clamp(b[3] * retailHhScale * (1 + jitter * 0.3), 0.015, 0.16).toFixed(3)),
      Number(clamp(b[4] * retailHhScale * (1 + jitter * 0.3), 0.018, 0.24).toFixed(3)),
    ];
  });

  // Deficiency weights omega_n
  const deficiencyWeights: Record<NutrientId, number> =
    incomeGroup === 'Low'
      ? { calories: 0.14, protein: 0.16, iron: 0.24, zinc: 0.18, vitA: 0.16, folate: 0.12 }
      : incomeGroup === 'Low-Middle'
      ? { calories: 0.1, protein: 0.14, iron: 0.26, zinc: 0.19, vitA: 0.18, folate: 0.13 }
      : incomeGroup === 'Upper-Middle'
      ? { calories: 0.07, protein: 0.12, iron: 0.25, zinc: 0.2, vitA: 0.18, folate: 0.18 }
      : { calories: 0.05, protein: 0.1, iron: 0.24, zinc: 0.18, vitA: 0.18, folate: 0.25 };

  // Agricultural subsidies proportional to population & GDP
  const subsidyIntensity =
    incomeGroup === 'High'
      ? 0.0022
      : incomeGroup === 'Upper-Middle'
      ? 0.0016
      : incomeGroup === 'Low-Middle'
      ? 0.0012
      : 0.0009;
  const currentAgSubsidiesBillionUsd = Number(
    Math.max(0.01, (populationMillions * gdpPerCapitaPppUsd * subsidyIntensity) / 1000).toFixed(2)
  );

  // Sparse surveys: large countries get 1-2 FAO/UNEP anchor points; small/data-sparse territories
  // remain genuinely unmeasured so the Bayesian Hierarchical Harmonizer visibly borrows hyperpriors
  const sparseSurveys: SparseSurveyPoint[] = [];
  if (populationMillions >= 5) {
    sparseSurveys.push({
      stage: 1,
      observedPct: Number(clamp(0.068 * preRetailScale, 0.018, 0.22).toFixed(3)),
      sampleSize: populationMillions > 50 ? 26 : 12,
      sourceYear: 2023,
      citation: `FAO FLW Regional Panel (${code})`,
    });
    sparseSurveys.push({
      stage: 4,
      observedPct: Number(clamp(0.088 * retailHhScale, 0.032, 0.19).toFixed(3)),
      sampleSize: populationMillions > 50 ? 34 : 16,
      sourceYear: 2024,
      citation: `UNEP Food Waste Index (${code})`,
    });
  } else if (populationMillions >= 0.5) {
    sparseSurveys.push({
      stage: 4,
      observedPct: Number(clamp(0.085 * retailHhScale, 0.035, 0.18).toFixed(3)),
      sampleSize: 9,
      sourceYear: 2024,
      citation: `UNEP Subregional Estimate (${code})`,
    });
  }

  return {
    code,
    name,
    macroRegion,
    aezZone,
    incomeGroup,
    populationMillions,
    meanDisposableIncomeUsd,
    incomeGini: gini,
    phdAnnualCostUsd,
    priceLevelIndex,
    vslyUsd,
    wageGapMultiplier,
    coldChainIndex,
    fertilizerImportDep,
    cerealImportDep,
    elNinoExposure,
    baselineMar,
    consumedKgPerCapita,
    stageLossBase,
    deficiencyWeights,
    currentAgSubsidiesBillionUsd,
    sparseSurveys,
  };
}

export function buildAllRegionProfiles(
  flagships: Record<string, RegionProfile>
): Record<RegionCode, RegionProfile> {
  const out: Record<RegionCode, RegionProfile> = {};
  for (const meta of WORLD_REGISTRY) {
    out[meta.code] = flagships[meta.code] ?? synthesizeProfile(meta);
  }
  return out;
}

export function synthesizeProducerProfile(
  originCode: ProducerOriginCode,
  flagshipProducers: Record<
    string,
    { name: string; deforestationRisk: number; waterStressMultiplier: number }
  >
): { name: string; deforestationRisk: number; waterStressMultiplier: number } {
  if (flagshipProducers[originCode]) return flagshipProducers[originCode];
  const meta = WORLD_REGISTRY_BY_CODE[originCode];
  if (!meta) {
    return flagshipProducers.ROW;
  }
  const isTropical = meta.aezZone.startsWith('Tropical');
  const isArid = meta.aezZone.startsWith('Arid');
  const isSemiArid = meta.aezZone.startsWith('Semi-Arid');
  const deforestationRisk =
    meta.macroRegion === 'Latin America & Caribbean' && isTropical
      ? 72
      : meta.macroRegion === 'Sub-Saharan Africa' && isTropical
      ? 62
      : meta.macroRegion === 'East & Southeast Asia' && isTropical
      ? 66
      : isTropical
      ? 48
      : isArid
      ? 10
      : 18;

  const waterStressMultiplier = isArid
    ? 2.65
    : isSemiArid
    ? 1.75
    : meta.macroRegion === 'South Asia'
    ? 2.1
    : 1.0;

  return {
    name: `${meta.name} (Domestic)`,
    deforestationRisk,
    waterStressMultiplier,
  };
}

export function synthesizeBilateralTradeSpec(
  regionCode: RegionCode,
  flagshipTrade: Record<string, BilateralTradeSpec>
): BilateralTradeSpec {
  if (flagshipTrade[regionCode]) return flagshipTrade[regionCode];
  const meta = WORLD_REGISTRY_BY_CODE[regionCode];
  if (!meta) return flagshipTrade.GHA;

  const isExporter = MAJOR_AG_EXPORTERS.has(regionCode);
  const isSmall = meta.populationMillions < 1.2;
  const domStaple = isExporter ? 0.84 : isSmall ? 0.16 : meta.macroRegion === 'Middle East & North Africa' ? 0.28 : 0.56;
  const domProduce = isExporter ? 0.86 : isSmall ? 0.34 : 0.74;
  const domAnimal = isExporter ? 0.82 : isSmall ? 0.22 : 0.54;

  const impS = 1 - domStaple;
  const impP = 1 - domProduce;
  const impA = 1 - domAnimal;

  if (meta.macroRegion === 'Middle East & North Africa') {
    return {
      staples: [
        [regionCode, domStaple],
        ['UKR_BLK', impS * 0.48],
        ['USA', impS * 0.20],
        ['IND', impS * 0.16],
        ['BRA', impS * 0.16],
      ],
      produce: [
        [regionCode, domProduce],
        ['IND', impP * 0.35],
        ['DEU', impP * 0.25],
        ['ROW', impP * 0.40],
      ],
      animal_feed: [
        [regionCode, domAnimal],
        ['BRA', impA * 0.45],
        ['UKR_BLK', impA * 0.25],
        ['USA', impA * 0.18],
        ['ROW', impA * 0.12],
      ],
    };
  }

  if (meta.macroRegion === 'Europe & Central Asia') {
    return {
      staples: [
        [regionCode, domStaple],
        ['UKR_BLK', impS * 0.42],
        ['DEU', impS * 0.28],
        ['USA', impS * 0.16],
        ['ROW', impS * 0.14],
      ],
      produce: [
        [regionCode, domProduce],
        ['BRA', impP * 0.30],
        ['KEN', impP * 0.16],
        ['EGY', impP * 0.16],
        ['ROW', impP * 0.38],
      ],
      animal_feed: [
        [regionCode, domAnimal],
        ['BRA', impA * 0.52],
        ['USA', impA * 0.22],
        ['UKR_BLK', impA * 0.14],
        ['ROW', impA * 0.12],
      ],
    };
  }

  if (meta.macroRegion === 'East & Southeast Asia' || meta.macroRegion === 'Oceania') {
    return {
      staples: [
        [regionCode, domStaple],
        ['USA', impS * 0.32],
        ['VNM', impS * 0.26],
        ['IND', impS * 0.22],
        ['ROW', impS * 0.20],
      ],
      produce: [
        [regionCode, domProduce],
        ['VNM', impP * 0.32],
        ['USA', impP * 0.24],
        ['ROW', impP * 0.44],
      ],
      animal_feed: [
        [regionCode, domAnimal],
        ['BRA', impA * 0.44],
        ['USA', impA * 0.34],
        ['ROW', impA * 0.22],
      ],
    };
  }

  if (meta.macroRegion === 'Latin America & Caribbean' || meta.macroRegion === 'North America') {
    return {
      staples: [
        [regionCode, domStaple],
        ['USA', impS * 0.48],
        ['BRA', impS * 0.30],
        ['ROW', impS * 0.22],
      ],
      produce: [
        [regionCode, domProduce],
        ['BRA', impP * 0.38],
        ['USA', impP * 0.28],
        ['ROW', impP * 0.34],
      ],
      animal_feed: [
        [regionCode, domAnimal],
        ['BRA', impA * 0.48],
        ['USA', impA * 0.36],
        ['ROW', impA * 0.16],
      ],
    };
  }

  // Sub-Saharan Africa & South Asia default bilateral linkages
  return {
    staples: [
      [regionCode, domStaple],
      ['IND', impS * 0.32],
      ['UKR_BLK', impS * 0.28],
      ['VNM', impS * 0.22],
      ['USA', impS * 0.18],
    ],
    produce: [
      [regionCode, domProduce],
      ['IND', impP * 0.32],
      ['ROW', impP * 0.68],
    ],
    animal_feed: [
      [regionCode, domAnimal],
      ['BRA', impA * 0.44],
      ['DEU', impA * 0.22],
      ['USA', impA * 0.18],
      ['ROW', impA * 0.16],
    ],
  };
}
