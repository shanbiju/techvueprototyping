import { CATEGORY_META, type ProtoCase } from '@/types/domain';
import { formatDisplayDate } from './dates';

export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function formatDentalBreakdown(c: ProtoCase): string {
  if (c.tray_summary) return c.tray_summary;
  if (c.category === 'SLA_DENTAL') {
    const bits: string[] = [];
    if (c.lower_trays > 0) bits.push(`L: ${c.lower_range ?? c.lower_trays} (${c.lower_trays})`);
    if (c.upper_trays > 0) bits.push(`U: ${c.upper_range ?? c.upper_trays} (${c.upper_trays})`);
    if (c.template_count > 0) bits.push(`${c.template_count}T`);
    return bits.join(' | ') || `${c.total_units}`;
  }
  return `${c.total_units} ${CATEGORY_META[c.category].unitLabel.toLowerCase()}`;
}

export function buildWhatsAppSummary(dateLabel: string, cases: ProtoCase[]): string {
  const dental = cases.filter((c) => c.category === 'SLA_DENTAL');
  const jewellery = cases.filter((c) => c.category === 'SLA_JEWELLERY');
  const fdm = cases.filter((c) => c.category === 'FDM');
  const slaNormal = cases.filter((c) => c.category === 'SLA_NORMAL');

  const dentalTrays = dental.reduce((sum, c) => sum + c.lower_trays + c.upper_trays, 0);
  const dentalT = dental.reduce((sum, c) => sum + c.template_count, 0);
  const jewelleryUnits = jewellery.reduce((sum, c) => sum + c.total_units, 0);
  const fdmUnits = fdm.reduce((sum, c) => sum + c.total_units, 0);
  const slaUnits = slaNormal.reduce((sum, c) => sum + c.total_units, 0);

  const lines: string[] = [
    `*TechVue Prototyping — Daily Work Log (${dateLabel})*`,
    `Total Cases: ${cases.length}`,
  ];

  if (dental.length > 0) {
    lines.push(
      '',
      `*Dental (${dental.length} cases | ${dentalTrays} Trays${dentalT > 0 ? ` + ${dentalT}T` : ''}):*`,
    );
    for (const c of dental) {
      lines.push(`• ${c.client_name} — ${c.case_name}: ${formatDentalBreakdown(c)}`);
    }
  }

  if (jewellery.length > 0) {
    lines.push('', `*Jewellery (${jewellery.length} cases | ${jewelleryUnits} designs):*`);
    for (const c of jewellery) {
      lines.push(`• ${c.client_name} — ${c.case_name}: ${c.total_units} design(s)`);
    }
  }

  if (fdm.length > 0) {
    lines.push('', `*FDM (${fdm.length} cases | ${fdmUnits} parts):*`);
    for (const c of fdm) {
      lines.push(`• ${c.client_name} — ${c.case_name}: ${c.total_units} part(s) (${c.primary_format ?? 'STL'})`);
    }
  }

  if (slaNormal.length > 0) {
    lines.push('', `*Normal SLA (${slaNormal.length} cases | ${slaUnits} parts):*`);
    for (const c of slaNormal) {
      lines.push(`• ${c.client_name} — ${c.case_name}: ${c.total_units} part(s) (${c.primary_format ?? 'STL'})`);
    }
  }

  return lines.join('\n');
}

export async function exportWorkLogXlsx(
  filename: string,
  title: string,
  cases: ProtoCase[],
): Promise<void> {
  // Loaded on demand: it is by far the largest dependency and only exports need it
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'TechVue Prototyping';
  wb.created = new Date();

  const addSheet = (name: string, rows: ProtoCase[]) => {
    const ws = wb.addWorksheet(name);
    ws.addRow([sanitizeSpreadsheetCell(title)]).font = {
      bold: true,
      size: 13,
      color: { argb: 'FF040A2B' },
    };
    ws.addRow([`Generated (IST): ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`]);
    ws.addRow([]);

    const headers = [
      'Date',
      'Case ID',
      'Department',
      'Doctor / Client',
      'Patient / Case Name',
      'Lower Trays',
      'Upper Trays',
      'Templates (T)',
      'Total Units',
      'Breakdown',
      'Files',
      'Format',
      'Printer',
      'Material',
      'Status',
      'Reprints',
      'Notes',
    ];

    const headerRow = ws.addRow(headers);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF040A2B' } };
    });

    for (const c of rows) {
      ws.addRow([
        formatDisplayDate(c.case_date),
        sanitizeSpreadsheetCell(c.case_code),
        CATEGORY_META[c.category].shortLabel,
        sanitizeSpreadsheetCell(c.client_name),
        sanitizeSpreadsheetCell(c.case_name),
        c.lower_trays,
        c.upper_trays,
        c.template_count > 0 ? `${c.template_count}T` : '0',
        c.total_units,
        sanitizeSpreadsheetCell(formatDentalBreakdown(c)),
        c.file_count,
        sanitizeSpreadsheetCell(c.primary_format ?? ''),
        sanitizeSpreadsheetCell(c.printer_name ?? ''),
        sanitizeSpreadsheetCell(c.material_name ?? ''),
        c.status.toUpperCase(),
        c.reprint_count,
        sanitizeSpreadsheetCell(c.notes ?? ''),
      ]);
    }

    ws.columns.forEach((col, idx) => {
      col.width = idx === 9 ? 32 : idx === 4 || idx === 3 ? 22 : 14;
    });
  };

  addSheet('All Cases', cases);
  const dental = cases.filter((c) => c.category === 'SLA_DENTAL');
  if (dental.length) addSheet('Dental', dental);
  const jewellery = cases.filter((c) => c.category === 'SLA_JEWELLERY');
  if (jewellery.length) addSheet('Jewellery', jewellery);
  const fdm = cases.filter((c) => c.category === 'FDM');
  if (fdm.length) addSheet('FDM', fdm);
  const sla = cases.filter((c) => c.category === 'SLA_NORMAL');
  if (sla.length) addSheet('Normal SLA', sla);

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Android's WebView reads the blob after the click handler returns
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
