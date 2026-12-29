/**
 * TechVue Prototyping — Windows Folder Sync Agent
 * Watches `G:\Sreehari (May 2026)` (configurable) using native Node.js fs APIs,
 * parses FDM / Normal SLA / Dental / Jewellery folders cleanly, and pushes updates
 * to the Supabase `proto-sync-cases` Edge Function with offline queue & retry.
 */

import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ARCHIVE_EXTENSIONS,
  PRINTABLE_EXTENSIONS,
  buildCasesFromFileList,
} from '../shared/caseParser.mjs';
import { getPrinterSnapshot, startPrinterMonitor } from './printerMonitor.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = path.join(__dirname, 'sync-state.json');
const LOG_FILE = path.join(__dirname, 'sync-agent.log');
const WATCHED_TOP_FOLDERS = ['1) FDM', '2) SLA', 'Dental', 'Jewellery'];

function loadEnvFile(envPath) {
  if (!fsSync.existsSync(envPath)) return;
  const content = fsSync.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const WATCH_ROOT = process.env.PROTO_WATCH_ROOT || 'G:\\Sreehari (May 2026)';
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SYNC_SECRET = process.env.PROTO_SYNC_KEY || '';
const ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const RECONCILE_INTERVAL_MS = Number(process.env.PROTO_SCAN_INTERVAL_MS || 120_000);
const DEBOUNCE_MS = 3500;
const ONCE_MODE = process.argv.includes('--once');
const DRY_RUN = process.argv.includes('--dry-run');

function log(level, msg) {
  const line = `[${new Date().toISOString()}] [${level}] ${msg}`;
  console.log(line);
  fsSync.appendFileSync(LOG_FILE, `${line}\n`, 'utf8');
}

async function readState() {
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { hashes: {}, pending: [] };
  }
}

async function writeState(state) {
  await fs.writeFile(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function hashCase(c) {
  return JSON.stringify({
    date: c.case_date,
    lower: c.lower_trays,
    upper: c.upper_trays,
    tpl: c.template_count,
    total: c.total_units,
    files: c.file_count,
    summary: c.tray_summary,
    mod: c.folder_modified_at,
  });
}

async function walkFolder(dir, rootDir, out) {
  let dirEntries;
  try {
    dirEntries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const d of dirEntries) {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) {
      await walkFolder(full, rootDir, out);
    } else if (d.isFile()) {
      const ext = path.extname(d.name).toLowerCase();
      if (!PRINTABLE_EXTENSIONS.has(ext) && !ARCHIVE_EXTENSIONS.has(ext)) continue;
      try {
        const st = await fs.stat(full);
        // Stability guard: skip files larger than 0 that were modified less than 1.5s ago while copying
        if (Date.now() - st.mtimeMs < 1500) continue;
        const rel = path.relative(rootDir, full).replace(/\\/g, '/');
        out.push({
          relativePath: rel,
          sizeBytes: st.size,
          modifiedAt: st.mtime.toISOString(),
        });
      } catch {
        // File locked or mid-copy; next scan will pick it up
      }
    }
  }
}

async function collectAllEntries(watchRoot) {
  const entries = [];
  for (const top of WATCHED_TOP_FOLDERS) {
    const target = path.join(watchRoot, top);
    if (fsSync.existsSync(target)) {
      await walkFolder(target, watchRoot, entries);
    }
  }
  return entries;
}

async function uploadBatch(cases, lastError = null) {
  if (!SUPABASE_URL || !SYNC_SECRET) {
    throw new Error('Missing SUPABASE_URL or PROTO_SYNC_KEY in sync-agent/.env');
  }
  const endpoint = `${SUPABASE_URL}/functions/v1/proto-sync-cases`;
  const headers = {
    'Content-Type': 'application/json',
    'x-sync-secret': SYNC_SECRET,
  };
  if (ANON_KEY) {
    headers['apikey'] = ANON_KEY;
  }

  const device = {
    device_key: `${os.hostname().toLowerCase()}-g-sync`,
    computer_name: os.hostname(),
    watch_root: WATCH_ROOT,
    last_error: lastError,
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ device, cases, printers: getPrinterSnapshot() }),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`HTTP ${res.status}: ${txt}`);
  }
  return res.json();
}

let scanning = false;

async function runSyncCycle(reason = 'scheduled') {
  if (scanning) return;
  scanning = true;
  try {
    if (!fsSync.existsSync(WATCH_ROOT)) {
      log('WARN', `Watch root unavailable: ${WATCH_ROOT}`);
      return;
    }

    const entries = await collectAllEntries(WATCH_ROOT);
    const parsedCases = buildCasesFromFileList(WATCH_ROOT, entries);
    const state = await readState();

    const changed = [];
    for (const c of parsedCases) {
      const h = hashCase(c);
      if (state.hashes[c.folder_path] !== h) {
        changed.push(c);
      }
    }

    log('INFO', `[${reason}] Scanned ${entries.length} files -> ${parsedCases.length} cases (${changed.length} new/updated)`);

    if (DRY_RUN) {
      for (const sample of parsedCases.slice(0, 15)) {
        console.log(`  [${sample.category}] ${sample.case_date} | ${sample.client_name} / ${sample.case_name} -> ${sample.tray_summary}`);
      }
      return;
    }

    // Merge changed with any previously queued items
    const queueMap = new Map((state.pending || []).map((c) => [c.folder_path, c]));
    for (const c of changed) queueMap.set(c.folder_path, c);
    const toSync = [...queueMap.values()];

    if (toSync.length === 0) {
      // Send lightweight heartbeat every cycle
      await uploadBatch([], null);
      return;
    }

    // Persist any remaining pending items before attempting upload so offline recovery is lossless
    state.pending = toSync;
    await writeState(state);

    // Upload in batches of 30 so payloads stay fast & reliable
    const batchSize = 30;
    for (let i = 0; i < toSync.length; i += batchSize) {
      const slice = toSync.slice(i, i + batchSize);
      await uploadBatch(slice, null);
      for (const item of slice) {
        state.hashes[item.folder_path] = hashCase(item);
        queueMap.delete(item.folder_path);
      }
      state.pending = [...queueMap.values()];
      await writeState(state);
    }

    log('INFO', `Synced ${toSync.length} cases to Supabase successfully.`);
  } catch (err) {
    log('ERROR', `Sync error: ${err instanceof Error ? err.message : String(err)}`);
    try {
      const state = await readState();
      if (state && !DRY_RUN) {
        await writeState(state);
      }
    } catch {
      // Ignore state write error
    }
  } finally {
    scanning = false;
  }
}

async function pushPrintersOnly(printers) {
  try {
    await fetch(`${SUPABASE_URL}/functions/v1/proto-sync-cases`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sync-secret': SYNC_SECRET,
        ...(ANON_KEY ? { apikey: ANON_KEY } : {}),
      },
      body: JSON.stringify({
        device: {
          device_key: `${os.hostname().toLowerCase()}-g-sync`,
          computer_name: os.hostname(),
          watch_root: WATCH_ROOT,
        },
        cases: [],
        printers,
      }),
    });
  } catch {
    // Next scheduled cycle will retry
  }
}

async function main() {
  log('INFO', `TechVue Prototyping Sync Agent starting. Watching: ${WATCH_ROOT}`);

  if (!DRY_RUN) {
    startPrinterMonitor((printers) => {
      if (!ONCE_MODE) {
        void pushPrintersOnly(printers);
      }
    });
    if (ONCE_MODE) {
      // Allow brief time for local MQTT/SDCP handshake before uploading snapshot
      await new Promise((r) => setTimeout(r, 4500));
    }
  }

  await runSyncCycle('startup');

  if (ONCE_MODE || DRY_RUN) {
    process.exit(0);
  }

  // Watch top folders recursively (Windows fs.watch supports recursive: true natively!)
  let debounceTimer = null;
  for (const top of WATCHED_TOP_FOLDERS) {
    const dir = path.join(WATCH_ROOT, top);
    if (!fsSync.existsSync(dir)) continue;
    try {
      fsSync.watch(dir, { recursive: true }, (_eventType, filename) => {
        if (!filename) return;
        const ext = path.extname(filename).toLowerCase();
        if (ext && !PRINTABLE_EXTENSIONS.has(ext) && !ARCHIVE_EXTENSIONS.has(ext)) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          void runSyncCycle(`fs-watch:${top}`);
        }, DEBOUNCE_MS);
      });
      log('INFO', `Watcher attached to ${dir}`);
    } catch (err) {
      log('WARN', `Could not attach watcher to ${dir}: ${err.message}`);
    }
  }

  setInterval(() => {
    void runSyncCycle('reconcile');
  }, RECONCILE_INTERVAL_MS);
}

main();
