import { describe, expect, it } from 'vitest';
import type { ProtoPrinter } from '@/types/domain';
import { detectPlatform } from '@/utils/platform';
import { groupPrinters } from '@/utils/printers';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';

describe('detectPlatform', () => {
  it('offers the APK only where it can be used', () => {
    expect(detectPlatform(ANDROID, false)).toBe('android-web');
    expect(detectPlatform(ANDROID, true)).toBe('android-app');
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', false)).toBe('ios');
    expect(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false)).toBe('desktop');
  });
});

describe('groupPrinters', () => {
  const p = (name: string, technology: 'SLA' | 'FDM') => ({ name, technology }) as ProtoPrinter;

  it('separates SLA from FDM and leaves out empty groups', () => {
    const groups = groupPrinters([p('F4', 'SLA'), p('H2D', 'FDM'), p('P1', 'SLA')]);
    expect(groups.map((g) => [g.technology, g.printers.map((x) => x.name)])).toEqual([
      ['SLA', ['F4', 'P1']],
      ['FDM', ['H2D']],
    ]);
    expect(groupPrinters([p('H2D', 'FDM')]).map((g) => g.technology)).toEqual(['FDM']);
  });
});
