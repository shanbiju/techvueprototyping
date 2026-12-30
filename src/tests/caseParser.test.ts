import { describe, expect, it } from 'vitest';
import {
  buildCasesFromFileList,
  formatNumberRanges,
  parseDentalFileName,
  parseFolderDate,
} from '@/utils/caseParser';
import { formatAddedTime } from '@/utils/dates';
import { sumTrays } from '@/utils/export';
import type { ProtoCase } from '@/types/domain';

describe('caseParser', () => {
  it('parses folder dates cleanly including double-hyphens and 2-digit years', () => {
    expect(parseFolderDate('28-12-2026')).toBe('2026-12-28');
    expect(parseFolderDate('05-10-26')).toBe('2026-10-05');
    expect(parseFolderDate('06--09--2026')).toBe('2026-09-06');
    expect(parseFolderDate('Random')).toBeNull();
  });

  it('compresses tray numbers into compact ranges', () => {
    expect(formatNumberRanges([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 21])).toBe('1-11, 18-21');
    expect(formatNumberRanges([0, 1])).toBe('0-1');
    expect(formatNumberRanges([3])).toBe('3');
  });

  it('parses Dental Upper/Lower models and Template files', () => {
    expect(parseDentalFileName('aagani pradeep co sreejith kk Lower 14.stl')).toMatchObject({
      arch: 'lower',
      trayNumber: 14,
      partKind: 'model',
    });
    expect(parseDentalFileName('Bobi Navin Upper jaw - 01 - Template.stl')).toMatchObject({
      arch: 'upper',
      trayNumber: 1,
      partKind: 'template',
      patientHint: 'Bobi Navin',
    });
    expect(parseDentalFileName('Upper AND Lower 1-14 STL for Print.zip')).toMatchObject({
      partKind: 'archive',
    });
  });

  it('counts an extra piece of a tray but not copies of it', () => {
    const files = (names: string[]) =>
      buildCasesFromFileList('G:\\Work', names.map((n) => ({
        relativePath: `Dental/Nikhil/29-12-2026/Seetha/${n}`, sizeBytes: 1, modifiedAt: '2026-12-29T10:00:00Z',
      })))[0];
    expect(files(['Upper 12.stl', 'Upper 13.stl', 'Upper 13 1.stl'])).toMatchObject({
      upper_trays: 3, upper_range: '12-13', total_units: 3, tray_summary: 'U: 12-13 (3) = 3',
    });
    // Same tray again in a subfolder, as a Windows copy, or as a processed export
    expect(files(['Upper 13.stl', 'print/Upper 13.stl', 'Upper 13 - Copy.stl', 'Upper 13.stl_A.stl']).total_units).toBe(1);
    // Deleting the extra piece brings the count back down
    expect(files(['Upper 12.stl', 'Upper 13.stl']).total_units).toBe(2);
  });

  it('shows lower + upper + template with the total at the end', () => {
    const [c] = buildCasesFromFileList('G:\\Work', ['Lower jaw - 01 - Model', 'Upper jaw - 01 - Model', 'Upper jaw - 02 - Model', 'Upper jaw - 01 - Template'].map((n) => ({
      relativePath: `Dental/N/29-12-2026/S/${n}.stl`, sizeBytes: 1, modifiedAt: '2026-12-29T10:00:00Z',
    })));
    expect(c).toMatchObject({
      lower_trays: 1, upper_trays: 2, template_count: 1, total_units: 4,
      tray_summary: 'L: 1 (1) + U: 1-2 (2) + Template: 1 = 4',
    });
    expect(sumTrays([c, c] as unknown as ProtoCase[])).toEqual({ parts: 'Lower 2 + Upper 4 + Template 2', total: 8 });
  });

  it('counts a template saved again in a subfolder only once', () => {
    const [c] = buildCasesFromFileList('G:\\Work', [
      'Upper jaw - 01 - Model.stl', 'Upper jaw - 01 - Template.stl', 'Lower jaw - 01 - Template.stl', 'Upper jaw - 02 - Template.stl',
      'STL/Upper jaw - 01 - Model.stl.stl', 'STL/Upper jaw - 01 - Template.stl.stl', 'New folder/New folder/Upper jaw - 01 - Template.stl_A.stl',
    ].map((n) => ({ relativePath: `Dental/N/29-12-2026/S/${n}`, sizeBytes: 1, modifiedAt: '2026-12-29T10:00:00Z' })));
    expect(c).toMatchObject({ upper_trays: 1, lower_trays: 0, template_count: 3, total_units: 4 });
  });

  it('keeps when each file was added, and the newest one for the case', () => {
    const [c] = buildCasesFromFileList('G:\\Work', [
      { relativePath: 'Dental/N/29-12-2026/S/Upper 1.stl', sizeBytes: 1, modifiedAt: '2026-12-28T20:43:51Z', addedAt: '2026-12-29T03:59:47Z' },
      { relativePath: 'Dental/N/29-12-2026/S/Upper 2.stl', sizeBytes: 1, modifiedAt: '2026-12-28T20:43:51Z', addedAt: '2026-12-29T10:24:59Z' },
      { relativePath: 'Dental/N/29-12-2026/S/Upper 3.stl', sizeBytes: 1, modifiedAt: '2026-12-28T20:43:51Z' },
    ]);
    expect(c.last_file_added_at).toBe('2026-12-29T10:24:59.000Z');
    expect(c.files.map((f: { file_added_at?: string | null }) => f.file_added_at)).toEqual(['2026-12-29T03:59:47.000Z', '2026-12-29T10:24:59.000Z', null]);
    expect(formatAddedTime(c.last_file_added_at!, c.case_date)).toMatch(/^3:54\spm$/i);
    expect(formatAddedTime(c.last_file_added_at!, '2026-12-28')).toMatch(/^29 Dec.*3:54\spm$/i);
  });

  it('parses all four real folder structures accurately and skips zip double counting', () => {
    const entries = [
      // Dental patient folder with Lower 1..3, Upper 1..2, plus zip bundle
      { relativePath: 'Dental/Nikhil/28-12-2026/Aagni/aagani Lower 1.stl', sizeBytes: 1000, modifiedAt: '2026-12-28T10:00:00Z' },
      { relativePath: 'Dental/Nikhil/28-12-2026/Aagni/aagani Lower 2.stl', sizeBytes: 1000, modifiedAt: '2026-12-28T10:00:00Z' },
      { relativePath: 'Dental/Nikhil/28-12-2026/Aagni/aagani Lower 3.stl', sizeBytes: 1000, modifiedAt: '2026-12-28T10:00:00Z' },
      { relativePath: 'Dental/Nikhil/28-12-2026/Aagni/aagani Upper 1.stl', sizeBytes: 1000, modifiedAt: '2026-12-28T10:00:00Z' },
      { relativePath: 'Dental/Nikhil/28-12-2026/Aagni/aagani Upper 2.stl', sizeBytes: 1000, modifiedAt: '2026-12-28T10:00:00Z' },
      { relativePath: 'Dental/Nikhil/28-12-2026/Aagni/Aagni Upper and Lower.zip', sizeBytes: 5000, modifiedAt: '2026-12-28T10:00:00Z' },
      // Dental direct files with Templates (T)
      { relativePath: 'Dental/Dr Juwin/08-12-2026/NAJIYA Lower jaw - 01 - Template.stl', sizeBytes: 900, modifiedAt: '2026-12-08T10:00:00Z' },
      { relativePath: 'Dental/Dr Juwin/08-12-2026/NAJIYA Upper jaw - 01 - Template.stl', sizeBytes: 900, modifiedAt: '2026-12-08T10:00:00Z' },
      // Jewellery
      { relativePath: 'Jewellery/Design Orbit/22-12-2026/318.stl', sizeBytes: 2000, modifiedAt: '2026-12-22T10:00:00Z' },
      // FDM
      { relativePath: '1) FDM/Abhilash Chandrashekaran/tray final 3M.3mf', sizeBytes: 3000, modifiedAt: '2026-07-31T05:30:00Z' },
      { relativePath: '1) FDM/Abhilash Chandrashekaran/TRAY.stl', sizeBytes: 1500, modifiedAt: '2026-07-31T05:30:00Z' },
      // Normal SLA
      { relativePath: '2) SLA/Abin Mathew/1.form', sizeBytes: 4000, modifiedAt: '2026-06-12T06:00:00Z' },
      { relativePath: '2) SLA/Abin Mathew/CORE INSERT.stl', sizeBytes: 1200, modifiedAt: '2026-06-12T06:00:00Z' },
    ];

    const cases = buildCasesFromFileList('G:\\Sreehari (May 2026)', entries);
    expect(cases).toHaveLength(5);

    const aagni = cases.find((c) => c.case_name === 'Aagni');
    expect(aagni).toMatchObject({
      category: 'SLA_DENTAL',
      client_name: 'Nikhil',
      case_date: '2026-12-28',
      lower_trays: 3,
      upper_trays: 2,
      template_count: 0,
      total_units: 5,
      tray_summary: 'L: 1-3 (3) + U: 1-2 (2) = 5',
    });

    const najiya = cases.find((c) => c.case_name === 'NAJIYA');
    expect(najiya).toMatchObject({
      category: 'SLA_DENTAL',
      template_count: 2,
      total_units: 2,
      tray_summary: 'Template: 2 = 2',
    });

    const jewel = cases.find((c) => c.category === 'SLA_JEWELLERY');
    expect(jewel).toMatchObject({
      client_name: 'Design Orbit',
      case_name: '318',
      case_date: '2026-12-22',
      total_units: 1,
    });

    const fdm = cases.find((c) => c.category === 'FDM');
    expect(fdm).toMatchObject({
      client_name: 'Abhilash Chandrashekaran',
      total_units: 2,
      primary_format: 'STL',
    });

    const sla = cases.find((c) => c.category === 'SLA_NORMAL');
    expect(sla).toMatchObject({
      client_name: 'Abin Mathew',
      total_units: 2,
      primary_format: 'STL',
    });
  });
});
