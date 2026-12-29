export type UserRole = 'ADMIN' | 'STAFF';

export type ProtoCategory = 'FDM' | 'SLA_NORMAL' | 'SLA_DENTAL' | 'SLA_JEWELLERY';

export type CaseStatus = 'logged' | 'printing' | 'failed' | 'reprint';

export type CasePriority = 'low' | 'normal' | 'high' | 'urgent';

export type CaseSource = 'folder_sync' | 'manual' | 'browser_import';

export type PrinterWorkingMode = 'auto' | 'active' | 'maintenance' | 'disabled';

export type ShopTaskCategory = 'print_prep' | 'post_process' | 'maintenance' | 'reprint' | 'delivery';

export type ShopTaskStatus = 'pending' | 'in_progress' | 'done';

export interface ProtoProfile {
  id: string;
  staff_code: string;
  full_name: string;
  email: string;
  phone: string | null;
  department: string;
  designation: string;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
}

export interface ProtoCase {
  id: string;
  case_code: string;
  category: ProtoCategory;
  client_name: string;
  case_name: string;
  case_date: string; // YYYY-MM-DD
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
  printer_name: string | null;
  material_name: string | null;
  material_used_amount?: number | null;
  assigned_to?: string | null;
  priority?: CasePriority;
  reprint_count: number;
  status: CaseStatus;
  source: CaseSource;
  logged_by: string | null;
  notes: string | null;
  folder_modified_at: string | null;
  last_file_added_at?: string | null;
  synced_at: string;
  created_at: string;
  updated_at: string;
}

export interface ProtoCaseFile {
  id: string;
  case_id: string;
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

export interface ProtoCaseNote {
  id: string;
  case_id: string;
  author_id: string | null;
  author_name: string | null;
  event_type: 'note' | 'reprint' | 'failure' | 'edit' | 'synced';
  reprint_units: number;
  message: string;
  created_at: string;
}

export interface ProtoPrinter {
  id: string;
  name: string;
  technology: 'FDM' | 'SLA';
  default_category: ProtoCategory | null;
  assigned_categories?: ProtoCategory[];
  working_mode?: PrinterWorkingMode;
  assigned_staff_id?: string | null;
  default_material?: string | null;
  notes?: string | null;
  model: string | null;
  ip_address?: string | null;
  serial_or_id?: string | null;
  live_status?: string | null;
  progress_pct?: number | null;
  remaining_minutes?: number | null;
  current_layer?: number | null;
  total_layers?: number | null;
  current_job?: string | null;
  nozzle_temp?: number | null;
  bed_temp?: number | null;
  resin_or_material?: string | null;
  last_telemetry_at?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ProtoTask {
  id: string;
  title: string;
  category: ShopTaskCategory;
  priority: CasePriority;
  status: ShopTaskStatus;
  printer_id: string | null;
  case_id: string | null;
  assigned_to: string | null;
  due_date: string | null;
  notes: string | null;
  created_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProtoSyncDevice {
  id: string;
  device_key: string;
  computer_name: string;
  watch_root: string;
  last_heartbeat_at: string | null;
  last_sync_at: string | null;
  last_cases_count: number;
  last_error: string | null;
  is_active: boolean;
  created_at: string;
}

export interface ProtoActivityLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export const CATEGORY_META: Record<
  ProtoCategory,
  { label: string; shortLabel: string; badgeClass: string; unitLabel: string }
> = {
  SLA_DENTAL: {
    label: 'Dental SLA',
    shortLabel: 'Dental',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    unitLabel: 'Trays',
  },
  SLA_JEWELLERY: {
    label: 'Jewellery SLA',
    shortLabel: 'Jewellery',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    unitLabel: 'Designs',
  },
  FDM: {
    label: 'FDM Printing',
    shortLabel: 'FDM',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    unitLabel: 'Parts',
  },
  SLA_NORMAL: {
    label: 'Normal SLA',
    shortLabel: 'Normal SLA',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    unitLabel: 'Parts',
  },
};
