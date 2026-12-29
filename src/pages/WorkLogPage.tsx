import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Check,
  CheckSquare,
  Copy,
  Download,
  FolderUp,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Smile,
  Square,
} from 'lucide-react';
import { protoService } from '@/services/protoService';
import {
  CATEGORY_META,
  type CaseStatus,
  type ProtoCase,
  type ProtoCategory,
} from '@/types/domain';
import { formatAddedTime, formatDisplayDate, getIstTodayKey, getIstYesterdayKey } from '@/utils/dates';
import { buildWhatsAppSummary, exportWorkLogXlsx, formatDentalBreakdown } from '@/utils/export';
import { formatRemaining, getLiveStatus, groupPrinters, isFinishedStatus, isPrintingStatus } from '@/utils/printers';
import { PrinterGroupHeader, PrinterOptions } from '@/components/PrinterGroups';
import { LogoLoader } from '@/components/LogoLoader';
import { showToast } from '@/lib/toast';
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
  const urlQuery = searchParams.get('q') || '';
  const queryClient = useQueryClient();

  const todayKey = getIstTodayKey();
  const yesterdayKey = getIstYesterdayKey();
  const monthPrefix = todayKey.slice(0, 8) + '01';

  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'month' | 'custom' | 'all'>(urlQuery ? 'all' : 'today');
  const [customDate, setCustomDate] = useState(todayKey);
  const [categoryFilter, setCategoryFilter] = useState<ProtoCategory | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<CaseStatus | 'ALL'>('ALL');
  const [printerFilter, setPrinterFilter] = useState<string>('ALL');
  const [search, setSearch] = useState(urlQuery);
  const [selectedCase, setSelectedCase] = useState<ProtoCase | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // The header search can run again while this page is already open; it covers all dates
  useEffect(() => {
    if (!urlQuery) return;
    setSearch(urlQuery);
    setDateMode('all');
  }, [urlQuery]);

  // Batch multi-select state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkPrinter, setBulkPrinter] = useState('');
  const [bulkStaff, setBulkStaff] = useState('');
  const [bulkStatus, setBulkStatus] = useState<'' | CaseStatus>('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const activeDate =
    dateMode === 'today'
      ? todayKey
      : dateMode === 'yesterday'
        ? yesterdayKey
        : dateMode === 'custom'
          ? customDate
          : undefined;

  const { data: cases = [], isLoading, refetch, isFetching, error } = useQuery({
    queryKey: ['cases', dateMode, activeDate ?? 'range', categoryFilter],
    queryFn: () =>
      protoService.listCases({
        date: activeDate,
        dateFrom: dateMode === 'month' ? monthPrefix : undefined,
        dateTo: dateMode === 'month' ? todayKey : undefined,
        category: categoryFilter,
      }),
    refetchInterval: dateMode === 'today' ? 60_000 : false,
  });

  const { data: printers = [] } = useQuery({
    queryKey: ['printers'],
    queryFn: () => protoService.listPrinters(),
    refetchInterval: 10_000,
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['protoProfiles'],
    queryFn: () => protoService.listProfiles(),
  });

  const staffNameMap = useMemo(() => new Map(staff.map((s) => [s.id, s.full_name])), [staff]);

  const livePrinters = useMemo(
    () => printers.filter((p) => p.working_mode !== 'disabled'),
    [printers],
  );

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (printerFilter !== 'ALL' && (c.printer_name || '') !== printerFilter) return false;
      if (!q) return true;
      return (
        c.client_name.toLowerCase().includes(q) ||
        c.case_name.toLowerCase().includes(q) ||
        c.case_code.toLowerCase().includes(q) ||
        (c.tray_summary ?? '').toLowerCase().includes(q) ||
        (c.printer_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [cases, statusFilter, printerFilter, search]);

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
      isPrintingStatus(getLiveStatus(p)),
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

  const dateLabel =
    dateMode === 'month'
      ? `This Month (${monthPrefix.slice(0, 7)})`
      : activeDate
        ? formatDisplayDate(activeDate)
        : 'All Dates';

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredCases.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredCases.map((c) => c.id)));
    }
  };

  const handleBulkApply = async () => {
    if (selectedIds.size === 0) return;
    if (!bulkPrinter && !bulkStaff && !bulkStatus) return;
    setBulkBusy(true);
    try {
      await protoService.bulkUpdateCases([...selectedIds], {
        ...(bulkPrinter ? { printer_name: bulkPrinter } : {}),
        ...(bulkStaff ? { assigned_to: bulkStaff } : {}),
        ...(bulkStatus ? { status: bulkStatus as CaseStatus } : {}),
      });
      setSelectedIds(new Set());
      setBulkPrinter('');
      setBulkStaff('');
      setBulkStatus('');
      await queryClient.invalidateQueries({ queryKey: ['cases'] });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCopySummary = async () => {
    const text = buildWhatsAppSummary(dateLabel, filteredCases);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      showToast('error', 'Copying was blocked by this browser.');
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportXlsx = async () => {
    const targetCases =
      selectedIds.size > 0
        ? filteredCases.filter((c) => selectedIds.has(c.id))
        : filteredCases;
    await exportWorkLogXlsx(
      `TechVue-Prototyping-${activeDate ?? dateMode}.xlsx`,
      `TechVue Prototyping Work Log — ${dateLabel}`,
      targetCases,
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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-surface border border-slate-200/80 shadow-xs text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            disabled={filteredCases.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-surface border border-slate-200/80 shadow-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'WhatsApp'}
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={filteredCases.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold bg-surface border border-slate-200/80 shadow-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {selectedIds.size > 0 ? `Export (${selectedIds.size})` : 'Excel'}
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

      {/* 2x2 Vibrant Metric Tiles */}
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

      {/* Live Printers List Card */}
      {livePrinters.length > 0 && (
        <div className="tv-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Live Printers
            </h2>
            <Link to="/team" className="text-xs font-bold text-[#4B8DF8] hover:underline">
              Configure / Assign All
            </Link>
          </div>

          {groupPrinters(livePrinters).map((group) => (
            <section key={group.technology} className="space-y-3 pt-4 border-t border-slate-100 first-of-type:border-t-0 first-of-type:pt-0">
              <PrinterGroupHeader group={group} />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {group.printers.map((p, idx) => {
                  const style = PRINTER_TILE_STYLES[idx % PRINTER_TILE_STYLES.length];
                  const st = getLiveStatus(p);
                  const isPrinting = isPrintingStatus(st);
                  const isDone = ['FINISH', 'FINISHED', 'COMPLETED', 'ONLINE', 'IDLE', 'READY'].includes(st);
                  const isOff = st === 'OFFLINE';
                  const pct = isOff ? 0 : Math.min(100, Math.max(0, p.progress_pct ?? (isFinishedStatus(st) ? 100 : 0)));
                  const Icon = p.technology === 'FDM' ? Box : p.name.startsWith('P') ? Smile : Layers;
                  const opName = p.assigned_staff_id ? staffNameMap.get(p.assigned_staff_id) : null;

                  return (
                    <Link
                      to="/team"
                      key={p.id}
                      className="flex items-center gap-3 p-3 rounded-2xl bg-canvas-soft border border-slate-100 hover:border-[#4B8DF8]/40 transition-colors"
                    >
                      <div className={`w-11 h-11 rounded-2xl ${isOff ? 'bg-slate-300' : style.bg} text-white flex items-center justify-center shrink-0 shadow-xs`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900 truncate">
                            {p.name}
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
                          {p.current_job || (opName ? `Assigned: ${opName}` : p.model) || 'Idle'}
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
                                : isPrinting && p.progress_pct == null
                                  ? formatRemaining(p.remaining_minutes) ?? 'In progress'
                                  : p.progress_pct == null && !isFinishedStatus(st)
                                    ? (isDone ? 'Ready' : '')
                                    : `${pct}%`}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Multi-Option Filter Bar */}
      <div className="tv-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'yesterday', label: 'Yesterday' },
                { id: 'month', label: 'This Month' },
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
                    ? 'bg-inverse text-white'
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
                className="px-2.5 py-1 text-xs border border-slate-200 rounded-xl bg-surface"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'All Depts' },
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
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
              placeholder="Search client, patient, range..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-[#4B8DF8]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as CaseStatus | 'ALL')}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="ALL">All Statuses</option>
            <option value="logged">Logged (Done)</option>
            <option value="printing">In Printing</option>
            <option value="reprint">Reprint Required</option>
            <option value="failed">Failed</option>
          </select>
          <select
            value={printerFilter}
            onChange={(e) => setPrinterFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="ALL">All Printers ({printers.length})</option>
            <PrinterOptions printers={printers} valueKey="name" />
          </select>
        </div>
      </div>

      {/* Bulk Assignment Bar (when rows checked) */}
      {selectedIds.size > 0 && (
        <div className="tv-card p-3.5 bg-inverse text-white flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs font-bold">
            {selectedIds.size} case(s) selected — Bulk Assign:
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkPrinter}
              onChange={(e) => setBulkPrinter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl bg-white/10 text-white border border-white/20"
            >
              <option value="" className="text-slate-900">Assign Printer...</option>
              <PrinterOptions printers={printers} valueKey="name" />
            </select>
            <select
              value={bulkStaff}
              onChange={(e) => setBulkStaff(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl bg-white/10 text-white border border-white/20"
            >
              <option value="" className="text-slate-900">Assign Operator...</option>
              {staff.filter((s) => s.is_active).map((s) => (
                <option key={s.id} value={s.id} className="text-slate-900">
                  {s.full_name}
                </option>
              ))}
            </select>
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as '' | CaseStatus)}
              className="px-2.5 py-1.5 text-xs rounded-xl bg-white/10 text-white border border-white/20"
            >
              <option value="" className="text-slate-900">Change Status...</option>
              <option value="logged" className="text-slate-900">Logged (Done)</option>
              <option value="printing" className="text-slate-900">In Printing</option>
              <option value="reprint" className="text-slate-900">Reprint</option>
              <option value="failed" className="text-slate-900">Failed</option>
            </select>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkApply}
              className="px-3.5 py-1.5 rounded-xl bg-[#65C449] text-white text-xs font-bold hover:bg-[#4fad34]"
            >
              {bulkBusy ? 'Applying...' : 'Apply'}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 text-xs font-semibold"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {(error as Error).message}
        </div>
      )}

      {/* Cases List: Mobile Cards + Desktop Table */}
      <div className="tv-card overflow-hidden">
        {isLoading ? (
          <LogoLoader label="Loading work log" />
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
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                          {meta.shortLabel}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {formatDisplayDate(c.case_date)}
                          {c.last_file_added_at && ` · Added ${formatAddedTime(c.last_file_added_at, c.case_date)}`}
                        </span>
                        {c.printer_name && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {c.printer_name}
                          </span>
                        )}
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
                    <th className="py-3 px-3 w-8">
                      <button type="button" onClick={toggleSelectAll} className="text-slate-400 hover:text-slate-700">
                        {selectedIds.size === filteredCases.length && filteredCases.length > 0 ? (
                          <CheckSquare className="w-4 h-4 text-[#4B8DF8]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Dept</th>
                    <th className="py-3 px-3">Doctor / Client</th>
                    <th className="py-3 px-3">Patient / Case</th>
                    <th className="py-3 px-3">Trays / Parts Breakdown</th>
                    <th className="py-3 px-3 text-right">Units</th>
                    <th className="py-3 px-3">Printer / Operator / Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredCases.map((c) => {
                    const meta = CATEGORY_META[c.category];
                    const checked = selectedIds.has(c.id);
                    const opName = c.assigned_to ? staffNameMap.get(c.assigned_to) : null;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCase(c)}
                        className={`cursor-pointer transition-colors ${checked ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'}`}
                      >
                        <td className="py-3 px-3" onClick={(e) => { e.stopPropagation(); toggleSelect(c.id); }}>
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-[#4B8DF8]" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-300 hover:text-slate-500" />
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap">
                          {formatDisplayDate(c.case_date)}
                          {c.last_file_added_at && (
                            <div className="text-[11px]" title="When the newest file was added to the folder">
                              Added {formatAddedTime(c.last_file_added_at, c.case_date)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}>
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-bold text-slate-900">{c.client_name}</td>
                        <td className="py-3 px-3 text-slate-700">
                          <div className="font-medium">{c.case_name}</div>
                          <div className="text-[11px] text-slate-400">
                            {c.file_count} file(s) · {c.primary_format || 'STL'}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          {formatDentalBreakdown(c)}
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-slate-900 whitespace-nowrap">
                          {c.total_units}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-xs font-semibold text-slate-700">
                            {c.printer_name || '—'}
                            {opName ? <span className="text-slate-400 font-normal"> · {opName}</span> : null}
                          </div>
                          <span
                            className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              c.status === 'reprint'
                                ? 'bg-amber-100 text-amber-800'
                                : c.status === 'failed'
                                  ? 'bg-rose-100 text-rose-800'
                                  : c.status === 'printing'
                                    ? 'bg-blue-100 text-blue-700'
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
