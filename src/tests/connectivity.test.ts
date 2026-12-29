import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAgentAlive } from '@/hooks/useConnection';
import { fetchWithTimeout } from '@/lib/supabase';
import type { ProtoCase, ProtoPrinter, ProtoSyncDevice } from '@/types/domain';
import { describeTransition, getLiveStatus } from '@/utils/printers';
import { buildTrend } from '@/utils/trend';

const NOW = Date.parse('2026-12-29T10:00:00Z');
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();

describe('printer status', () => {
  const printer = (live_status: string, last_telemetry_at: string | null) =>
    ({ live_status, last_telemetry_at }) as ProtoPrinter;

  it('trusts fresh telemetry and treats stale telemetry as offline', () => {
    expect(getLiveStatus(printer('running', minutesAgo(1)), NOW)).toBe('RUNNING');
    expect(getLiveStatus(printer('running', minutesAgo(10)), NOW)).toBe('OFFLINE');
  });

  it('keeps the stored status for printers that never report telemetry', () => {
    expect(getLiveStatus(printer('FINISH', null), NOW)).toBe('FINISH');
  });

  it('alerts only on changes that matter', () => {
    expect(describeTransition('X1C', 'Tray', 'RUNNING', 'FINISH')?.tone).toBe('success');
    expect(describeTransition('X1C', 'Tray', 'RUNNING', 'FAILED')?.tone).toBe('error');
    expect(describeTransition('X1C', 'Tray', 'RUNNING', 'OFFLINE')?.tone).toBe('error');
    expect(describeTransition('X1C', 'Tray', 'IDLE', 'OFFLINE')).toBeNull();
    expect(describeTransition('X1C', 'Tray', 'RUNNING', 'RUNNING')).toBeNull();
  });
});

describe('sync agent heartbeat', () => {
  it('is alive only with a recent check-in', () => {
    expect(isAgentAlive({ last_heartbeat_at: minutesAgo(1) } as ProtoSyncDevice, NOW)).toBe(true);
    expect(isAgentAlive({ last_heartbeat_at: minutesAgo(5) } as ProtoSyncDevice, NOW)).toBe(false);
    expect(isAgentAlive({ last_heartbeat_at: null } as ProtoSyncDevice, NOW)).toBe(false);
  });
});

describe('buildTrend', () => {
  it('fills empty days, crosses month ends and ignores cases outside the window', () => {
    const c = (case_date: string, total_units: number) =>
      ({ case_date, total_units, category: 'FDM' }) as ProtoCase;
    const days = buildTrend([c('2026-12-01', 3), c('2026-12-01', 2), c('2026-11-28', 9)], '2026-12-01', 3);
    expect(days.map((d) => [d.date, d.total])).toEqual([
      ['2026-11-29', 0],
      ['2026-11-30', 0],
      ['2026-12-01', 5],
    ]);
  });
});

describe('fetchWithTimeout', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('gives up on a stalled request', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }));
    const result = expect(fetchWithTimeout('https://example.test/rest/v1/x')).rejects.toThrow('too long');
    await vi.advanceTimersByTimeAsync(20_000);
    await result;
  });
});
