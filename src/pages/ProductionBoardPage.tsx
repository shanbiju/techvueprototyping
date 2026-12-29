import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, RotateCcw, Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { protoService } from '@/services/protoService';
import { LogoLoader } from '@/components/LogoLoader';
import { CATEGORY_META, type CaseStatus, type ProtoCase } from '@/types/domain';
import { formatDisplayDate } from '@/utils/dates';
import { formatDentalBreakdown } from '@/utils/export';
import { CaseDetailDrawer } from '@/components/CaseDetailDrawer';

const COLUMNS: { id: CaseStatus; title: string; badge: string; accent: string }[] = [
  { id: 'logged', title: 'Logged / Done', badge: 'bg-emerald-100 text-emerald-700', accent: 'border-t-[#65C449]' },
  { id: 'printing', title: 'Active Printing', badge: 'bg-blue-100 text-blue-700', accent: 'border-t-[#4B8DF8]' },
  { id: 'reprint', title: 'Reprint Required', badge: 'bg-amber-100 text-amber-800', accent: 'border-t-[#F7B844]' },
  { id: 'failed', title: 'Failed / On Hold', badge: 'bg-rose-100 text-rose-700', accent: 'border-t-[#EB5058]' },
];

export function ProductionBoardPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCase, setSelectedCase] = useState<ProtoCase | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);

  const { data: cases = [], isLoading } = useQuery({
    queryKey: ['cases', 'board'],
    queryFn: () => protoService.listCases({}),
    refetchInterval: 60_000,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases
      .filter((c) => {
        if (!q) return true;
        return (
          c.client_name.toLowerCase().includes(q) ||
          c.case_name.toLowerCase().includes(q) ||
          (c.printer_name ?? '').toLowerCase().includes(q)
        );
      });
  }, [cases, search]);

  const moveStatus = async (c: ProtoCase, nextStatus: CaseStatus) => {
    setMovingId(c.id);
    try {
      await protoService.updateCase(
        c.id,
        {
          status: nextStatus,
          ...(nextStatus === 'reprint' ? { reprint_count: (c.reprint_count ?? 0) + 1 } : {}),
        },
        profile,
        {
          event_type: nextStatus === 'reprint' ? 'reprint' : nextStatus === 'failed' ? 'failure' : 'edit',
          message: `Moved status from ${c.status} to ${nextStatus}`,
        },
      );
      await queryClient.invalidateQueries({ queryKey: ['cases'] });
    } finally {
      setMovingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Production &amp; Reprint Board</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Track active prints, failures, and reprints across FDM &amp; SLA. {filtered.length} cases, newest first.
          </p>
        </div>

        <div className="relative min-w-[230px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client, patient, printer..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-surface border border-slate-200 rounded-xl shadow-xs outline-none focus:border-[#4B8DF8]"
          />
        </div>
      </div>

      {isLoading ? (
        <LogoLoader label="Loading board" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {COLUMNS.map((col) => {
            const allInColumn = filtered.filter((c) => c.status === col.id);
            const colCases = allInColumn.slice(0, col.id === 'logged' ? 18 : 50);
            return (
              <div key={col.id} className={`tv-card border-t-4 ${col.accent} flex flex-col max-h-[72vh]`}>
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="font-extrabold text-xs uppercase tracking-wider text-slate-700">
                    {col.title}
                  </span>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${col.badge}`}>
                    {allInColumn.length}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  {colCases.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400">Empty column</div>
                  ) : (
                    colCases.map((c) => {
                      const meta = CATEGORY_META[c.category];
                      return (
                        <div
                          key={c.id}
                          onClick={() => setSelectedCase(c)}
                          className="rounded-2xl bg-canvas-soft hover:bg-surface border border-slate-200/80 p-3 space-y-2 cursor-pointer transition-all shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                              {meta.shortLabel}
                            </span>
                            <span className="text-[11px] text-slate-400">{formatDisplayDate(c.case_date)}</span>
                          </div>
                          <div>
                            <div className="text-xs font-extrabold text-slate-900 truncate">
                              {c.client_name} · {c.case_name}
                            </div>
                            <div className="text-[11px] font-semibold text-[#4B8DF8] mt-0.5">
                              {formatDentalBreakdown(c)}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/60" onClick={(e) => e.stopPropagation()}>
                            <span className="text-[10px] font-semibold text-slate-500 truncate">
                              {c.printer_name || 'Unassigned'}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {col.id !== 'reprint' && (
                                <button
                                  type="button"
                                  disabled={movingId === c.id}
                                  onClick={() => moveStatus(c, 'reprint')}
                                  title="Flag Reprint"
                                  className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 text-[10px] font-bold hover:bg-amber-100 inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" /> Reprint
                                </button>
                              )}
                              {col.id !== 'logged' && (
                                <button
                                  type="button"
                                  disabled={movingId === c.id}
                                  onClick={() => moveStatus(c, 'logged')}
                                  title="Mark Logged / Done"
                                  className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-bold hover:bg-emerald-100 inline-flex items-center gap-1"
                                >
                                  Done <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CaseDetailDrawer protoCase={selectedCase} onClose={() => setSelectedCase(null)} />
    </div>
  );
}
