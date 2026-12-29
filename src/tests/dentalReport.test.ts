import { describe, expect, it } from 'vitest';
import { formatClinicWeeklyReportText, getWeekRange } from '@/pages/DentalPage';
import type { ProtoCase } from '@/types/domain';

describe('DentalPage SLA Dental Arch helpers', () => {
  it('computes Monday-to-Saturday week range correctly', () => {
    const range = getWeekRange('2026-W53');
    expect(range.start).toBe('2026-12-28');
    expect(range.end).toBe('2027-01-02');
    expect(range.startFormatted).toBe('28/12/2026');
    expect(range.endFormatted).toBe('02/01/2027');
  });

  it('formats per-clinic weekly report showing each individual case and T templates', () => {
    const sampleCases: ProtoCase[] = [
      {
        id: '1',
        case_code: 'PRT-2026-0001',
        category: 'SLA_DENTAL',
        client_name: 'Nikhil',
        case_name: 'Aagni',
        case_date: '2026-12-28',
        folder_path: 'G:\\Dental\\Nikhil\\28-12-2026\\Aagni',
        lower_trays: 14,
        lower_range: '1-14',
        upper_trays: 14,
        upper_range: '1-14',
        template_count: 0,
        total_units: 28,
        tray_summary: 'L: 1-14 (14) | U: 1-14 (14) = 28',
        file_count: 28,
        primary_format: 'STL',
        printer_name: null,
        material_name: null,
        reprint_count: 0,
        status: 'logged',
        source: 'folder_sync',
        logged_by: null,
        notes: null,
        folder_modified_at: null,
        synced_at: '2026-12-28T10:00:00Z',
        created_at: '2026-12-28T10:00:00Z',
        updated_at: '2026-12-28T10:00:00Z',
      },
      {
        id: '2',
        case_code: 'PRT-2026-0002',
        category: 'SLA_DENTAL',
        client_name: 'Nikhil',
        case_name: 'Angelena',
        case_date: '2026-12-28',
        folder_path: 'G:\\Dental\\Nikhil\\28-12-2026\\Angelena',
        lower_trays: 3,
        lower_range: '1-3',
        upper_trays: 35,
        upper_range: '1-35',
        template_count: 2,
        total_units: 40,
        tray_summary: 'L: 1-3 (3) + 1T | U: 1-35 (35) + 1T · Total 38 + 2T',
        file_count: 40,
        primary_format: 'STL',
        printer_name: null,
        material_name: null,
        reprint_count: 0,
        status: 'logged',
        source: 'folder_sync',
        logged_by: null,
        notes: null,
        folder_modified_at: null,
        synced_at: '2026-12-28T10:00:00Z',
        created_at: '2026-12-28T10:00:00Z',
        updated_at: '2026-12-28T10:00:00Z',
      },
    ];

    const report = formatClinicWeeklyReportText(
      'Nikhil',
      sampleCases,
      { startFormatted: '28/12/2026', endFormatted: '02/01/2027' },
      true,
    );

    expect(report).toContain('*NIKHIL* (28/12/2026 - 02/01/2027)');
    expect(report).toContain('*Date: 28/12/2026 (Monday)*');
    expect(report).toContain('Aagni');
    expect(report).toContain('28 Qty');
    expect(report).toContain('Angelena');
    expect(report).toContain('2T');
    expect(report).toContain('*Total Quantity: 68 (incl. 2T)*');
  });
});
