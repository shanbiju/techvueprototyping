import { env } from '@/lib/env';

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

/** Morning 5:00-11:59, afternoon 12:00-16:59, evening 17:00-20:59, night 21:00-4:59, in company time. */
export function getDayPart(now = new Date(), timeZone = env.companyTimezone): DayPart {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now));
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}
