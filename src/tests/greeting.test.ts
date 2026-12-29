import { describe, expect, it } from 'vitest';
import { getDayPart } from '@/utils/greeting';

describe('getDayPart', () => {
  it.each([
    ['04:59', 'night'], ['05:00', 'morning'], ['11:59', 'morning'], ['12:00', 'afternoon'], ['16:59', 'afternoon'],
    ['17:00', 'evening'], ['20:59', 'evening'], ['21:00', 'night'], ['00:00', 'night'],
  ])('%s India time is %s', (time, part) => {
    expect(getDayPart(new Date(`2026-12-29T${time}:00+05:30`), 'Asia/Kolkata')).toBe(part);
  });
});
