import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Check,
  Copy,
  Download,
  FolderUp,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Smile,
} from 'lucide-react';
import { protoService } from '@/services/protoService';
import { CATEGORY_META, type ProtoCase, type ProtoCategory } from '@/types/domain';
import { formatDisplayDate, getIstTodayKey, getIstYesterdayKey } from '@/utils/dates';
import { buildWhatsAppSummary, exportWorkLogXlsx, formatDentalBreakdown } from '@/utils/export';
import { CaseDetailDrawer } from '@/components/CaseDetailDrawer';
import { AddCaseModal } from '@/components/AddCaseModal';

const PRINTER_TILE_STYLES = [
  { bg: 'bg-[#4B8DF8]', bar: 'bg-[#4B8DF8]' },
  { bg: 'bg-[#65C449]', bar: 'bg-[#65C449]' },
  { bg: 'bg-[#EB5058]', bar: 'bg-[#EB5058]' },
  { bg: 'bg-[#F7B844]', bar: 'bg-[#F7B844]' },
  { bg: 'bg-indigo-500', bar: 'bg-indigo-500' },
  { bg: 'bg-teal-500', bar: 'bg-teal-500' },
];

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
      printers.filter(
        (p) => ['H2D', 'X1C', 'P1', 'P2', 'P3', 'F4'].includes(p.name) || p.serial_or_id,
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
    const activePrintingCount = livePrinters.filter((p) =>
      ['PRINTING', 'RUNNING', 'PREPARE', 'BUSY'].includes((p.live_status || '').toUpperCase()),
    ).length;

    return {
      totalCases: filteredCases.length,
      dentalCases: dental.length,
      dentalTrays,
      dentalT,
      jewelleryUnits,
      fdmUnits,
      slaUnits,
      reprints,
      activePrintingCount,
    };
  }, [filteredCases, livePrinters]);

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
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Daily Work Log
          </h1>
          <p className="text-xs text-slate-500">
            {dateLabel} · Auto-synced from G:\Sreehari (May 2026)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-white border border-slate-200/80 shadow-xs text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            disabled={filteredCases.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-white border border-slate-200/80 shadow-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'WhatsApp'}
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={filteredCases.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-white border border-slate-200/80 shadow-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="tv-btn-emerald inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold shadow-sm shadow-emerald-500/20"
          >
            <FolderUp className="w-3.5 h-3.5" />
            Import / Add
          </button>
        </div>
      </div>

      {/* 2x2 Mobile / 4-col Desktop Vibrant Metric Tiles matching reference */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-3xl bg-[#65C449] text-white p-4 sm:p-5 shadow-md shadow-emerald-500/15">
          <div className="text-xs font-semibold text-white/90">Cases Logged</div>
          <div className="text-3xl font-extrabold mt-2 tracking-tight">{metrics.totalCases}</div>
          <div className="text-[11px] text-white/85 mt-1">{dateLabel}</div>
        </div>

        <div className="rounded-3xl bg-[#EB5058] text-white p-4 sm:p-5 shadow-md shadow-rose-500/15">
          <div className="text-xs font-semibold text-white/90">Active / Reprints</div>
          <div className="text-3xl font-extrabold mt-2 tracking-tight">{metrics.activePrintingCount}</div>
          <div className="text-[11px] text-white/85 mt-1">
            Printing now · {metrics.reprints} reprint(s)
          </div>
        </div>

        <div className="rounded-3xl bg-[#F7B844] text-white p-4 sm:p-5 shadow-md shadow-amber-500/15">
          <div className="text-xs font-semibold text-white/90">Dental Trays</div>
          <div className="text-3xl font-extrabold mt-2 tracking-tight">
            {metrics.dentalTrays}
            {metrics.dentalT > 0 && <span className="text-lg font-bold ml-1">+{metrics.dentalT}T</span>}
          </div>
          <div className="text-[11px] text-white/85 mt-1">{metrics.dentalCases} dental case(s)</div>
        </div>

        <div className="rounded-3xl bg-[#4B8DF8] text-white p-4 sm:p-5 shadow-md shadow-blue-500/15">
          <div className="text-xs font-semibold text-white/90">FDM · SLA · Jewel</div>
          <div className="text-3xl font-extrabold mt-2 tracking-tight">
            {metrics.fdmUnits + metrics.slaUnits + metrics.jewelleryUnits}
          </div>
          <div className="text-[11px] text-white/85 mt-1">
            {metrics.fdmUnits} FDM · {metrics.slaUnits} SLA · {metrics.jewelleryUnits} Jwl
          </div>
        </div>
      </div>

      {/* Live Printers List Card matching left reference UI */}
      {livePrinters.length > 0 && (
        <div className="tv-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Live Printers (FDM &amp; SLA)
            </h2>
            <Link to="/team" className="text-xs font-bold text-[#4B8DF8] hover:underline">
              View All
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {livePrinters.map((p, idx) => {
              const style = PRINTER_TILE_STYLES[idx % PRINTER_TILE_STYLES.length];
              const st = (p.live_status || 'OFFLINE').toUpperCase();
              const isPrinting = ['PRINTING', 'RUNNING', 'PREPARE', 'BUSY'].includes(st);
              const isDone = ['FINISH', 'FINISHED', 'COMPLETED', 'ONLINE', 'IDLE', 'READY'].includes(st);
              const isOff = st === 'OFFLINE';
              const pct = isOff ? 0 : Math.min(100, Math.max(0, p.progress_pct ?? (isDone ? 100 : 0)));
              const Icon = p.technology === 'FDM' ? Box : p.name.startsWith('P') ? Smile : Layers;

              return (
                <div
                  key={p.id}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-[#F8FAFC] border border-slate-100"
                >
                  <div className={`w-11 h-11 rounded-2xl ${isOff ? 'bg-slate-300' : style.bg} text-white flex items-center justify-center shrink-0 shadow-xs`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900 truncate">
                        {p.name} <span className="text-[11px] font-semibold text-slate-400">· {p.technology}</span>
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isPrinting
                            ? 'bg-blue-100 text-blue-700'
                            : isDone
                              ? 'bg-emerald-100 text-emerald-700'
                              : isOff
                                ? 'bg-slate-200 text-slate-500'
                                : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {st}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {p.current_job || p.model || 'Idle'}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isDone ? 'bg-[#65C449]' : isPrinting ? style.bar : 'bg-slate-300'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-bold text-slate-600 tabular-nums shrink-0">
                        {isOff
                          ? 'OFF'
                          : p.total_layers
                            ? `${p.current_layer ?? 0}/${p.total_layers}`
                            : `${pct}%`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Pills */}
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
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                dateMode === opt.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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
              className="px-2.5 py-1 text-xs border border-slate-200 rounded-xl bg-white"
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
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                categoryFilter === cat.id
                  ? 'bg-[#4B8DF8] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-[#4B8DF8]"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {(error as Error).message}
        </div>
      )}

      {/* Cases List: Mobile Cards + Desktop Table */}
      <div className="tv-card overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading work log...</div>
        ) : filteredCases.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="text-sm font-bold text-slate-700">No cases logged for {dateLabel}</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Folders added under <code className="bg-slate-100 px-1 rounded">G:\Sreehari (May 2026)</code> sync automatically here.
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setDateMode('all')}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                Show All Dates
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="tv-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                Import Folder
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Clean Card Stack */}
            <div className="sm:hidden divide-y divide-slate-100">
              {filteredCases.map((c) => {
                const meta = CATEGORY_META[c.category];
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCase(c)}
                    className="p-4 flex items-center justify-between gap-3 active:bg-slate-50 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                          {meta.shortLabel}
                        </span>
                        <span className="text-[11px] text-slate-400">{formatDisplayDate(c.case_date)}</span>
                      </div>
                      <div className="font-bold text-sm text-slate-900 truncate">
                        {c.client_name} · {c.case_name}
                      </div>
                      <div className="text-xs font-medium text-[#4B8DF8] truncate">
                        {formatDentalBreakdown(c)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-lg font-extrabold text-slate-900">{c.total_units}</div>
                      <div className="text-[10px] font-semibold text-slate-400 uppercase">
                        {c.primary_format || 'STL'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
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
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatDisplayDate(c.case_date)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}>
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">{c.client_name}</td>
                        <td className="py-3 px-4 text-slate-700">
                          <div className="font-medium">{c.case_name}</div>
                          <div className="text-[11px] text-slate-400">
                            {c.file_count} file(s) · {c.primary_format || 'STL'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {formatDentalBreakdown(c)}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-slate-900 whitespace-nowrap">
                          {c.total_units}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-xs text-slate-700">{c.printer_name || '—'}</div>
                          <span
                            className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              c.status === 'reprint'
                                ? 'bg-amber-100 text-amber-800'
                                : c.status === 'failed'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {c.status === 'logged' ? 'Logged' : c.status.toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <CaseDetailDrawer protoCase={selectedCase} onClose={() => setSelectedCase(null)} />
      <AddCaseModal open={addOpen} onClose={() => setAddOpen(false)} defaultDate={activeDate} />
    </div>
  );
}
