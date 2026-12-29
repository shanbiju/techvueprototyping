import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  Check,
  Copy,
  Download,
  FolderUp,
  MessageSquare,
  Search,
} from 'lucide-react';
import { protoService } from '@/services/protoService';
import { LogoLoader } from '@/components/LogoLoader';
import type { ProtoCase } from '@/types/domain';
import { formatDisplayDate, getIstTodayKey } from '@/utils/dates';
import { exportWorkLogXlsx, formatDentalBreakdown } from '@/utils/export';
import { CaseDetailDrawer } from '@/components/CaseDetailDrawer';
import { AddCaseModal } from '@/components/AddCaseModal';

export function getCurrentWeekString(): string {
  const istToday = getIstTodayKey();
  const [y, m, d] = istToday.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const firstThursday = date.valueOf();
  const jan4 = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const jan4Day = (jan4.getUTCDay() + 6) % 7;
  jan4.setUTCDate(jan4.getUTCDate() - jan4Day + 3);
  const weekNo = 1 + Math.round((firstThursday - jan4.valueOf()) / 604800000);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getWeekRange(weekStr: string): {
  start: string;
  end: string;
  startFormatted: string;
  endFormatted: string;
} {
  if (!weekStr || !weekStr.includes('-W')) {
    return { start: '', end: '', startFormatted: '', endFormatted: '' };
  }
  const [yearStr, weekPart] = weekStr.split('-W');
  const year = parseInt(yearStr, 10);
  const week = parseInt(weekPart, 10);
  if (!year || !week) return { start: '', end: '', startFormatted: '', endFormatted: '' };

  const jan1 = new Date(Date.UTC(year, 0, 1));
  const jan1Day = jan1.getUTCDay();
  const thurs = new Date(Date.UTC(year, 0, 1 + ((4 - jan1Day + 7) % 7)));
  const mon = new Date(thurs.getTime() + (week - 1) * 7 * 86400_000 - 3 * 86400_000);
  const sat = new Date(mon.getTime() + 5 * 86400_000);

  const fmtIso = (dt: Date) => dt.toISOString().slice(0, 10);
  const fmtDmy = (dt: Date) =>
    `${String(dt.getUTCDate()).padStart(2, '0')}/${String(dt.getUTCMonth() + 1).padStart(2, '0')}/${dt.getUTCFullYear()}`;

  return {
    start: fmtIso(mon),
    end: fmtIso(sat),
    startFormatted: fmtDmy(mon),
    endFormatted: fmtDmy(sat),
  };
}

function formatDateWithWeekday(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y} (${days[dt.getUTCDay()]})`;
}

export function formatClinicWeeklyReportText(
  clinicName: string,
  cases: ProtoCase[],
  weekRange: { startFormatted: string; endFormatted: string },
  showTotalQty: boolean,
): string {
  const byDate = new Map<string, ProtoCase[]>();
  for (const c of cases) {
    const arr = byDate.get(c.case_date) ?? [];
    arr.push(c);
    byDate.set(c.case_date, arr);
  }

  const sortedDates = [...byDate.keys()].sort();
  const maxNameLen = cases.reduce((max, c) => Math.max(max, c.case_name.length), 12);

  const lines: string[] = [
    `*${clinicName.toUpperCase()}* (${weekRange.startFormatted} - ${weekRange.endFormatted})`,
    '',
  ];

  let totalUnits = 0;
  let totalTemplates = 0;

  for (const date of sortedDates) {
    lines.push(`*Date: ${formatDateWithWeekday(date)}*`);
    lines.push('```');
    const dayCases = (byDate.get(date) ?? []).sort((a, b) => a.case_name.localeCompare(b.case_name));
    for (const c of dayCases) {
      totalUnits += c.total_units;
      totalTemplates += c.template_count;
      const paddedName = c.case_name.padEnd(maxNameLen + 2);
      const qtyLabel = `${c.total_units} Qty`.padEnd(8);
      const archBits: string[] = [];
      if (c.lower_trays > 0) archBits.push(`L:${c.lower_range ?? c.lower_trays}(${c.lower_trays})`);
      if (c.upper_trays > 0) archBits.push(`U:${c.upper_range ?? c.upper_trays}(${c.upper_trays})`);
      if (c.template_count > 0) archBits.push(`${c.template_count}T`);
      lines.push(`${paddedName} ${qtyLabel} [${archBits.join(' | ') || 'Model'}]`);
    }
    lines.push('```');
    lines.push('');
  }

  if (showTotalQty) {
    const tNote = totalTemplates > 0 ? ` (incl. ${totalTemplates}T)` : '';
    lines.push(`*Total Quantity: ${totalUnits}${tNote}*`);
  }

  return lines.join('\n').trim();
}

export function DentalPage() {
  const [subTab, setSubTab] = useState<'clinics' | 'weekly' | 'history'>('clinics');
  const [dateScope, setDateScope] = useState<'week' | 'today' | 'all'>('week');
  const [selectedWeek, setSelectedWeek] = useState<string>(getCurrentWeekString);
  const [clinicFilter, setClinicFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showTotalQty, setShowTotalQty] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedCase, setSelectedCase] = useState<ProtoCase | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const todayKey = getIstTodayKey();
  const weekRange = useMemo(() => getWeekRange(selectedWeek), [selectedWeek]);

  const { data: allDentalCases = [], isLoading } = useQuery({
    queryKey: ['cases', 'all', 'SLA_DENTAL'],
    queryFn: () => protoService.listCases({ category: 'SLA_DENTAL' }),
  });

  const clinics = useMemo(
    () => [...new Set(allDentalCases.map((c) => c.client_name))].sort((a, b) => a.localeCompare(b)),
    [allDentalCases],
  );

  // Scoped cases (used for both Clinics view & Weekly Report tab)
  const scopedCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDentalCases.filter((c) => {
      if (subTab === 'weekly') {
        if (weekRange.start && c.case_date < weekRange.start) return false;
        if (weekRange.end && c.case_date > weekRange.end) return false;
      } else if (subTab === 'clinics') {
        if (dateScope === 'today' && c.case_date !== todayKey) return false;
        if (dateScope === 'week') {
          if (weekRange.start && c.case_date < weekRange.start) return false;
          if (weekRange.end && c.case_date > weekRange.end) return false;
        }
      }
      if (clinicFilter !== 'ALL' && c.client_name !== clinicFilter) return false;
      if (!q) return true;
      return (
        c.client_name.toLowerCase().includes(q) ||
        c.case_name.toLowerCase().includes(q) ||
        (c.tray_summary ?? '').toLowerCase().includes(q)
      );
    });
  }, [allDentalCases, subTab, dateScope, todayKey, weekRange, clinicFilter, search]);

  // Grouped by Clinic/Doctor -> sorted Date -> Cases
  const groupedByClinic = useMemo(() => {
    const map = new Map<
      string,
      {
        clinicName: string;
        cases: ProtoCase[];
        datesMap: Map<string, ProtoCase[]>;
        lowerTrays: number;
        upperTrays: number;
        templates: number;
        totalUnits: number;
      }
    >();

    for (const c of scopedCases) {
      let group = map.get(c.client_name);
      if (!group) {
        group = {
          clinicName: c.client_name,
          cases: [],
          datesMap: new Map<string, ProtoCase[]>(),
          lowerTrays: 0,
          upperTrays: 0,
          templates: 0,
          totalUnits: 0,
        };
        map.set(c.client_name, group);
      }
      group.cases.push(c);
      group.lowerTrays += c.lower_trays;
      group.upperTrays += c.upper_trays;
      group.templates += c.template_count;
      group.totalUnits += c.total_units;

      const dayArr = group.datesMap.get(c.case_date) ?? [];
      dayArr.push(c);
      group.datesMap.set(c.case_date, dayArr);
    }

    return [...map.values()].sort((a, b) => b.totalUnits - a.totalUnits);
  }, [scopedCases]);

  const totals = useMemo(
    () =>
      scopedCases.reduce(
        (acc, c) => ({
          cases: acc.cases + 1,
          lower: acc.lower + c.lower_trays,
          upper: acc.upper + c.upper_trays,
          t: acc.t + c.template_count,
          units: acc.units + c.total_units,
        }),
        { cases: 0, lower: 0, upper: 0, t: 0, units: 0 },
      ),
    [scopedCases],
  );

  const handleCopy = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleWhatsApp = (text: string) => {
    const encoded = encodeURIComponent(text);
    window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#040A2B]">SLA Dental Arch</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {totals.cases} case(s) · Lower: {totals.lower} · Upper: {totals.upper} · Templates:{' '}
            <strong className="text-sky-700">{totals.t}T</strong> · Total: {totals.units}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={scopedCases.length === 0}
            onClick={() =>
              exportWorkLogXlsx(
                `TechVue-SLA-Dental-${subTab === 'weekly' ? selectedWeek : dateScope}.xlsx`,
                'TechVue SLA Dental Arch Log',
                scopedCases,
              )
            }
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

      {/* Sub-tabs matching TechVue Billing SLA Dental Arch */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('clinics')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            subTab === 'clinics'
              ? 'bg-[#040A2B] text-white'
              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Cases by Clinic / Doctor
        </button>
        <button
          type="button"
          onClick={() => setSubTab('weekly')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            subTab === 'weekly'
              ? 'bg-[#040A2B] text-white'
              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Weekly Report Generator
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            subTab === 'history'
              ? 'bg-[#040A2B] text-white'
              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
        >
          All Case Records ({allDentalCases.length})
        </button>
      </div>

      {/* Filters */}
      <div className="tv-card p-3 sm:p-4 flex flex-wrap items-center gap-3">
        {subTab === 'clinics' && (
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'all', label: 'All Dates' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateScope(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  dateScope === opt.id
                    ? 'bg-[#0047B3] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {(subTab === 'weekly' || (subTab === 'clinics' && dateScope === 'week')) && (
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input
              type="week"
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            />
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              {weekRange.startFormatted} – {weekRange.endFormatted}
            </span>
          </div>
        )}

        <select
          value={clinicFilter}
          onChange={(e) => setClinicFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white min-w-[170px]"
        >
          <option value="ALL">All Doctors / Clinics ({clinics.length})</option>
          {clinics.map((cl) => (
            <option key={cl} value={cl}>
              {cl}
            </option>
          ))}
        </select>

        <div className="relative flex-1 min-w-[190px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clinic, patient, tray..."
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-[#0047B3]"
          />
        </div>

        {subTab === 'weekly' && (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showTotalQty}
              onChange={(e) => setShowTotalQty(e.target.checked)}
              className="rounded"
            />
            <span>Include Total Qty</span>
          </label>
        )}

        {subTab === 'weekly' && groupedByClinic.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const allText = groupedByClinic
                .map((g) => formatClinicWeeklyReportText(g.clinicName, g.cases, weekRange, showTotalQty))
                .join('\n\n');
              void handleCopy(allText, 'ALL');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"
          >
            {copiedId === 'ALL' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedId === 'ALL' ? 'Copied All!' : 'Copy All Reports'}
          </button>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <LogoLoader label="Loading dental cases" />
      ) : scopedCases.length === 0 ? (
        <div className="tv-card p-10 text-center text-sm text-slate-500 space-y-2">
          <div>No SLA Dental cases found for this filter.</div>
          {subTab === 'clinics' && dateScope !== 'all' && (
            <button
              type="button"
              onClick={() => setDateScope('all')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              Show All Dates
            </button>
          )}
        </div>
      ) : subTab === 'clinics' ? (
        /* TAB 1: Clinics/Doctors each showing every case underneath grouped by Date */
        <div className="space-y-4">
          {groupedByClinic.map((group) => {
            const sortedDates = [...group.datesMap.keys()].sort((a, b) => b.localeCompare(a));
            return (
              <div key={group.clinicName} className="tv-card overflow-hidden">
                <div className="px-5 py-3.5 bg-[#040A2B] text-white flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold">{group.clinicName}</h2>
                    <div className="text-xs text-slate-300">
                      {group.cases.length} case(s) · Lower: {group.lowerTrays} · Upper: {group.upperTrays}
                      {group.templates > 0 ? ` · Templates: ${group.templates}T` : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-emerald-400">{group.totalUnits} Total</div>
                  </div>
                </div>

                <div className="divide-y divide-slate-200">
                  {sortedDates.map((dateStr) => {
                    const dayCases = (group.datesMap.get(dateStr) ?? []).sort((a, b) =>
                      a.case_name.localeCompare(b.case_name),
                    );
                    const dayTotal = dayCases.reduce((s, c) => s + c.total_units, 0);
                    return (
                      <div key={dateStr} className="p-4 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                          <span>{formatDateWithWeekday(dateStr)}</span>
                          <span className="text-[#040A2B]">{dayTotal} Qty ({dayCases.length} cases)</span>
                        </div>
                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs sm:text-sm">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                                <th className="py-2 px-3">Case / Patient Name</th>
                                <th className="py-2 px-3">Lower Arch</th>
                                <th className="py-2 px-3">Upper Arch</th>
                                <th className="py-2 px-3">T</th>
                                <th className="py-2 px-3 text-right">Qty</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {dayCases.map((c) => (
                                <tr
                                  key={c.id}
                                  onClick={() => setSelectedCase(c)}
                                  className="hover:bg-slate-50 cursor-pointer"
                                >
                                  <td className="py-2.5 px-3 font-semibold text-slate-900">{c.case_name}</td>
                                  <td className="py-2.5 px-3 text-slate-700">
                                    {c.lower_trays > 0 ? `${c.lower_range ?? ''} (${c.lower_trays})` : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700">
                                    {c.upper_trays > 0 ? `${c.upper_range ?? ''} (${c.upper_trays})` : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 font-bold text-sky-700">
                                    {c.template_count > 0 ? `${c.template_count}T` : '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-bold text-[#040A2B]">
                                    {c.total_units}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : subTab === 'weekly' ? (
        /* TAB 2: Weekly Report Cards (Mon - Sat) matching TechVue Billing */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groupedByClinic.map((group) => {
            const reportText = formatClinicWeeklyReportText(
              group.clinicName,
              group.cases,
              weekRange,
              showTotalQty,
            );
            return (
              <div key={group.clinicName} className="tv-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
                    <div>
                      <h3 className="font-bold text-base text-[#040A2B]">{group.clinicName}</h3>
                      <div className="text-xs text-slate-500">
                        {group.cases.length} cases · {group.totalUnits} Qty
                        {group.templates > 0 ? ` (incl. ${group.templates}T)` : ''}
                      </div>
                    </div>
                  </div>
                  <textarea
                    readOnly
                    rows={10}
                    value={reportText}
                    className="w-full font-mono text-xs leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 resize-none outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(reportText, group.clinicName)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    {copiedId === group.clinicName ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === group.clinicName ? 'Copied!' : 'Copy Text'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWhatsApp(reportText)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    WhatsApp Export
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TAB 3: Flat Searchable Case History */
        <div className="tv-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Doctor / Clinic</th>
                  <th className="py-3 px-4">Patient / Case</th>
                  <th className="py-3 px-4">Lower</th>
                  <th className="py-3 px-4">Upper</th>
                  <th className="py-3 px-4">T</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {scopedCases.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedCase(c)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDisplayDate(c.case_date)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.client_name}</td>
                    <td className="py-3 px-4 text-slate-700">
                      <div>{c.case_name}</div>
                      <div className="text-[11px] text-slate-400">{formatDentalBreakdown(c)}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {c.lower_trays > 0 ? `${c.lower_range ?? ''} (${c.lower_trays})` : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {c.upper_trays > 0 ? `${c.upper_range ?? ''} (${c.upper_trays})` : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs font-bold text-sky-700">
                      {c.template_count > 0 ? `${c.template_count}T` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[#040A2B]">{c.total_units}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <CaseDetailDrawer protoCase={selectedCase} onClose={() => setSelectedCase(null)} />
      <AddCaseModal open={addOpen} onClose={() => setAddOpen(false)} defaultCategory="SLA_DENTAL" />
    </div>
  );
}
