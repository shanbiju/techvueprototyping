import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FolderUp, Search } from 'lucide-react';
import { protoService } from '@/services/protoService';
import { LogoLoader } from '@/components/LogoLoader';
import { CATEGORY_META, type ProtoCase, type ProtoCategory } from '@/types/domain';
import { formatDisplayDate } from '@/utils/dates';
import { exportWorkLogXlsx, formatDentalBreakdown } from '@/utils/export';
import { CaseDetailDrawer } from '@/components/CaseDetailDrawer';
import { AddCaseModal } from '@/components/AddCaseModal';

export function CategoryPage({ category }: { category: ProtoCategory }) {
  const meta = CATEGORY_META[category];
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [selectedCase, setSelectedCase] = useState<ProtoCase | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const { data: cases = [], isLoading } = useQuery({
    queryKey: ['cases', 'all', category],
    queryFn: () => protoService.listCases({ category }),
  });

  const clients = useMemo(
    () => [...new Set(cases.map((c) => c.client_name))].sort((a, b) => a.localeCompare(b)),
    [cases],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (clientFilter !== 'ALL' && c.client_name !== clientFilter) return false;
      if (!q) return true;
      return (
        c.client_name.toLowerCase().includes(q) ||
        c.case_name.toLowerCase().includes(q) ||
        (c.tray_summary ?? '').toLowerCase().includes(q)
      );
    });
  }, [cases, clientFilter, search]);

  const totals = useMemo(() => {
    const lower = filtered.reduce((s, c) => s + c.lower_trays, 0);
    const upper = filtered.reduce((s, c) => s + c.upper_trays, 0);
    const templates = filtered.reduce((s, c) => s + c.template_count, 0);
    const units = filtered.reduce((s, c) => s + c.total_units, 0);
    return { lower, upper, templates, units };
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#040A2B]">{meta.label}</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {filtered.length} case(s) ·{' '}
            {category === 'SLA_DENTAL'
              ? `Lower: ${totals.lower} | Upper: ${totals.upper} | Templates: ${totals.templates}T | Total: ${totals.units}`
              : `Total ${meta.unitLabel}: ${totals.units}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() =>
              exportWorkLogXlsx(
                `TechVue-${meta.shortLabel.replace(/\s+/g, '-')}.xlsx`,
                `TechVue ${meta.label} Log`,
                filtered,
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

      {/* Filters */}
      <div className="tv-card p-3 sm:p-4 flex flex-wrap items-center gap-3">
        <select
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white min-w-[190px]"
        >
          <option value="ALL">
            All {category === 'SLA_DENTAL' ? 'Doctors / Labs' : 'Customers'} ({clients.length})
          </option>
          {clients.map((cl) => (
            <option key={cl} value={cl}>
              {cl}
            </option>
          ))}
        </select>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search case, patient, design..."
            className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="tv-card overflow-hidden">
        {isLoading ? (
          <LogoLoader label={`Loading ${meta.label}`} />
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No {meta.label} cases match your filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">
                    {category === 'SLA_DENTAL' ? 'Doctor / Lab' : 'Customer / Client'}
                  </th>
                  <th className="py-3 px-4">
                    {category === 'SLA_DENTAL' ? 'Patient / Case' : 'Design / Job'}
                  </th>
                  {category === 'SLA_DENTAL' ? (
                    <>
                      <th className="py-3 px-4">Lower</th>
                      <th className="py-3 px-4">Upper</th>
                      <th className="py-3 px-4">T</th>
                      <th className="py-3 px-4 text-right">Total</th>
                    </>
                  ) : (
                    <>
                      <th className="py-3 px-4">Format</th>
                      <th className="py-3 px-4 text-right">{meta.unitLabel}</th>
                      <th className="py-3 px-4">Printer</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((c) => (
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
                      {category !== 'SLA_DENTAL' && (
                        <div className="text-[11px] text-slate-400">{formatDentalBreakdown(c)}</div>
                      )}
                    </td>
                    {category === 'SLA_DENTAL' ? (
                      <>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {c.lower_trays > 0 ? `${c.lower_range ?? ''} (${c.lower_trays})` : '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {c.upper_trays > 0 ? `${c.upper_range ?? ''} (${c.upper_trays})` : '—'}
                        </td>
                        <td className="py-3 px-4 text-xs font-bold text-sky-700">
                          {c.template_count > 0 ? `${c.template_count}T` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[#040A2B]">
                          {c.total_units}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-3 px-4 text-xs font-mono text-slate-600">
                          {c.primary_format || 'STL'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[#040A2B]">
                          {c.total_units}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{c.printer_name || '—'}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CaseDetailDrawer protoCase={selectedCase} onClose={() => setSelectedCase(null)} />
      <AddCaseModal open={addOpen} onClose={() => setAddOpen(false)} defaultCategory={category} />
    </div>
  );
}
