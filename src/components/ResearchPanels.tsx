import React, { useState } from 'react';
import {
  ArrowUpRight,
  BookmarkPlus,
  Download,
  Trash2,
  X,
} from 'lucide-react';
import { generateLatexTable } from '../engine/exports';
import { triggerTextDownload } from '../engine/polyglotGenerator';
import { STAGES } from '../engine/referenceData';
import {
  ModelParameters,
  PathwayId,
  RegionalResult,
  SavedScenarioSnapshot,
  SparseSurveyPoint,
  StageIndex,
  TimeSeriesPoint,
} from '../engine/types';
import { HistoricalTrajectoryChart } from './Charts';

export const CountryDiffPanel: React.FC<{
  result: RegionalResult;
  compareResult: RegionalResult;
  params: ModelParameters;
  onClearCompare: () => void;
}> = ({ result, compareResult, params, onClearCompare }) => (
  <section className="bg-white border border-slate-300 rounded-md p-5">
    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">
          Side-by-Side Country Diff · {result.region.name} ({result.region.code}) vs.{' '}
          {compareResult.region.name} ({compareResult.region.code})
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Signed deltas computed as Active ({result.region.code}) minus Comparison (
          {compareResult.region.code}) under {params.selectedYear} ({params.pathway})
        </p>
      </div>
      <button
        type="button"
        onClick={onClearCompare}
        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-sm cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
        Close Diff
      </button>
    </div>

    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      <DiffCell
        label="SJ-FSI Score"
        valA={result.sjFsi.toFixed(3)}
        valB={compareResult.sjFsi.toFixed(3)}
        delta={result.sjFsi - compareResult.sjFsi}
        formatDelta={(d) => `${d >= 0 ? '+' : ''}${d.toFixed(3)}`}
        higherIsBetter
      />
      <DiffCell
        label="Affordability (A)"
        valA={`${(result.pillarAffordability * 100).toFixed(1)}%`}
        valB={`${(compareResult.pillarAffordability * 100).toFixed(1)}%`}
        delta={(result.pillarAffordability - compareResult.pillarAffordability) * 100}
        formatDelta={(d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)} pp`}
        higherIsBetter
      />
      <DiffCell
        label="Safe Space (B)"
        valA={result.pillarBoundaries.toFixed(3)}
        valB={compareResult.pillarBoundaries.toFixed(3)}
        delta={result.pillarBoundaries - compareResult.pillarBoundaries}
        formatDelta={(d) => `${d >= 0 ? '+' : ''}${d.toFixed(3)}`}
        higherIsBetter
      />
      <DiffCell
        label="Survival Rate (S)"
        valA={`${(result.aggregateSurvivalRate * 100).toFixed(1)}%`}
        valB={`${(compareResult.aggregateSurvivalRate * 100).toFixed(1)}%`}
        delta={(result.aggregateSurvivalRate - compareResult.aggregateSurvivalRate) * 100}
        formatDelta={(d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)} pp`}
        higherIsBetter
      />
      <DiffCell
        label="NLF (days/cap)"
        valA={result.nlfAdultEquivDaysPerCapita.toFixed(1)}
        valB={compareResult.nlfAdultEquivDaysPerCapita.toFixed(1)}
        delta={result.nlfAdultEquivDaysPerCapita - compareResult.nlfAdultEquivDaysPerCapita}
        formatDelta={(d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)} d`}
        higherIsBetter={false}
      />
      <DiffCell
        label="True Cost FLW"
        valA={`$${result.totalTrueCostFlwBillionUsd.toFixed(2)}B`}
        valB={`$${compareResult.totalTrueCostFlwBillionUsd.toFixed(2)}B`}
        delta={result.totalTrueCostFlwBillionUsd - compareResult.totalTrueCostFlwBillionUsd}
        formatDelta={(d) => `${d >= 0 ? '+' : '-'}$${Math.abs(d).toFixed(2)}B`}
        higherIsBetter={false}
      />
    </div>
  </section>
);

const DiffCell: React.FC<{
  label: string;
  valA: string;
  valB: string;
  delta: number;
  formatDelta: (d: number) => string;
  higherIsBetter: boolean;
}> = ({ label, valA, valB, delta, formatDelta, higherIsBetter }) => {
  const isFavorable = higherIsBetter ? delta >= 0 : delta <= 0;
  const tone =
    Math.abs(delta) < 1e-4
      ? 'text-slate-500'
      : isFavorable
      ? 'text-teal-700'
      : 'text-rose-700';

  return (
    <div className="p-3 bg-slate-50 border border-slate-200 rounded-sm">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-slate-900">
        {valA} <span className="text-slate-400 font-normal text-xs">vs {valB}</span>
      </div>
      <div className={`mt-1 font-mono tabular-nums text-xs font-semibold ${tone}`}>
        Δ {formatDelta(delta)}
      </div>
    </div>
  );
};

export const PolicymakerBriefPanel: React.FC<{
  result: RegionalResult;
  params: ModelParameters;
  trajectoryByPathway: Record<PathwayId, TimeSeriesPoint[]>;
  onSelectYear: (yr: number) => void;
  onApplyRecommendation: (patch: Partial<ModelParameters>) => void;
  onDownloadScorecard: () => void;
}> = ({
  result,
  params,
  trajectoryByPathway,
  onSelectYear,
  onApplyRecommendation,
  onDownloadScorecard,
}) => (
  <div className="space-y-6">
    <section className="bg-white border border-slate-200 rounded-md p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl space-y-2">
          <div className="text-xs font-mono text-teal-800 font-medium">
            Executive Diagnosis · {result.region.name} ({params.selectedYear})
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Primary System Bottleneck: {result.bottleneckPillar}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            In {result.region.name},{' '}
            <strong className="text-slate-900">
              {(result.pillarAffordability * 100).toFixed(0)}%
            </strong>{' '}
            of households can currently afford a nutritious Planetary Health Diet, while{' '}
            <strong className="text-slate-900">
              {((1 - result.aggregateSurvivalRate) * 100).toFixed(1)}%
            </strong>{' '}
            of agricultural output is lost or wasted before consumption—imposing{' '}
            <strong className="text-slate-900">
              ${result.totalTrueCostFlwBillionUsd.toFixed(2)}B/yr
            </strong>{' '}
            in combined retail, environmental, health, and wage-gap damages (
            {result.hiddenExternalityMultiplier.toFixed(1)}× sticker price).
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadScorecard}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 rounded-md transition-colors cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download 16:9 Brief Card (PNG)
        </button>
      </div>
    </section>

    <section className="bg-white border border-slate-200 rounded-md p-6">
      <div className="flex items-baseline justify-between gap-2 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Top 3 High-ROI Policy Interventions
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ranked by avoided hidden social-ecological cost and benefit-cost ratio (BCR)
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500">Click to simulate impact</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {result.policyRecommendations.slice(0, 3).map((rec, i) => (
          <div
            key={rec.id}
            className="border border-slate-200 rounded-sm p-4 bg-slate-50/50 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                <span className="font-semibold text-teal-800">Lever #{i + 1}</span>
                <span className="font-semibold text-slate-900">{rec.bcr.toFixed(1)}× Return</span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900 mt-1">{rec.title}</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{rec.rationale}</p>
            </div>
            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono tabular-nums text-slate-700">
                Avoids ${rec.avoidedTrueCostBillionUsd.toFixed(2)}B/yr · +
                {rec.estimatedDeltaSjFsi.toFixed(3)} SJ-FSI
              </span>
              <button
                type="button"
                onClick={() => onApplyRecommendation(rec.applyPatch)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:border-teal-700 hover:text-teal-800 rounded-sm cursor-pointer shrink-0"
              >
                Simulate
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>

    <section className="bg-white border border-slate-200 rounded-md p-6">
      <HistoricalTrajectoryChart
        seriesByPathway={trajectoryByPathway}
        activePathway={params.pathway}
        selectedYear={params.selectedYear}
        regionName={result.region.name}
        onSelectYear={onSelectYear}
      />
    </section>
  </div>
);

export const CommunitySurveyForm: React.FC<{
  regionName: string;
  regionCode: RegionalResult['region']['code'];
  selectedYear: number;
  onSubmit: (pt: SparseSurveyPoint) => void;
}> = ({ regionName, regionCode, selectedYear, onSubmit }) => {
  const [stage, setStage] = useState<StageIndex>(1);
  const [lossPct, setLossPct] = useState('9.5');
  const [sampleN, setSampleN] = useState('240');
  const [citation, setCitation] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pct = Number(lossPct);
    const n = Number(sampleN);
    if (!Number.isFinite(pct) || pct < 0.5 || pct > 45) {
      setError('Observed loss must be between 0.5% and 45%.');
      return;
    }
    if (!Number.isFinite(n) || n < 10 || n > 50000) {
      setError('Sample size n must be between 10 and 50,000.');
      return;
    }
    onSubmit({
      stage,
      observedPct: pct / 100,
      sampleSize: Math.round(n),
      sourceYear: selectedYear,
      citation: citation.trim().slice(0, 80) || `Field Audit (${regionCode}, ${selectedYear})`,
      isUserContributed: true,
    });
    setCitation('');
    setError(null);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-4 p-3.5 bg-slate-50 border border-slate-200 rounded-sm space-y-3 text-xs"
    >
      <div className="font-semibold text-slate-800">
        Submit Local FLW Observation for {regionName} ({regionCode})
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="block text-[11px] text-slate-600 mb-1">Stage</label>
          <select
            value={stage}
            onChange={(e) => setStage(Number(e.target.value) as StageIndex)}
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-sm text-xs"
          >
            {STAGES.map((st) => (
              <option key={st.code} value={st.index}>
                {st.code} · {st.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-600 mb-1">Observed Loss (%)</label>
          <input
            type="number"
            step="0.1"
            min="0.5"
            max="45"
            value={lossPct}
            onChange={(e) => setLossPct(e.target.value)}
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-sm font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-600 mb-1">Sample Size (n)</label>
          <input
            type="number"
            min="10"
            max="50000"
            value={sampleN}
            onChange={(e) => setSampleN(e.target.value)}
            className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-sm font-mono text-xs"
          />
        </div>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          placeholder="Citation or DOI (e.g., Mensah et al. 2026)"
          value={citation}
          onChange={(e) => setCitation(e.target.value)}
          className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm text-xs"
        />
        <button
          type="submit"
          className="px-3 py-1.5 bg-teal-700 text-white font-medium rounded-sm hover:bg-teal-800 cursor-pointer shrink-0"
        >
          Update Posterior
        </button>
      </div>
      {error && <p className="text-[11px] text-rose-700">{error}</p>}
    </form>
  );
};

export const ScenarioLedgerPanel: React.FC<{
  result: RegionalResult;
  allRegions: RegionalResult[];
  params: ModelParameters;
  savedScenarios: SavedScenarioSnapshot[];
  onSaveScenario: (name: string) => void;
  onDeleteScenario: (id: string) => void;
  onLoadScenario: (snap: SavedScenarioSnapshot) => void;
}> = ({
  result,
  allRegions,
  params,
  savedScenarios,
  onSaveScenario,
  onDeleteScenario,
  onLoadScenario,
}) => {
  const [name, setName] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveScenario(name.trim() || `${result.region.code} ${params.selectedYear} (${params.pathway})`);
    setName('');
  };

  return (
    <section className="bg-white border border-slate-200 rounded-md p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            04. Multi-Scenario Comparison Ledger
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Bookmark up to 4 calibrated policy or climate scenarios to compare side-by-side and
            export as a LaTeX table
          </p>
        </div>

        <form onSubmit={handleSave} className="flex items-center gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`${result.region.code} ${params.selectedYear} snapshot name...`}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-sm w-48 focus:outline-none focus:border-teal-700"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 rounded-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Save ({savedScenarios.length}/4)
          </button>
          {savedScenarios.length > 0 && (
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  'veritroph_scenarios.tex',
                  generateLatexTable(allRegions, savedScenarios)
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-sm cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              LaTeX
            </button>
          )}
        </form>
      </div>

      {savedScenarios.length === 0 ? (
        <div className="py-5 px-4 border border-dashed border-slate-200 rounded-sm text-xs text-slate-500 text-center">
          No snapshots saved yet. Calibrate a scenario and click{' '}
          <strong className="text-slate-700">Save</strong> to build a side-by-side comparison table.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Scenario</th>
                <th className="py-2 px-2 font-medium">Region · Year</th>
                <th className="py-2 px-2 font-medium text-right">SJ-FSI [95% CI]</th>
                <th className="py-2 px-2 font-medium text-right">Just (A)</th>
                <th className="py-2 px-2 font-medium text-right">Safe (B)</th>
                <th className="py-2 px-2 font-medium text-right">NLF (d)</th>
                <th className="py-2 px-2 font-medium text-right">True Cost FLW</th>
                <th className="py-2 pl-2 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {savedScenarios.map((snap) => (
                <tr key={snap.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3 font-semibold text-slate-900">{snap.name}</td>
                  <td className="py-2.5 px-2 font-mono text-slate-600">
                    {snap.regionCode} · {snap.params.selectedYear} ({snap.params.pathway})
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-teal-800">
                    {snap.sjFsi.toFixed(3)}{' '}
                    <span className="font-normal text-slate-400">
                      [{snap.sjFsiLo95.toFixed(2)}–{snap.sjFsiHi95.toFixed(2)}]
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                    {(snap.pillarAffordability * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                    {snap.pillarBoundaries.toFixed(3)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                    {snap.nlfDays.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900">
                    ${snap.trueCostFlwBillionUsd.toFixed(2)}B
                  </td>
                  <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onLoadScenario(snap)}
                      className="text-teal-800 hover:underline font-medium mr-2.5 cursor-pointer"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteScenario(snap.id)}
                      className="text-slate-400 hover:text-rose-700 cursor-pointer"
                      aria-label={`Delete ${snap.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
