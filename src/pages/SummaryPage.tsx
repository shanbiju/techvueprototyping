import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { protoService } from '@/services/protoService';
import { LogoLoader } from '@/components/LogoLoader';
import { CATEGORY_META, type ProtoCategory } from '@/types/domain';
import { getIstTodayKey } from '@/utils/dates';
import { exportWorkLogXlsx } from '@/utils/export';

export function SummaryPage() {
  const today = getIstTodayKey();
  const monthStart = `${today.slice(0, 8)}01`;

  const [dateFrom, setDateFrom] = useState(monthStart);
  const [dateTo, setDateTo] = useState(today);
  const [categoryFilter, setCategoryFilter] = useState<ProtoCategory | 'ALL'>('ALL');

  const { data: cases = [], isLoading } = useQuery({
    queryKey: ['cases', 'summary', dateFrom, dateTo, categoryFilter],
    queryFn: () =>
      protoService.listCases({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        category: categoryFilter,
      }),
  });

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      {
        clientName: string;
        category: ProtoCategory;
        casesCount: number;
        lowerTrays: number;
        upperTrays: number;
        templates: number;
        totalUnits: number;
        reprints: number;
      }
    >();

    for (const c of cases) {
      const key = `${c.category}::${c.client_name}`;
      const existing = map.get(key) ?? {
        clientName: c.client_name,
        category: c.category,
        casesCount: 0,
        lowerTrays: 0,
        upperTrays: 0,
        templates: 0,
        totalUnits: 0,
        reprints: 0,
      };
      existing.casesCount += 1;
      existing.lowerTrays += c.lower_trays;
      existing.upperTrays += c.upper_trays;
      existing.templates += c.template_count;
      existing.totalUnits += c.total_units;
      existing.reprints += c.reprint_count;
      map.set(key, existing);
    }

    return [...map.values()].sort((a, b) => b.totalUnits - a.totalUnits);
  }, [cases]);

  const grandTotals = useMemo(
    () =>
      grouped.reduce(
        (acc, g) => ({
          cases: acc.cases + g.casesCount,
          lower: acc.lower + g.lowerTrays,
          upper: acc.upper + g.upperTrays,
          t: acc.t + g.templates,
          units: acc.units + g.totalUnits,
          reprints: acc.reprints + g.reprints,
        }),
        { cases: 0, lower: 0, upper: 0, t: 0, units: 0, reprints: 0 },
      ),
    [grouped],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#040A2B]">
            Doctor &amp; Client Summary
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Exact tray, template (<code className="font-bold">T</code>), design, and part totals per Doctor / Customer over any date range.
          </p>
        </div>
        <button
          type="button"
          disabled={cases.length === 0}
          onClick={() =>
            exportWorkLogXlsx(
              `TechVue-Summary-${dateFrom}-to-${dateTo}.xlsx`,
              `TechVue Prototyping Summary (${dateFrom} to ${dateTo})`,
              cases,
            )
          }
          className="tv-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          Export Detailed Excel
        </button>
      </div>

      {/* Range Filter */}
      <div className="tv-card p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Department</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ProtoCategory | 'ALL')}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white"
          >
            <option value="ALL">All Departments</option>
            <option value="SLA_DENTAL">Dental SLA</option>
            <option value="SLA_JEWELLERY">Jewellery SLA</option>
            <option value="FDM">FDM Printing</option>
            <option value="SLA_NORMAL">Normal SLA</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            setDateFrom('');
            setDateTo('');
          }}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
        >
          All Time
        </button>
      </div>

      {/* Summary Table */}
      <div className="tv-card overflow-hidden">
        {isLoading ? (
          <LogoLoader label="Calculating summary" />
        ) : grouped.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No records in selected date range.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Doctor / Client</th>
                  <th className="py-3 px-4">Dept</th>
                  <th className="py-3 px-4 text-right">Cases</th>
                  <th className="py-3 px-4 text-right">Lower</th>
                  <th className="py-3 px-4 text-right">Upper</th>
                  <th className="py-3 px-4 text-right">T</th>
                  <th className="py-3 px-4 text-right">Reprints</th>
                  <th className="py-3 px-4 text-right">Total Units</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {grouped.map((g) => {
                  const meta = CATEGORY_META[g.category];
                  return (
                    <tr key={`${g.category}-${g.clientName}`} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">{g.clientName}</td>
                      <td className="py-3 px-4">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700">{g.casesCount}</td>
                      <td className="py-3 px-4 text-right text-slate-700">{g.lowerTrays || '—'}</td>
                      <td className="py-3 px-4 text-right text-slate-700">{g.upperTrays || '—'}</td>
                      <td className="py-3 px-4 text-right font-semibold text-sky-700">
                        {g.templates > 0 ? `${g.templates}T` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right text-amber-700">{g.reprints || '—'}</td>
                      <td className="py-3 px-4 text-right font-bold text-[#040A2B]">{g.totalUnits}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold text-sm text-[#040A2B] border-t border-slate-200">
                  <td className="py-3 px-4" colSpan={2}>
                    Grand Total
                  </td>
                  <td className="py-3 px-4 text-right">{grandTotals.cases}</td>
                  <td className="py-3 px-4 text-right">{grandTotals.lower}</td>
                  <td className="py-3 px-4 text-right">{grandTotals.upper}</td>
                  <td className="py-3 px-4 text-right text-sky-700">{grandTotals.t}T</td>
                  <td className="py-3 px-4 text-right text-amber-700">{grandTotals.reprints}</td>
                  <td className="py-3 px-4 text-right">{grandTotals.units}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
