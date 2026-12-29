import { describe, expect, it } from 'vitest';
import { findRemovedCases } from './removals.mjs';

const watchRoot = 'G:\\Work (May 2026)';
const seetha = `${watchRoot}\\Dental\\Nikhil\\29-12-2026\\Seetha`;
const ring = `${watchRoot}\\2) SLA\\Design Orbit\\01-12-2026`;
const scan = { watchRoot, scannedTops: ['Dental', '2) SLA'], complete: true };

describe('findRemovedCases', () => {
  it('reports a synced case whose folder is gone', () => {
    expect(findRemovedCases([seetha, ring], [{ folder_path: seetha }], scan)).toEqual([ring]);
  });

  it('reports nothing when part of the drive could not be read', () => {
    expect(findRemovedCases([seetha, ring], [{ folder_path: seetha }], { ...scan, complete: false })).toEqual([]);
    expect(findRemovedCases([seetha, ring], [], scan)).toEqual([]);
  });

  it('keeps cases of a department folder that is missing altogether', () => {
    expect(findRemovedCases([seetha, ring], [{ folder_path: seetha }], { ...scan, scannedTops: ['Dental'] })).toEqual([]);
  });
});
