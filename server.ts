import express from 'express';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WORLD_REGISTRY_BY_CODE } from './src/engine/worldRegistry.ts';
import { compileManuscriptPdf } from './scripts/generate_manuscript_pdf.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getFallbackMeta(code: string) {
  const entry = WORLD_REGISTRY_BY_CODE[code];
  if (!entry) return null;
  const fallbackLossSharePct =
    entry.incomeGroup === 'Low'
      ? 17.8
      : entry.incomeGroup === 'Low-Middle'
      ? 14.2
      : entry.incomeGroup === 'Upper-Middle'
      ? 11.1
      : 7.9;
  const fallbackCpi =
    entry.incomeGroup === 'Low'
      ? 152.0
      : entry.incomeGroup === 'Low-Middle'
      ? 138.0
      : entry.incomeGroup === 'Upper-Middle'
      ? 128.5
      : 121.4;
  return {
    name: entry.name,
    m49: String(Number(entry.m49)),
    fallbackGdpPpp: entry.gdpPerCapitaPppUsd,
    fallbackPopM: entry.populationMillions,
    fallbackCpi,
    fallbackLossSharePct,
  };
}

interface CachedLivePayload {
  expiresAt: number;
  payload: Record<string, unknown>;
}

const liveCache = new Map<string, CachedLivePayload>();
const CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'VERITROPH-3.0-Observatory/3.0' },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWorldBankLatest(
  iso3: string,
  indicator: string
): Promise<{ value: number; year: number } | null> {
  // Hardcoded HTTPS host with strictly allowlisted iso3 & indicator codes
  const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(
    iso3
  )}/indicator/${encodeURIComponent(indicator)}?format=json&per_page=10&date=2019:2025`;
  const data = (await fetchJsonWithTimeout(url)) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[1])) return null;
  for (const row of data[1] as Array<{ value?: number | null; date?: string }>) {
    if (typeof row?.value === 'number' && Number.isFinite(row.value)) {
      return { value: row.value, year: Number(row.date) || 2024 };
    }
  }
  return null;
}

async function fetchFaostatLossSignal(
  m49: string
): Promise<{ lossKt: number; supplyKt: number; lossSharePct: number; year: number } | null> {
  // FAOSTAT Food Balance Sheet API (5123=Losses, 5142=Food supply for core cereals/pulses)
  const url = `https://fenixservices.fao.org/faostat/api/v1/en/data/FBS?area=${encodeURIComponent(
    m49
  )}&item=2511,2514,2807,2549&element=5123,5142&year=2021,2022,2023&output_type=objects`;
  const data = (await fetchJsonWithTimeout(url, 5000)) as {
    data?: Array<{ 'Element Code'?: string; Year?: string | number; Value?: number | string }>;
  };
  const rows = data?.data;
  if (!Array.isArray(rows) || rows.length === 0) return null;

  let latestYear = 0;
  for (const r of rows) {
    const yr = Number(r.Year);
    if (Number.isFinite(yr) && yr > latestYear) latestYear = yr;
  }
  let lossKt = 0;
  let supplyKt = 0;
  for (const r of rows) {
    if (Number(r.Year) !== latestYear) continue;
    const val = Number(r.Value);
    if (!Number.isFinite(val)) continue;
    if (String(r['Element Code']) === '5123') lossKt += val;
    if (String(r['Element Code']) === '5142') supplyKt += val;
  }
  if (supplyKt <= 0) return null;
  const lossSharePct = Math.min(38, Math.max(2, (lossKt / (lossKt + supplyKt)) * 100));
  return { lossKt, supplyKt, lossSharePct, year: latestYear };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'VERITROPH 3.0 Observatory API',
      version: '3.0.0',
      territories: 243,
      admin1Regions: 96,
    });
  });

  app.get('/api/databank/frontier', (_req, res) => {
    const frontierPath = path.resolve(__dirname, 'data', 'databank', 'frontier_3_snapshot.json');
    if (!fs.existsSync(frontierPath)) {
      res.status(404).json({ error: 'VERITROPH 3.0 frontier snapshot not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.sendFile(frontierPath);
  });

  app.post('/api/audit/scope3', (req, res) => {
    const body = req.body as { items?: Array<{ originHub?: string; commodity?: string; tonnes?: number; lossRatePct?: number }> };
    const items = Array.isArray(body?.items) ? body.items.slice(0, 50) : [];
    const shadow = {
      ghg: 0.185, cropland: 0.09, blueWater: 0.34, npRunoff: 12.5, biodiversity: 48.0,
      novelEntities: 0.045, oceanAcidification: 0.055, aerosolLoading: 0.032, ozoneDepletion: 1.85,
    };
    const commMap: Record<string, { mkt: number; daly: number; wage: number; ghg: number; crop: number; wat: number; np: number }> = {
      cereals: { mkt: 1.15, daly: 0.000018, wage: 0.14, ghg: 1240, crop: 3100, wat: 460, np: 18.5 },
      legumes: { mkt: 2.20, daly: -0.00028, wage: 0.22, ghg: 890, crop: 4200, wat: 310, np: 5.2 },
      greens: { mkt: 1.85, daly: -0.00031, wage: 0.36, ghg: 510, crop: 380, wat: 195, np: 11.4 },
      fruits: { mkt: 2.35, daly: -0.00024, wage: 0.41, ghg: 680, crop: 920, wat: 390, np: 9.6 },
      roots: { mkt: 1.35, daly: 0.00004, wage: 0.25, ghg: 980, crop: 1750, wat: 240, np: 14.2 },
      dairy: { mkt: 1.90, daly: 0.00006, wage: 0.28, ghg: 3150, crop: 2400, wat: 620, np: 34.0 },
      poultry_fish: { mkt: 4.90, daly: 0.00003, wage: 0.58, ghg: 5800, crop: 3400, wat: 780, np: 52.0 },
      beef: { mkt: 11.40, daly: 0.00095, wage: 1.45, ghg: 36500, crop: 14800, wat: 1580, np: 168.0 },
    };
    const hubMult: Record<string, number> = {
      USA: 0.94, BRA: 1.42, EU27: 0.86, IND: 1.08, CHN: 1.06, UKR_BLK: 0.96,
      SSA_HUB: 1.18, MENA_HUB: 1.04, SEA_HUB: 1.16, LAC_OTH: 1.22, ANZ: 0.92, ROW: 1.08,
    };
    let totGrossT = 0; let totGhgT = 0; let totCropHa = 0; let totMkt = 0; let totEnv = 0; let totHlth = 0; let totSoc = 0;
    const lines = items.map((it) => {
      const c = commMap[String(it.commodity || 'cereals')] ?? commMap.cereals;
      const hub = String(it.originHub || 'ROW');
      const m = hubMult[hub] ?? 1.08;
      const netT = Math.max(0, Number(it.tonnes) || 0);
      const loss = Math.min(0.45, Math.max(0.02, (Number(it.lossRatePct) || 18) / 100));
      const grossT = netT / (1 - loss);
      const ghgT = (grossT * c.ghg * m * 1.18) / 1000;
      const cropHa = (grossT * c.crop * m * 1.12) / 10000;
      const mktUsd = grossT * 1000 * c.mkt;
      const envUsd = grossT * m * (c.ghg * shadow.ghg + c.crop * shadow.cropland + c.wat * shadow.blueWater + c.np * shadow.npRunoff) * 1.15;
      const hlthUsd = grossT * 1000 * 95000 * c.daly;
      const socUsd = grossT * 1000 * c.wage * (hub === 'SSA_HUB' ? 1.62 : hub === 'IND' ? 1.38 : hub === 'EU27' ? 0.32 : 0.85);
      totGrossT += grossT; totGhgT += ghgT; totCropHa += cropHa; totMkt += mktUsd; totEnv += envUsd; totHlth += hlthUsd; totSoc += socUsd;
      return {
        originHub: hub, commodity: String(it.commodity || 'cereals'), netTonnes: Number(netT.toFixed(2)),
        grossTonnes: Number(grossT.toFixed(2)), ghgTonnesCo2e: Number(ghgT.toFixed(2)), croplandHa: Number(cropHa.toFixed(2)),
        netTrueCostUsd: Number(Math.max(mktUsd * 0.25, mktUsd + envUsd + hlthUsd + socUsd).toFixed(2)),
      };
    });
    const totTrue = Math.max(totMkt * 0.25, totMkt + totEnv + totHlth + totSoc);
    const ghgInt = (totGhgT * 1000) / Math.max(1e-6, totGrossT * 1000);
    const extRatio = totTrue / Math.max(1, totMkt);
    const score = Math.max(0, Math.min(100, 100 - ghgInt * 5.2 - Math.max(0, extRatio - 1) * 14));
    const grade = score >= 82 ? 'A' : score >= 68 ? 'B' : score >= 52 ? 'C' : score >= 36 ? 'D' : 'F';
    res.json({
      certificateGrade: grade,
      sustainabilityScore: Number(score.toFixed(1)),
      totalGrossTonnes: Number(totGrossT.toFixed(2)),
      totalGhgTonnesCo2e: Number(totGhgT.toFixed(2)),
      totalCroplandHa: Number(totCropHa.toFixed(2)),
      totalMarketCostUsd: Number(totMkt.toFixed(2)),
      totalTrueCostUsd: Number(totTrue.toFixed(2)),
      externalityMultiplier: Number(extRatio.toFixed(2)),
      lineItems: lines,
    });
  });

  app.get('/api/databank/status', (_req, res) => {
    const manifestPath = path.resolve(__dirname, 'data', 'databank', 'veritroph_databank_manifest.json');
    const rParityPath = path.resolve(__dirname, 'output', 'parity', 'r_parity_check.json');
    const stataParityPath = path.resolve(__dirname, 'output', 'parity', 'stata_parity_check.csv');
    if (!fs.existsSync(manifestPath)) {
      res.status(404).json({ ready: false, error: 'Databank manifest not generated yet.' });
      return;
    }
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      const rParity = fs.existsSync(rParityPath) ? JSON.parse(fs.readFileSync(rParityPath, 'utf-8')) : null;
      const stataParityRaw = fs.existsSync(stataParityPath) ? fs.readFileSync(stataParityPath, 'utf-8').trim() : null;
      res.json({ ready: true, manifest, rParity, stataParityCsv: stataParityRaw });
    } catch (err) {
      res.status(500).json({ ready: false, error: err instanceof Error ? err.message : 'Failed to read manifest' });
    }
  });

  app.get('/api/databank/snapshot', (_req, res) => {
    const snapPath = path.resolve(__dirname, 'data', 'databank', 'web_databank_snapshot.json');
    if (!fs.existsSync(snapPath)) {
      res.status(404).json({ error: 'Databank snapshot not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.sendFile(snapPath);
  });

  // Strict AI Studio-only access guard for private manuscript artifacts (never exposed in public/ or dist/)
  const isAiStudioAuthoringRequest = (req: express.Request): boolean => {
    if (process.env.NODE_ENV === 'production') return false;
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').toLowerCase();
    const rawHost = String(req.headers.host || '').toLowerCase();
    const origin = String(req.headers.origin || '').toLowerCase();
    const referer = String(req.headers.referer || '').toLowerCase();
    const combined = `${forwardedHost} ${rawHost} ${origin} ${referer}`;

    // Explicitly block Shared App URL (ais-pre-*) and any external public host
    if (combined.includes('ais-pre-')) return false;

    const effectiveHost = (forwardedHost || rawHost).split(',')[0].trim().split(':')[0];
    return (
      effectiveHost.startsWith('ais-dev-') ||
      effectiveHost === 'localhost' ||
      effectiveHost === '127.0.0.1' ||
      effectiveHost === '0.0.0.0'
    );
  };

  const manuscriptDir = path.resolve(__dirname, 'manuscript');
  const texPath = path.join(manuscriptDir, 'veritroph_nature_food.tex');
  const pdfPath = path.join(manuscriptDir, 'veritroph_nature_food.pdf');
  const pdfPageCache = new Map<string, Buffer>();
  let pdfPageCount = 6;

  const countPdfPages = (filePath: string): number => {
    try {
      const buf = fs.readFileSync(filePath, 'latin1');
      const matches = buf.match(/\/Type\s*\/Page\b(?!s)/g);
      return matches && matches.length > 0 ? matches.length : 6;
    } catch {
      return 6;
    }
  };

  if (fs.existsSync(pdfPath)) {
    pdfPageCount = countPdfPages(pdfPath);
  }

  app.get('/api/manuscript/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!isAiStudioAuthoringRequest(req)) {
      res.json({ accessible: false });
      return;
    }
    if (!fs.existsSync(pdfPath)) {
      try {
        const compiled = await compileManuscriptPdf(__dirname);
        pdfPageCount = compiled.pages;
      } catch {
        // Fall through to status check
      }
    } else {
      pdfPageCount = countPdfPages(pdfPath);
    }
    const texExists = fs.existsSync(texPath);
    const pdfExists = fs.existsSync(pdfPath);
    res.json({
      accessible: texExists || pdfExists,
      scope: 'ai-studio-only',
      texBytes: texExists ? fs.statSync(texPath).size : 0,
      pdfBytes: pdfExists ? fs.statSync(pdfPath).size : 0,
      pages: pdfExists ? pdfPageCount : 0,
    });
  });

  app.post('/api/manuscript/compile', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!isAiStudioAuthoringRequest(req)) {
      res.status(403).json({ error: 'Manuscript compilation is restricted to AI Studio authoring sessions.' });
      return;
    }
    try {
      const meta = await compileManuscriptPdf(__dirname);
      pdfPageCount = meta.pages;
      pdfPageCache.clear();
      res.json({
        ok: true,
        pages: meta.pages,
        pdfBytes: meta.bytes,
        texBytes: fs.existsSync(texPath) ? fs.statSync(texPath).size : 0,
        compiledAt: meta.compiledAt,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'PDF compilation failed',
      });
    }
  });

  app.get('/api/manuscript/page/:pageNum', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!isAiStudioAuthoringRequest(req)) {
      res.status(403).json({ error: 'Manuscript draft is restricted to AI Studio authoring sessions.' });
      return;
    }
    if (!fs.existsSync(pdfPath)) {
      res.status(404).json({ error: 'Compiled PDF not found.' });
      return;
    }
    const pageNum = Math.max(1, Math.min(20, Math.floor(Number(req.params.pageNum) || 1)));
    const mtime = fs.statSync(pdfPath).mtimeMs;
    const cacheKey = `${mtime}_${pageNum}`;
    const cached = pdfPageCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'image/png');
      res.send(cached);
      return;
    }

    execFile(
      'gs',
      [
        '-q',
        '-dNOPAUSE',
        '-dBATCH',
        '-sDEVICE=png16m',
        '-r150',
        `-dFirstPage=${pageNum}`,
        `-dLastPage=${pageNum}`,
        '-sOutputFile=-',
        pdfPath,
      ],
      { encoding: 'buffer', maxBuffer: 12 * 1024 * 1024 },
      (err, stdout) => {
        if (err || !stdout || stdout.length < 100) {
          res.status(500).json({ error: 'Failed to rasterize PDF page preview.' });
          return;
        }
        pdfPageCache.set(cacheKey, stdout);
        res.setHeader('Content-Type', 'image/png');
        res.send(stdout);
      }
    );
  });

  app.get('/api/manuscript/tex', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!isAiStudioAuthoringRequest(req)) {
      res.status(403).json({ error: 'Manuscript draft is restricted to AI Studio authoring sessions.' });
      return;
    }
    if (!fs.existsSync(texPath)) {
      res.status(404).json({ error: 'LaTeX manuscript file not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/x-tex; charset=utf-8');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', 'attachment; filename="veritroph_nature_food.tex"');
    } else {
      res.setHeader('Content-Disposition', 'inline; filename="veritroph_nature_food.tex"');
    }
    res.sendFile(texPath);
  });

  app.get('/api/manuscript/pdf', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!isAiStudioAuthoringRequest(req)) {
      res.status(403).json({ error: 'Manuscript draft is restricted to AI Studio authoring sessions.' });
      return;
    }
    if (!fs.existsSync(pdfPath)) {
      try {
        const compiled = await compileManuscriptPdf(__dirname);
        pdfPageCount = compiled.pages;
      } catch {
        res.status(500).json({ error: 'Failed to compile manuscript PDF.' });
        return;
      }
    }
    res.setHeader('Content-Type', 'application/pdf');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', 'attachment; filename="veritroph_nature_food.pdf"');
    } else {
      res.setHeader('Content-Disposition', 'inline; filename="veritroph_nature_food.pdf"');
    }
    res.sendFile(pdfPath);
  });

  app.get('/api/live-data/:regionCode', async (req, res) => {
    const rawCode = String(req.params.regionCode || '').toUpperCase().trim();
    const meta = getFallbackMeta(rawCode);
    if (!meta) {
      res.status(400).json({ error: 'Unsupported ISO-3166-1 alpha-3 country or territory code.' });
      return;
    }

    const forceRefresh = req.query.refresh === '1';
    const cached = liveCache.get(rawCode);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      res.json({ ...cached.payload, cacheHit: true });
      return;
    }

    const fetchedAt = new Date().toISOString();
    const [gdpRes, popRes, cpiRes, faoRes] = await Promise.allSettled([
      fetchWorldBankLatest(rawCode, 'NY.GDP.PCAP.PP.KD'),
      fetchWorldBankLatest(rawCode, 'SP.POP.TOTL'),
      fetchWorldBankLatest(rawCode, 'FP.CPI.TOTL'),
      fetchFaostatLossSignal(meta.m49),
    ]);

    const gdpLive = gdpRes.status === 'fulfilled' ? gdpRes.value : null;
    const popLive = popRes.status === 'fulfilled' ? popRes.value : null;
    const cpiLive = cpiRes.status === 'fulfilled' ? cpiRes.value : null;
    const faoLive = faoRes.status === 'fulfilled' ? faoRes.value : null;

    const wbLiveCount = [gdpLive, popLive, cpiLive].filter(Boolean).length;
    const source: 'live' | 'partial_live' | 'cached_fallback' =
      wbLiveCount >= 2 && faoLive
        ? 'live'
        : wbLiveCount > 0 || faoLive
        ? 'partial_live'
        : 'cached_fallback';

    const payload = {
      regionCode: rawCode,
      regionName: meta.name,
      source,
      fetchedAt,
      cacheHit: false,
      worldBank: {
        live: wbLiveCount > 0,
        gdpPerCapitaPppUsd: gdpLive ? Math.round(gdpLive.value) : meta.fallbackGdpPpp,
        populationMillions: popLive ? Number((popLive.value / 1e6).toFixed(2)) : meta.fallbackPopM,
        cpiIndex: cpiLive ? Number(cpiLive.value.toFixed(1)) : meta.fallbackCpi,
        latestYear: gdpLive?.year ?? popLive?.year ?? 2024,
      },
      faostat: {
        live: Boolean(faoLive),
        preRetailLossSharePct: faoLive
          ? Number(faoLive.lossSharePct.toFixed(2))
          : meta.fallbackLossSharePct,
        observedLossKt: faoLive ? Math.round(faoLive.lossKt) : null,
        latestYear: faoLive?.year ?? 2023,
      },
    };

    liveCache.set(rawCode, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
    res.json(payload);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[VERITROPH 3.0] Observatory server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
