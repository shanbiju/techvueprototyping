export interface RawFileEntry {
  relativePath: string;
  sizeBytes: number;
  modifiedAt: string | number | Date;
  addedAt?: string | null;
}

export interface ParsedCaseFile {
  file_name: string;
  relative_path: string;
  file_ext: string;
  file_size_bytes: number;
  arch: 'lower' | 'upper' | 'none';
  tray_number: number | null;
  part_kind: 'model' | 'template' | 'part' | 'archive';
  file_modified_at: string | null;
  file_added_at?: string | null;
}

export interface ParsedCasePayload {
  category: 'FDM' | 'SLA_NORMAL' | 'SLA_DENTAL' | 'SLA_JEWELLERY';
  client_name: string;
  case_name: string;
  case_date: string;
  folder_path: string;
  lower_trays: number;
  lower_range: string | null;
  upper_trays: number;
  upper_range: string | null;
  template_count: number;
  total_units: number;
  tray_summary: string | null;
  file_count: number;
  primary_format: string | null;
  folder_modified_at: string | null;
  last_file_added_at?: string | null;
  files: ParsedCaseFile[];
}

export const PRINTABLE_EXTENSIONS: Set<string>;
export const ARCHIVE_EXTENSIONS: Set<string>;
export function parseFolderDate(segment: string): string | null;
export function formatIstDate(input: string | number | Date): string;
export function formatNumberRanges(numbers: number[]): string;
export function parseDentalFileName(fileName: string): {
  arch: 'lower' | 'upper' | 'none';
  trayNumber: number | null;
  partKind: 'model' | 'template' | 'part' | 'archive';
  patientHint: string | null;
};
export function summarizeDentalFiles(parsedFiles: ParsedCaseFile[]): {
  lower_trays: number;
  lower_range: string | null;
  upper_trays: number;
  upper_range: string | null;
  template_count: number;
  total_units: number;
  tray_summary: string;
};
export function buildCasesFromFileList(watchRootLabel: string, entries: RawFileEntry[]): ParsedCasePayload[];
