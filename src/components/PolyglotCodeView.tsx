import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Package } from 'lucide-react';
import {
  generateBibTeX,
  generateJupyterNotebook,
  generateLatexTable,
  generateQuartoManuscript,
} from '../engine/exports';
import {
  generatePolyglotCode,
  triggerTextDownload,
} from '../engine/polyglotGenerator';
import {
  ModelParameters,
  RegionalResult,
  SavedScenarioSnapshot,
} from '../engine/types';

type CodeTab =
  | 'python_etl'
  | 'python_mrio'
  | 'python_figures'
  | 'r'
  | 'stata_do'
  | 'stata_ado'
  | 'latex_bib'
  | 'quarto_ipynb'
  | 'makefile'
  | 'dockerfile';

interface PolyglotCodeViewProps {
  params: ModelParameters;
  activeRegion: RegionalResult;
  allRegions: RegionalResult[];
  savedScenarios: SavedScenarioSnapshot[];
  onExportBundle: () => void;
}

export const PolyglotCodeView: React.FC<PolyglotCodeViewProps> = ({
  params,
  activeRegion,
  allRegions,
  savedScenarios,
  onExportBundle,
}) => {
  const [activeTab, setActiveTab] = useState<CodeTab>('python_etl');
  const [copied, setCopied] = useState(false);

  const files = useMemo(
    () => generatePolyglotCode(params, activeRegion),
    [params, activeRegion]
  );

  const latexAndBib = useMemo(
    () =>
      `${generateLatexTable(allRegions, savedScenarios)}\n\n% ==========================================\n% BibTeX Citation Entries (references.bib)\n% ==========================================\n${generateBibTeX()}`,
    [allRegions, savedScenarios]
  );

  const quartoText = useMemo(
    () => generateQuartoManuscript(params, activeRegion),
    [params, activeRegion]
  );

  const jupyterJson = useMemo(
    () => generateJupyterNotebook(params, activeRegion),
    [params, activeRegion]
  );

  const tabConfig: Record<
    CodeTab,
    { label: string; filename: string; role: string; stack: string; content: string }
  > = {
    python_etl: {
      label: 'Python · ETL',
      filename: '00_etl_faostat_wb.py',
      role: 'Layer 0: Automated FAOSTAT FBS & World Bank WDI extraction into version-controlled Parquet',
      stack: 'polars · pydantic v2 · httpx · pyarrow.parquet',
      content: files.pythonEtl,
    },
    python_mrio: {
      label: 'Python · MRIO',
      filename: '01_mrio_databank.py',
      role: 'Layer 1: Physical MRIO Leontief inversion, Stage survival & ZSTD Parquet generation',
      stack: 'polars · pyarrow · scipy.sparse · pydantic',
      content: files.pythonMrio,
    },
    python_figures: {
      label: 'Python · 300 DPI Figs',
      filename: '04_editorial_figures_300dpi.py',
      role: 'Publication Suite: Nature / Econometrica style charts & Equal Earth (EPSG:8857) atlas @ 300 DPI',
      stack: 'matplotlib · geopandas · Natural Earth · EPSG:8857',
      content: files.pythonFigures,
    },
    r: {
      label: 'R · Bayesian',
      filename: '02_bayesian_flw.R',
      role: 'Layer 2: Distributional Beta brms/cmdstanr imputation across AEZ & income tiers with 95% CIs',
      stack: 'brms · cmdstanr · posterior · loo · arrow · ggplot2',
      content: files.rBayesian,
    },
    stata_do: {
      label: 'Stata · .do',
      filename: '03_tca_policy.do',
      role: 'Layer 3: High-dimensional FE validation (reghdfe) & True Cost subsidy counterfactuals',
      stack: 'reghdfe · esttab · sjfsi_databank.ado',
      content: files.stataPolicy,
    },
    stata_ado: {
      label: 'Stata · .ado',
      filename: 'sjfsi_databank.ado',
      role: 'Distributable Stata command allowing applied economists to query VERITROPH 3.0 directly',
      stack: 'Stata 16+ rclass program',
      content: files.stataAdo,
    },
    latex_bib: {
      label: 'LaTeX + BibTeX',
      filename: 'sjfsi_results.tex',
      role: 'Publication-ready booktabs tables (with 95% Bayesian CIs & saved scenarios) + BibTeX citations',
      stack: 'LaTeX booktabs · BibTeX · Nature Food / One Earth',
      content: latexAndBib,
    },
    quarto_ipynb: {
      label: 'Quarto + Jupyter',
      filename: 'supplementary_methods.qmd',
      role: 'Reproducible Quarto supplementary methods manuscript (plus one-click .ipynb download)',
      stack: 'Quarto (.qmd) · Jupyter Notebook (.ipynb)',
      content: quartoText,
    },
    makefile: {
      label: 'Makefile',
      filename: 'Makefile',
      role: 'End-to-end Databank-as-Code orchestration across ETL → MRIO → Bayesian R → Stata',
      stack: 'GNU Make · Apache Parquet handoff',
      content: files.makefile,
    },
    dockerfile: {
      label: 'Dockerfile',
      filename: 'Dockerfile',
      role: 'Reproducible multi-runtime container with geospatial R, CmdStan, and Python scientific stack',
      stack: 'rocker/geospatial:4.4.1 + Python 3.12',
      content: files.dockerfile,
    },
  };

  const current = tabConfig[activeTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(current.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      triggerTextDownload(current.filename, current.content);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Apache Parquet Interop · Synced live with {activeRegion.region.name} (
            {activeRegion.region.code}) · {params.selectedYear} ({params.pathway})
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            Polyglot Pipeline &amp; Manuscript Exports
          </h1>
        </div>
        <button
          type="button"
          onClick={onExportBundle}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Package className="w-3.5 h-3.5" />
          Download Complete ZIP Repository
        </button>
      </div>

      {/* 4-Stage Polyglot Architecture Overview */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-slate-200 bg-white rounded-md divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-mono text-teal-800 font-medium">Stage 00 · Python ETL</div>
          <h2 className="text-sm font-semibold text-slate-900 mt-1">
            FAOSTAT &amp; World Bank APIs
          </h2>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Automates API pulls with <span className="font-mono">polars</span> &amp;{' '}
            <span className="font-mono">pydantic</span> validation into SHA-256 versioned Parquet
            tables.
          </p>
        </div>
        <div className="p-5">
          <div className="text-xs font-mono text-teal-800 font-medium">Stage 01 · Python MRIO</div>
          <h2 className="text-sm font-semibold text-slate-900 mt-1">
            Bilateral MRIO &amp; Footprints
          </h2>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Inverts sparse Leontief matrices, propagates stage survival rates, and computes embodied
            boundary footprints.
          </p>
        </div>
        <div className="p-5">
          <div className="text-xs font-mono text-teal-800 font-medium">Stage 02 · R Stan</div>
          <h2 className="text-sm font-semibold text-slate-900 mt-1">
            Bayesian FLW Imputation
          </h2>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Imputes missing FLW cells across AEZ &amp; income tiers via{' '}
            <span className="font-mono">brms</span> / <span className="font-mono">cmdstanr</span>{' '}
            with 95% CIs.
          </p>
        </div>
        <div className="p-5">
          <div className="text-xs font-mono text-teal-800 font-medium">
            Stage 03 · Stata &amp; Paper
          </div>
          <h2 className="text-sm font-semibold text-slate-900 mt-1">
            Causal Policy, LaTeX &amp; Quarto
          </h2>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Runs <span className="font-mono">reghdfe</span> True Cost regressions and outputs
            publication-ready LaTeX, Quarto &amp; Jupyter files.
          </p>
        </div>
      </section>

      {/* Live Parameterized Code & Manuscript Studio */}
      <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            {(Object.keys(tabConfig) as CodeTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                {tabConfig[tab].label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-teal-700" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => triggerTextDownload(current.filename, current.content)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {current.filename}
            </button>
            {activeTab === 'quarto_ipynb' && (
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    'veritroph_analysis.ipynb',
                    jupyterJson,
                    'application/x-ipynb+json;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                .ipynb
              </button>
            )}
            {activeTab === 'latex_bib' && (
              <button
                type="button"
                onClick={() => triggerTextDownload('references.bib', generateBibTeX())}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                references.bib
              </button>
            )}
          </div>
        </div>

        {/* File Context Ribbon */}
        <div className="px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-700 font-medium">{current.role}</span>
          <span className="font-mono text-slate-500">{current.stack}</span>
        </div>

        {/* Source Code Pane */}
        <div className="bg-slate-950 text-slate-100 p-5 overflow-x-auto max-h-[580px]">
          <pre className="font-mono text-xs leading-relaxed whitespace-pre">
            <code>{current.content}</code>
          </pre>
        </div>
      </section>
    </div>
  );
};
