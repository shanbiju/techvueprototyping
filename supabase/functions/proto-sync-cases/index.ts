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
  file_added_at?: string | null;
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
  last_file_added_at?: string | null;
  files: SyncFileInput[];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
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
    let isSyncAgent = false;

    if (expectedSyncSecret && providedSecret === expectedSyncSecret) {
      authorized = true;
      isSyncAgent = true;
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
    const printers = Array.isArray(body.printers) ? body.printers : [];
    const device = body.device as {
      device_key: string;
      computer_name: string;
      watch_root: string;
      last_error?: string | null;
    } | undefined;

    if (device?.device_key) {
      const { error: deviceErr } = await adminClient.from('proto_sync_devices').upsert(
        {
          device_key: device.device_key,
          computer_name: device.computer_name || 'Production PC',
          watch_root: device.watch_root || 'G:\\Sreehari (May 2026)',
          last_heartbeat_at: new Date().toISOString(),
          // Heartbeats carry no cases; keep the details of the last real sync
          ...(cases.length > 0
            ? { last_sync_at: new Date().toISOString(), last_cases_count: cases.length }
            : {}),
          last_error: device.last_error ?? null,
          is_active: true,
        },
        { onConflict: 'device_key' },
      );
      if (deviceErr) console.error('Device heartbeat failed:', deviceErr.message);
    }

    if (printers.length > 0) {
      const nowIso = new Date().toISOString();
      const incomingNames = printers
        .map((p: Record<string, unknown>) => String(p.name || '').trim())
        .filter(Boolean);

      const { data: existingPrinters } = await adminClient
        .from('proto_printers')
        .select('name, technology, default_category, model')
        .in('name', incomingNames);

      const existingPrinterMap = new Map(
        (existingPrinters ?? []).map((ep) => [ep.name, ep]),
      );

      const printerPayload = printers.map((p: Record<string, unknown>) => {
        const name = String(p.name || '').trim();
        const prev = existingPrinterMap.get(name);
        const tech = prev?.technology ?? (p.technology === 'FDM' ? 'FDM' : 'SLA');
        return {
          name,
          technology: tech,
          default_category: prev?.default_category ?? p.default_category ?? (tech === 'FDM' ? 'FDM' : 'SLA_DENTAL'),
          model: prev?.model ?? (p.model ? String(p.model) : null),
          ip_address: p.ip_address ? String(p.ip_address) : null,
          serial_or_id: p.serial_or_id ? String(p.serial_or_id) : null,
          live_status: p.live_status ? String(p.live_status) : 'OFFLINE',
          progress_pct: typeof p.progress_pct === 'number' ? p.progress_pct : null,
          remaining_minutes: typeof p.remaining_minutes === 'number' ? p.remaining_minutes : null,
          current_layer: typeof p.current_layer === 'number' ? p.current_layer : null,
          total_layers: typeof p.total_layers === 'number' ? p.total_layers : null,
          current_job: p.current_job ? String(p.current_job).slice(0, 120) : null,
          nozzle_temp: typeof p.nozzle_temp === 'number' ? p.nozzle_temp : null,
          bed_temp: typeof p.bed_temp === 'number' ? p.bed_temp : null,
          resin_or_material: p.resin_or_material ? String(p.resin_or_material).slice(0, 80) : null,
          last_telemetry_at: nowIso,
        };
      }).filter((p: { name: string }) => p.name.length > 0);

      if (printerPayload.length > 0) {
        const { error: printerErr } = await adminClient
          .from('proto_printers')
          .upsert(printerPayload, { onConflict: 'name' });
        if (printerErr) return jsonResponse({ error: `Printer update failed: ${printerErr.message}` }, 500);
      }
    }

    // Folders deleted or moved on the production PC; only the sync agent may report these
    let removed = 0;
    if (isSyncAgent && Array.isArray(body.removed_paths) && body.removed_paths.length > 0) {
      const { data, error: removeErr } = await adminClient.rpc('proto_mark_cases_removed', {
        p_paths: body.removed_paths.map(String).slice(0, 500),
      });
      if (removeErr) return jsonResponse({ error: `Case removal failed: ${removeErr.message}` }, 500);
      removed = Number(data ?? 0);
    }

    if (cases.length === 0) {
      return jsonResponse({ upserted: 0, removed, printers_updated: printers.length });
    }

    const nowIso = new Date().toISOString();
    // Printer, material, notes, status and reprint count are left out on purpose: columns not
    // sent keep what staff entered in the web app (new cases get the table defaults)
    const upsertPayload = cases.map((c) => {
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
        // Browser imports do not know this; leaving it out keeps what the agent recorded
        ...(c.last_file_added_at ? { last_file_added_at: c.last_file_added_at } : {}),
        synced_at: nowIso,
        // A folder that came back makes its case visible again
        removed_at: null,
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
      // Write the new list before removing stale rows, so a failure never leaves a case empty
      const fileRows = new Map(
        (Array.isArray(c.files) ? c.files : []).slice(0, 500).map((f) => [
          f.relative_path,
          {
            case_id: caseId,
            file_name: f.file_name,
            relative_path: f.relative_path,
            file_ext: f.file_ext,
            file_size_bytes: f.file_size_bytes ?? 0,
            arch: f.arch ?? 'none',
            tray_number: f.tray_number ?? null,
            part_kind: f.part_kind ?? 'part',
            file_modified_at: f.file_modified_at ?? null,
            ...(f.file_added_at ? { file_added_at: f.file_added_at } : {}),
          },
        ]),
      );
      const { data: currentFiles, error: listErr } = await adminClient
        .from('proto_case_files')
        .select('id, relative_path')
        .eq('case_id', caseId);
      if (listErr) return jsonResponse({ error: `File lookup failed: ${listErr.message}` }, 500);

      if (fileRows.size > 0) {
        const { error: fileErr } = await adminClient
          .from('proto_case_files')
          .upsert([...fileRows.values()], { onConflict: 'case_id,relative_path' });
        if (fileErr) return jsonResponse({ error: `File update failed: ${fileErr.message}` }, 500);
      }

      const staleIds = (currentFiles ?? [])
        .filter((f) => !fileRows.has(f.relative_path))
        .map((f) => f.id);
      for (let i = 0; i < staleIds.length; i += 100) {
        const { error: staleErr } = await adminClient
          .from('proto_case_files')
          .delete()
          .in('id', staleIds.slice(i, i + 100));
        if (staleErr) return jsonResponse({ error: `File cleanup failed: ${staleErr.message}` }, 500);
      }
    }
    return new Response(
      JSON.stringify({ upserted: upsertedCases?.length ?? 0, removed }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
