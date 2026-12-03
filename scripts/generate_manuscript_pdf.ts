import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import PDFDocument from 'pdfkit';

const COLORS = {
  obsidian: '#0f172a',
  kickerGold: '#9a7332',
  hairlineGold: '#b08d57',
  subtitleSlate: '#475569',
  footerSlate: '#64748b',
  alabaster: '#f9f8f4',
  alabasterBorder: '#d6d3cb',
  prussianBlue: '#1d4e89',
  emeraldTeal: '#0f766e',
  ruleLight: '#e2e8f0',
};

const FONT_CANDIDATES = {
  serif: [
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
  ],
  serifBold: [
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
  ],
  serifItalic: [
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
  ],
  sans: [
    '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  ],
  sansBold: [
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  ],
  sansItalic: [
    '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  ],
  mono: [
    '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf',
  ],
};

function resolveFont(candidates: string[], fallback: string): string {
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return fallback;
}

export interface CompiledPdfMeta {
  pdfPath: string;
  bytes: number;
  pages: number;
  compiledAt: string;
}

export function compileManuscriptPdf(rootDir = process.cwd()): Promise<CompiledPdfMeta> {
  return new Promise((resolve, reject) => {
    const outDir = path.resolve(rootDir, 'manuscript');
    const outPdf = path.join(outDir, 'veritroph_nature_food.pdf');
    fs.mkdirSync(outDir, { recursive: true });

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 62, bottom: 58, left: 56, right: 56 },
      bufferPages: true,
      info: {
        Title:
          'A unified farm-to-fork, true-cost and planetary-boundary framework for safe and just global food security',
        Author: 'Samuel Asumadu Sarkodie',
        Subject: 'Nature Food Manuscript Draft — VERITROPH 3.0',
        Keywords:
          'Food Security, Food Loss and Waste, Physical MRIO, True Cost Accounting, Planetary Boundaries, Nature Food',
      },
    });

    // Embed real Unicode TrueType fonts so Ghostscript, Chrome, macOS Preview & Acrobat render cleanly
    const F = {
      serif: 'TB-Serif',
      serifBold: 'TB-SerifBold',
      serifItalic: 'TB-SerifItalic',
      sans: 'TB-Sans',
      sansBold: 'TB-SansBold',
      sansItalic: 'TB-SansItalic',
      mono: 'TB-Mono',
    };
    doc.registerFont(F.serif, resolveFont(FONT_CANDIDATES.serif, 'Times-Roman'));
    doc.registerFont(F.serifBold, resolveFont(FONT_CANDIDATES.serifBold, 'Times-Bold'));
    doc.registerFont(F.serifItalic, resolveFont(FONT_CANDIDATES.serifItalic, 'Times-Italic'));
    doc.registerFont(F.sans, resolveFont(FONT_CANDIDATES.sans, 'Helvetica'));
    doc.registerFont(F.sansBold, resolveFont(FONT_CANDIDATES.sansBold, 'Helvetica-Bold'));
    doc.registerFont(F.sansItalic, resolveFont(FONT_CANDIDATES.sansItalic, 'Helvetica-Oblique'));
    doc.registerFont(F.mono, resolveFont(FONT_CANDIDATES.mono, 'Courier'));

    const stream = fs.createWriteStream(outPdf);
    stream.on('error', reject);
    doc.on('error', reject);
    doc.pipe(stream);

    const pageW = doc.page.width;
    const marginX = 56;
    const contentW = pageW - marginX * 2;

    const ensureSpace = (minHeight: number) => {
      if (doc.y + minHeight > doc.page.height - 64) {
        doc.addPage();
      }
    };

    const sectionHeading = (title: string) => {
      ensureSpace(44);
      doc.moveDown(0.7);
      doc
        .font(F.serifBold)
        .fontSize(12.8)
        .fillColor(COLORS.obsidian)
        .text(title, marginX, doc.y, { width: contentW });
      const ruleY = doc.y + 2;
      doc
        .moveTo(marginX, ruleY)
        .lineTo(marginX + contentW, ruleY)
        .lineWidth(0.6)
        .strokeColor(COLORS.hairlineGold)
        .stroke();
      doc.y = ruleY + 6;
    };

    const subHeading = (title: string) => {
      ensureSpace(34);
      doc.moveDown(0.45);
      doc
        .font(F.serifBold)
        .fontSize(10.6)
        .fillColor(COLORS.obsidian)
        .text(title, marginX, doc.y, { width: contentW });
      doc.moveDown(0.2);
    };

    const bodyParagraph = (text: string) => {
      ensureSpace(32);
      doc
        .font(F.serif)
        .fontSize(9.8)
        .fillColor(COLORS.obsidian)
        .text(text, marginX, doc.y, {
          width: contentW,
          align: 'justify',
          lineGap: 2.6,
        });
      doc.moveDown(0.45);
    };

    const equationBox = (label: string, lines: string[]) => {
      const boxH = 16 + lines.length * 14.5;
      ensureSpace(boxH + 14);
      const topY = doc.y + 2;
      doc
        .rect(marginX, topY, contentW, boxH)
        .fillAndStroke(COLORS.alabaster, COLORS.alabasterBorder);
      doc.font(F.mono).fontSize(8.0).fillColor(COLORS.obsidian);
      lines.forEach((ln, idx) => {
        doc.text(ln, marginX + 10, topY + 8 + idx * 14.5, { width: contentW - 50 });
      });
      doc
        .font(F.serif)
        .fontSize(8.6)
        .fillColor(COLORS.subtitleSlate)
        .text(label, marginX + contentW - 38, topY + boxH / 2 - 5, {
          width: 30,
          align: 'right',
        });
      doc.y = topY + boxH + 8;
    };

    // =========================================================================
    // TITLE & EDITORIAL HEADER BAND
    // =========================================================================
    doc
      .font(F.sansBold)
      .fontSize(8.0)
      .fillColor(COLORS.kickerGold)
      .text('NATURE FOOD   ·   ARTICLE MANUSCRIPT   ·   AI STUDIO AUTHORING COPY', marginX, 52, {
        characterSpacing: 0.7,
      });

    doc.moveDown(0.5);
    doc
      .font(F.serifBold)
      .fontSize(18.0)
      .fillColor(COLORS.obsidian)
      .text(
        'A unified farm-to-fork, true-cost and planetary-boundary framework for safe and just global food security',
        marginX,
        doc.y,
        { width: contentW, lineGap: 2.5 }
      );

    const dividerY = doc.y + 6;
    doc
      .moveTo(marginX, dividerY)
      .lineTo(marginX + contentW, dividerY)
      .lineWidth(0.9)
      .strokeColor(COLORS.hairlineGold)
      .stroke();

    doc.y = dividerY + 8;
    doc
      .font(F.serifBold)
      .fontSize(10.5)
      .fillColor(COLORS.obsidian)
      .text('Samuel Asumadu Sarkodie¹, *', marginX, doc.y);

    doc
      .font(F.serif)
      .fontSize(8.8)
      .fillColor(COLORS.subtitleSlate)
      .text(
        '¹Independent Researcher (Corresponding Author).   *Correspondence: asumadusarkodiesamuel@yahoo.com   |   ORCID: https://orcid.org/0000-0001-5035-5983',
        marginX,
        doc.y + 2
      );

    // =========================================================================
    // ABSTRACT BOX (WARM ALABASTER IVORY)
    // =========================================================================
    const abstractText =
      'Global food-system assessments remain constrained by three structural fractures: food loss and food waste are measured in disconnected institutional silos, food security indices prioritize raw caloric supply over the affordability of a healthy diet, and market prices omit environmental, health and living-wage externalities. Here we introduce VERITROPH 3.0, an open, polyglot physical multi-regional input–output (MRIO), Bayesian hierarchical and True Cost Accounting (TCA) framework harmonized across 243 inhabited ISO 3166-1 countries and territories (8.15 billion people).';

    doc.moveDown(0.8);
    const absTop = doc.y;
    doc.font(F.serif).fontSize(9.2);
    const absTextH = doc.heightOfString(abstractText, {
      width: contentW - 24,
      align: 'justify',
      lineGap: 2.1,
    });
    const absBoxH = absTextH + 30;
    doc
      .rect(marginX, absTop, contentW, absBoxH)
      .fillAndStroke(COLORS.alabaster, COLORS.hairlineGold);
    doc
      .font(F.sansBold)
      .fontSize(7.8)
      .fillColor(COLORS.kickerGold)
      .text('ABSTRACT', marginX + 12, absTop + 9, { characterSpacing: 1.0 });
    doc
      .font(F.serif)
      .fontSize(9.2)
      .fillColor(COLORS.obsidian)
      .text(abstractText, marginX + 12, absTop + 21, {
        width: contentW - 24,
        align: 'justify',
        lineGap: 2.1,
      });
    doc.y = absTop + absBoxH + 10;

    // =========================================================================
    // INTRODUCTION
    // =========================================================================
    sectionHeading('Introduction');
    bodyParagraph(
      'Transforming global food systems to nourish a growing human population within Earth’s biophysical limits represents one of the defining scientific and policy challenges of the twenty-first century [1–3]. Although food production generates approximately US$15 trillion in annual economic value, contemporary agrifood systems simultaneously drive roughly one-third of anthropogenic greenhouse gas (GHG) emissions, over 70% of freshwater withdrawals, and the majority of terrestrial biodiversity loss and biogeochemical nitrogen and phosphorus runoff [2,4,5]. At the same time, billions of people remain unable to afford a nutritionally adequate diet, exposing a stark global asymmetry between social deprivation and ecological overshoot [6,7].'
    );
    bodyParagraph(
      'Despite rapid advances in food-system modelling, empirical research and policy evaluation remain hindered by three persistent structural fractures. First, food loss and food waste (FLW) accounting is institutionally bifurcated: the FAO Food Loss Index tracks pre-retail losses from farm through processing (~13.2% globally) [8], whereas the UNEP Food Waste Index tracks retail, food-service and household waste (~19% globally) [9]. Measuring mass losses in tonnes across disconnected silos obscures cumulative supply-chain compounding and treats a kilogram of wasted leafy greens identically to a kilogram of wasted ruminant meat, masking vast disparities in embedded cropland, blue water and limiting micronutrients [10,11]. Second, conventional food security indices over-index on aggregate caloric availability rather than distributional access to a Planetary Health Diet (PHD) and adherence to Earth-system boundaries [1,6,12]. Third, market food prices fail to internalize hidden environmental, dietary-health and living-wage externalities, creating distorted fiscal incentives in which public agricultural subsidies frequently reinforce both ecological transgression and diet-related morbidity [13,14].'
    );
    bodyParagraph(
      'Here we present VERITROPH 3.0, a unified quantitative model, global databank and open polyglot computational pipeline (Python, R, Stata and interactive TypeScript/SVG analytics) designed to bridge these three divides simultaneously. Across 243 inhabited ISO 3166-1 countries and territories (representing 8.15 billion people), VERITROPH 3.0 couples: (1) an eight-commodity, five-stage farm-to-fork physical MRIO with cross-border bilateral trade linkage (L_{r,s}); (2) a Beta-Binomial Bayesian hierarchical shrinkage model that harmonizes sparse FAO/UNEP empirical surveys across agro-ecological zones (AEZs) and propagates 95% credible intervals (CrIs) end-to-end through every downstream metric; (3) a deficiency-weighted Nutrient-Loss Footprint (NLF) translating wasted mass into lost adult-equivalent days of bioavailable micronutrients; (4) a non-compensatory Safe and Just Food Security Index (SJ-FSI) synthesizing distributional PHD affordability, planetary boundary compliance and nutritional circularity; and (5) an integrated True Cost Accounting (TCA) shadow-pricing and fiscal reallocation engine evaluated dynamically across SSP2, SSP5 and Safe & Just pathways.'
    );

    // =========================================================================
    // RESULTS
    // =========================================================================
    sectionHeading('Results');

    subHeading('No inhabited territory operates within the Safe and Just food corridor');
    bodyParagraph(
      'Evaluating all 243 inhabited countries and territories under 2026 baseline conditions reveals a striking global result: zero territories simultaneously satisfy both the social justice floor (at least 75% of households able to afford a Planetary Health Diet within 52% of disposable income, A ≥ 0.75) and the planetary safe operating ceiling (B ≥ 0.75; Figs. 1 and 2). Across the global panel, the population-weighted SJ-FSI is 0.440 (unweighted territory mean 0.283, median 0.202), spanning from 0.743 in Mauritius (MUS, A = 97.4%, B = 0.564) and 0.722 in Gabon (GAB, A = 89.7%, B = 0.562) to 0.117 (95% CrI: 0.041–0.220) in the United States (USA) and 0.053 in Canada (CAN) among nations with populations exceeding one million.'
    );
    bodyParagraph(
      'Decomposing the SJ-FSI into its three structural pillars exposes a sharp twin global bottleneck (Fig. 2 and Table 1). Globally, 54 territories are constrained primarily by Pillar 1 (Affordability [Just]), whereas 189 territories are constrained primarily by Pillar 2 (Planetary Boundaries [Safe]); none are bottlenecked solely by nutritional circularity (Pillar 3). Across all 243 territories, 2.79 billion people (34.2% of humanity; population-weighted affordability = 65.8%) cannot afford a Planetary Health Diet. In low-income countries (n = 26, 0.76 billion people), mean dietary affordability collapses to 3.5% despite relatively intact biophysical headroom (mean B = 0.657, mean SJ-FSI = 0.221). Conversely, in high-income countries (n = 103, 1.41 billion people), dietary affordability is near-universal (mean 98.3%), yet intensive animal-source diets and high per-capita waste collapse safe planetary space to a mean B = 0.034 (mean SJ-FSI = 0.210)—driven by severe overshoots in agricultural GHG emissions (7.52× the per-capita safe boundary in the United States and 4.98× in Germany) and nitrogen–phosphorus runoff (3.51× and 2.50×, respectively). Lower-middle-income economies (n = 54, 3.14 billion people) record the highest income-group mean SJ-FSI (0.403; A = 37.3%, B = 0.386), including India (0.595 [0.500–0.651]), Nigeria (0.543 [0.428–0.609]) and Ghana (0.497 [0.377–0.562]).'
    );

    subHeading('Unified farm-to-fork MRIO exposes nutrient attrition and displaced land footprints');
    bodyParagraph(
      'Merging pre-retail losses and post-retail waste into a single multiplicative survival chain across five stages—production/harvest (S1), storage and cold-chain transport (S2), processing and packaging (S3), retail and wholesale (S4) and household consumption (S5)—quantifies 6,220.3 Mt of annual gross agricultural food output globally, of which 4,454.0 Mt reaches human ingestion and 1,766.2 Mt (28.4%) is lost or wasted (Fig. 3). FAO-domain pre-retail stages (S1–S3) account for 1,031.6 Mt (58.4% of global FLW), while UNEP-domain retail and household stages (S4–S5) account for 734.6 Mt (41.6%). Crucially, this split inverts along the development gradient: pre-retail stages represent 79.5% of total FLW in low-income countries and 71.2% in lower-middle-income countries (77.6% in Ghana and Kenya), declining to 55.4% in upper-middle-income countries and 39.9% in high-income countries (37.2% in Germany and 31.9% in the United States, where retail and household waste accounts for 68.1%).'
    );
    bodyParagraph(
      'Translating mass attrition through commodity-specific edible fractions and regional micronutrient deficiency weights yields a global population-weighted Nutrient-Loss Footprint (NLF) of 205.5 adult-equivalent days per capita per year. High-income territories average 256.9 days per capita (peaking at 272.1 days [103.8–550.6] in the United States and 260.3 days [88.4–603.9] in Japan), while lower-middle-income systems—where population deficiency weights for iron, zinc and vitamin A are acutely elevated—still lose 185.7 adult-equivalent days per capita (241.1 days in Egypt; 207.1 days in Ghana; 181.1 days in Kenya). Extending the physical Leontief inverse L = (I − A)⁻¹ to bilateral trade flows (L_{r,s}) reveals substantial telecoupled displacement [16]: 60.3% of Egypt’s FLW-embodied cropland occurs outside its borders, alongside 43.9% in Germany, 42.5% in Ghana, 42.2% in Japan, 42.1% in Nigeria and 42.0% in China, versus just 7.7% in Brazil and 9.5% in India.'
    );

    subHeading('Bayesian shrinkage and stage survival elasticities pinpoint highest-leverage interventions');
    bodyParagraph(
      'Pooling observed FAO/UNEP surveys with AEZ-conditioned Beta-Binomial hyperpriors produces calibrated stage-level posteriors and propagates parameter uncertainty end-to-end through the Leontief inverse, boundary overshoot ratios and composite SJ-FSI (Fig. 4a). Perturbing stage-specific loss fractions λ_k by −25% across all five stages and five biophysical boundaries (Fig. 4b) establishes a clear operational dichotomy: across every low- and lower-middle-income anchor economy, Storage and Cold-Chain Transport (S2) delivers the largest Safe Space relief (ΔB = +0.0315 in Ghana, +0.0308 in Kenya, +0.0217 in Nigeria, +0.0205 in Egypt and +0.0194 in India), whereas in every upper-middle- and high-income anchor economy, Household Consumption (S5) dominates biophysical sensitivity (+0.0299 in Japan, +0.0224 in China, +0.0103 in Germany and +0.0050 in Brazil). Because high-income ruminant-heavy diets sit far beyond the exponential overshoot cliff (B = 0.002 in the United States), waste abatement alone yields modest marginal relief (+0.0013) unless paired with dietary composition shifts.'
    );

    subHeading('True Cost Accounting quantifies US$2.73 trillion in hidden FLW costs and high-ROI levers');
    bodyParagraph(
      'Applying VERITROPH 3.0’s True Cost Accounting shadow-price matrix—combining retail prices with MRIO-embodied environmental externalities (default carbon shadow price US$185/tCO₂e [15]), VSLY-scaled dietary health costs and agricultural living-wage gaps—reveals that global FLW carries a market value of US$3.47 trillion per year but a True Cost of US$6.20 trillion per year (Fig. 5). Unpriced externalities embedded strictly within wasted food total US$2.73 trillion annually (1.79× market value). The hidden externality multiplier is inversely correlated with income—averaging 2.23× in low-income and 2.02× in lower-middle-income countries versus 1.73× in upper-middle-income and 1.49× in high-income countries. Absolute FLW True Costs peak in China (US$1,127.7B), India (US$576.2B), the United States (US$519.9B), Brazil (US$175.7B), Nigeria (US$120.4B) and Japan (US$115.5B). Automated TCA-triggered policy counterfactuals yield exceptionally high benefit–cost ratios (Table 1): Targeted PHD Vouchers achieve BCRs of 45.56 (Nigeria), 27.81 (Kenya), 20.72 (Ghana) and 8.75 (India); Date-Labeling and Pay-As-You-Throw Organics achieve 9.79 (Germany) and 9.08 (Japan); and Ruminant Externality Fees with Legume/Produce Subsidy Shifts achieve 9.10 (China), 8.88 (Egypt), 7.14 (United States) and 6.10 (Brazil).'
    );

    subHeading('Pathway divergence from 2015 to 2035 under SSP2, SSP5 and Safe and Just transitions');
    bodyParagraph(
      'Dynamic 2015–2035 simulations reveal dramatic divergence across development pathways (Fig. 6 and Table 1). Under SSP2, gradual income gains modestly improve affordability in lower-income systems (Ghana 0.497 to 0.524; India 0.595 to 0.617) while rising animal-protein intake erodes planetary space in China (0.587 to 0.561) and Brazil (0.262 to 0.225). Under fossil-fueled climate inflation (SSP5), compounding PHD inflation (+28%) and waste (+11%) depress SJ-FSI across every anchor country by 2035 (Kenya 0.375, China 0.440, Brazil 0.133, United States 0.070). Conversely, the Safe & Just Transition—combining SDG 12.3 FLW reduction (−36%), plant-forward dietary shifts (−38% high-income animal intensity) and equitable PHD cost reductions (−8%)—drives transformative gains everywhere by 2035: Japan reaches 0.838, India 0.748, China 0.737, Egypt 0.714, Nigeria 0.707, Germany 0.701, Ghana 0.647, Kenya 0.600, United States 0.462 and Brazil 0.418.'
    );

    // =========================================================================
    // DISCUSSION
    // =========================================================================
    sectionHeading('Discussion');
    bodyParagraph(
      'VERITROPH 3.0 demonstrates that resolving the global food-system trilemma requires abandoning fragmented, single-metric accounting. The finding that zero inhabited territories currently occupy the Safe and Just food corridor reframes food security as a universal transformation imperative: high-income food systems exhibit an acute ecological deficit (mean B = 0.034) mirroring the social affordability deficit (mean A = 3.5%) of low-income food systems. Meaningful progress demands differentiated national strategies—cold-chain infrastructure, climate-resilient yields and PHD vouchers across the 54 affordability-bottlenecked territories, paired with household waste mandates, ruminant externality pricing and plant-protein subsidy reallocation across the 189 boundary-bottlenecked territories.'
    );
    bodyParagraph(
      'Furthermore, our bilateral MRIO results highlight that high- and middle-income importers displace 42–60% of their FLW-embodied cropland onto foreign producer nations, underscoring why telecoupled FLW accounting should be integrated into trade regulations and Nationally Determined Contributions. Quantifying US$2.73 trillion in unpriced FLW externalities demonstrates that even partial repurposing of distortionary agricultural subsidies is a high-yield public investment (BCRs of 6–45). Key limitations—including national-scale aggregation, eight-sector commodity grouping, normative shadow-price discount rates and sparse survey coverage in low-income zones—are mitigated by interactive parameter sensitivity controls and VERITROPH 3.0’s Bring-Your-Own-Data (BYOD) Bayesian updating architecture.'
    );

    // =========================================================================
    // METHODS
    // =========================================================================
    sectionHeading('Methods');
    bodyParagraph(
      'VERITROPH 3.0 harmonizes food-system accounts across 243 inhabited ISO 3166-1 countries and territories (8.15 billion people, 2026 baseline) stratified into four World Bank income groups and eight macro-regions, calibrated to FAOSTAT Food Balance Sheets, World Bank WDI, SOFI dietary affordability data, UNEP Food Waste Index reports and EAT-Lancet 2.0 planetary boundaries [1,6,8,9]. An accompanying Python polars/pydantic ETL pipeline validates live API extracts into Apache Parquet tables.'
    );
    bodyParagraph(
      'Across m = 8 commodity sectors and K = 5 sequential supply-chain stages (S1–S3 FAO pre-retail losses; S4–S5 UNEP retail/household waste), cumulative survival S_{r,i}, required gross production G_{r,i}, total physical waste W_{r,i} and MRIO-embodied biophysical pressures E_{r,b} are governed by:'
    );
    equationBox('(1–2)', [
      'S_{r,i} = Π_{k=1..5}(1 − λ_{r,i,k}),    G_{r,i} = C_{r,i} / S_{r,i},    W_{r,i} = G_{r,i} − C_{r,i}',
      'm_b^T   = e_b^T (I − A)⁻¹,    E_{r,b}^{tot} = Σ_i m_{b,i} G_{r,i},    E_{r,b}^{FLW} = Σ_i m_{b,i} W_{r,i}',
    ]);
    bodyParagraph(
      'Physical waste is mapped into bioavailable attrition across five priority micronutrients u ∈ {Protein, Iron, Zinc, Vitamin A, Folate} weighted by regional deficiency shares ω_{r,u}, and aggregated with lognormal dietary affordability A_r (expenditure cap θ = 0.52), nonlinear planetary overshoot space B_r (α = 1.5 across GHG, cropland, blue water, N/P runoff and biodiversity) and nutritional circularity Q_r (β = 0.65) into the non-compensatory SJ-FSI and True Cost shadow-price ledger:'
    );
    equationBox('(3–5)', [
      'NLF_r    = Σ_{u=1..5} ω_{r,u} [ (Σ_i φ_i · ν_{i,u} · W_{r,i}) / (RDA_u · P_r) ]',
      'A_r      = 1 − Φ((ln(C_r^{PHD}/θ) − μ_r)/σ_r),   B_r = exp(−(1/5) Σ_b v_b max(0, e_{r,b}/B_b* − 1)^α)',
      'SJ-FSI_r = (A_r^{w_A} · B_r^{w_B} · Q_r^{w_Q})^{1/(w_A+w_B+w_Q)},   P_{r,i}^{true} = P_{r,i}^{mkt} + c^{env} + c^{health} + c^{wage}',
    ]);
    bodyParagraph(
      'Stage loss rates are updated through a conjugate Beta-Binomial hierarchical model mirrored in R (brms/cmdstanr), propagating 95% credible intervals end-to-end through survival, MRIO, NLF, TCA, B_r and SJ-FSI. Stage elasticities are evaluated via −25% finite differences. All interactive SVG figures export at true 300 DPI (embedded pHYs chunk) alongside matching Python (matplotlib/geopandas Equal Earth EPSG:8857), R and Stata reproducibility scripts.'
    );

    // =========================================================================
    // TABLE 1
    // =========================================================================
    doc.addPage();
    sectionHeading('Table 1 | Safe & Just Food System Performance Across Anchor Economies & Income Strata');

    const cols = [
      { label: 'Territory / Stratum', w: 92, align: 'left' as const },
      { label: 'SJ-FSI [95% CrI]', w: 80, align: 'center' as const },
      { label: 'A (%)', w: 32, align: 'right' as const },
      { label: 'B', w: 32, align: 'right' as const },
      { label: 'FLW [Pre%]', w: 50, align: 'center' as const },
      { label: 'NLF (d)', w: 34, align: 'right' as const },
      { label: 'For.Land', w: 36, align: 'right' as const },
      { label: 'TCA ($B)', w: 50, align: 'right' as const },
      { label: '2035 (SJ)', w: 38, align: 'right' as const },
      { label: 'Top Policy (BCR)', w: 39, align: 'right' as const },
    ];

    const rows: string[][] = [
      ['Ghana (GHA)', '0.497 [0.377–0.562]', '27.8', '0.661', '31.4 [78]', '207.1', '42.5%', '22.2 [2.0×]', '0.647', 'PHD 20.7'],
      ['Kenya (KEN)', '0.439 [0.325–0.509]', '26.7', '0.476', '29.0 [78]', '181.1', '31.1%', '31.8 [2.2×]', '0.600', 'PHD 27.8'],
      ['Nigeria (NGA)', '0.543 [0.428–0.609]', '36.2', '0.651', '29.0 [74]', '172.1', '42.1%', '120.4 [2.1×]', '0.707', 'PHD 45.6'],
      ['India (IND)', '0.595 [0.500–0.651]', '41.7', '0.694', '24.7 [72]', '153.4', '9.5%', '576.2 [2.1×]', '0.748', 'PHD 8.8'],
      ['Egypt (EGY)', '0.544 [0.386–0.647]', '58.4', '0.377', '28.4 [62]', '241.1', '60.3%', '71.3 [2.0×]', '0.714', 'Rum 8.9'],
      ['Brazil (BRA)', '0.262 [0.138–0.373]', '73.9', '0.031', '25.5 [54]', '184.4', '7.7%', '175.7 [1.9×]', '0.418', 'Rum 6.1'],
      ['China (CHN)', '0.587 [0.372–0.732]', '95.9', '0.284', '30.9 [59]', '246.8', '42.0%', '1127.7 [1.7×]', '0.737', 'Rum 9.1'],
      ['Japan (JPN)', '0.576 [0.346–0.733]', '99.8', '0.240', '30.8 [39]', '260.3', '42.2%', '115.5 [1.4×]', '0.838', 'Lbl 9.1'],
      ['Germany (DEU)', '0.361 [0.224–0.483]', '99.8', '0.055', '24.1 [37]', '182.2', '43.9%', '69.1 [1.5×]', '0.701', 'Lbl 9.8'],
      ['United States', '0.117 [0.041–0.220]', '99.6', '0.002', '29.7 [32]', '272.1', '22.1%', '519.9 [1.5×]', '0.462', 'Rum 7.1'],
      ['Low Inc. (n=26)', '0.221 mean', '3.5', '0.657', '27.4 [80]', '163.9', '—', '2.23× mean', '—', 'Cold-Ch'],
      ['Low-Mid (n=54)', '0.403 mean', '37.3', '0.386', '27.9 [71]', '185.7', '—', '2.02× mean', '—', 'PHD Vch'],
      ['Up-Mid (n=60)', '0.329 mean', '84.4', '0.131', '28.7 [55]', '211.1', '—', '1.73× mean', '—', 'Rum Fee'],
      ['High Inc. (n=103)', '0.210 mean', '98.3', '0.034', '30.7 [40]', '256.9', '—', '1.49× mean', '—', 'Lbl / Fee'],
      ['Global (n=243)', '0.440 (pop-wt)', '65.8', '0.268', '28.4 [58]', '205.5', '—', '$6.20T [1.79×]', '0 in corr.', 'Dual Str.'],
    ];

    let tableY = doc.y + 2;
    doc.rect(marginX, tableY, contentW, 18).fill(COLORS.obsidian);
    let cx = marginX;
    cols.forEach((c) => {
      doc
        .font(F.sansBold)
        .fontSize(6.6)
        .fillColor('#ffffff')
        .text(c.label, cx + 2, tableY + 5, { width: c.w - 4, align: c.align });
      cx += c.w;
    });
    tableY += 18;

    rows.forEach((r, rIdx) => {
      const isSummary = rIdx >= 10;
      const isGlobal = rIdx === rows.length - 1;
      const bg = isGlobal ? '#eef4f8' : rIdx % 2 === 1 ? COLORS.alabaster : '#ffffff';
      doc.rect(marginX, tableY, contentW, 15.5).fill(bg);
      if (rIdx === 10 || isGlobal) {
        doc
          .moveTo(marginX, tableY)
          .lineTo(marginX + contentW, tableY)
          .lineWidth(0.7)
          .strokeColor(COLORS.hairlineGold)
          .stroke();
      }
      let rx = marginX;
      r.forEach((cell, cIdx) => {
        doc
          .font(isGlobal || cIdx === 0 ? F.sansBold : isSummary ? F.sansItalic : F.sans)
          .fontSize(6.6)
          .fillColor(COLORS.obsidian)
          .text(cell, rx + 2, tableY + 4.5, { width: cols[cIdx].w - 4, align: cols[cIdx].align });
        rx += cols[cIdx].w;
      });
      tableY += 15.5;
    });
    doc
      .moveTo(marginX, tableY)
      .lineTo(marginX + contentW, tableY)
      .lineWidth(0.85)
      .strokeColor(COLORS.obsidian)
      .stroke();
    doc.y = tableY + 6;
    doc
      .font(F.serifItalic)
      .fontSize(8)
      .fillColor(COLORS.subtitleSlate)
      .text(
        'Note: Policy abbreviations: PHD = Targeted Planetary Health Diet Vouchers; Rum = Ruminant Externality Fee + Legume/Produce Subsidy Shift; Lbl = Standardized Date-Labeling & Pay-As-You-Throw Organics. Numbers denote Benefit-Cost Ratios (BCR).',
        marginX,
        doc.y,
        { width: contentW }
      );

    // =========================================================================
    // FIGURE LEGENDS
    // =========================================================================
    sectionHeading('Figure Legends');
    const legends = [
      'Fig. 1 | Global spatial distribution of Safe and Just food-system performance across 243 inhabited territories. Equal Earth (EPSG:8857) Natural Earth vector choropleth (Antarctica excluded) encoding regional SJ-FSI scores overlaid with proportional bubbles scaling annual True Cost of FLW (US$ billions), with a three-module bottom dock.',
      'Fig. 2 | Global food-system bifurcation between dietary affordability and planetary safe operating space. (a) Five-boundary planetary overshoot radar comparing total dietary demand against FLW-embodied shares relative to the 1.0× EAT-Lancet 2.0 ceiling. (b) Cross-regional Safe and Just Doughnut equilibrium (N = 243) plotting Pillar 1 (affordability A) against Pillar 2 (safe planetary space B), with bubble area proportional to NLF.',
      'Fig. 3 | Unified farm-to-fork proportional Sankey mass-balance and bilateral MRIO leakage map. Proportional flow from gross agricultural output (G) across five sequential attrition stages—distinguishing FAO pre-retail losses (S1–S3) from UNEP retail/household waste (S4–S5)—paired with cross-border telecoupled leakage arcs.',
      'Fig. 4 | Bayesian hierarchical FLW shrinkage and stage-specific biophysical sensitivity matrix. (a) Stage-level posterior loss means and 95% credible intervals pooling empirical FAO/UNEP surveys with AEZ hyperpriors. (b) Supply-chain survival (λ) sensitivity heatmap quantifying planetary boundary overshoot relief under a −25% stage-loss intervention.',
      'Fig. 5 | True Cost Accounting price decomposition across eight commodity sectors. Stacked breakdown comparing market retail prices against MRIO-embodied environmental shadow costs, VSLY-scaled dietary health externalities and agricultural living-wage gaps.',
      'Fig. 6 | Multi-pathway SJ-FSI trajectories (2015–2035) and Policy Sandbox projections (2025–2050). Historical reconstruction and forward projections comparing SSP2, SSP5, Safe & Just transitions and interactive agricultural intervention portfolios.',
    ];
    legends.forEach((lg) => bodyParagraph(lg));

    // =========================================================================
    // REFERENCES & DECLARATIONS
    // =========================================================================
    sectionHeading('References');
    const refs = [
      '1. Rockström, J. et al. Safe and just Earth system boundaries. Nature 619, 102–111 (2023).',
      '2. Willett, W. et al. Food in the Anthropocene: the EAT–Lancet Commission on healthy diets from sustainable food systems. Lancet 393, 447–492 (2019).',
      '3. Crippa, M. et al. Food systems are responsible for a third of global anthropogenic GHG emissions. Nat. Food 2, 198–209 (2021).',
      '4. Springmann, M. et al. Options for keeping the food system within environmental limits. Nature 562, 519–525 (2018).',
      '5. Poore, J. & Nemecek, T. Reducing food’s environmental impacts through producers and consumers. Science 360, 987–992 (2018).',
      '6. FAO, IFAD, UNICEF, WFP & WHO. The State of Food Security and Nutrition in the World (SOFI) (FAO, 2024).',
      '7. Hirvonen, K., Bai, Y., Headey, D. & Masters, W. A. Affordability of the EAT–Lancet reference diet: a global analysis. Lancet Glob. Health 8, e59–e66 (2020).',
      '8. FAO. The State of Food and Agriculture 2019: Moving Forward on Food Loss and Waste Reduction (FAO, 2019).',
      '9. UNEP. Food Waste Index Report 2024: Think Eat Save (UNEP, 2024).',
      '10. Chen, C., Chaudhary, A. & Mathys, A. Nutritional and environmental losses embedded in global food waste. Resour. Conserv. Recycl. 160, 104912 (2020).',
      '11. Kummu, M. et al. Lost food, wasted resources: global food supply chain losses and their impacts on freshwater, cropland, and fertiliser use. Sci. Total Environ. 438, 477–489 (2012).',
      '12. Béné, C. et al. Global map and indicators of food system sustainability. Sci. Data 6, 279 (2019).',
      '13. FAO. The State of Food and Agriculture 2023: Revealing the True Cost of Food to Transform Agrifood Systems (FAO, 2023).',
      '14. Ruggeri Laderchi, C. et al. The Economics of the Food System Transformation (Food System Economics Commission, 2024).',
      '15. Rennert, K. et al. Comprehensive evidence implies a higher social cost of CO₂. Nature 610, 687–692 (2022).',
      '16. Bruckner, M. et al. Measuring telecouplings in the global land system. Ecol. Econ. 114, 11–21 (2015).',
    ];
    refs.forEach((rf) => {
      ensureSpace(16);
      doc
        .font(F.serif)
        .fontSize(8.4)
        .fillColor(COLORS.obsidian)
        .text(rf, marginX, doc.y, { width: contentW, lineGap: 1.8 });
      doc.moveDown(0.18);
    });

    sectionHeading('Declarations & Data/Code Availability');
    bodyParagraph(
      'Data & Code Availability: All harmonized 243-territory reference tables, scenario databanks, TypeScript simulation modules and reproducible Python (polars/pydantic, matplotlib/geopandas 300-DPI Equal Earth EPSG:8857), R (brms/cmdstanr) and Stata scripts are packaged within the VERITROPH 3.0 observatory. Author contributions: S.A.S. conceived the study, designed the mathematical and econometric framework, developed the VERITROPH 3.0 engine and polyglot codebase, conducted the empirical analysis and wrote the manuscript. Competing interests: The author declares no competing interests.'
    );

    // =========================================================================
    // RUNNING HEADERS & FOOTERS ON ALL PAGES
    // =========================================================================
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const pageNum = i - range.start + 1;
      const savedTop = doc.page.margins.top;
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.top = 0;
      doc.page.margins.bottom = 0;

      if (pageNum > 1) {
        doc
          .font(F.sans)
          .fontSize(7.1)
          .fillColor(COLORS.subtitleSlate)
          .text('VERITROPH 3.0  ·  NATURE FOOD MANUSCRIPT DRAFT', marginX, 24, {
            width: contentW * 0.65,
            height: 12,
            lineBreak: false,
          });
        doc
          .font(F.sansBold)
          .fontSize(7.1)
          .fillColor(COLORS.kickerGold)
          .text('AI STUDIO AUTHORING COPY', marginX + contentW * 0.65, 24, {
            width: contentW * 0.35,
            height: 12,
            align: 'right',
            lineBreak: false,
          });
        doc
          .moveTo(marginX, 37)
          .lineTo(marginX + contentW, 37)
          .lineWidth(0.5)
          .strokeColor(COLORS.hairlineGold)
          .stroke();
      }

      doc
        .moveTo(marginX, doc.page.height - 42)
        .lineTo(marginX + contentW, doc.page.height - 42)
        .lineWidth(0.4)
        .strokeColor(COLORS.ruleLight)
        .stroke();
      doc
        .font(F.sans)
        .fontSize(7.3)
        .fillColor(COLORS.footerSlate)
        .text(
          'VERITROPH 3.0 Observatory — Restricted AI Studio Manuscript Draft',
          marginX,
          doc.page.height - 34,
          { width: contentW * 0.72, height: 12, lineBreak: false }
        );
      doc
        .font(F.sans)
        .fontSize(7.3)
        .fillColor(COLORS.footerSlate)
        .text(`Page ${pageNum} of ${range.count}`, marginX + contentW * 0.72, doc.page.height - 34, {
          width: contentW * 0.28,
          height: 12,
          align: 'right',
          lineBreak: false,
        });

      doc.page.margins.top = savedTop;
      doc.page.margins.bottom = savedBottom;
    }

    doc.flushPages();
    doc.end();

    stream.on('finish', () => {
      const bytes = fs.statSync(outPdf).size;
      resolve({
        pdfPath: outPdf,
        bytes,
        pages: range.count,
        compiledAt: new Date().toISOString(),
      });
    });
  });
}

// Run directly when executed from CLI
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  compileManuscriptPdf()
    .then((meta) => {
      console.log(`Generated ${meta.pdfPath} (${meta.bytes} bytes, ${meta.pages} pages)`);
    })
    .catch((err) => {
      console.error('PDF compilation failed:', err);
      process.exit(1);
    });
}
