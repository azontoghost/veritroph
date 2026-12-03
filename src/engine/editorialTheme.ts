/**
 * Unified Publication Color Palette & Typography Tokens
 * (300 DPI Nature / Econometrica Figure Standard)
 */

export const EDITORIAL_PALETTE = {
  // Canvas & Surfaces
  canvas: '#ffffff',
  alabaster: '#f9f8f4',
  alabasterBorder: '#d6d3cb',

  // Typography & Editorial Chrome
  obsidian: '#0f172a',
  kickerGold: '#9a7332',
  hairlineGold: '#b08d57',
  subtitleSlate: '#475569',
  footerSlate: '#64748b',

  // Axes & Grids
  spineSlate: '#94a3b8',
  gridLight: '#e2e8f0',

  // Harmonized Publication Series Palette (Zero Default Rainbows)
  prussianBlue: '#1d4e89', // Proposed / Primary Series
  emeraldTeal: '#0f766e', // Secondary Proposed Series
  burnishedGold: '#b07d2b', // Highlight / Accent Series
  terracotta: '#c86d2d', // Alternative / Unconstrained Baseline
  imperialClaret: '#9f1d35', // Naive / Shock / Warning Series
  velvetPlum: '#6b3fa0', // ML / Tree Baseline

  // Spatial Map Surfaces (Equal Earth EPSG:8857)
  oceanPearl: '#eef4f8',
  graticuleSlate: '#cbd5e1',
  noDataLand: '#f1efe9',

  // Sequential Heat / Risk Ramp (on pure white)
  heatRamp: [
    '#efeae0',
    '#e5cca3',
    '#d99252',
    '#b5383c',
    '#7a1632',
    '#3b0a1c',
  ] as const,

  // Safe-to-Risk Diverging Ramp (Emerald Teal -> Alabaster -> Claret)
  divergingRamp: [
    '#0f766e',
    '#4f9d95',
    '#b8d8d4',
    '#f9f8f4',
    '#e5cca3',
    '#b5383c',
    '#7a1632',
  ] as const,
} as const;

export const EDITORIAL_FONTS = {
  serif: 'Georgia, "DejaVu Serif", "Times New Roman", serif',
  sans: '"DM Sans", "Segoe UI", "DejaVu Sans", system-ui, sans-serif',
  mono: '"IBM Plex Mono", "DejaVu Sans Mono", ui-monospace, monospace',
} as const;

/**
 * Interpolates a normalized value t in [0, 1] along the 6-stop sequential
 * heat/risk ramp (#efeae0 -> #e5cca3 -> #d99252 -> #b5383c -> #7a1632 -> #3b0a1c).
 */
export function sampleHeatRamp(t: number): string {
  const stops = EDITORIAL_PALETTE.heatRamp;
  const safeT = Number.isFinite(t) ? t : 0;
  const clamped = Math.min(1, Math.max(0, safeT));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  return lerpHex(stops[idx], stops[idx + 1], frac);
}

/**
 * Samples a reversed sustainability ramp for SJ-FSI where higher score = safer/better
 * (low SJ-FSI = deep claret #7a1632 / #b5383c, mid = burnished gold #e5cca3, high = deep emerald/prussian).
 */
export function sampleSjFsiColor(sjFsi: number): string {
  // Typical SJ-FSI spans [0.15, 0.80]
  const safeVal = Number.isFinite(sjFsi) ? sjFsi : 0.45;
  const t = Math.min(1, Math.max(0, (safeVal - 0.15) / 0.65));
  const stops = ['#7a1632', '#b5383c', '#d99252', '#e5cca3', '#6ca69e', '#0f766e', '#1d4e89'];
  const scaled = t * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  return lerpHex(stops[idx], stops[idx + 1], frac);
}

export function lerpHex(hexA: string, hexB: string, t: number): string {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r1 = (a >> 16) & 255;
  const g1 = (a >> 8) & 255;
  const b1 = a & 255;
  const r2 = (b >> 16) & 255;
  const g2 = (b >> 8) & 255;
  const b2 = b & 255;
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

/**
 * Explicit vertical layout chrome heights inside every editorial SVG figure
 * so header bands, plot zones, and bottom micro-footers never crowd or clip.
 */
export const EDITORIAL_CHROME = {
  padX: 28,
  headerHeight: 82,
  footerHeight: 28,
} as const;
