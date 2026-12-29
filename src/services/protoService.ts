import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import type { ParsedCasePayload } from '@/utils/caseParser';
import { getIstTodayKey } from '@/utils/dates';
import type {
  CaseStatus,
  PrinterWorkingMode,
  ProtoActivityLog,
  ProtoCase,
  ProtoCaseFile,
  ProtoCaseNote,
  ProtoCategory,
  ProtoPrinter,
  ProtoProfile,
  ProtoSyncDevice,
  ProtoTask,
  ShopTaskCategory,
} from '@/types/domain';

const LOCAL_DB_KEY = 'techvue-prototyping-local-db-v1';

interface LocalDbState {
  profiles: ProtoProfile[];
  passwords: Record<string, string>;
  cases: ProtoCase[];
  files: ProtoCaseFile[];
  notes: ProtoCaseNote[];
  printers: ProtoPrinter[];
  tasks?: ProtoTask[];
  devices: ProtoSyncDevice[];
  activityLogs: ProtoActivityLog[];
}

function createInitialLocalDb(): LocalDbState {
  const today = getIstTodayKey();
  const nowIso = new Date().toISOString();
  const adminId = '10000000-0000-0000-0000-000000000001';
  const opId = '10000000-0000-0000-0000-000000000002';

  const profiles: ProtoProfile[] = [
    {
      id: adminId,
      staff_code: 'PR001',
      full_name: 'Sreehari Nair',
      email: 'protoadmin@techvue.local',
      phone: '+91 98765 11111',
      department: 'Prototyping',
      designation: 'Prototyping Lead',
      role: 'ADMIN',
      is_active: true,
      must_change_password: false,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: nowIso,
    },
    {
      id: opId,
      staff_code: 'PR002',
      full_name: 'Sreejith K',
      email: 'operator@techvue.local',
      phone: '+91 98765 22222',
      department: 'Dental & SLA',
      designation: '3D Printing Operator',
      role: 'STAFF',
      is_active: true,
      must_change_password: false,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: nowIso,
    },
  ];

  const cases: ProtoCase[] = [
    {
      id: 'case-1',
      case_code: 'PRT-2026-0001',
      category: 'SLA_DENTAL',
      client_name: 'Nikhil',
      case_name: 'Aagni',
      case_date: today,
      folder_path: 'G:\\Sreehari (May 2026)\\Dental\\Nikhil\\28-12-2026\\Aagni',
      lower_trays: 14,
      lower_range: '1-14',
      upper_trays: 14,
      upper_range: '1-14',
      template_count: 0,
      total_units: 28,
      tray_summary: 'L: 1-14 (14) | U: 1-14 (14) = 28',
      file_count: 28,
      primary_format: 'STL',
      printer_name: 'Phrozen Sonic Mighty / Mega',
      material_name: 'Dental Model Resin',
      reprint_count: 0,
      status: 'logged',
      source: 'folder_sync',
      logged_by: opId,
      notes: null,
      folder_modified_at: nowIso,
      synced_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'case-2',
      case_code: 'PRT-2026-0002',
      category: 'SLA_DENTAL',
      client_name: 'Arjun Thankaraj',
      case_name: 'Bobi Navin',
      case_date: today,
      folder_path: 'G:\\Sreehari (May 2026)\\Dental\\Arjun Thankaraj\\23-12-2026::Bobi Navin',
      lower_trays: 0,
      lower_range: null,
      upper_trays: 15,
      upper_range: '1-11, 18-21',
      template_count: 1,
      total_units: 16,
      tray_summary: 'U: 1-11, 18-21 (15) + 1T · Total 15 + 1T',
      file_count: 16,
      primary_format: 'STL',
      printer_name: 'Phrozen Sonic Mighty / Mega',
      material_name: 'Dental Model Resin',
      reprint_count: 0,
      status: 'logged',
      source: 'folder_sync',
      logged_by: opId,
      notes: null,
      folder_modified_at: nowIso,
      synced_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'case-3',
      case_code: 'PRT-2026-0003',
      category: 'SLA_DENTAL',
      client_name: 'Dr Juwin',
      case_name: 'NAJIYA',
      case_date: today,
      folder_path: 'G:\\Sreehari (May 2026)\\Dental\\Dr Juwin\\08-12-2026::NAJIYA',
      lower_trays: 0,
      lower_range: null,
      upper_trays: 0,
      upper_range: null,
      template_count: 2,
      total_units: 2,
      tray_summary: 'L: 1T | U: 1T (2T)',
      file_count: 2,
      primary_format: 'STL',
      printer_name: 'Phrozen Sonic Mighty / Mega',
      material_name: 'Dental Model Resin',
      reprint_count: 0,
      status: 'logged',
      source: 'folder_sync',
      logged_by: opId,
      notes: null,
      folder_modified_at: nowIso,
      synced_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'case-4',
      case_code: 'PRT-2026-0004',
      category: 'SLA_JEWELLERY',
      client_name: 'Design Orbit',
      case_name: '318',
      case_date: today,
      folder_path: 'G:\\Sreehari (May 2026)\\Jewellery\\Design Orbit\\22-12-2026',
      lower_trays: 0,
      lower_range: null,
      upper_trays: 0,
      upper_range: null,
      template_count: 0,
      total_units: 1,
      tray_summary: '1 design',
      file_count: 1,
      primary_format: 'STL',
      printer_name: 'Phrozen Sonic Mighty / Mega',
      material_name: 'Castable Wax Resin',
      reprint_count: 0,
      status: 'logged',
      source: 'folder_sync',
      logged_by: opId,
      notes: null,
      folder_modified_at: nowIso,
      synced_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'case-5',
      case_code: 'PRT-2026-0005',
      category: 'FDM',
      client_name: 'Abhilash Chandrashekaran',
      case_name: 'Tray Final',
      case_date: today,
      folder_path: 'G:\\Sreehari (May 2026)\\1) FDM\\Abhilash Chandrashekaran',
      lower_trays: 0,
      lower_range: null,
      upper_trays: 0,
      upper_range: null,
      template_count: 0,
      total_units: 5,
      tray_summary: '5 parts',
      file_count: 5,
      primary_format: '3MF',
      printer_name: 'Bambu Lab X1C / P1S',
      material_name: 'PLA+',
      reprint_count: 0,
      status: 'logged',
      source: 'folder_sync',
      logged_by: opId,
      notes: null,
      folder_modified_at: nowIso,
      synced_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'case-6',
      case_code: 'PRT-2026-0006',
      category: 'SLA_NORMAL',
      client_name: 'Abin Mathew',
      case_name: 'Cavity & Core Insert',
      case_date: today,
      folder_path: 'G:\\Sreehari (May 2026)\\2) SLA\\Abin Mathew',
      lower_trays: 0,
      lower_range: null,
      upper_trays: 0,
      upper_range: null,
      template_count: 0,
      total_units: 3,
      tray_summary: '3 parts',
      file_count: 3,
      primary_format: 'FORM',
      printer_name: 'Formlabs Form 3/4',
      material_name: 'Tough / Standard Resin',
      reprint_count: 0,
      status: 'logged',
      source: 'folder_sync',
      logged_by: opId,
      notes: null,
      folder_modified_at: nowIso,
      synced_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];

  const printers: ProtoPrinter[] = [
    {
      id: 'pr-1',
      name: 'H2D',
      technology: 'FDM',
      default_category: 'FDM',
      model: 'Bambu Lab H2D',
      ip_address: '192.168.1.33',
      live_status: 'FINISH',
      progress_pct: 100,
      current_job: 'ICE CREAM CUP (1)',
      nozzle_temp: 86,
      bed_temp: 51,
      is_active: true,
      created_at: nowIso,
    },
    {
      id: 'pr-2',
      name: 'X1C',
      technology: 'FDM',
      default_category: 'FDM',
      model: 'Bambu Lab X1 Carbon',
      ip_address: '192.168.1.37',
      live_status: 'FINISH',
      progress_pct: 100,
      current_job: 'hhhyy',
      nozzle_temp: 47,
      bed_temp: 46,
      is_active: true,
      created_at: nowIso,
    },
    {
      id: 'pr-3',
      name: 'P2',
      technology: 'SLA',
      default_category: 'SLA_DENTAL',
      model: 'Sonic Mighty Revo 14K',
      ip_address: '192.168.1.42',
      live_status: 'FINISH',
      progress_pct: 100,
      current_layer: 163,
      total_layers: 163,
      current_job: 'seetha co dr bastian varkey U(3-10)',
      is_active: true,
      created_at: nowIso,
    },
    {
      id: 'pr-4',
      name: 'P3',
      technology: 'SLA',
      default_category: 'SLA_DENTAL',
      model: 'Sonic Mighty Revo 16K',
      ip_address: '192.168.1.35',
      live_status: 'PRINTING',
      progress_pct: 0,
      current_layer: 0,
      total_layers: 159,
      current_job: 'sajana salim co jhon L(1-2) U(1-2)',
      is_active: true,
      created_at: nowIso,
    },
  ];

  return {
    profiles,
    passwords: {
      'protoadmin@techvue.local': 'Proto@Admin2026',
      'operator@techvue.local': 'Proto@Staff2026',
    },
    cases,
    files: [],
    notes: [],
    printers,
    devices: [
      {
        id: 'dev-1',
        device_key: 'local-preview-pc',
        computer_name: 'PRODUCTION-PC (Preview)',
        watch_root: 'G:\\Sreehari (May 2026)',
        last_heartbeat_at: nowIso,
        last_sync_at: nowIso,
        last_cases_count: cases.length,
        last_error: null,
        is_active: true,
        created_at: nowIso,
      },
    ],
    activityLogs: [],
  };
}

function readLocalDb(): LocalDbState {
  const raw = localStorage.getItem(LOCAL_DB_KEY);
  if (!raw) {
    const initial = createInitialLocalDb();
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(initial));
    return initial;
  }
  return JSON.parse(raw) as LocalDbState;
}

function writeLocalDb(db: LocalDbState): void {
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
}

// supabase-js reports every failed function call as "non-2xx status code"; the reason is in the body
async function functionError(error: unknown): Promise<Error> {
  const context = (error as { context?: unknown }).context;
  if (context instanceof Response) {
    try {
      const body = (await context.clone().json()) as { error?: string };
      if (body.error) return new Error(body.error);
    } catch {
      // Not JSON: fall through to the generic message
    }
  }
  return new Error(error instanceof Error ? error.message : 'Server function failed');
}

export const protoService = {
  localGetProfile(id: string): ProtoProfile | null {
    return readLocalDb().profiles.find((p) => p.id === id) ?? null;
  },

  localAuthenticate(email: string, password: string): ProtoProfile | null {
    const db = readLocalDb();
    const norm = email.trim().toLowerCase();
    const prof = db.profiles.find((p) => p.email.toLowerCase() === norm);
    if (!prof || !prof.is_active) return null;
    if (db.passwords[norm] !== password) return null;
    return prof;
  },

  async listCases(filters?: {
    date?: string;
    dateFrom?: string;
    dateTo?: string;
    category?: ProtoCategory | 'ALL';
  }): Promise<ProtoCase[]> {
    if (isSupabaseConfigured && supabase) {
      const pageSize = 1000;
      const allRows: ProtoCase[] = [];
      let from = 0;

      while (from < 10_000) {
        let q = supabase
          .from('proto_cases')
          .select('*')
          .order('case_date', { ascending: false })
          .order('updated_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);

        if (filters?.date) {
          q = q.eq('case_date', filters.date);
        } else {
          if (filters?.dateFrom) q = q.gte('case_date', filters.dateFrom);
          if (filters?.dateTo) q = q.lte('case_date', filters.dateTo);
        }
        if (filters?.category && filters.category !== 'ALL') {
          q = q.eq('category', filters.category);
        }

        const { data, error } = await q;
        if (error) throw new Error(error.message);
        const batch = (data ?? []) as ProtoCase[];
        allRows.push(...batch);
        if (batch.length < pageSize) break;
        from += pageSize;
      }

      return allRows;
    }

    let rows = [...readLocalDb().cases];
    if (filters?.date) rows = rows.filter((c) => c.case_date === filters.date);
    if (filters?.dateFrom) rows = rows.filter((c) => c.case_date >= filters.dateFrom!);
    if (filters?.dateTo) rows = rows.filter((c) => c.case_date <= filters.dateTo!);
    if (filters?.category && filters.category !== 'ALL') {
      rows = rows.filter((c) => c.category === filters.category);
    }
    return rows.sort((a, b) => b.case_date.localeCompare(a.case_date));
  },

  /** Every unresolved reprint or failure, whatever its date. */
  async listAttentionCases(): Promise<ProtoCase[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_cases')
        .select('*')
        .in('status', ['reprint', 'failed'])
        .order('updated_at', { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      return (data ?? []) as ProtoCase[];
    }
    return readLocalDb().cases.filter((c) => c.status === 'reprint' || c.status === 'failed');
  },

  async listCaseFiles(caseId: string): Promise<ProtoCaseFile[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_case_files')
        .select('*')
        .eq('case_id', caseId)
        .order('arch', { ascending: true })
        .order('tray_number', { ascending: true, nullsFirst: false })
        .order('file_name', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as ProtoCaseFile[];
    }
    return readLocalDb().files.filter((f) => f.case_id === caseId);
  },

  async listCaseNotes(caseId: string): Promise<ProtoCaseNote[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_case_notes')
        .select('*')
        .eq('case_id', caseId)
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as ProtoCaseNote[];
    }
    return readLocalDb().notes.filter((n) => n.case_id === caseId);
  },

  async updateCase(
    caseId: string,
    updates: Partial<
      Pick<
        ProtoCase,
        | 'status'
        | 'printer_name'
        | 'material_name'
        | 'notes'
        | 'reprint_count'
        | 'total_units'
        | 'assigned_to'
        | 'priority'
        | 'material_used_amount'
      >
    >,
    author?: ProtoProfile | null,
    noteEntry?: { event_type: ProtoCaseNote['event_type']; reprint_units?: number; message: string },
  ): Promise<ProtoCase> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_cases')
        .update(updates)
        .eq('id', caseId)
        .select()
        .single();
      if (error) throw new Error(error.message);

      if (noteEntry?.message) {
        const { error: noteErr } = await supabase.from('proto_case_notes').insert({
          case_id: caseId,
          author_id: author?.id ?? null,
          author_name: author?.full_name ?? 'Staff',
          event_type: noteEntry.event_type,
          reprint_units: noteEntry.reprint_units ?? 0,
          message: noteEntry.message,
        });
        if (noteErr) throw new Error(`Case saved, but its history note failed: ${noteErr.message}`);
      }
      return data as ProtoCase;
    }

    const db = readLocalDb();
    const idx = db.cases.findIndex((c) => c.id === caseId);
    if (idx === -1) throw new Error('Case not found');
    const updated = {
      ...db.cases[idx],
      ...updates,
      updated_at: new Date().toISOString(),
    };
    db.cases[idx] = updated;
    if (noteEntry?.message) {
      db.notes.unshift({
        id: crypto.randomUUID(),
        case_id: caseId,
        author_id: author?.id ?? null,
        author_name: author?.full_name ?? 'Staff',
        event_type: noteEntry.event_type,
        reprint_units: noteEntry.reprint_units ?? 0,
        message: noteEntry.message,
        created_at: new Date().toISOString(),
      });
    }
    writeLocalDb(db);
    return updated;
  },

  async createManualCase(
    input: {
      category: ProtoCategory;
      client_name: string;
      case_name: string;
      case_date: string;
      lower_trays?: number;
      lower_range?: string | null;
      upper_trays?: number;
      upper_range?: string | null;
      template_count?: number;
      total_units: number;
      tray_summary?: string | null;
      printer_name?: string | null;
      material_name?: string | null;
      notes?: string | null;
      status?: CaseStatus;
    },
    author?: ProtoProfile | null,
  ): Promise<ProtoCase> {
    const manualPath = `manual://${input.category}/${input.case_date}/${input.client_name.trim()}/${input.case_name.trim()}-${Date.now()}`;
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_cases')
        .insert({
          category: input.category,
          client_name: input.client_name.trim(),
          case_name: input.case_name.trim(),
          case_date: input.case_date,
          folder_path: manualPath,
          lower_trays: input.lower_trays ?? 0,
          lower_range: input.lower_range ?? null,
          upper_trays: input.upper_trays ?? 0,
          upper_range: input.upper_range ?? null,
          template_count: input.template_count ?? 0,
          total_units: input.total_units,
          tray_summary: input.tray_summary ?? null,
          file_count: input.total_units,
          primary_format: 'MANUAL',
          printer_name: input.printer_name || null,
          material_name: input.material_name || null,
          notes: input.notes || null,
          status: input.status ?? 'logged',
          source: 'manual',
          logged_by: author?.id ?? null,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as ProtoCase;
    }

    const db = readLocalDb();
    const nowIso = new Date().toISOString();
    const row: ProtoCase = {
      id: crypto.randomUUID(),
      case_code: `PRT-2026-${String(db.cases.length + 1).padStart(4, '0')}`,
      category: input.category,
      client_name: input.client_name.trim(),
      case_name: input.case_name.trim(),
      case_date: input.case_date,
      folder_path: manualPath,
      lower_trays: input.lower_trays ?? 0,
      lower_range: input.lower_range ?? null,
      upper_trays: input.upper_trays ?? 0,
      upper_range: input.upper_range ?? null,
      template_count: input.template_count ?? 0,
      total_units: input.total_units,
      tray_summary: input.tray_summary ?? null,
      file_count: input.total_units,
      primary_format: 'MANUAL',
      printer_name: input.printer_name || null,
      material_name: input.material_name || null,
      reprint_count: 0,
      status: input.status ?? 'logged',
      source: 'manual',
      logged_by: author?.id ?? null,
      notes: input.notes || null,
      folder_modified_at: nowIso,
      synced_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.cases.unshift(row);
    writeLocalDb(db);
    return row;
  },

  async importParsedCases(cases: ParsedCasePayload[]): Promise<{ upserted: number }> {
    if (cases.length === 0) return { upserted: 0 };

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.functions.invoke('proto-sync-cases', {
        body: {
          cases: cases.map((c) => ({ ...c, source: 'browser_import' })),
        },
      });
      if (error) throw await functionError(error);
      return data as { upserted: number };
    }

    const db = readLocalDb();
    const nowIso = new Date().toISOString();
    for (const c of cases) {
      const idx = db.cases.findIndex((existing) => existing.folder_path === c.folder_path);
      const id = idx >= 0 ? db.cases[idx].id : crypto.randomUUID();
      const row: ProtoCase = {
        id,
        case_code: idx >= 0 ? db.cases[idx].case_code : `PRT-2026-${String(db.cases.length + 1).padStart(4, '0')}`,
        category: c.category,
        client_name: c.client_name,
        case_name: c.case_name,
        case_date: c.case_date,
        folder_path: c.folder_path,
        lower_trays: c.lower_trays,
        lower_range: c.lower_range,
        upper_trays: c.upper_trays,
        upper_range: c.upper_range,
        template_count: c.template_count,
        total_units: c.total_units,
        tray_summary: c.tray_summary,
        file_count: c.file_count,
        primary_format: c.primary_format,
        printer_name: idx >= 0 ? db.cases[idx].printer_name : null,
        material_name: idx >= 0 ? db.cases[idx].material_name : null,
        reprint_count: idx >= 0 ? db.cases[idx].reprint_count : 0,
        status: idx >= 0 ? db.cases[idx].status : 'logged',
        source: 'browser_import',
        logged_by: null,
        notes: idx >= 0 ? db.cases[idx].notes : null,
        folder_modified_at: c.folder_modified_at,
        synced_at: nowIso,
        created_at: idx >= 0 ? db.cases[idx].created_at : nowIso,
        updated_at: nowIso,
      };
      if (idx >= 0) db.cases[idx] = row;
      else db.cases.unshift(row);

      db.files = db.files.filter((f) => f.case_id !== id);
      for (const f of c.files) {
        db.files.push({
          id: crypto.randomUUID(),
          case_id: id,
          ...f,
        });
      }
    }
    writeLocalDb(db);
    return { upserted: cases.length };
  },

  async bulkUpdateCases(
    caseIds: string[],
    updates: Partial<Pick<ProtoCase, 'printer_name' | 'material_name' | 'status' | 'assigned_to' | 'priority'>>,
  ): Promise<void> {
    if (caseIds.length === 0) return;
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('proto_cases').update(updates).in('id', caseIds);
      if (error) throw new Error(error.message);
      return;
    }
    const db = readLocalDb();
    const idSet = new Set(caseIds);
    const nowIso = new Date().toISOString();
    db.cases = db.cases.map((c) => (idSet.has(c.id) ? { ...c, ...updates, updated_at: nowIso } : c));
    writeLocalDb(db);
  },

  async deleteCase(caseId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('proto_cases').delete().eq('id', caseId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = readLocalDb();
    db.cases = db.cases.filter((c) => c.id !== caseId);
    db.files = db.files.filter((f) => f.case_id !== caseId);
    db.notes = db.notes.filter((n) => n.case_id !== caseId);
    writeLocalDb(db);
  },

  async listPrinters(): Promise<ProtoPrinter[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_printers')
        .select('*')
        .order('name', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as ProtoPrinter[];
    }
    return readLocalDb().printers;
  },

  async createPrinter(input: {
    name: string;
    technology: 'FDM' | 'SLA';
    default_category: ProtoCategory | null;
    assigned_categories?: ProtoCategory[];
    working_mode?: PrinterWorkingMode;
    assigned_staff_id?: string | null;
    default_material?: string;
    model: string;
    ip_address?: string;
    serial_or_id?: string;
    notes?: string;
  }): Promise<ProtoPrinter> {
    const fallbackCat: ProtoCategory = input.technology === 'FDM' ? 'FDM' : 'SLA_DENTAL';
    const cats: ProtoCategory[] = input.assigned_categories && input.assigned_categories.length > 0
      ? input.assigned_categories
      : input.default_category
        ? [input.default_category]
        : [fallbackCat];
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_printers')
        .insert({
          name: input.name.trim(),
          technology: input.technology,
          default_category: input.default_category ?? cats[0],
          assigned_categories: cats,
          working_mode: input.working_mode ?? 'auto',
          assigned_staff_id: input.assigned_staff_id || null,
          default_material: input.default_material?.trim() || null,
          model: input.model.trim() || null,
          ip_address: input.ip_address?.trim() || null,
          serial_or_id: input.serial_or_id?.trim() || null,
          notes: input.notes?.trim() || null,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as ProtoPrinter;
    }
    const db = readLocalDb();
    const row: ProtoPrinter = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      technology: input.technology,
      default_category: input.default_category ?? cats[0],
      assigned_categories: cats,
      working_mode: input.working_mode ?? 'auto',
      assigned_staff_id: input.assigned_staff_id || null,
      default_material: input.default_material?.trim() || null,
      model: input.model.trim() || null,
      ip_address: input.ip_address?.trim() || null,
      serial_or_id: input.serial_or_id?.trim() || null,
      notes: input.notes?.trim() || null,
      live_status: 'OFFLINE',
      is_active: true,
      created_at: new Date().toISOString(),
    };
    db.printers.push(row);
    writeLocalDb(db);
    return row;
  },

  async updatePrinter(
    printerId: string,
    updates: Partial<
      Pick<
        ProtoPrinter,
        | 'name'
        | 'technology'
        | 'default_category'
        | 'assigned_categories'
        | 'working_mode'
        | 'assigned_staff_id'
        | 'default_material'
        | 'model'
        | 'ip_address'
        | 'serial_or_id'
        | 'notes'
        | 'is_active'
      >
    >,
  ): Promise<ProtoPrinter> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_printers')
        .update(updates)
        .eq('id', printerId)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as ProtoPrinter;
    }
    const db = readLocalDb();
    const idx = db.printers.findIndex((p) => p.id === printerId);
    if (idx === -1) throw new Error('Printer not found');
    db.printers[idx] = { ...db.printers[idx], ...updates };
    writeLocalDb(db);
    return db.printers[idx];
  },

  async deletePrinter(printerId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('proto_printers').delete().eq('id', printerId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = readLocalDb();
    db.printers = db.printers.filter((p) => p.id !== printerId);
    writeLocalDb(db);
  },

  async listSyncDevices(): Promise<ProtoSyncDevice[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_sync_devices')
        .select('*')
        .order('last_sync_at', { ascending: false, nullsFirst: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as ProtoSyncDevice[];
    }
    return readLocalDb().devices;
  },

  async listProfiles(): Promise<ProtoProfile[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_profiles')
        .select('*')
        .order('staff_code', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as ProtoProfile[];
    }
    return readLocalDb().profiles;
  },

  async createProtoUser(input: {
    full_name: string;
    email: string;
    password: string;
    phone?: string;
    department?: string;
    designation?: string;
    role: 'ADMIN' | 'STAFF';
  }): Promise<{ profile: ProtoProfile; existingAccount: boolean }> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.functions.invoke('proto-create-user', {
        body: input,
      });
      if (error) throw await functionError(error);
      if (data?.error) throw new Error(data.error);
      return { profile: data.profile as ProtoProfile, existingAccount: Boolean(data.existing_account) };
    }
    const db = readLocalDb();
    const email = input.email.trim().toLowerCase();
    if (db.profiles.some((p) => p.email.toLowerCase() === email)) {
      throw new Error('User with this email already exists in TechVue Prototyping');
    }
    const nowIso = new Date().toISOString();
    const prof: ProtoProfile = {
      id: crypto.randomUUID(),
      staff_code: `PR${String(db.profiles.length + 1).padStart(3, '0')}`,
      full_name: input.full_name.trim(),
      email,
      phone: input.phone?.trim() || null,
      department: input.department?.trim() || 'Prototyping',
      designation: input.designation?.trim() || '3D Printing Operator',
      role: input.role,
      is_active: true,
      must_change_password: false,
      created_at: nowIso,
      updated_at: nowIso,
      last_login_at: null,
    };
    db.profiles.push(prof);
    db.passwords[email] = input.password;
    writeLocalDb(db);
    return { profile: prof, existingAccount: false };
  },

  async toggleUserActive(userId: string, isActive: boolean): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase
        .from('proto_profiles')
        .update({ is_active: isActive })
        .eq('id', userId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = readLocalDb();
    const u = db.profiles.find((p) => p.id === userId);
    if (u) u.is_active = isActive;
    writeLocalDb(db);
  },

  async deleteProtoUser(userId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('proto_profiles').delete().eq('id', userId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = readLocalDb();
    db.profiles = db.profiles.filter((p) => p.id !== userId);
    writeLocalDb(db);
  },

  async listTasks(): Promise<ProtoTask[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_tasks')
        .select('*')
        .order('status', { ascending: true })
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as ProtoTask[];
    }
    return readLocalDb().tasks ?? [];
  },

  async createTask(
    input: {
      title: string;
      category: ShopTaskCategory;
      priority: 'low' | 'normal' | 'high' | 'urgent';
      printer_id?: string | null;
      case_id?: string | null;
      assigned_to?: string | null;
      due_date?: string | null;
      notes?: string | null;
    },
    creatorId?: string | null,
  ): Promise<ProtoTask> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('proto_tasks')
        .insert({
          title: input.title.trim(),
          category: input.category,
          priority: input.priority,
          printer_id: input.printer_id || null,
          case_id: input.case_id || null,
          assigned_to: input.assigned_to || null,
          due_date: input.due_date || null,
          notes: input.notes?.trim() || null,
          created_by: creatorId || null,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data as ProtoTask;
    }
    const db = readLocalDb();
    const nowIso = new Date().toISOString();
    const row: ProtoTask = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      category: input.category,
      priority: input.priority,
      status: 'pending',
      printer_id: input.printer_id || null,
      case_id: input.case_id || null,
      assigned_to: input.assigned_to || null,
      due_date: input.due_date || null,
      notes: input.notes?.trim() || null,
      created_by: creatorId || null,
      completed_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.tasks = [row, ...(db.tasks ?? [])];
    writeLocalDb(db);
    return row;
  },

  async updateTask(
    taskId: string,
    updates: Partial<Pick<ProtoTask, 'status' | 'priority' | 'printer_id' | 'assigned_to' | 'due_date' | 'notes' | 'title'>>,
  ): Promise<void> {
    const completed_at = updates.status === 'done' ? new Date().toISOString() : updates.status ? null : undefined;
    if (isSupabaseConfigured && supabase) {
      const payload = { ...updates, ...(completed_at !== undefined ? { completed_at } : {}) };
      const { error } = await supabase.from('proto_tasks').update(payload).eq('id', taskId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = readLocalDb();
    db.tasks = (db.tasks ?? []).map((t) =>
      t.id === taskId ? { ...t, ...updates, ...(completed_at !== undefined ? { completed_at } : {}), updated_at: new Date().toISOString() } : t,
    );
    writeLocalDb(db);
  },

  async deleteTask(taskId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('proto_tasks').delete().eq('id', taskId);
      if (error) throw new Error(error.message);
      return;
    }
    const db = readLocalDb();
    db.tasks = (db.tasks ?? []).filter((t) => t.id !== taskId);
    writeLocalDb(db);
  },
};
