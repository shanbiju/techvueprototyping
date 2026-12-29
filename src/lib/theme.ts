import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'system' | 'light' | 'dark';

// index.html reads the same key before first paint, so the page never flashes the wrong theme
const KEY = 'tv-theme';
const listeners = new Set<() => void>();
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

let choice = readChoice();

function isDark() {
  return choice === 'dark' || (choice === 'system' && systemDark.matches);
}

function apply() {
  document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
  listeners.forEach((notify) => notify());
}

systemDark.addEventListener('change', apply);
// Keeps other open tabs in step
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  choice = readChoice();
  apply();
});

export function setTheme(next: ThemeChoice) {
  choice = next;
  try {
    if (next === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    // Private browsing: applies until the page is closed
  }
  apply();
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useTheme() {
  return {
    choice: useSyncExternalStore(subscribe, () => choice),
    dark: useSyncExternalStore(subscribe, isDark),
  };
}
