import { COMMODITIES, COMMODITY_ORDER, DEFAULT_PARAMETERS, REGIONS, REGION_ORDER } from './referenceData';
import {
  CommodityId,
  CustomRegionOverride,
  ModelParameters,
  PathwayId,
  RegionCode,
  RegionalResult,
  SavedScenarioSnapshot,
  StageIndex,
} from './types';

/* ==========================================================================
   1. Shareable URL State Serialization
   ========================================================================== */
export function encodeParamsToSearch(params: ModelParameters): string {
  const sp = new URLSearchParams();
  sp.set('region', params.selectedRegion);
  sp.set('year', String(params.selectedYear));
  sp.set('pathway', params.pathway);
  sp.set('theta', params.thetaAffordabilityCap.toFixed(2));
  sp.set('alpha', params.alphaOvershootPenalty.toFixed(2));
  sp.set('beta', params.betaMarWeight.toFixed(2));
  sp.set('carbon', String(Math.round(params.carbonShadowPriceUsd)));
  if (params.dapFertilizerShockPct !== 0) sp.set('dap', String(params.dapFertilizerShockPct));
  if (params.elNinoYieldAnomalyPct !== 0) sp.set('elnino', String(params.elNinoYieldAnomalyPct));
  if (params.fxDepreciationPct !== 0) sp.set('fx', String(params.fxDepreciationPct));
  if (params.coldChainInvestmentPct !== 0) sp.set('cc', String(params.coldChainInvestmentPct));
  const stageStr = params.stageMultipliers.map((m) => m.toFixed(2)).join(',');
  if (stageStr !== '1.00,1.00,1.00,1.00,1.00') sp.set('stages', stageStr);
  return sp.toString();
}

export function decodeParamsFromUrl(search: string): Partial<ModelParameters> {
  const sp = new URLSearchParams(search);
  const out: Partial<ModelParameters> = {};

  const reg = sp.get('region')?.toUpperCase() as RegionCode | undefined;
  if (reg && REGION_ORDER.includes(reg)) out.selectedRegion = reg;

  const yr = Number(sp.get('year'));
  if (Number.isFinite(yr) && yr >= 2015 && yr <= 2035) out.selectedYear = Math.round(yr);

  const pw = sp.get('pathway') as PathwayId | null;
  if (pw === 'SSP2' || pw === 'SSP5' || pw === 'SAFE_JUST') out.pathway = pw;

  const numClamp = (key: string, min: number, max: number): number | null => {
    const raw = sp.get(key);
    if (raw === null || raw === '') return null;
    const v = Number(raw);
    if (!Number.isFinite(v)) return null;
    return Math.min(max, Math.max(min, v));
  };

  const theta = numClamp('theta', 0.35, 0.65);
  if (theta !== null) out.thetaAffordabilityCap = theta;

  const alpha = numClamp('alpha', 1.0, 3.0);
  if (alpha !== null) out.alphaOvershootPenalty = alpha;

  const beta = numClamp('beta', 0.2, 0.85);
  if (beta !== null) out.betaMarWeight = beta;

  const carbon = numClamp('carbon', 50, 350);
  if (carbon !== null) out.carbonShadowPriceUsd = carbon;

  const dap = numClamp('dap', 0, 120);
  if (dap !== null) out.dapFertilizerShockPct = dap;

  const elnino = numClamp('elnino', -30, 0);
  if (elnino !== null) out.elNinoYieldAnomalyPct = elnino;

  const fx = numClamp('fx', 0, 40);
  if (fx !== null) out.fxDepreciationPct = fx;

  const cc = numClamp('cc', 0, 100);
  if (cc !== null) out.coldChainInvestmentPct = cc;

  const stagesRaw = sp.get('stages');
  if (stagesRaw) {
    const parts = stagesRaw.split(',').map(Number);
    if (parts.length === 5 && parts.every((x) => Number.isFinite(x))) {
      out.stageMultipliers = parts.map((x) =>
        Math.min(1.4, Math.max(0.3, x))
      ) as ModelParameters['stageMultipliers'];
    }
  }

  return out;
}

export function getInitialParametersFromUrl(): ModelParameters {
  if (typeof window === 'undefined') return DEFAULT_PARAMETERS;
  const parsed = decodeParamsFromUrl(window.location.search);
  return { ...DEFAULT_PARAMETERS, ...parsed };
}

/* ==========================================================================
   2. Publication-Ready SVG & True 300-DPI PNG Chart Export (with pHYs chunk)
   ========================================================================== */

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Injects a standard PNG pHYs chunk encoding 300 DPI (11811 pixels per meter)
 * immediately after IHDR so LaTeX, Illustrator, and journal portals read 300 DPI.
 */
async function setPngDpi(pngBlob: Blob, dpi = 300): Promise<Blob> {
  const buf = new Uint8Array(await pngBlob.arrayBuffer());
  // PNG signature is 8 bytes; IHDR chunk is 4(len)+4(type)+13(data)+4(crc)=25 bytes -> offset 33
  if (buf.length < 33) return pngBlob;
  const ppm = Math.round(dpi / 0.0254); // 11811 for 300 DPI

  const physChunk = new Uint8Array(4 + 4 + 9 + 4);
  const dv = new DataView(physChunk.buffer);
  dv.setUint32(0, 9); // data length
  physChunk[4] = 0x70; // 'p'
  physChunk[5] = 0x48; // 'H'
  physChunk[6] = 0x59; // 'Y'
  physChunk[7] = 0x73; // 's'
  dv.setUint32(8, ppm); // X pixels per meter
  dv.setUint32(12, ppm); // Y pixels per meter
  physChunk[16] = 1; // unit = meter
  const crc = crc32(physChunk.subarray(4, 17));
  dv.setUint32(17, crc);

  const out = new Uint8Array(buf.length + physChunk.length);
  out.set(buf.subarray(0, 33), 0);
  out.set(physChunk, 33);
  out.set(buf.subarray(33), 33 + physChunk.length);
  return new Blob([out], { type: 'image/png' });
}

export function exportSvgNodeAsSvg(
  svgEl: SVGSVGElement,
  filename: string,
  grayscale = false
): void {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const vb = svgEl.viewBox.baseVal;
  if (vb && vb.width > 0 && vb.height > 0) {
    clone.setAttribute('width', String(vb.width));
    clone.setAttribute('height', String(vb.height));
  }
  clone.setAttribute(
    'style',
    grayscale
      ? 'filter: grayscale(100%); background: #ffffff;'
      : 'background: #ffffff;'
  );
  const serialized = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportSvgNodeAsPng300Dpi(
  svgEl: SVGSVGElement,
  filename: string,
  grayscale = false
): void {
  const vb = svgEl.viewBox.baseVal;
  const rect = svgEl.getBoundingClientRect();
  const baseW =
    vb && vb.width > 0 ? Math.round(vb.width) : Math.max(720, Math.round(rect.width || 720));
  const baseH =
    vb && vb.height > 0 ? Math.round(vb.height) : Math.max(460, Math.round(rect.height || 460));
  // 300 DPI / 96 CSS px/in = 3.125 exact scale
  const scale = 3.125;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(baseW));
  clone.setAttribute('height', String(baseH));

  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(baseW * scale);
    canvas.height = Math.round(baseH * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (grayscale) {
        ctx.filter = 'grayscale(100%)';
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, baseW, baseH);
      canvas.toBlob(async (rawBlob) => {
        if (!rawBlob) return;
        const dpiBlob = await setPngDpi(rawBlob, 300);
        const pngUrl = URL.createObjectURL(dpiBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename.endsWith('.png') ? filename : `${filename}_300dpi.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

/* ==========================================================================
   3. 16:9 Publication Country Scorecard (2400 x 1350 @ 300 DPI)
   ========================================================================== */
export function downloadCountryScorecardPng(
  result: RegionalResult,
  params: ModelParameters
): void {
  const W = 2400;
  const H = 1350;
  const padX = 112;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Pure white monograph canvas (#ffffff)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Top Header Band — Uppercase spaced antique-gold kicker (#9a7332)
  ctx.fillStyle = '#9a7332';
  ctx.font = '700 24px "DM Sans", "Segoe UI", "DejaVu Sans", sans-serif';
  const kicker = `VERITROPH 3.0  ·  COUNTRY MONOGRAPH  ·  ${result.region.macroRegion.toUpperCase()} (${result.region.code})`;
  ctx.fillText(kicker.split('').join(' '), padX, 96);

  // Main Editorial Serif Title (Georgia, #0f172a)
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 64px Georgia, "DejaVu Serif", serif';
  ctx.fillText(`${result.region.name}: Safe & Just Food System Profile`, padX, 174);

  // Crisp full-width antique-gold horizontal hairline divider (#b08d57, alpha 0.65)
  ctx.save();
  ctx.strokeStyle = '#b08d57';
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, 206);
  ctx.lineTo(W - padX, 206);
  ctx.stroke();
  ctx.restore();

  // Concise muted-slate subtitle (#475569)
  const flwGhgMt =
    result.stages.reduce((acc, s) => acc + s.embodiedGhgKt, 0) / 1000;
  const sub1 = `Horizon ${params.selectedYear} (${params.pathway}) · ${result.region.aezZone} · ${result.region.incomeGroup} income · Annual FLW destroys ${result.nutrientDaysLostPerCapita.iron.toFixed(0)} days of Iron per capita,`;
  const sub2 = `emits ${flwGhgMt.toFixed(2)} Mt CO₂e, and imposes $${result.totalTrueCostFlwBillionUsd.toFixed(2)}B/yr in combined retail, environmental, health, and living-wage damages.`;

  ctx.fillStyle = '#475569';
  ctx.font = '400 28px "DM Sans", "Segoe UI", "DejaVu Sans", sans-serif';
  ctx.fillText(sub1, padX, 256);
  ctx.fillText(sub2, padX, 296);

  // Panel A Header
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 32px Georgia, "DejaVu Serif", serif';
  ctx.fillText('A. Headline Safe & Just Indicators (with 95% Bayesian Credible Intervals)', padX, 376);

  // 4 Warm Alabaster Ivory (#f9f8f4) KPI Cards with #d6d3cb subtle borders
  const cards = [
    {
      label: 'SAFE & JUST INDEX (SJ-FSI)',
      value: result.sjFsi.toFixed(3),
      sub: `95% CI [${result.uncertainty.sjFsi.lo95.toFixed(3)}–${result.uncertainty.sjFsi.hi95.toFixed(3)}]`,
      sub2: `A ${(result.pillarAffordability * 100).toFixed(0)}% · B ${result.pillarBoundaries.toFixed(2)} · Q ${result.pillarQuality.toFixed(2)}`,
      accent: '#1d4e89',
    },
    {
      label: 'DIET AFFORDABILITY (PILLAR A)',
      value: `${(result.pillarAffordability * 100).toFixed(1)}%`,
      sub: `PHD basket $${result.shockForecast.shockedPhdCostUsd.toFixed(0)}/yr`,
      sub2: `Affordability cap θ = ${Math.round(params.thetaAffordabilityCap * 100)}% of income`,
      accent: result.pillarAffordability < 0.5 ? '#9f1d35' : '#0f766e',
    },
    {
      label: 'NUTRIENT-LOSS FOOTPRINT',
      value: `${result.nlfAdultEquivDaysPerCapita.toFixed(1)} d`,
      sub: `95% CI [${result.uncertainty.nlfDays.lo95.toFixed(1)}–${result.uncertainty.nlfDays.hi95.toFixed(1)} d]`,
      sub2: `Adult-equiv. RDA days lost / cap·yr`,
      accent: '#b07d2b',
    },
    {
      label: 'TRUE COST OF FOOD WASTE',
      value: `$${result.totalTrueCostFlwBillionUsd.toFixed(2)}B`,
      sub: `95% CI [$${result.uncertainty.trueCostFlwBillionUsd.lo95.toFixed(2)}B–$${result.uncertainty.trueCostFlwBillionUsd.hi95.toFixed(2)}B]`,
      sub2: `${result.hiddenExternalityMultiplier.toFixed(2)}× observed retail market value`,
      accent: '#9f1d35',
    },
  ];

  const cardY = 408;
  const gap = 32;
  const cardW = (W - padX * 2 - gap * 3) / 4;
  const cardH = 310;

  cards.forEach((c, idx) => {
    const x = padX + idx * (cardW + gap);
    ctx.fillStyle = '#f9f8f4';
    ctx.fillRect(x, cardY, cardW, cardH);
    ctx.strokeStyle = '#d6d3cb';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, cardY, cardW, cardH);

    // Subtle top accent hairline
    ctx.fillStyle = c.accent;
    ctx.fillRect(x, cardY, cardW, 5);

    ctx.fillStyle = '#9a7332';
    ctx.font = '700 19px "DM Sans", "Segoe UI", sans-serif';
    ctx.fillText(c.label, x + 32, cardY + 54);

    ctx.fillStyle = c.accent;
    ctx.font = '700 76px "IBM Plex Mono", monospace';
    ctx.fillText(c.value, x + 32, cardY + 158);

    ctx.fillStyle = '#0f172a';
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillText(c.sub, x + 32, cardY + 220);

    ctx.fillStyle = '#475569';
    ctx.font = '400 21px "DM Sans", "Segoe UI", sans-serif';
    ctx.fillText(c.sub2, x + 32, cardY + 266);
  });

  // Panel B Header
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 32px Georgia, "DejaVu Serif", serif';
  ctx.fillText('B. Priority True-Cost Fiscal & Infrastructure Lever', padX, 804);

  // Alabaster Priority Policy Card
  const topRec = result.policyRecommendations[0];
  ctx.fillStyle = '#f9f8f4';
  ctx.fillRect(padX, 836, W - padX * 2, 336);
  ctx.strokeStyle = '#d6d3cb';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, 836, W - padX * 2, 336);

  ctx.fillStyle = '#9a7332';
  ctx.font = '700 21px "DM Sans", "Segoe UI", sans-serif';
  ctx.fillText(
    `PRIMARY SYSTEM BOTTLENECK: ${result.bottleneckPillar.toUpperCase()}  ·  SURVIVAL RATE S = ${(result.aggregateSurvivalRate * 100).toFixed(1)}%`,
    padX + 42,
    892
  );

  if (topRec) {
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 42px Georgia, "DejaVu Serif", serif';
    ctx.fillText(`${topRec.title} (${topRec.instrument})`, padX + 42, 958);

    ctx.fillStyle = '#1d4e89';
    ctx.font = '600 28px "IBM Plex Mono", monospace';
    ctx.fillText(
      `Impact: +${topRec.estimatedDeltaSjFsi.toFixed(3)} SJ-FSI   ·   Avoided Cost: $${topRec.avoidedTrueCostBillionUsd.toFixed(2)}B/yr   ·   Social Return: ${topRec.bcr.toFixed(1)}× BCR`,
      padX + 42,
      1022
    );

    ctx.fillStyle = '#475569';
    ctx.font = '400 25px "DM Sans", "Segoe UI", sans-serif';
    const rationaleTrunc =
      topRec.rationale.length > 142
        ? `${topRec.rationale.slice(0, 140)}…`
        : topRec.rationale;
    ctx.fillText(rationaleTrunc, padX + 42, 1086);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillText(
      `Trigger: ${topRec.tcaTriggerValue}   ·   Targets: ${topRec.targetExternalities}`,
      padX + 42,
      1136
    );
  }

  // Bottom Micro-Footer Divider & Attribution (#64748b)
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, H - 96);
  ctx.lineTo(W - padX, H - 96);
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '400 22px "DM Sans", "Segoe UI", sans-serif';
  ctx.fillText(
    'Source: VERITROPH 3.0 Unified Physical MRIO, FAOSTAT Food Balance Sheets, World Bank WDI & EAT-Lancet 2.0 Commission.',
    padX,
    H - 52
  );

  const methodNote = `Method: Bilateral Leontief L=(I−A)⁻¹ · Bayesian FLW shrinkage · τ_GHG=$${params.carbonShadowPriceUsd}/t · 300 DPI`;
  const mWidth = ctx.measureText(methodNote).width;
  ctx.fillText(methodNote, W - padX - mWidth, H - 52);

  canvas.toBlob(async (rawBlob) => {
    if (!rawBlob) return;
    const dpiBlob = await setPngDpi(rawBlob, 300);
    const url = URL.createObjectURL(dpiBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `veritroph_${result.region.code.toLowerCase()}_monograph_300dpi.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 'image/png');
}

/* ==========================================================================
   4. Manuscript-Ready LaTeX (booktabs), BibTeX, Quarto (.qmd) & Jupyter (.ipynb)
   ========================================================================== */
export function generateLatexTable(
  allRegions: RegionalResult[],
  savedScenarios: SavedScenarioSnapshot[]
): string {
  const priorityCodes = new Set([
    'GHA',
    'KEN',
    'NGA',
    'ETH',
    'ZAF',
    'EGY',
    'IND',
    'CHN',
    'IDN',
    'VNM',
    'JPN',
    'BRA',
    'MEX',
    'ARG',
    'USA',
    'CAN',
    'DEU',
    'FRA',
    'GBR',
    'AUS',
  ]);
  const displayRegions =
    allRegions.length > 24
      ? allRegions.filter((r) => priorityCodes.has(r.region.code))
      : allRegions;

  const rows = displayRegions
    .map(
      (r) =>
        `${r.region.name} (${r.region.code}) & ${r.sjFsi.toFixed(3)} [${r.uncertainty.sjFsi.lo95.toFixed(
          3
        )}--${r.uncertainty.sjFsi.hi95.toFixed(3)}] & ${(r.pillarAffordability * 100).toFixed(
          1
        )}\\% & ${r.pillarBoundaries.toFixed(3)} & ${r.pillarQuality.toFixed(
          3
        )} & ${r.nlfAdultEquivDaysPerCapita.toFixed(1)} & \\$${r.totalTrueCostFlwBillionUsd.toFixed(
          2
        )}B \\\\`
    )
    .join('\n');

  const scenarioSection =
    savedScenarios.length > 0
      ? `\n% Saved Scenario Comparison Table\n\\begin{table}[htbp]\n\\centering\n\\caption{Comparison of Saved VERITROPH 3.0 Policy Scenarios}\n\\begin{tabular}{llcccc}\n\\toprule\nScenario & Region & SJ-FSI [95\\% CI] & Affordability ($A$) & NLF (d/cap) & True Cost FLW \\\\\n\\midrule\n${savedScenarios
          .map(
            (s) =>
              `${s.name} & ${s.regionCode} & ${s.sjFsi.toFixed(3)} [${s.sjFsiLo95.toFixed(
                3
              )}--${s.sjFsiHi95.toFixed(3)}] & ${(s.pillarAffordability * 100).toFixed(
                1
              )}\\% & ${s.nlfDays.toFixed(1)} & \\$${s.trueCostFlwBillionUsd.toFixed(2)}B \\\\`
          )
          .join('\n')}\n\\bottomrule\n\\end{tabular}\n\\end{table}\n`
      : '';

  return `% Generated by VERITROPH 3.0 Safe & Just Food Systems Workbench
% Requires: \\usepackage{booktabs}
\\begin{table}[htbp]
\\centering
\\caption{Safe \\& Just Food Sustainability Index (SJ-FSI), Nutrient-Loss Footprint, and True Cost of Food Waste with 95\\% Bayesian Credible Intervals}
\\label{tab:veritroph_sjfsi}
\\begin{tabular}{lcccccc}
\\toprule
Region & SJ-FSI [95\\% CI] & Just ($A$) & Safe ($B$) & Quality ($Q$) & NLF (d/cap) & True Cost FLW \\\\
\\midrule
${rows}
\\bottomrule
\\end{tabular}
\\end{table}
${scenarioSection}`;
}

export function generateBibTeX(): string {
  return `@article{veritroph2026,
  title   = {VERITROPH 3.0: A Unified Farm-to-Fork Physical MRIO, True Cost Accounting, and Safe \\& Just Food Sustainability Databank},
  author  = {Sarkodie, Samuel Asumadu},
  journal = {Working Paper / Reproducible Databank-as-Code},
  year    = {2026},
  note    = {Harmonized Python, R, and Stata Pipeline (ORCID: 0000-0001-5035-5983)}
}

@article{eatlancet2025,
  title   = {EAT-Lancet 2.0 Commission on Healthy, Sustainable, and Just Food Systems},
  author  = {Rockstr{\\"o}m, Johan and Willett, Walter and others},
  journal = {The Lancet},
  year    = {2025}
}

@report{sofi2026,
  title       = {The State of Food Security and Nutrition in the World (SOFI) 2026},
  author      = {{FAO, IFAD, UNICEF, WFP and WHO}},
  institution = {Food and Agriculture Organization of the United Nations},
  year        = {2026}
}
`;
}

export function generateQuartoManuscript(
  params: ModelParameters,
  activeRegion: RegionalResult
): string {
  return `---
title: "Supplementary Methods & Reproducible Analysis: ${activeRegion.region.name} (${activeRegion.region.code})"
subtitle: "VERITROPH 3.0 Unified FLW-MRIO, Nutrient-Loss Footprint & True Cost Accounting"
format:
  html:
    toc: true
    code-fold: true
  pdf:
    documentclass: article
execute:
  warning: false
---

## 1. Active Model Calibration

- **Region:** ${activeRegion.region.name} (${activeRegion.region.code})
- **Reference Year & Pathway:** ${params.selectedYear} (${params.pathway})
- **Healthy Diet Affordability Cap ($\\theta$):** ${params.thetaAffordabilityCap.toFixed(2)}
- **Planetary Overshoot Exponent ($\\alpha$):** ${params.alphaOvershootPenalty.toFixed(2)}
- **Social Cost of Carbon ($\\tau_{\\text{GHG}}$):** \\$${params.carbonShadowPriceUsd}/tCO$_2$e
- **Computed SJ-FSI [95% CI]:** ${activeRegion.sjFsi.toFixed(3)} [${activeRegion.uncertainty.sjFsi.lo95.toFixed(3)}–${activeRegion.uncertainty.sjFsi.hi95.toFixed(3)}]

## 2. Reproducing Physical MRIO & Stage Footprints (Python)

\`\`\`{python}
import polars as pl
sjfsi = pl.read_csv("databank_regional_sjfsi.csv")
stage = pl.read_csv("databank_stage_flw.csv")
print(sjfsi.select(["region_code", "sj_fsi", "pillar_affordability", "pillar_boundaries", "nlf_days_pc"]))
\`\`\`

## 3. Reproducing Bayesian Credible Intervals (R)

\`\`\`{r}
library(dplyr)
stage_df <- read.csv("databank_stage_flw.csv")
stage_df |>
  filter(region_code == "${activeRegion.region.code}") |>
  group_by(stage_code, stage_label) |>
  summarise(
    mean_lambda = mean(lambda_mean_pct),
    lo95 = mean(lambda_ci_lo95_pct),
    hi95 = mean(lambda_ci_hi95_pct),
    .groups = "drop"
  )
\`\`\`
`;
}

export function generateJupyterNotebook(
  params: ModelParameters,
  activeRegion: RegionalResult
): string {
  const nb = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      language_info: { name: 'python', version: '3.12' },
    },
    cells: [
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          `# VERITROPH 3.0 Supplementary Notebook — ${activeRegion.region.name} (${activeRegion.region.code})\n`,
          `Calibration: year=${params.selectedYear}, pathway=${params.pathway}, theta=${params.thetaAffordabilityCap.toFixed(
            2
          )}, alpha=${params.alphaOvershootPenalty.toFixed(2)}, tau_GHG=$${params.carbonShadowPriceUsd}/tCO2e.\n`,
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'import polars as pl\n',
          'import numpy as np\n',
          '\n',
          'regional = pl.read_csv("databank_regional_sjfsi.csv")\n',
          'commodity = pl.read_csv("databank_commodity_tca.csv")\n',
          'stage = pl.read_csv("databank_stage_flw.csv")\n',
          'regional.select(["region_code", "sj_fsi", "pillar_affordability", "pillar_boundaries", "nlf_days_pc", "total_true_cost_flw_busd"])\n',
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          `# Inspect True Cost vs Market Price multipliers for ${activeRegion.region.code}\n`,
          `commodity.filter(pl.col("region_code") == "${activeRegion.region.code}").select([\n`,
          '    "commodity_label", "market_price_kg", "true_price_kg", "true_cost_ratio", "total_true_cost_flw_musd"\n',
          ']).sort("true_cost_ratio", descending=True)\n',
        ],
      },
    ],
  };
  return JSON.stringify(nb, null, 2);
}

/* ==========================================================================
   5. Custom BYOD Regional Survey CSV Parser & Sample Template
   ========================================================================== */
export function buildSampleByodCsv(regionCode: RegionCode): string {
  const reg = REGIONS[regionCode];
  const header = 'commodity_id,consumed_kg_per_capita,market_price_usd_kg,s1_loss_pct,s2_loss_pct,s3_loss_pct,s4_loss_pct,s5_loss_pct';
  const rows = COMMODITY_ORDER.map((cid) => {
    const kg = reg.consumedKgPerCapita[cid];
    const price = (COMMODITIES[cid].baseMarketPriceKg * reg.priceLevelIndex).toFixed(2);
    const lambdas = reg.stageLossBase[cid].map((l) => (l * 100).toFixed(1)).join(',');
    return `${cid},${kg},${price},${lambdas}`;
  });
  return [header, ...rows].join('\n');
}

export function parseByodCsv(
  csvText: string,
  filename: string
): { override: CustomRegionOverride; error?: string } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      override: { label: filename, uploadedAt: new Date().toISOString(), rowCount: 0 },
      error: 'CSV must contain a header row and at least one commodity row.',
    };
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idxComm = headers.indexOf('commodity_id');
  const idxKg = headers.indexOf('consumed_kg_per_capita');
  const idxPrice = headers.indexOf('market_price_usd_kg');
  const stageIdxCols = [
    headers.indexOf('s1_loss_pct'),
    headers.indexOf('s2_loss_pct'),
    headers.indexOf('s3_loss_pct'),
    headers.indexOf('s4_loss_pct'),
    headers.indexOf('s5_loss_pct'),
  ];

  if (idxComm === -1) {
    return {
      override: { label: filename, uploadedAt: new Date().toISOString(), rowCount: 0 },
      error: 'Missing required column "commodity_id" (use template for exact column names).',
    };
  }

  const consumedKgPerCapita: Partial<Record<CommodityId, number>> = {};
  const marketPriceKg: Partial<Record<CommodityId, number>> = {};
  const stageSums = [0, 0, 0, 0, 0];
  const stageCounts = [0, 0, 0, 0, 0];
  let matchedRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const cid = cols[idxComm] as CommodityId;
    if (!COMMODITY_ORDER.includes(cid)) continue;
    matchedRows++;

    if (idxKg !== -1) {
      const kg = Number(cols[idxKg]);
      if (Number.isFinite(kg) && kg >= 0 && kg <= 1000) {
        consumedKgPerCapita[cid] = kg;
      }
    }
    if (idxPrice !== -1) {
      const pr = Number(cols[idxPrice]);
      if (Number.isFinite(pr) && pr > 0 && pr <= 200) {
        marketPriceKg[cid] = pr;
      }
    }
    stageIdxCols.forEach((colIdx, sIdx) => {
      if (colIdx !== -1) {
        const pct = Number(cols[colIdx]);
        if (Number.isFinite(pct) && pct >= 0.2 && pct <= 45) {
          stageSums[sIdx] += pct / 100;
          stageCounts[sIdx]++;
        }
      }
    });
  }

  if (matchedRows === 0) {
    return {
      override: { label: filename, uploadedAt: new Date().toISOString(), rowCount: 0 },
      error: 'No valid commodity_id values matched (cereals, legumes, greens, fruits, roots, dairy, poultry_fish, beef).',
    };
  }

  const stageLossMeanOverride: Partial<Record<StageIndex, number>> = {};
  ([0, 1, 2, 3, 4] as StageIndex[]).forEach((s) => {
    if (stageCounts[s] > 0) {
      stageLossMeanOverride[s] = stageSums[s] / stageCounts[s];
    }
  });

  return {
    override: {
      label: filename,
      uploadedAt: new Date().toISOString(),
      rowCount: matchedRows,
      consumedKgPerCapita,
      marketPriceKg,
      stageLossMeanOverride,
    },
  };
}
