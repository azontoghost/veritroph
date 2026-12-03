import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  FileText,
  Lock,
  RefreshCw,
  X,
} from 'lucide-react';

interface ManuscriptDrawerProps {
  open: boolean;
  onClose: () => void;
  texBytes: number;
  pdfBytes: number;
  pages: number;
  onMetaUpdated?: (meta: { texBytes: number; pdfBytes: number; pages: number }) => void;
}

export const ManuscriptDrawer: React.FC<ManuscriptDrawerProps> = ({
  open,
  onClose,
  texBytes,
  pdfBytes,
  pages,
  onMetaUpdated,
}) => {
  const [tab, setTab] = useState<'pdf' | 'tex'>('pdf');
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, pages || 6));
  const [renderRev, setRenderRev] = useState(0);
  const [compiling, setCompiling] = useState(false);
  const [compileMessage, setCompileMessage] = useState<string | null>(null);
  const [texSource, setTexSource] = useState<string>('');
  const [loadingTex, setLoadingTex] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (pages > 0) setTotalPages(pages);
  }, [pages]);

  useEffect(() => {
    if (!open || tab !== 'tex' || texSource) return;
    let active = true;
    setLoadingTex(true);
    fetch('/api/manuscript/tex', { cache: 'no-store' })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('Restricted'))))
      .then((txt) => {
        if (active) setTexSource(txt);
      })
      .catch(() => {
        if (active) setTexSource('% Manuscript access restricted to local authoring sessions.');
      })
      .finally(() => {
        if (active) setLoadingTex(false);
      });
    return () => {
      active = false;
    };
  }, [open, tab, texSource]);

  if (!open) return null;

  const handleRecompile = async () => {
    if (compiling) return;
    setCompiling(true);
    setCompileMessage(null);
    try {
      const resp = await fetch('/api/manuscript/compile', { method: 'POST', cache: 'no-store' });
      const data = (await resp.json()) as {
        ok?: boolean;
        pages?: number;
        pdfBytes?: number;
        texBytes?: number;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Compilation failed');
      }
      const nextPages = data.pages ?? totalPages;
      setTotalPages(nextPages);
      setPageNum((p) => Math.min(p, nextPages));
      setRenderRev((r) => r + 1);
      setCompileMessage(`Compiled ${nextPages} pages (${Math.round((data.pdfBytes ?? 0) / 1024)} KB)`);
      onMetaUpdated?.({
        texBytes: data.texBytes ?? texBytes,
        pdfBytes: data.pdfBytes ?? pdfBytes,
        pages: nextPages,
      });
    } catch (err) {
      setCompileMessage(err instanceof Error ? err.message : 'PDF compilation failed');
    } finally {
      setCompiling(false);
    }
  };

  const handleCopyTex = async () => {
    if (!texSource) return;
    try {
      await navigator.clipboard.writeText(texSource);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]">
      <div className="w-full max-w-4xl bg-white h-full shadow-2xl border-l border-[#d6d3cb] flex flex-col">
        {/* Editorial Header */}
        <div className="px-6 py-4 border-b border-[#d6d3cb] bg-[#f9f8f4] flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9a7332]">
              <Lock className="w-3 h-3" />
              <span>Local Authoring Vault · Nature Food Manuscript</span>
            </div>
            <h2
              className="mt-1 text-lg font-bold text-[#0f172a]"
              style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
            >
              VERITROPH 3.0 Scientific Draft (.tex &amp; PDF)
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Stored privately in <code className="font-mono text-[11px]">manuscript/</code> with
              embedded Unicode TrueType fonts; server-blocked (403) on Shared App URLs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manuscript drawer"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-xs border border-transparent hover:border-[#d6d3cb] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="px-6 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-0.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded-xs">
            <button
              type="button"
              onClick={() => setTab('pdf')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-xs cursor-pointer ${
                tab === 'pdf'
                  ? 'bg-[#0f172a] text-white'
                  : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Compiled PDF ({totalPages} pp · {Math.max(1, Math.round(pdfBytes / 1024))} KB)
            </button>
            <button
              type="button"
              onClick={() => setTab('tex')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-xs cursor-pointer ${
                tab === 'tex'
                  ? 'bg-[#0f172a] text-white'
                  : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              LaTeX Source ({Math.max(1, Math.round(texBytes / 1024))} KB)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRecompile()}
              disabled={compiling}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#f9f8f4] border border-[#b08d57] text-[#0f172a] hover:bg-[#f2ede2] rounded-xs cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#9a7332] ${compiling ? 'animate-spin' : ''}`} />
              {compiling ? 'Compiling...' : 'Recompile PDF'}
            </button>
            {tab === 'tex' && (
              <button
                type="button"
                onClick={() => void handleCopyTex()}
                disabled={!texSource}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-[#d6d3cb] text-[#0f172a] hover:bg-[#f9f8f4] rounded-xs cursor-pointer disabled:opacity-50"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#0f766e]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy LaTeX'}
              </button>
            )}
            <a
              href="/api/manuscript/tex?download=1"
              download="veritroph_nature_food.tex"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white border border-[#d6d3cb] text-[#0f172a] hover:bg-[#f9f8f4] rounded-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Download .tex
            </a>
            <a
              href={`/api/manuscript/pdf?download=1&rev=${renderRev}`}
              download="veritroph_nature_food.pdf"
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[#1d4e89] text-white hover:bg-[#163d6b] rounded-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </a>
          </div>
        </div>

        {compileMessage && (
          <div className="px-6 py-1.5 bg-[#f9f8f4] border-b border-[#e2e8f0] text-[11px] font-mono text-[#0f766e]">
            {compileMessage}
          </div>
        )}

        {/* Viewer Surface */}
        <div className="flex-1 min-h-0 bg-[#f1efe9] overflow-auto">
          {tab === 'pdf' ? (
            <div className="flex flex-col items-center p-5 gap-4">
              {/* Page Controls */}
              <div className="sticky top-0 z-10 flex items-center gap-3 px-4 py-1.5 bg-white/95 backdrop-blur-xs border border-[#d6d3cb] rounded-xs shadow-xs text-xs">
                <button
                  type="button"
                  onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                  disabled={pageNum <= 1}
                  className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#d6d3cb] rounded-xs text-[#0f172a] hover:bg-[#f9f8f4] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <span className="font-mono tabular-nums text-[#0f172a] font-medium">
                  Page {pageNum} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
                  disabled={pageNum >= totalPages}
                  className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#d6d3cb] rounded-xs text-[#0f172a] hover:bg-[#f9f8f4] disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <div className="hidden sm:flex items-center gap-1 ml-2 pl-2 border-l border-[#e2e8f0]">
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPageNum(p)}
                      className={`w-6 h-6 text-[11px] font-mono rounded-xs cursor-pointer ${
                        pageNum === p
                          ? 'bg-[#1d4e89] text-white font-semibold'
                          : 'text-[#475569] hover:bg-[#f9f8f4]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Crisp Ghostscript-rasterized page from the real compiled PDF */}
              <div className="w-full max-w-[740px] bg-white border border-[#d6d3cb] shadow-md">
                <img
                  key={`${pageNum}_${renderRev}`}
                  src={`/api/manuscript/page/${pageNum}?rev=${renderRev}`}
                  alt={`VERITROPH 3.0 Nature Food Manuscript — Page ${pageNum}`}
                  className="w-full h-auto block"
                />
              </div>
            </div>
          ) : (
            <div className="h-full overflow-auto p-5 bg-[#f9f8f4]">
              {loadingTex ? (
                <div className="text-xs font-mono text-[#64748b]">Loading LaTeX source...</div>
              ) : (
                <pre className="text-[11.5px] leading-relaxed font-mono text-[#0f172a] whitespace-pre-wrap break-words bg-white border border-[#d6d3cb] p-5">
                  {texSource}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
