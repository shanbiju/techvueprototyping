import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { protoService } from '@/services/protoService';
import type { ProtoSyncDevice } from '@/types/domain';

// The agent checks in every 45 s; three missed check-ins means it is really down
export const AGENT_STALE_MS = 3 * 60_000;

export type ConnectionState = 'offline' | 'checking' | 'server-error' | 'agent-down' | 'agent-error' | 'live';

export function isAgentAlive(device: ProtoSyncDevice, now = Date.now()): boolean {
  return Boolean(device.last_heartbeat_at) && now - Date.parse(device.last_heartbeat_at!) < AGENT_STALE_MS;
}

function subscribeOnline(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine);
}

export const CONNECTION_META: Record<ConnectionState, { label: string; dot: string; detail: string }> = {
  live: { label: 'Sync live', dot: 'bg-emerald-500', detail: 'The production PC is syncing folders and printers.' },
  checking: { label: 'Checking…', dot: 'bg-slate-400', detail: 'Checking the connection.' },
  offline: { label: 'Offline', dot: 'bg-rose-500', detail: 'This device has no internet. Data shown may be out of date.' },
  'server-error': { label: 'Server unreachable', dot: 'bg-rose-500', detail: 'The database is not responding. Retrying automatically.' },
  'agent-down': { label: 'Sync PC offline', dot: 'bg-amber-500', detail: 'The production PC has stopped checking in, so new folders and printer status are not updating.' },
  'agent-error': { label: 'Sync problem', dot: 'bg-amber-500', detail: 'The production PC is online but its last sync failed.' },
};

export function useConnection() {
  const online = useOnline();
  const { data: devices = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['syncDevices'],
    queryFn: () => protoService.listSyncDevices(),
    refetchInterval: 30_000,
  });

  const active = devices.filter((d) => d.is_active);
  const alive = active.filter((d) => isAgentAlive(d));

  let state: ConnectionState;
  if (!online) state = 'offline';
  else if (isLoading) state = 'checking';
  else if (isError) state = 'server-error';
  else if (alive.length === 0) state = 'agent-down';
  else if (alive.some((d) => d.last_error)) state = 'agent-error';
  else state = 'live';

  return { state, devices, refetch };
}
