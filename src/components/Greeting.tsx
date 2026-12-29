import { useEffect, useState } from 'react';
import { Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { getDayPart, type DayPart } from '@/utils/greeting';

const LOOK: Record<DayPart, { text: string; icon: typeof Sun; tile: string; tint: string }> = {
  morning: { text: 'Good morning', icon: Sunrise, tile: 'from-amber-400 to-orange-500', tint: 'text-orange-500' },
  afternoon: { text: 'Good afternoon', icon: Sun, tile: 'from-sky-400 to-blue-600', tint: 'text-amber-500' },
  evening: { text: 'Good evening', icon: Sunset, tile: 'from-orange-500 to-pink-600', tint: 'text-pink-500' },
  night: { text: 'Good night', icon: Moon, tile: 'from-indigo-500 to-violet-800', tint: 'text-indigo-400' },
};

/** Time-of-day greeting with the signed-in person's name. Changes by itself as the day goes on. */
export function Greeting({ name }: { name: string }) {
  const [part, setPart] = useState(() => getDayPart());

  useEffect(() => {
    const update = () => setPart(getDayPart());
    const timer = setInterval(update, 30_000);
    // Phones pause timers in the background, so check again on return
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  const { text, icon: Icon, tile, tint } = LOOK[part];
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span
        key={part}
        aria-hidden="true"
        className={`tv-greeting-icon hidden sm:flex w-10 h-10 shrink-0 rounded-2xl bg-gradient-to-br ${tile} text-white items-center justify-center shadow-sm`}
      >
        <Icon className="w-5 h-5" />
      </span>
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-500 leading-tight whitespace-nowrap flex items-center gap-1">
          <Icon aria-hidden="true" className={`w-3.5 h-3.5 sm:hidden ${tint}`} />
          {text}
        </div>
        <div className="text-base font-extrabold text-slate-900 leading-tight truncate">{name}</div>
      </div>
    </div>
  );
}
