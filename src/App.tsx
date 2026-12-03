/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Database,
  FileText,
  ImageDown,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { CalibrationSidebar } from './components/CalibrationSidebar';
import { DatabankView } from './components/DatabankView';
import { FootprintsView } from './components/FootprintsView';
import { FrontierLabView } from './components/FrontierLabView';
import { ManuscriptDrawer } from './components/ManuscriptDrawer';
import { ModelOverviewView } from './components/ModelOverviewView';
import { PolyglotCodeView } from './components/PolyglotCodeView';
import { ProvenanceDrawer } from './components/ProvenanceDrawer';
import { TrueCostView } from './components/TrueCostView';
import {
  downloadCountryScorecardPng,
  encodeParamsToSearch,
  getInitialParametersFromUrl,
} from './engine/exports';
import {
  ComputeExtras,
  buildStagePanel,
  computeAllRegions,
  computeRegionalMrio,
  computeTimeSeriesTrajectory,
} from './engine/model';
import { exportResearchBundleZip } from './engine/polyglotGenerator';
import { REGIONS, REGION_ORDER, SCENARIO_PRESETS } from './engine/referenceData';
import {
  AudienceMode,
  CustomRegionOverride,
  LiveApiStatus,
  ModelParameters,
  PathwayId,
  PinnableParamKey,
  RegionCode,
  SavedScenarioSnapshot,
  SparseSurveyPoint,
  TimeSeriesPoint,
} from './engine/types';

type ActiveView = 'model' | 'footprints' | 'truecost' | 'frontier' | 'databank' | 'polyglot';

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'model', label: 'Model' },
  { id: 'footprints', label: 'Footprints' },
  { id: 'truecost', label: 'True Cost' },
  { id: 'frontier', label: 'VERITROPH Lab' },
  { id: 'databank', label: 'Databank' },
  { id: 'polyglot', label: 'Polyglot Code' },
];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('model');
  const [params, setParams] = useState<ModelParameters>(() => getInitialParametersFromUrl());
  const [activePresetId, setActivePresetId] = useState<string | null>('baseline');
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [audienceMode, setAudienceMode] = useState<AudienceMode>('researcher');
  const [compareRegion, setCompareRegion] = useState<RegionCode | null>(null);
  const [pinnedKeys, setPinnedKeys] = useState<Set<PinnableParamKey>>(() => new Set());
  const [extraSurveys, setExtraSurveys] = useState<
    Partial<Record<RegionCode, SparseSurveyPoint[]>>
  >({});
  const [customOverrides, setCustomOverrides] = useState<
    Partial<Record<RegionCode, CustomRegionOverride>>
  >({});
  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioSnapshot[]>([]);
  const [provenanceOpen, setProvenanceOpen] = useState(false);
  const [manuscriptMeta, setManuscriptMeta] = useState<{
    accessible: boolean;
    texBytes: number;
    pdfBytes: number;
    pages: number;
  }>({ accessible: false, texBytes: 0, pdfBytes: 0, pages: 6 });
  const [manuscriptOpen, setManuscriptOpen] = useState(false);
  const [liveStatus, setLiveStatus] = useState<LiveApiStatus | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // Check local authoring manuscript vault availability
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const host = window.location.hostname.toLowerCase();
    if (host.includes('ais-pre-')) return;
    fetch('/api/manuscript/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { accessible: false }))
      .then((data: { accessible?: boolean; texBytes?: number; pdfBytes?: number; pages?: number }) => {
        if (data?.accessible) {
          setManuscriptMeta({
            accessible: true,
            texBytes: data.texBytes ?? 0,
            pdfBytes: data.pdfBytes ?? 0,
            pages: data.pages ?? 6,
          });
        }
      })
      .catch(() => {
        // Keep hidden in production
      });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qs = encodeParamsToSearch(params);
    const nextUrl = `${window.location.pathname}?${qs}`;
    window.history.replaceState(null, '', nextUrl);
  }, [params]);

  const fetchLiveObservatory = useCallback(
    async (regionCode: RegionCode, forceRefresh = false) => {
      setLiveLoading(true);
      try {
        const res = await fetch(
          `/api/live-data/${encodeURIComponent(regionCode)}${forceRefresh ? '?refresh=1' : ''}`
        );
        if (!res.ok) throw new Error('Live API unavailable');
        const payload = (await res.json()) as LiveApiStatus;
        setLiveStatus(payload);
      } catch {
        const reg = REGIONS[regionCode];
        setLiveStatus({
          regionCode,
          source: 'cached_fallback',
          fetchedAt: new Date().toISOString(),
          cacheHit: false,
          worldBank: {
            live: false,
            gdpPerCapitaPppUsd: Math.round(reg.meanDisposableIncomeUsd * 1.45),
            populationMillions: reg.populationMillions,
            cpiIndex: 128.0,
            latestYear: 2024,
          },
          faostat: {
            live: false,
            preRetailLossSharePct: 12.5,
            observedLossKt: null,
            latestYear: 2023,
          },
        });
      } finally {
        setLiveLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchLiveObservatory(params.selectedRegion, false);
  }, [params.selectedRegion, fetchLiveObservatory]);

  const extras: ComputeExtras = useMemo(
    () => ({ extraSurveys, customOverrides }),
    [extraSurveys, customOverrides]
  );

  const allRegions = useMemo(() => computeAllRegions(params, extras), [params, extras]);

  const activeRegion = useMemo(
    () => allRegions.find((r) => r.region.code === params.selectedRegion) ?? allRegions[0],
    [allRegions, params.selectedRegion]
  );

  const compareResult = useMemo(
    () =>
      compareRegion && compareRegion !== params.selectedRegion
        ? allRegions.find((r) => r.region.code === compareRegion) ?? null
        : null,
    [allRegions, compareRegion, params.selectedRegion]
  );

  const trajectoryByPathway: Record<PathwayId, TimeSeriesPoint[]> = useMemo(
    () => ({
      SSP2: computeTimeSeriesTrajectory(params.selectedRegion, params, 'SSP2', extras),
      SSP5: computeTimeSeriesTrajectory(params.selectedRegion, params, 'SSP5', extras),
      SAFE_JUST: computeTimeSeriesTrajectory(
        params.selectedRegion,
        params,
        'SAFE_JUST',
        extras
      ),
    }),
    [params, extras]
  );

  const activeMrio = useMemo(() => computeRegionalMrio(activeRegion), [activeRegion]);
  const stageRows = useMemo(() => buildStagePanel(allRegions), [allRegions]);

  const handleParamsChange = (next: ModelParameters) => {
    setParams(next);
    setActivePresetId(null);
  };

  const handleTogglePin = (key: PinnableParamKey) => {
    setPinnedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setParams((prev) => {
      const filteredPatch: Partial<ModelParameters> = { ...preset.patch };
      pinnedKeys.forEach((k) => {
        delete (filteredPatch as Record<string, unknown>)[k];
      });
      return { ...prev, ...filteredPatch };
    });
    setActivePresetId(presetId);
  };

  const handleApplyRecommendation = (patch: Partial<ModelParameters>) => {
    setParams((prev) => ({ ...prev, ...patch }));
    setActivePresetId(null);
  };

  const handleSelectRegion = (code: RegionCode) => {
    setParams((prev) => ({ ...prev, selectedRegion: code }));
  };

  const handleSelectYear = (yr: number) => {
    setParams((prev) => ({ ...prev, selectedYear: yr }));
  };

  const handleAddSurveyPoint = (pt: SparseSurveyPoint) => {
    setExtraSurveys((prev) => ({
      ...prev,
      [params.selectedRegion]: [...(prev[params.selectedRegion] ?? []), pt],
    }));
  };

  const handleApplyCustomOverride = (override: CustomRegionOverride) => {
    setCustomOverrides((prev) => ({ ...prev, [params.selectedRegion]: override }));
  };

  const handleClearCustomOverride = () => {
    setCustomOverrides((prev) => {
      const next = { ...prev };
      delete next[params.selectedRegion];
      return next;
    });
  };

  const handleSaveScenario = (name: string) => {
    const snap: SavedScenarioSnapshot = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.slice(0, 48),
      savedAt: new Date().toISOString(),
      regionCode: activeRegion.region.code,
      regionName: activeRegion.region.name,
      params: { ...params, stageMultipliers: [...params.stageMultipliers] },
      sjFsi: activeRegion.sjFsi,
      sjFsiLo95: activeRegion.uncertainty.sjFsi.lo95,
      sjFsiHi95: activeRegion.uncertainty.sjFsi.hi95,
      pillarAffordability: activeRegion.pillarAffordability,
      pillarBoundaries: activeRegion.pillarBoundaries,
      pillarQuality: activeRegion.pillarQuality,
      nlfDays: activeRegion.nlfAdultEquivDaysPerCapita,
      trueCostFlwBillionUsd: activeRegion.totalTrueCostFlwBillionUsd,
      survivalRatePct: activeRegion.aggregateSurvivalRate * 100,
    };
    setSavedScenarios((prev) => [snap, ...prev].slice(0, 4));
  };

  const handleDeleteScenario = (id: string) => {
    setSavedScenarios((prev) => prev.filter((s) => s.id !== id));
  };

  const handleLoadScenario = (snap: SavedScenarioSnapshot) => {
    setParams({
      ...snap.params,
      stageMultipliers: [...snap.params.stageMultipliers],
    });
    setActivePresetId(null);
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?${encodeParamsToSearch(
      params
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
    } catch {
      setShareCopied(false);
    }
  };

  const handleDownloadScorecard = () => {
    downloadCountryScorecardPng(activeRegion, params);
  };

  const handleExportBundle = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportResearchBundleZip(
        params,
        activeRegion,
        allRegions,
        stageRows,
        savedScenarios
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0f172a]">
      {/* Strictly 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-5 lg:px-8 h-14 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActiveView('model')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          VERITROPH 3.0
        </button>

        <nav
          aria-label="Primary workbench views"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-teal-700 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleExportBundle}
            disabled={exporting}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {exporting ? 'Packaging...' : 'Export Bundle'}
          </button>
        </div>
      </header>

      {/* Mobile Navigation & Calibration Toggle Strip */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 ${
                activeView === item.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setMobileRailOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-sm text-slate-700 whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Calibrate
        </button>
      </div>

      {/* Main Asymmetric Split Console */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <div className={`${mobileRailOpen ? 'block' : 'hidden'} lg:block`}>
          <CalibrationSidebar
            params={params}
            onChange={handleParamsChange}
            activePresetId={activePresetId}
            onApplyPreset={handleApplyPreset}
            pinnedKeys={pinnedKeys}
            onTogglePin={handleTogglePin}
            activeOverride={customOverrides[params.selectedRegion]}
            onApplyCustomOverride={handleApplyCustomOverride}
            onClearCustomOverride={handleClearCustomOverride}
          />
        </div>

        <main className="flex-1 min-w-0 px-5 sm:px-8 py-6 max-w-[1320px] w-full mx-auto">
          {/* Compact Workspace Utility Bar */}
          <div className="mb-6 pb-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div
                className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-sm"
                role="group"
                aria-label="Audience workspace mode"
              >
                <button
                  type="button"
                  onClick={() => setAudienceMode('researcher')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer ${
                    audienceMode === 'researcher'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Researcher
                </button>
                <button
                  type="button"
                  onClick={() => setAudienceMode('policymaker')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer ${
                    audienceMode === 'policymaker'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Policymaker
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <label htmlFor="compare-country" className="text-slate-500">
                  Compare:
                </label>
                <select
                  id="compare-country"
                  value={compareRegion ?? ''}
                  onChange={(e) =>
                    setCompareRegion((e.target.value || null) as RegionCode | null)
                  }
                  className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-sm text-slate-800 focus:outline-none focus:border-teal-700"
                >
                  <option value="">Single Region</option>
                  {REGION_ORDER.filter((c) => c !== params.selectedRegion).map((code) => (
                    <option key={code} value={code}>
                      vs. {REGIONS[code].name} ({code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleSaveScenario(
                    `${activeRegion.region.code} ${params.selectedYear} (${params.pathway})`
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-slate-300 rounded-sm transition-colors cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save ({savedScenarios.length}/4)
              </button>

              <button
                type="button"
                onClick={handleDownloadScorecard}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-slate-300 rounded-sm transition-colors cursor-pointer"
              >
                <ImageDown className="w-3.5 h-3.5" />
                Scorecard PNG
              </button>

              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-slate-300 rounded-sm transition-colors cursor-pointer"
              >
                {shareCopied ? (
                  <Check className="w-3.5 h-3.5 text-teal-700" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                {shareCopied ? 'Link Copied' : 'Share URL'}
              </button>

              {manuscriptMeta.accessible && (
                <button
                  type="button"
                  onClick={() => setManuscriptOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#f9f8f4] border border-[#b08d57] text-[#0f172a] hover:bg-[#f2ede2] rounded-sm transition-colors cursor-pointer"
                  title="Local authoring manuscript vault"
                >
                  <FileText className="w-3.5 h-3.5 text-[#9a7332]" />
                  Manuscript (.tex / PDF)
                </button>
              )}

              <button
                type="button"
                onClick={() => setProvenanceOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-teal-700 hover:text-teal-800 rounded-sm transition-colors cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                Audit &amp; Live API
              </button>
            </div>
          </div>

          {activeView === 'model' && (
            <ModelOverviewView
              result={activeRegion}
              compareResult={compareResult}
              allRegions={allRegions}
              params={params}
              audienceMode={audienceMode}
              trajectoryByPathway={trajectoryByPathway}
              savedScenarios={savedScenarios}
              onSelectRegion={handleSelectRegion}
              onClearCompare={() => setCompareRegion(null)}
              onSelectYear={handleSelectYear}
              onApplyRecommendation={handleApplyRecommendation}
              onAddSurveyPoint={handleAddSurveyPoint}
              onSaveScenario={handleSaveScenario}
              onDeleteScenario={handleDeleteScenario}
              onLoadScenario={handleLoadScenario}
              onDownloadScorecard={handleDownloadScorecard}
            />
          )}
          {activeView === 'footprints' && (
            <FootprintsView
              result={activeRegion}
              mrio={activeMrio}
              params={params}
              extras={extras}
            />
          )}
          {activeView === 'truecost' && (
            <TrueCostView
              result={activeRegion}
              params={params}
              onChangeParams={handleParamsChange}
            />
          )}
          {activeView === 'frontier' && (
            <FrontierLabView result={activeRegion} params={params} />
          )}
          {activeView === 'databank' && (
            <DatabankView
              params={params}
              activeRegion={activeRegion}
              allRegions={allRegions}
              stageRows={stageRows}
            />
          )}
          {activeView === 'polyglot' && (
            <PolyglotCodeView
              params={params}
              activeRegion={activeRegion}
              allRegions={allRegions}
              savedScenarios={savedScenarios}
              onExportBundle={handleExportBundle}
            />
          )}
        </main>
      </div>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-slate-200 px-6 lg:px-8 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <span>
          VERITROPH 3.0 · Unified Farm-to-Fork Bilateral MRIO, Bioavailable Nutrient-Loss Footprint,
          True Cost Accounting &amp; Safe &amp; Just Food Sustainability Index
        </span>
        <span className="font-mono tabular-nums">
          Python · R · Stata · LaTeX · Quarto · Apache Parquet
        </span>
      </footer>

      {/* Data Provenance & Live API Audit Drawer */}
      <ProvenanceDrawer
        open={provenanceOpen}
        onClose={() => setProvenanceOpen(false)}
        activeRegion={activeRegion}
        liveStatus={liveStatus}
        liveLoading={liveLoading}
        onRefreshLive={() => void fetchLiveObservatory(params.selectedRegion, true)}
      />

      {/* Local Scientific Manuscript Drawer (.tex & PDF) */}
      {manuscriptMeta.accessible && (
        <ManuscriptDrawer
          open={manuscriptOpen}
          onClose={() => setManuscriptOpen(false)}
          texBytes={manuscriptMeta.texBytes}
          pdfBytes={manuscriptMeta.pdfBytes}
          pages={manuscriptMeta.pages}
          onMetaUpdated={(next) =>
            setManuscriptMeta((prev) => ({
              ...prev,
              texBytes: next.texBytes,
              pdfBytes: next.pdfBytes,
              pages: next.pages,
            }))
          }
        />
      )}
    </div>
  );
}
