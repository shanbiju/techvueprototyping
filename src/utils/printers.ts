import type { ProtoPrinter } from '@/types/domain';

// The sync agent refreshes every printer at least every 45 s. Older data means the
// agent or its network is down, so the stored status can no longer be trusted.
export const TELEMETRY_STALE_MS = 3 * 60_000;

const PRINTING = new Set(['PRINTING', 'RUNNING', 'PREPARE', 'BUSY']);
const FINISHED = new Set(['FINISH', 'FINISHED', 'COMPLETED']);
const PROBLEM = new Set(['FAILED', 'ERROR', 'PAUSE', 'PAUSED']);

export function getLiveStatus(printer: ProtoPrinter, now = Date.now()): string {
  const status = (printer.live_status || 'OFFLINE').toUpperCase();
  if (printer.last_telemetry_at && now - Date.parse(printer.last_telemetry_at) > TELEMETRY_STALE_MS) {
    return 'OFFLINE';
  }
  return status;
}

export const isPrintingStatus = (status: string) => PRINTING.has(status);
export const isFinishedStatus = (status: string) => FINISHED.has(status);
export const isProblemStatus = (status: string) => PROBLEM.has(status);

export function formatRemaining(minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

export interface PrinterAlert {
  tone: 'success' | 'error';
  message: string;
}

/** Decides whether a status change is worth interrupting someone for. */
export function describeTransition(name: string, job: string | null | undefined, from: string, to: string): PrinterAlert | null {
  if (from === to) return null;
  const label = job ? `${name}: ${job}` : name;
  if (isFinishedStatus(to) && isPrintingStatus(from)) return { tone: 'success', message: `${label} finished printing` };
  if (isProblemStatus(to)) return { tone: 'error', message: `${label} needs attention (${to.toLowerCase()})` };
  if (to === 'OFFLINE' && isPrintingStatus(from)) return { tone: 'error', message: `${label} went offline while printing` };
  return null;
}

export interface PrinterGroup {
  technology: ProtoPrinter['technology'];
  title: string;
  printers: ProtoPrinter[];
}

/** SLA and FDM printers apart, in a fixed order, without empty groups. */
export function groupPrinters(printers: ProtoPrinter[]): PrinterGroup[] {
  const groups: PrinterGroup[] = [
    { technology: 'SLA', title: 'SLA printers', printers: [] },
    { technology: 'FDM', title: 'FDM printers', printers: [] },
  ];
  for (const p of printers) groups.find((g) => g.technology === p.technology)?.printers.push(p);
  return groups.filter((g) => g.printers.length > 0);
}
