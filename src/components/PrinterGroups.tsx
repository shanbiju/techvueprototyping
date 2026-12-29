import { Box, Layers } from 'lucide-react';
import type { ProtoPrinter } from '@/types/domain';
import { getLiveStatus, groupPrinters, isPrintingStatus, type PrinterGroup } from '@/utils/printers';

export function PrinterGroupHeader({ group }: { group: PrinterGroup }) {
  const sla = group.technology === 'SLA';
  const Icon = sla ? Layers : Box;
  const printing = group.printers.filter((p) => isPrintingStatus(getLiveStatus(p))).length;
  return (
    <div className="flex items-center gap-2.5">
      <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${sla ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}`}>
        <Icon className="w-4 h-4" />
      </span>
      <div>
        <h3 className="text-sm font-bold text-slate-900">{group.title}</h3>
        <p className="text-xs text-slate-500">{printing} of {group.printers.length} printing</p>
      </div>
    </div>
  );
}

/** Printer choices for a <select>, split into SLA and FDM. */
export function PrinterOptions({ printers, valueKey }: { printers: ProtoPrinter[]; valueKey: 'id' | 'name' }) {
  return groupPrinters(printers).map((group) => (
    <optgroup key={group.technology} label={group.title} className="text-slate-900">
      {group.printers.map((p) => (
        <option key={p.id} value={p[valueKey]}>{p.name}</option>
      ))}
    </optgroup>
  ));
}
