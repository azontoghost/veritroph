import React from 'react';
import { Download } from 'lucide-react';
import { EDITORIAL_FONTS, EDITORIAL_PALETTE } from '../engine/editorialTheme';
import { exportSvgNodeAsPng300Dpi, exportSvgNodeAsSvg } from '../engine/exports';

export const FigureExportToolbar: React.FC<{
  svgRef: React.RefObject<SVGSVGElement | null>;
  filename: string;
  grayscale: boolean;
  onToggleGrayscale: () => void;
}> = ({ svgRef, filename, grayscale, onToggleGrayscale }) => (
  <div className="flex items-center gap-1.5 text-[11px] shrink-0">
    <button
      type="button"
      onClick={onToggleGrayscale}
      className={`px-2 py-1 rounded-xs border transition-colors whitespace-nowrap cursor-pointer ${
        grayscale
          ? 'bg-[#0f172a] text-white border-[#0f172a]'
          : 'bg-white text-[#475569] border-[#d6d3cb] hover:bg-[#f9f8f4]'
      }`}
      title="Preview & export in grayscale-safe print journal palette"
    >
      Print B&amp;W
    </button>
    <button
      type="button"
      onClick={() => svgRef.current && exportSvgNodeAsSvg(svgRef.current, filename, grayscale)}
      className="inline-flex items-center gap-1 px-2 py-1 rounded-xs border border-[#d6d3cb] bg-white text-[#475569] hover:text-[#0f172a] hover:bg-[#f9f8f4] transition-colors whitespace-nowrap cursor-pointer"
      title="Download vector SVG monograph figure"
    >
      <Download className="w-3 h-3" />
      SVG
    </button>
    <button
      type="button"
      onClick={() => svgRef.current && exportSvgNodeAsPng300Dpi(svgRef.current, filename, grayscale)}
      className="inline-flex items-center gap-1 px-2 py-1 rounded-xs border border-[#b08d57]/70 bg-[#f9f8f4] text-[#0f172a] hover:bg-[#efeae0] transition-colors whitespace-nowrap font-medium cursor-pointer"
      title="Download 300-DPI PNG figure with embedded 300-DPI pHYs metadata"
    >
      PNG 300 DPI
    </button>
  </div>
);

interface EditorialSvgChromeProps {
  width: number;
  height: number;
  kicker: string;
  title: string;
  subtitle: string;
  source?: string;
  methodology?: string;
  padX?: number;
  compact?: boolean;
}

/**
 * Pure-SVG Publication Chrome (White canvas #ffffff, antique-gold kicker #9a7332,
 * Georgia serif title #0f172a, full-width antique-gold hairline #b08d57, muted-slate
 * subtitle #475569, and bottom micro-footer #64748b).
 *
 * Uses explicit coordinate spacing so headers, plots, and footers never collide.
 */
export const EditorialSvgChrome: React.FC<EditorialSvgChromeProps> = ({
  width,
  height,
  kicker,
  title,
  subtitle,
  source = 'Source: VERITROPH 3.0 Unified MRIO · FAOSTAT · World Bank WDI · EAT-Lancet 2.0',
  methodology = '300 DPI Monograph · 95% Bayesian Credible Intervals',
  padX = 24,
  compact = false,
}) => {
  const kickerY = compact ? 18 : 21;
  const titleY = compact ? 37 : 44;
  const dividerY = compact ? 45 : 53;
  const subtitleY = compact ? 59 : 68;
  const footerLineY = height - 22;
  const footerTextY = height - 9;

  return (
    <g className="editorial-chrome">
      {/* Pure White Canvas */}
      <rect x={0} y={0} width={width} height={height} fill={EDITORIAL_PALETTE.canvas} />

      {/* Top Header Band */}
      <text
        x={padX}
        y={kickerY}
        fill={EDITORIAL_PALETTE.kickerGold}
        fontFamily={EDITORIAL_FONTS.sans}
        fontSize={compact ? 8.2 : 8.8}
        fontWeight={700}
        letterSpacing={1.45}
      >
        {kicker.toUpperCase()}
      </text>

      <text
        x={padX}
        y={titleY}
        fill={EDITORIAL_PALETTE.obsidian}
        fontFamily={EDITORIAL_FONTS.serif}
        fontSize={compact ? 15.5 : 17.5}
        fontWeight={700}
      >
        {title}
      </text>

      {/* Crisp full-width antique-gold horizontal hairline divider */}
      <line
        x1={padX}
        y1={dividerY}
        x2={width - padX}
        y2={dividerY}
        stroke={EDITORIAL_PALETTE.hairlineGold}
        strokeWidth={0.85}
        strokeOpacity={0.65}
      />

      <text
        x={padX}
        y={subtitleY}
        fill={EDITORIAL_PALETTE.subtitleSlate}
        fontFamily={EDITORIAL_FONTS.sans}
        fontSize={compact ? 9.2 : 9.8}
        fontWeight={400}
      >
        {subtitle}
      </text>

      {/* Bottom Micro-Footer */}
      <line
        x1={padX}
        y1={footerLineY}
        x2={width - padX}
        y2={footerLineY}
        stroke={EDITORIAL_PALETTE.gridLight}
        strokeWidth={0.75}
      />
      <text
        x={padX}
        y={footerTextY}
        fill={EDITORIAL_PALETTE.footerSlate}
        fontFamily={EDITORIAL_FONTS.sans}
        fontSize={7.6}
      >
        {source}
      </text>
      <text
        x={width - padX}
        y={footerTextY}
        textAnchor="end"
        fill={EDITORIAL_PALETTE.footerSlate}
        fontFamily={EDITORIAL_FONTS.sans}
        fontSize={7.6}
      >
        {methodology}
      </text>
    </g>
  );
};

interface EditorialCalloutPillProps {
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  targetX: number;
  targetY: number;
  title: string;
  detail: string;
  accentColor?: string;
}

/**
 * White-bordered callout pill (#ffffff, #b08d57 antique-gold edge) with clean leader arrow.
 */
export const EditorialCalloutPill: React.FC<EditorialCalloutPillProps> = ({
  boxX,
  boxY,
  boxW,
  boxH,
  targetX,
  targetY,
  title,
  detail,
  accentColor = EDITORIAL_PALETTE.obsidian,
}) => {
  const anchorX =
    targetX < boxX ? boxX : targetX > boxX + boxW ? boxX + boxW : boxX + boxW / 2;
  const anchorY =
    targetY < boxY ? boxY : targetY > boxY + boxH ? boxY + boxH : boxY + boxH / 2;

  return (
    <g className="pointer-events-none">
      <line
        x1={anchorX}
        y1={anchorY}
        x2={targetX}
        y2={targetY}
        stroke={EDITORIAL_PALETTE.hairlineGold}
        strokeWidth={0.95}
      />
      <circle
        cx={targetX}
        cy={targetY}
        r={2.5}
        fill={EDITORIAL_PALETTE.canvas}
        stroke={EDITORIAL_PALETTE.hairlineGold}
        strokeWidth={1.3}
      />
      <rect
        x={boxX}
        y={boxY}
        width={boxW}
        height={boxH}
        rx={3}
        fill={EDITORIAL_PALETTE.canvas}
        stroke={EDITORIAL_PALETTE.hairlineGold}
        strokeWidth={0.9}
      />
      <text
        x={boxX + 7}
        y={boxY + 12}
        fill={accentColor}
        fontFamily={EDITORIAL_FONTS.sans}
        fontSize={8.2}
        fontWeight={700}
      >
        {title}
      </text>
      <text
        x={boxX + 7}
        y={boxY + 23}
        fill={EDITORIAL_PALETTE.subtitleSlate}
        fontFamily={EDITORIAL_FONTS.mono}
        fontSize={7.6}
      >
        {detail}
      </text>
    </g>
  );
};
