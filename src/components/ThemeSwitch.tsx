import { Monitor, Moon, Sun } from 'lucide-react';
import { setTheme, useTheme, type ThemeChoice } from '@/lib/theme';

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Auto', icon: Monitor },
];

/** One-tap light/dark button for the header. */
export function ThemeButton() {
  const { dark } = useTheme();
  const Icon = dark ? Sun : Moon;
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={label}
      title={label}
      className="w-10 h-10 shrink-0 rounded-2xl bg-surface text-slate-700 border border-slate-200/80 shadow-sm hover:bg-slate-50 flex items-center justify-center"
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}

/** Light / Dark / Auto choice. Auto follows the device. */
export function ThemePicker() {
  const { choice } = useTheme();
  return (
    <div role="group" aria-label="Appearance" className="flex gap-1 p-1 rounded-xl bg-slate-100">
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={choice === value}
          onClick={() => setTheme(value)}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
            choice === value ? 'bg-surface text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Icon className="w-3.5 h-3.5" /> {label}
        </button>
      ))}
    </div>
  );
}
