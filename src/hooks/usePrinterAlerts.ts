import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { showToast } from '@/lib/toast';
import { protoService } from '@/services/protoService';
import { describeTransition, getLiveStatus } from '@/utils/printers';

const PREF_KEY = 'techvue-printer-alerts';

// Android's WebView has no Notification API; the in-app message still appears there
export const canNotify = () => 'Notification' in window;

export function desktopAlertsEnabled(): boolean {
  return canNotify() && Notification.permission === 'granted' && localStorage.getItem(PREF_KEY) === 'on';
}

export async function setDesktopAlerts(enabled: boolean): Promise<boolean> {
  if (!enabled || !canNotify()) {
    localStorage.setItem(PREF_KEY, 'off');
    return false;
  }
  const granted = (await Notification.requestPermission()) === 'granted';
  localStorage.setItem(PREF_KEY, granted ? 'on' : 'off');
  return granted;
}

/** Announces when a print finishes, fails, or its printer drops off mid-job. */
export function usePrinterAlerts() {
  const previous = useRef(new Map<string, string>());
  const { data: printers } = useQuery({
    queryKey: ['printers'],
    queryFn: () => protoService.listPrinters(),
    refetchInterval: 10_000,
  });

  useEffect(() => {
    for (const p of printers ?? []) {
      const status = getLiveStatus(p);
      const before = previous.current.get(p.id);
      previous.current.set(p.id, status);
      if (before === undefined || p.working_mode === 'disabled') continue;
      const alert = describeTransition(p.name, p.current_job, before, status);
      if (!alert) continue;
      showToast(alert.tone, alert.message);
      if (desktopAlertsEnabled()) {
        try {
          new Notification('TechVue Prototyping', { body: alert.message, icon: '/icons/icon-512.png', tag: p.id });
        } catch {
          // Chrome on Android only allows notifications from a service worker
        }
      }
    }
  }, [printers]);
}
