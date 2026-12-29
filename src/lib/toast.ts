export type ToastTone = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit(next: Toast[]) {
  toasts = next;
  listeners.forEach((l) => l());
}

export function dismissToast(id: number) {
  emit(toasts.filter((t) => t.id !== id));
}

export function showToast(tone: ToastTone, message: string) {
  // Polling queries can fail repeatedly for one reason; show it once
  if (toasts.some((t) => t.message === message)) return;
  const id = nextId++;
  emit([...toasts.slice(-3), { id, tone, message }]);
  setTimeout(() => dismissToast(id), tone === 'error' ? 9000 : 5000);
}

export const toastStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => toasts,
};
