import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { PROVENANCE_CONSTANTS } from '../engine/referenceData';
import { LiveApiStatus, RegionalResult } from '../engine/types';

interface ProvenanceDrawerProps {
  open: boolean;
  onClose: () => void;
  activeRegion: RegionalResult;
  liveStatus: LiveApiStatus | null;
  liveLoading: boolean;
  onRefreshLive: () => void;
}

export const ProvenanceDrawer: React.FC<ProvenanceDrawerProps> = ({
  open,
  onClose,
  activeRegion,
  liveStatus,
  liveLoading,
  onRefreshLive,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      role="dialog"
      aria-modal="true"
      aria-label="Data Provenance & Peer-Review Audit"
    >
      <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Data Provenance &amp; Peer-Review Audit
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Source registry, uncertainty tiers, and live World Bank / FAOSTAT connector
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Close audit drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Live Data Ingestion Observatory Box */}
          <section className="border border-slate-200 rounded-md p-4 bg-slate-50/70">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Live Observatory Connector ({activeRegion.region.name} ·{' '}
                  {activeRegion.region.code})
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Server-side Express proxy to World Bank WDI &amp; FAOSTAT FBS with 15-min TTL
                  cache and verified fallback
                </p>
              </div>
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={liveLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60 rounded-sm transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${liveLoading ? 'animate-spin' : ''}`} />
                {liveLoading ? 'Syncing...' : 'Refresh Live APIs'}
              </button>
            </div>

            {liveStatus ? (
              <div className="mt-4 pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Feed Mode</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {liveStatus.source === 'live'
                      ? 'Live APIs'
                      : liveStatus.source === 'partial_live'
                      ? 'Partial Live'
                      : 'Verified Fallback'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    WB GDP/cap ({liveStatus.worldBank.latestYear})
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    ${liveStatus.worldBank.gdpPerCapitaPppUsd.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    WB Pop ({liveStatus.worldBank.latestYear})
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {liveStatus.worldBank.populationMillions.toFixed(1)}M
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    FAO Loss Share ({liveStatus.faostat.latestYear})
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {liveStatus.faostat.preRetailLossSharePct.toFixed(1)}%
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                Click &ldquo;Refresh Live APIs&rdquo; to query the live World Bank WDI and FAOSTAT
                endpoints for {activeRegion.region.name}.
              </p>
            )}
          </section>

          {/* Constants & Sources Table */}
          <section>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Baseline Constants &amp; Empirical Sources
            </h3>
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Parameter</th>
                    <th className="py-2.5 px-3 font-medium">Default Value</th>
                    <th className="py-2.5 px-3 font-medium">Primary Source</th>
                    <th className="py-2.5 px-3 font-medium text-right">Uncertainty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PROVENANCE_CONSTANTS.map((c, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{c.parameter}</div>
                        <div className="text-[11px] text-slate-400">{c.category}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{c.value}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {c.source} <span className="font-mono text-slate-400">({c.year})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                        {c.uncertaintyTier}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
