import { useState } from 'react';
import { CATEGORY_META, type ProtoCategory } from '@/types/domain';
import { formatDisplayDate } from '@/utils/dates';
import type { TrendDay } from '@/utils/trend';

// Checked for colour-blind separation in this order; keep the order when stacking
const SERIES: { id: ProtoCategory; color: string }[] = [
  { id: 'SLA_DENTAL', color: 'var(--tv-chart-dental)' },
  { id: 'SLA_JEWELLERY', color: 'var(--tv-chart-jewellery)' },
  { id: 'SLA_NORMAL', color: 'var(--tv-chart-sla)' },
  { id: 'FDM', color: 'var(--tv-chart-fdm)' },
];

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((m) => m * step).find((m) => m >= value) ?? value;
}

export function TrendChart({ days }: { days: TrendDay[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = niceMax(Math.max(...days.map((d) => d.total)));
  const shown = active !== null ? days[active] : null;

  return (
    <section className="tv-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Units logged, last {days.length} days</h2>
          <p className="text-xs text-slate-500 min-h-4" aria-live="polite">
            {shown
              ? `${formatDisplayDate(shown.date)}: ${shown.total} units (${SERIES.map((s) => `${CATEGORY_META[s.id].shortLabel} ${shown.counts[s.id]}`).join(', ')})`
              : 'Trays, designs and parts by department'}
          </p>
        </div>
        <button type="button" onClick={() => setAsTable((v) => !v)} className="text-xs font-semibold text-blue-700 hover:underline">
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </div>

      {asTable ? (
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-xs text-right tabular-nums">
            <thead className="text-slate-500">
              <tr>
                <th className="py-1.5 text-left font-semibold">Date</th>
                {SERIES.map((s) => (
                  <th key={s.id} className="py-1.5 pl-3 font-semibold">{CATEGORY_META[s.id].shortLabel}</th>
                ))}
                <th className="py-1.5 pl-3 font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {days.map((d) => (
                <tr key={d.date}>
                  <td className="py-1.5 text-left whitespace-nowrap">{formatDisplayDate(d.date)}</td>
                  {SERIES.map((s) => (
                    <td key={s.id} className="py-1.5 pl-3">{d.counts[s.id]}</td>
                  ))}
                  <td className="py-1.5 pl-3 font-bold text-slate-900">{d.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-2 mt-4">
          <div className="h-48 flex flex-col justify-between text-[11px] leading-4 text-slate-500 tabular-nums text-right -my-2">
            <span>{max}</span>
            <span>{max / 2}</span>
            <span>0</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="relative h-44" onMouseLeave={() => setActive(null)}>
              {[0, 50, 100].map((top) => (
                <div key={top} className="absolute inset-x-0 border-t border-slate-200/80" style={{ top: `${top}%` }} />
              ))}
              <div className="absolute inset-0 flex">
                {days.map((d, i) => (
                  <button
                    key={d.date}
                    type="button"
                    aria-label={`${formatDisplayDate(d.date)}: ${d.total} units`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    onClick={() => setActive(i)}
                    className={`flex-1 h-full flex flex-col-reverse items-center gap-[2px] rounded-t outline-none ${active === i ? 'bg-slate-500/10' : ''}`}
                  >
                    {SERIES.filter((s) => d.counts[s.id] > 0).map((s, idx, visible) => (
                      <span
                        key={s.id}
                        className={`block w-3/5 max-w-6 min-h-[2px] ${idx === visible.length - 1 ? 'rounded-t' : ''}`}
                        style={{ height: `${(100 * d.counts[s.id]) / max}%`, backgroundColor: s.color }}
                      />
                    ))}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex mt-1.5 text-[11px] text-slate-500 tabular-nums">
              {days.map((d, i) => (
                <span key={d.date} className="flex-1 text-center">
                  {(days.length - 1 - i) % 2 === 0 ? d.date.slice(8) : ''}
                </span>
              ))}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-slate-600">
              {SERIES.map((s) => (
                <li key={s.id} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                  {CATEGORY_META[s.id].shortLabel}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
