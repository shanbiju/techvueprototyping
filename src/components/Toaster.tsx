import { useEffect, useSyncExternalStore } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { dismissToast, showToast, toastStore } from '@/lib/toast';

const TONES = {
  success: { icon: CheckCircle2, cls: 'text-emerald-600' },
  error: { icon: AlertTriangle, cls: 'text-rose-600' },
  info: { icon: Info, cls: 'text-blue-600' },
};

export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot);

  // Safety net: a save that fails without its own error display must never fail silently
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      const message = e.reason instanceof Error ? e.reason.message : 'Something went wrong';
      showToast('error', /failed to fetch/i.test(message) ? 'No connection. Your change was not saved.' : message);
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => window.removeEventListener('unhandledrejection', onRejection);
  }, []);

  return (
    <div
      aria-live="polite"
      className="fixed z-[60] inset-x-4 bottom-20 lg:bottom-6 lg:left-auto lg:right-6 lg:w-96 space-y-2 pointer-events-none"
    >
      {toasts.map((t) => {
        const { icon: Icon, cls } = TONES[t.tone];
        return (
          <div key={t.id} className="tv-card p-3.5 flex items-start gap-3 pointer-events-auto shadow-lg">
            <Icon className={`w-5 h-5 shrink-0 ${cls}`} />
            <p className="flex-1 min-w-0 text-sm text-slate-800 break-words">{t.message}</p>
            <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
