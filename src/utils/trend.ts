import type { ProtoCase, ProtoCategory } from '@/types/domain';

export interface TrendDay {
  date: string;
  counts: Record<ProtoCategory, number>;
  total: number;
}

export function shiftDateKey(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Units per department for each of the last `days` days, including days with no work. */
export function buildTrend(cases: ProtoCase[], today: string, days = 14): TrendDay[] {
  const result: TrendDay[] = Array.from({ length: days }, (_, i) => ({
    date: shiftDateKey(today, i - days + 1),
    counts: { SLA_DENTAL: 0, SLA_JEWELLERY: 0, SLA_NORMAL: 0, FDM: 0 },
    total: 0,
  }));
  const byDate = new Map(result.map((d) => [d.date, d]));
  for (const c of cases) {
    const day = byDate.get(c.case_date);
    if (!day) continue;
    day.counts[c.category] += c.total_units;
    day.total += c.total_units;
  }
  return result;
}
