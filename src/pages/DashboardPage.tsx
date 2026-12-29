import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FolderUp } from 'lucide-react';
import { AddCaseModal } from '@/components/AddCaseModal';
import { CaseDetailDrawer } from '@/components/CaseDetailDrawer';
import { AndroidAppBanner } from '@/components/AndroidAppLink';
import { PrinterGroupHeader } from '@/components/PrinterGroups';
import { TrendChart } from '@/components/TrendChart';
import { useAuth } from '@/contexts/AuthContext';
import { CONNECTION_META, useConnection } from '@/hooks/useConnection';
import { protoService } from '@/services/protoService';
import { CATEGORY_META, type ProtoCase, type ProtoPrinter } from '@/types/domain';
import { formatDisplayDate, getIstTodayKey } from '@/utils/dates';
import { formatDentalBreakdown } from '@/utils/export';
import { formatRemaining, getLiveStatus, groupPrinters, isFinishedStatus, isPrintingStatus, isProblemStatus } from '@/utils/printers';
import { buildTrend, shiftDateKey } from '@/utils/trend';

function StatTile({ label, value, detail, to }: { label: string; value: number | string; detail: string; to: string }) {
  return (
    <Link to={to} className="tv-card p-4 block hover:border-blue-300 transition-colors">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="text-3xl font-bold text-slate-900 mt-1">{value}</div>
      <div className="text-xs text-slate-500 mt-1">{detail}</div>
    </Link>
  );
}

function PrinterRow({ printer }: { printer: ProtoPrinter }) {
  const status = getLiveStatus(printer);
  const printing = isPrintingStatus(status);
  const tone = printing
    ? 'bg-blue-100 text-blue-800'
    : isProblemStatus(status)
      ? 'bg-rose-100 text-rose-800'
      : isFinishedStatus(status)
        ? 'bg-emerald-100 text-emerald-800'
        : 'bg-slate-100 text-slate-600';
  const pct = printer.progress_pct == null ? null : Math.min(100, Math.max(0, printer.progress_pct));
  const remaining = printing ? formatRemaining(printer.remaining_minutes) : null;

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-900">
          {printer.name}
        </span>
        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${tone}`}>{status.toLowerCase()}</span>
      </div>
      <div className="text-xs text-slate-500 truncate mt-0.5">
        {status === 'OFFLINE' ? printer.model || 'No status' : printer.current_job || printer.model || 'Ready'}
      </div>
      {printing && (
        <div className="flex items-center gap-2 mt-1.5">
          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct ?? 0}%` }} />
          </div>
          <span className="text-xs text-slate-600 tabular-nums">{[pct === null ? null : `${pct}%`, remaining].filter(Boolean).join(', ') || 'In progress'}</span>
        </div>
      )}
    </li>
  );
}

function CaseList({ cases, empty, onSelect }: { cases: ProtoCase[]; empty: string; onSelect: (c: ProtoCase) => void }) {
  if (cases.length === 0) return <p className="text-sm text-slate-500 py-3">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {cases.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => onSelect(c)} className="w-full text-left py-2.5 flex items-center gap-3 hover:bg-slate-50 rounded-lg">
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-slate-900 truncate">{c.client_name} · {c.case_name}</span>
              <span className="block text-xs text-slate-500 truncate">{formatDentalBreakdown(c)}</span>
            </span>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${CATEGORY_META[c.category].badgeClass}`}>
              {CATEGORY_META[c.category].shortLabel}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function DashboardPage() {
  const { profile } = useAuth();
  const { state } = useConnection();
  const today = getIstTodayKey();
  const [addOpen, setAddOpen] = useState(false);
  const [selected, setSelected] = useState<ProtoCase | null>(null);

  const { data: cases = [], isLoading, isError } = useQuery({
    queryKey: ['cases', 'dashboard', today],
    queryFn: () => protoService.listCases({ dateFrom: shiftDateKey(today, -13), dateTo: today }),
    refetchInterval: 60_000,
  });
  // Unresolved work can be older than the chart's window
  const { data: attention = [] } = useQuery({
    queryKey: ['cases', 'attention'],
    queryFn: () => protoService.listAttentionCases(),
    refetchInterval: 60_000,
  });
  const { data: printers = [] } = useQuery({
    queryKey: ['printers'],
    queryFn: () => protoService.listPrinters(),
    refetchInterval: 10_000,
  });
  const { data: tasks = [] } = useQuery({
    queryKey: ['protoTasks'],
    queryFn: () => protoService.listTasks(),
  });

  const todayCases = useMemo(() => cases.filter((c) => c.case_date === today), [cases, today]);
  const trend = useMemo(() => buildTrend(cases, today), [cases, today]);
  const activePrinters = printers.filter((p) => p.working_mode !== 'disabled');
  const printingCount = activePrinters.filter((p) => isPrintingStatus(getLiveStatus(p))).length;
  const onlineCount = activePrinters.filter((p) => getLiveStatus(p) !== 'OFFLINE').length;
  const openTasks = tasks.filter((t) => t.status !== 'done');
  const overdue = openTasks.filter((t) => t.due_date && t.due_date < today).length;
  const mine = openTasks.filter((t) => t.assigned_to === profile?.id).length;
  const todayUnits = todayCases.reduce((sum, c) => sum + c.total_units, 0);
  const pending = isLoading || isError;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Today</h1>
          <p className="text-sm text-slate-500">{formatDisplayDate(today)}</p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} className="tv-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold">
          <FolderUp className="w-4 h-4" /> Import or add case
        </button>
      </div>

      <AndroidAppBanner />

      {state !== 'live' && state !== 'checking' && (
        <Link to="/sync" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${CONNECTION_META[state].dot}`} />
          <span className="flex-1">
            <strong>{CONNECTION_META[state].label}.</strong> {CONNECTION_META[state].detail}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </Link>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Cases today" value={pending ? '–' : todayCases.length} detail={pending ? 'Waiting for data' : `${todayUnits} units`} to="/log" />
        <StatTile label="Printing now" value={printingCount} detail={`${onlineCount} of ${activePrinters.length} printers online`} to="/team" />
        <StatTile label="Reprints and failures" value={attention.length} detail="Not resolved yet" to="/board" />
        <StatTile label="Open tasks" value={openTasks.length} detail={overdue > 0 ? `${overdue} overdue` : `${mine} assigned to you`} to="/tasks" />
      </div>

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-5 min-w-0">
          <TrendChart days={trend} />
          <section className="tv-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-sm font-bold text-slate-900">Latest cases today</h2>
              <Link to="/log" className="text-xs font-semibold text-blue-700 hover:underline">Open work log</Link>
            </div>
            <CaseList
              cases={todayCases.slice(0, 6)}
              empty={isError ? 'Cases could not be loaded. Retrying automatically.' : isLoading ? 'Loading cases…' : 'Nothing logged yet today. New folders appear here automatically.'}
              onSelect={setSelected}
            />
          </section>
        </div>

        <div className="space-y-5 min-w-0">
          <section className="tv-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900">Printers</h2>
              <Link to="/team" className="text-xs font-semibold text-blue-700 hover:underline">Manage</Link>
            </div>
            {activePrinters.length === 0 ? (
              <p className="text-sm text-slate-500">No printers set up yet.</p>
            ) : (
              <div className="space-y-5">
                {groupPrinters(activePrinters).map((group) => (
                  <div key={group.technology} className="space-y-3">
                    <PrinterGroupHeader group={group} />
                    <ul className="divide-y divide-slate-100">
                      {group.printers.map((p) => <PrinterRow key={p.id} printer={p} />)}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="tv-card p-4 sm:p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-1">Needs attention</h2>
            <CaseList cases={attention.slice(0, 5)} empty="No reprints or failures waiting." onSelect={setSelected} />
          </section>
        </div>
      </div>

      <AddCaseModal open={addOpen} onClose={() => setAddOpen(false)} />
      <CaseDetailDrawer protoCase={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
