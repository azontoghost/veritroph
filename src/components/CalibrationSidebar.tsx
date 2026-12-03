import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { buildSampleByodCsv, parseByodCsv } from '../engine/exports';
import { triggerTextDownload } from '../engine/polyglotGenerator';
import {
  DEFAULT_PARAMETERS,
  FLAGSHIP_REGION_CODES,
  REGIONS,
  REGION_ORDER,
  SCENARIO_PRESETS,
  STAGES,
} from '../engine/referenceData';
import {
  CustomRegionOverride,
  ModelParameters,
  PathwayId,
  PinnableParamKey,
  RegionCode,
} from '../engine/types';

function formatPop(popMillions: number): string {
  if (popMillions >= 1) return `${popMillions.toFixed(1)}M`;
  const thousands = popMillions * 1000;
  if (thousands >= 1) return `${thousands.toFixed(thousands >= 10 ? 0 : 1)}k`;
  return `${Math.max(50, Math.round(popMillions * 1_000_000)).toLocaleString()}`;
}

const FLAGSHIP_SET = new Set<string>(FLAGSHIP_REGION_CODES);

interface CalibrationSidebarProps {
  params: ModelParameters;
  onChange: (next: ModelParameters) => void;
  activePresetId: string | null;
  onApplyPreset: (presetId: string) => void;
  pinnedKeys: Set<PinnableParamKey>;
  onTogglePin: (key: PinnableParamKey) => void;
  activeOverride: CustomRegionOverride | undefined;
  onApplyCustomOverride: (override: CustomRegionOverride) => void;
  onClearCustomOverride: () => void;
}

export const CalibrationSidebar: React.FC<CalibrationSidebarProps> = ({
  params,
  onChange,
  activePresetId,
  onApplyPreset,
  pinnedKeys,
  onTogglePin,
  activeOverride,
  onApplyCustomOverride,
  onClearCustomOverride,
}) => {
  const [openGroups, setOpenGroups] = useState({
    temporal: true,
    shocks: true,
    stages: false,
    structural: false,
    byod: false,
  });
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [regionQuery, setRegionQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [pickerOpen]);

  const filteredRegionCodes = useMemo(() => {
    const q = regionQuery.trim().toLowerCase();
    if (!q) return REGION_ORDER;
    return REGION_ORDER.filter((code) => {
      const r = REGIONS[code];
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.macroRegion.toLowerCase().includes(q) ||
        r.aezZone.toLowerCase().includes(q)
      );
    });
  }, [regionQuery]);

  const toggleGroup = (key: keyof typeof openGroups) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateStageMult = (index: number, value: number) => {
    const nextMults = [...params.stageMultipliers] as ModelParameters['stageMultipliers'];
    nextMults[index] = value;
    onChange({ ...params, stageMultipliers: nextMults });
  };

  const handleReset = () => {
    const base = { ...DEFAULT_PARAMETERS, selectedRegion: params.selectedRegion };
    // Preserve pinned parameters even on reset
    for (const key of pinnedKeys) {
      (base as Record<string, unknown>)[key] = params[key];
    }
    onChange(base);
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setUploadError(null);
    const text = await file.text();
    const { override, error } = parseByodCsv(text, file.name);
    if (error) {
      setUploadError(error);
      return;
    }
    onApplyCustomOverride(override);
  };

  const selectedProfile = REGIONS[params.selectedRegion];

  return (
    <aside className="w-full lg:w-[324px] xl:w-[344px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
      <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 tracking-tight">
            Model Calibration
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {selectedProfile.aezZone} · {selectedProfile.incomeGroup} income
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 rounded-md transition-colors whitespace-nowrap shrink-0"
          title="Reset unpinned calibration parameters to 2026 baseline"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      <div className="p-5 space-y-5 overflow-y-auto">
        {/* Searchable Country & Territory Selector (All 244 Global Entries) */}
        <div ref={pickerRef} className="relative">
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="region-picker-trigger"
              className="block text-xs font-medium text-slate-700"
            >
              Focus Country / Territory
            </label>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {REGION_ORDER.length} global
            </span>
          </div>

          <button
            id="region-picker-trigger"
            type="button"
            onClick={() => {
              setPickerOpen((open) => {
                const next = !open;
                if (next) {
                  setRegionQuery('');
                  setTimeout(() => searchInputRef.current?.focus(), 0);
                }
                return next;
              });
            }}
            aria-expanded={pickerOpen}
            className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md text-slate-900 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 cursor-pointer"
          >
            <span className="truncate text-left">
              <span className="font-medium">{selectedProfile.name}</span>{' '}
              <span className="font-mono text-xs text-slate-500">({selectedProfile.code})</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                pickerOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {pickerOpen && (
            <div className="absolute left-0 right-0 top-[68px] z-30 bg-white border border-slate-300 rounded-md shadow-lg overflow-hidden">
              <div className="p-2 border-b border-slate-200 bg-slate-50 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={regionQuery}
                  onChange={(e) => setRegionQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setPickerOpen(false);
                    } else if (e.key === 'Enter' && filteredRegionCodes.length > 0) {
                      onChange({
                        ...params,
                        selectedRegion: filteredRegionCodes[0] as RegionCode,
                      });
                      setPickerOpen(false);
                    }
                  }}
                  placeholder={`Search ${REGION_ORDER.length} countries, ISO3, region...`}
                  className="w-full text-xs bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none py-1"
                />
                {regionQuery && (
                  <button
                    type="button"
                    onClick={() => setRegionQuery('')}
                    className="p-0.5 text-slate-400 hover:text-slate-700"
                    aria-label="Clear country search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {filteredRegionCodes.length === 0 ? (
                  <div className="px-3 py-4 text-xs text-slate-500 text-center">
                    No country or territory matches &ldquo;{regionQuery}&rdquo;.
                  </div>
                ) : (
                  filteredRegionCodes.map((code) => {
                    const r = REGIONS[code];
                    const isSelected = code === params.selectedRegion;
                    const isFlagship = FLAGSHIP_SET.has(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          onChange({ ...params, selectedRegion: code as RegionCode });
                          setPickerOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50/80 text-teal-950'
                            : 'hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">
                            {r.name}{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({r.code})
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {r.macroRegion} · {r.incomeGroup}
                          </div>
                        </div>
                        {isFlagship && (
                          <span className="text-[10px] font-mono text-teal-800 shrink-0">
                            Ref
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>
                  {filteredRegionCodes.length} / {REGION_ORDER.length} shown
                </span>
                <span>Ref = flagship benchmark</span>
              </div>
            </div>
          )}

          <div className="mt-2.5 grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 text-xs">
            <div>
              <span className="text-slate-500 block">Population</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatPop(selectedProfile.populationMillions)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Cold-Chain</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {Math.round(selectedProfile.coldChainIndex * 100)}%
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Fert. Import</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {Math.round(selectedProfile.fertilizerImportDep * 100)}%
              </span>
            </div>
          </div>
        </div>

        {/* Temporal Year & SSP Pathway */}
        <div className="pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => toggleGroup('temporal')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-900 mb-3"
          >
            <span>Horizon &amp; Pathway ({params.selectedYear})</span>
            {openGroups.temporal ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {openGroups.temporal && (
            <div className="space-y-3">
              <SliderRow
                label="Simulation Year (2015–2035)"
                value={params.selectedYear}
                min={2015}
                max={2035}
                step={1}
                format={(v) => String(Math.round(v))}
                onChange={(v) => onChange({ ...params, selectedYear: Math.round(v) })}
              />
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                {(
                  [
                    ['SSP2', 'SSP2 Base'],
                    ['SSP5', 'SSP5 High'],
                    ['SAFE_JUST', 'Safe & Just'],
                  ] as [PathwayId, string][]
                ).map(([pw, label]) => (
                  <button
                    key={pw}
                    type="button"
                    onClick={() => onChange({ ...params, pathway: pw })}
                    className={`px-2 py-1.5 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap ${
                      params.pathway === pw
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Scenario Presets */}
        <div className="pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-2">
            <span>Research Scenarios</span>
            {pinnedKeys.size > 0 && (
              <span className="font-mono text-[11px] text-teal-800">
                {pinnedKeys.size} pinned
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            {SCENARIO_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className={`w-full text-left px-3 py-2 rounded-md border transition-colors ${
                    isActive
                      ? 'bg-teal-50/70 border-teal-700/40 text-slate-900'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{preset.label}</span>
                    {isActive && (
                      <span className="text-[11px] font-mono text-teal-800 shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {preset.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Group 1: Telecoupled Shocks & Cold-Chain */}
        <div className="pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => toggleGroup('shocks')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-900 mb-3"
          >
            <span>Telecoupled Shocks &amp; Infrastructure</span>
            {openGroups.shocks ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {openGroups.shocks && (
            <div className="space-y-3.5">
              <SliderRow
                label="DAP Fertilizer Price Shock"
                value={params.dapFertilizerShockPct}
                min={0}
                max={120}
                step={5}
                format={(v) => `+${Math.round(v)}%`}
                pinned={pinnedKeys.has('dapFertilizerShockPct')}
                onTogglePin={() => onTogglePin('dapFertilizerShockPct')}
                onChange={(v) => onChange({ ...params, dapFertilizerShockPct: v })}
              />
              <SliderRow
                label="El Niño Yield Anomaly"
                value={params.elNinoYieldAnomalyPct}
                min={-30}
                max={0}
                step={1}
                format={(v) => `${Math.round(v)}%`}
                pinned={pinnedKeys.has('elNinoYieldAnomalyPct')}
                onTogglePin={() => onTogglePin('elNinoYieldAnomalyPct')}
                onChange={(v) => onChange({ ...params, elNinoYieldAnomalyPct: v })}
              />
              <SliderRow
                label="FX Currency Depreciation"
                value={params.fxDepreciationPct}
                min={0}
                max={40}
                step={2}
                format={(v) => `+${Math.round(v)}%`}
                pinned={pinnedKeys.has('fxDepreciationPct')}
                onTogglePin={() => onTogglePin('fxDepreciationPct')}
                onChange={(v) => onChange({ ...params, fxDepreciationPct: v })}
              />
              <SliderRow
                label="Cold-Chain Gap Closed"
                value={params.coldChainInvestmentPct}
                min={0}
                max={100}
                step={5}
                format={(v) => `${Math.round(v)}%`}
                pinned={pinnedKeys.has('coldChainInvestmentPct')}
                onTogglePin={() => onTogglePin('coldChainInvestmentPct')}
                onChange={(v) => onChange({ ...params, coldChainInvestmentPct: v })}
              />
            </div>
          )}
        </div>

        {/* Group 2: Supply-Chain Stage Multipliers */}
        <div className="pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => toggleGroup('stages')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-900 mb-3"
          >
            <span>Stage Loss Modifiers (λ₁–λ₅)</span>
            {openGroups.stages ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {openGroups.stages && (
            <div className="space-y-3.5">
              {STAGES.map((stage) => (
                <SliderRow
                  key={stage.code}
                  label={`${stage.code} · ${stage.shortLabel}`}
                  value={params.stageMultipliers[stage.index]}
                  min={0.3}
                  max={1.4}
                  step={0.05}
                  format={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => updateStageMult(stage.index, v)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Group 3: Structural Index & TCA Parameters */}
        <div className="pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => toggleGroup('structural')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-900 mb-3"
          >
            <span>SJ-FSI &amp; Shadow-Price Parameters</span>
            {openGroups.structural ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {openGroups.structural && (
            <div className="space-y-3.5">
              <SliderRow
                label="Affordability Cap (θ)"
                value={params.thetaAffordabilityCap}
                min={0.35}
                max={0.65}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                pinned={pinnedKeys.has('thetaAffordabilityCap')}
                onTogglePin={() => onTogglePin('thetaAffordabilityCap')}
                onChange={(v) => onChange({ ...params, thetaAffordabilityCap: v })}
              />
              <SliderRow
                label="Overshoot Penalty (α)"
                value={params.alphaOvershootPenalty}
                min={1.0}
                max={3.0}
                step={0.1}
                format={(v) => v.toFixed(2)}
                pinned={pinnedKeys.has('alphaOvershootPenalty')}
                onTogglePin={() => onTogglePin('alphaOvershootPenalty')}
                onChange={(v) => onChange({ ...params, alphaOvershootPenalty: v })}
              />
              <SliderRow
                label="MAR vs Circularity Weight (β)"
                value={params.betaMarWeight}
                min={0.2}
                max={0.85}
                step={0.05}
                format={(v) => v.toFixed(2)}
                pinned={pinnedKeys.has('betaMarWeight')}
                onTogglePin={() => onTogglePin('betaMarWeight')}
                onChange={(v) => onChange({ ...params, betaMarWeight: v })}
              />
              <SliderRow
                label="Carbon Shadow Price (τ_GHG)"
                value={params.carbonShadowPriceUsd}
                min={50}
                max={350}
                step={15}
                format={(v) => `$${Math.round(v)}/t`}
                pinned={pinnedKeys.has('carbonShadowPriceUsd')}
                onTogglePin={() => onTogglePin('carbonShadowPriceUsd')}
                onChange={(v) => onChange({ ...params, carbonShadowPriceUsd: v })}
              />
              <div className="pt-2 space-y-2">
                <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                  <span>Include Dietary Health DALYs</span>
                  <input
                    type="checkbox"
                    checked={params.includeHealthExternalities}
                    onChange={(e) =>
                      onChange({ ...params, includeHealthExternalities: e.target.checked })
                    }
                    className="h-4 w-4 accent-teal-700 rounded"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                  <span>Include Living-Wage Gap (Ψ)</span>
                  <input
                    type="checkbox"
                    checked={params.includeWageGap}
                    onChange={(e) =>
                      onChange({ ...params, includeWageGap: e.target.checked })
                    }
                    className="h-4 w-4 accent-teal-700 rounded"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Group 4: Custom Regional Survey CSV Upload (BYOD) */}
        <div className="pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={() => toggleGroup('byod')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-900 mb-3"
          >
            <span>
              Custom Survey CSV (BYOD){activeOverride ? ' · Active' : ''}
            </span>
            {openGroups.byod ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {openGroups.byod && (
            <div className="space-y-3 text-xs">
              <p className="text-slate-500 leading-relaxed">
                Upload regional consumption, local market prices, or field FLW percentages to
                override {selectedProfile.name}&apos;s baseline and compute a custom SJ-FSI profile.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 rounded-sm transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextDownload(
                      `veritroph_template_${params.selectedRegion.toLowerCase()}.csv`,
                      buildSampleByodCsv(params.selectedRegion),
                      'text/csv'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-sm transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Template
                </button>
              </div>

              {uploadError && (
                <p className="text-rose-700 font-medium">{uploadError}</p>
              )}

              {activeOverride && (
                <div className="p-2.5 bg-teal-50/70 border border-teal-700/30 rounded-sm flex items-center justify-between gap-2">
                  <div className="truncate">
                    <div className="font-medium text-teal-900 truncate">
                      {activeOverride.label}
                    </div>
                    <div className="text-[11px] font-mono text-teal-700">
                      {activeOverride.rowCount} commodities applied
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClearCustomOverride}
                    className="p-1.5 text-teal-800 hover:text-rose-700"
                    title="Clear uploaded survey override"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <p className="pt-2 text-[11px] text-slate-400">
          Tip: Click any numeric slider readout to enter an exact value; click the pin icon to lock
          a parameter across presets.
        </p>
      </div>
    </aside>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  pinned?: boolean;
  onTogglePin?: () => void;
  onChange: (value: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  format,
  pinned,
  onTogglePin,
  onChange,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const commitDraft = () => {
    const parsed = Number(draft);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      onChange(clamped);
    }
    setEditing(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
        <span className="text-slate-600 truncate">{label}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {editing ? (
            <input
              type="number"
              autoFocus
              step={step}
              min={min}
              max={max}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitDraft}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitDraft();
                if (e.key === 'Escape') setEditing(false);
              }}
              className="w-16 h-5 px-1 text-right font-mono tabular-nums text-xs bg-white border border-teal-700 rounded-xs text-slate-900 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(String(value));
                setEditing(true);
              }}
              className="font-mono tabular-nums font-medium text-slate-900 hover:text-teal-700 underline decoration-dotted underline-offset-2 cursor-text"
              title="Click to enter exact numeric value"
            >
              {format(value)}
            </button>
          )}
          {onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              className={`p-0.5 rounded-xs transition-colors ${
                pinned
                  ? 'text-teal-700 bg-teal-50'
                  : 'text-slate-300 hover:text-slate-600'
              }`}
              title={pinned ? 'Unpin parameter' : 'Pin parameter across presets'}
              aria-label={pinned ? `Unpin ${label}` : `Pin ${label}`}
            >
              {pinned ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full"
      />
    </div>
  );
};
