import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Copy,
  Cpu,
  Download,
  FolderUp,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { protoService } from '@/services/protoService';
import { CATEGORY_META, type ProtoCase, type ProtoCategory } from '@/types/domain';
import { formatDisplayDate, getIstTodayKey, getIstYesterdayKey } from '@/utils/dates';
import { buildWhatsAppSummary, exportWorkLogXlsx, formatDentalBreakdown } from '@/utils/export';
import { CaseDetailDrawer } from '@/components/CaseDetailDrawer';
import { AddCaseModal } from '@/components/AddCaseModal';

export function WorkLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';

  const todayKey = getIstTodayKey();
  const yesterdayKey = getIstYesterdayKey();

  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'custom' | 'all'>('today');
  const [customDate, setCustomDate] = useState(todayKey);
  const [categoryFilter, setCategoryFilter] = useState<ProtoCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState(initialQ);
  const [selectedCase, setSelectedCase] = useState<ProtoCase | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeDate =
    dateMode === 'today'
      ? todayKey
      : dateMode === 'yesterday'
        ? yesterdayKey
        : dateMode === 'custom'
          ? customDate
          : undefined;

  const { data: cases = [], isLoading, refetch, isFetching, error } = useQuery({
    queryKey: ['cases', activeDate ?? 'all', categoryFilter],
    queryFn: () =>
      protoService.listCases({
        date: activeDate,
        category: categoryFilter,
      }),
  });

  const { data: printers = [] } = useQuery({
    queryKey: ['printers'],
    queryFn: () => protoService.listPrinters(),
    refetchInterval: 10_000,
  });

  const livePrinters = useMemo(
    () =>
      printers.filter((p) =>
        ['H2D', 'X1C', 'P1', 'P2', 'P3', 'F4'].includes(p.name) || p.serial_or_id,
      ),
    [printers],
  );

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter(
      (c) =>
        c.client_name.toLowerCase().includes(q) ||
        c.case_name.toLowerCase().includes(q) ||
        c.case_code.toLowerCase().includes(q) ||
        (c.tray_summary ?? '').toLowerCase().includes(q),
    );
  }, [cases, search]);

  const metrics = useMemo(() => {
    const dental = filteredCases.filter((c) => c.category === 'SLA_DENTAL');
    const dentalTrays = dental.reduce((sum, c) => sum + c.lower_trays + c.upper_trays, 0);
    const dentalT = dental.reduce((sum, c) => sum + c.template_count, 0);
    const jewelleryUnits = filteredCases
      .filter((c) => c.category === 'SLA_JEWELLERY')
      .reduce((sum, c) => sum + c.total_units, 0);
    const fdmUnits = filteredCases
      .filter((c) => c.category === 'FDM')
      .reduce((sum, c) => sum + c.total_units, 0);
    const slaUnits = filteredCases
      .filter((c) => c.category === 'SLA_NORMAL')
      .reduce((sum, c) => sum + c.total_units, 0);
    const reprints = filteredCases.reduce((sum, c) => sum + c.reprint_count, 0);

    return {
      totalCases: filteredCases.length,
      dentalCases: dental.length,
      dentalTrays,
      dentalT,
      jewelleryUnits,
      fdmUnits,
      slaUnits,
      reprints,
    };
  }, [filteredCases]);

  const dateLabel = activeDate ? formatDisplayDate(activeDate) : 'All Dates';

  const handleCopySummary = async () => {
    const text = buildWhatsAppSummary(dateLabel, filteredCases);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportXlsx = async () => {
    await exportWorkLogXlsx(
      `TechVue-Prototyping-${activeDate ?? 'all'}.xlsx`,
      `TechVue Prototyping Work Log — ${dateLabel}`,
      filteredCases,
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#040A2B] tracking-tight">
            Daily Work Log
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Cases detected in your 3D printing folders log here automatically — click any row for STL breakdown.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            disabled={filteredCases.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'WhatsApp Summary'}
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={filteredCases.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="tv-btn-emerald inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
          >
            <FolderUp className="w-3.5 h-3.5" />
            Import / Add
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="tv-card p-4">
          <div className="text-xs font-medium text-slate-500">Cases Logged ({dateLabel})</div>
          <div className="text-2xl font-bold text-[#040A2B] mt-1">{metrics.totalCases}</div>
          <div className="text-[11px] text-emerald-700 mt-0.5">Auto-synced daily output</div>
        </div>
        <div className="tv-card p-4">
          <div className="text-xs font-medium text-slate-500">Dental Trays</div>
          <div className="text-2xl font-bold text-sky-700 mt-1">
            {metrics.dentalTrays}
            {metrics.dentalT > 0 && <span className="text-base font-semibold ml-1.5">+ {metrics.dentalT}T</span>}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{metrics.dentalCases} dental case(s)</div>
        </div>
        <div className="tv-card p-4">
          <div className="text-xs font-medium text-slate-500">Jewellery Designs</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">{metrics.jewelleryUnits}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Castable resin units</div>
        </div>
        <div className="tv-card p-4">
          <div className="text-xs font-medium text-slate-500">FDM / Normal SLA</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {metrics.fdmUnits} <span className="text-xs font-medium text-slate-400">FDM</span> / {metrics.slaUnits}{' '}
            <span className="text-xs font-medium text-slate-400">SLA</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Total printed parts</div>
        </div>
        <div className="tv-card p-4 col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500">Reprints</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{metrics.reprints}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Logged corrections</div>
        </div>
      </div>

      {/* Live FDM & SLA Printers Strip */}
      {livePrinters.length > 0 && (
        <div className="tv-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#0047B3]" />
              Live Printers (FDM &amp; SLA)
            </h2>
            <span className="text-[11px] text-slate-400">Auto-updates every 10s</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
            {livePrinters.map((p) => {
              const st = (p.live_status || 'OFFLINE').toUpperCase();
              const isPrinting = ['PRINTING', 'RUNNING', 'PREPARE', 'BUSY'].includes(st);
              const isDone = ['FINISH', 'FINISHED', 'COMPLETED'].includes(st);
              const isOff = st === 'OFFLINE';
              const badgeCls = isPrinting
                ? 'bg-sky-100 text-sky-800 border-sky-200'
                : isDone
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : isOff
                    ? 'bg-slate-100 text-slate-500 border-slate-200'
                    : 'bg-amber-100 text-amber-800 border-amber-200';
              return (
                <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isPrinting
                            ? 'bg-sky-500 animate-pulse'
                            : isDone
                              ? 'bg-emerald-500'
                              : isOff
                                ? 'bg-slate-400'
                                : 'bg-amber-500'
                        }`}
                      />
                      <span className="font-bold text-xs text-[#040A2B] truncate">{p.name}</span>
                      <span className="text-[10px] font-semibold text-slate-400">{p.technology}</span>
                    </div>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${badgeCls}`}>
                      {st}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-slate-700 truncate" title={p.current_job || p.model || ''}>
                    {p.current_job || p.model || '—'}
                  </div>
                  {(p.progress_pct !== null && p.progress_pct !== undefined && !isOff) && (
                    <div className="space-y-1">
                      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isDone ? 'bg-emerald-500' : 'bg-[#0047B3]'}`}
                          style={{ width: `${Math.min(100, Math.max(0, p.progress_pct))}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>
                          {p.progress_pct}%
                          {p.total_layers ? ` · L${p.current_layer ?? 0}/${p.total_layers}` : ''}
                        </span>
                        <span>
                          {p.nozzle_temp ? `N${p.nozzle_temp}°` : p.remaining_minutes ? `${p.remaining_minutes}m` : ''}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div className="tv-card p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'all', label: 'All Dates' },
              { id: 'custom', label: 'Pick Date' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDateMode(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                dateMode === opt.id
                  ? 'bg-[#040A2B] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
          {dateMode === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'SLA_DENTAL', label: 'Dental' },
              { id: 'SLA_JEWELLERY', label: 'Jewellery' },
              { id: 'FDM', label: 'FDM' },
              { id: 'SLA_NORMAL', label: 'Normal SLA' },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                categoryFilter === cat.id
                  ? 'bg-[#0047B3] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (searchParams.has('q')) {
                searchParams.delete('q');
                setSearchParams(searchParams, { replace: true });
              }
            }}
            placeholder="Filter client, patient, range..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-[#0047B3]"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {(error as Error).message}
        </div>
      )}

      {/* Work Log Table */}
      <div className="tv-card overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading work log...</div>
        ) : filteredCases.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="text-sm font-semibold text-slate-700">No cases logged for {dateLabel}</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Once your background watcher syncs <code className="bg-slate-100 px-1 rounded">G:\Sreehari (May 2026)</code> or you import a folder manually, cases appear here automatically.
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setDateMode('all')}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                Show All Dates
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="tv-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Import Folder
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Dept</th>
                  <th className="py-3 px-4">Doctor / Client</th>
                  <th className="py-3 px-4">Patient / Case</th>
                  <th className="py-3 px-4">Trays / Parts Breakdown</th>
                  <th className="py-3 px-4 text-right">Units</th>
                  <th className="py-3 px-4">Printer / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredCases.map((c) => {
                  const meta = CATEGORY_META[c.category];
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCase(c)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatDisplayDate(c.case_date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{c.client_name}</td>
                      <td className="py-3 px-4 text-slate-700">
                        <div>{c.case_name}</div>
                        <div className="text-[11px] text-slate-400">
                          {c.file_count} file(s) · {c.primary_format || 'STL'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#040A2B]">
                        {formatDentalBreakdown(c)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-[#040A2B] whitespace-nowrap">
                        {c.total_units}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-xs text-slate-700">{c.printer_name || '—'}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              c.status === 'reprint'
                                ? 'bg-amber-100 text-amber-800'
                                : c.status === 'failed'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {c.status === 'logged' ? 'Logged' : c.status.toUpperCase()}
                          </span>
                          {c.reprint_count > 0 && (
                            <span className="text-[10px] font-semibold text-amber-700">
                              +{c.reprint_count} reprint
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CaseDetailDrawer protoCase={selectedCase} onClose={() => setSelectedCase(null)} />
      <AddCaseModal open={addOpen} onClose={() => setAddOpen(false)} defaultDate={activeDate} />
    </div>
  );
}
