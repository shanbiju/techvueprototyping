// Supabase Edge Function: proto-sync-cases
// Idempotently upserts parsed 3D printing cases & STL breakdowns from the local Windows watcher
// or authenticated web users (browser folder import).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-secret',
};

interface SyncFileInput {
  file_name: string;
  relative_path: string;
  file_ext: string;
  file_size_bytes: number;
  arch: 'lower' | 'upper' | 'none';
  tray_number: number | null;
  part_kind: 'model' | 'template' | 'part' | 'archive';
  file_modified_at: string | null;
}

interface SyncCaseInput {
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
  source?: 'folder_sync' | 'manual' | 'browser_import';
  folder_modified_at: string | null;
  files: SyncFileInput[];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const expectedSyncSecret = Deno.env.get('PROTO_SYNC_KEY') ?? '';

    const adminClient = createClient(supabaseUrl, serviceKey);
    const providedSecret = req.headers.get('x-sync-secret') ?? '';
    const authHeader = req.headers.get('Authorization') ?? '';

    let actorId: string | null = null;
    let authorized = false;

    if (expectedSyncSecret && providedSecret === expectedSyncSecret) {
      authorized = true;
    } else if (authHeader) {
      const callerClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user } } = await callerClient.auth.getUser();
      if (user) {
        const { data: prof } = await adminClient
          .from('proto_profiles')
          .select('id, is_active')
          .eq('id', user.id)
          .single();
        if (prof?.is_active) {
          authorized = true;
          actorId = prof.id;
        }
      }
    }

    if (!authorized) {
      return new Response(JSON.stringify({ error: 'Unauthorized sync request' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const cases: SyncCaseInput[] = Array.isArray(body.cases) ? body.cases : [];
    const device = body.device as {
      device_key: string;
      computer_name: string;
      watch_root: string;
      last_error?: string | null;
    } | undefined;

    if (device?.device_key) {
      await adminClient.from('proto_sync_devices').upsert(
        {
          device_key: device.device_key,
          computer_name: device.computer_name || 'Production PC',
          watch_root: device.watch_root || 'G:\\Sreehari (May 2026)',
          last_heartbeat_at: new Date().toISOString(),
          last_sync_at: new Date().toISOString(),
          last_cases_count: cases.length,
          last_error: device.last_error ?? null,
          is_active: true,
        },
        { onConflict: 'device_key' },
      );
    }

    if (cases.length === 0) {
      return new Response(JSON.stringify({ upserted: 0 }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const folderPaths = cases.map((c) => c.folder_path);
    const { data: existingRows } = await adminClient
      .from('proto_cases')
      .select('id, folder_path, printer_name, material_name, notes, status, reprint_count')
      .in('folder_path', folderPaths);

    const existingMap = new Map(
      (existingRows ?? []).map((r) => [r.folder_path, r]),
    );

    const nowIso = new Date().toISOString();
    const upsertPayload = cases.map((c) => {
      const prev = existingMap.get(c.folder_path);
      return {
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
        source: c.source ?? 'folder_sync',
        folder_modified_at: c.folder_modified_at,
        synced_at: nowIso,
        // Preserve manual edits made by staff in the web app
        printer_name: prev?.printer_name ?? null,
        material_name: prev?.material_name ?? null,
        notes: prev?.notes ?? null,
        status: prev?.status ?? 'logged',
        reprint_count: prev?.reprint_count ?? 0,
        ...(actorId ? { logged_by: actorId } : {}),
      };
    });

    const { data: upsertedCases, error: upsertErr } = await adminClient
      .from('proto_cases')
      .upsert(upsertPayload, { onConflict: 'folder_path' })
      .select('id, folder_path');

    if (upsertErr) {
      return new Response(JSON.stringify({ error: upsertErr.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const idByPath = new Map((upsertedCases ?? []).map((r) => [r.folder_path, r.id]));

    // Sync files per case cleanly
    for (const c of cases) {
      const caseId = idByPath.get(c.folder_path);
      if (!caseId) continue;
      await adminClient.from('proto_case_files').delete().eq('case_id', caseId);
      if (Array.isArray(c.files) && c.files.length > 0) {
        const fileRows = c.files.slice(0, 500).map((f) => ({
          case_id: caseId,
          file_name: f.file_name,
          relative_path: f.relative_path,
          file_ext: f.file_ext,
          file_size_bytes: f.file_size_bytes ?? 0,
          arch: f.arch ?? 'none',
          tray_number: f.tray_number ?? null,
          part_kind: f.part_kind ?? 'part',
          file_modified_at: f.file_modified_at ?? null,
        }));
        await adminClient.from('proto_case_files').insert(fileRows);
      }
    }

    return new Response(
      JSON.stringify({ upserted: upsertedCases?.length ?? 0 }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
