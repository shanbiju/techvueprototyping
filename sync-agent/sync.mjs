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
import { describeNetworkError, postJson } from './net.mjs';
import { getPrinterSnapshot, startPrinterMonitor } from './printerMonitor.mjs';
import { findRemovedCases } from './removals.mjs';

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
    added: c.last_file_added_at,
  });
}

async function walkFolder(dir, rootDir, out, scan) {
  let dirEntries;
  try {
    dirEntries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    scan.complete = false;
    return;
  }
  for (const d of dirEntries) {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) {
      await walkFolder(full, rootDir, out, scan);
    } else if (d.isFile()) {
      const ext = path.extname(d.name).toLowerCase();
      if (!PRINTABLE_EXTENSIONS.has(ext) && !ARCHIVE_EXTENSIONS.has(ext)) continue;
      try {
        const st = await fs.stat(full);
        // Stability guard: skip files larger than 0 that were modified less than 1.5s ago while copying
        if (Date.now() - st.mtimeMs < 1500) {
          scan.complete = false;
          continue;
        }
        const rel = path.relative(rootDir, full).replace(/\\/g, '/');
        out.push({
          relativePath: rel,
          sizeBytes: st.size,
          modifiedAt: st.mtime.toISOString(),
          // Windows sets the creation time when a file is copied into a folder
          addedAt: st.birthtimeMs > 0 ? st.birthtime.toISOString() : null,
        });
      } catch {
        // File locked or mid-copy; next scan will pick it up
        scan.complete = false;
      }
    }
  }
}

async function collectAllEntries(watchRoot) {
  const entries = [];
  // `complete` turns false when anything was skipped, so a gap is not mistaken for a deletion
  const scan = { complete: true, scannedTops: [] };
  for (const top of WATCHED_TOP_FOLDERS) {
    const target = path.join(watchRoot, top);
    if (fsSync.existsSync(target)) {
      await walkFolder(target, watchRoot, entries, scan);
      scan.scannedTops.push(top);
    }
  }
  return { entries, scan };
}

const ENDPOINT = `${SUPABASE_URL}/functions/v1/proto-sync-cases`;

// Most recent sync failure; reported with the next request that gets through
let lastSyncError = null;

function buildRequest(cases, printers, lastError, removedPaths = []) {
  return {
    device: {
      device_key: `${os.hostname().toLowerCase()}-g-sync`,
      computer_name: os.hostname(),
      watch_root: WATCH_ROOT,
      last_error: lastError,
    },
    cases,
    printers,
    ...(removedPaths.length > 0 ? { removed_paths: removedPaths } : {}),
  };
}

function authHeaders() {
  return {
    'x-sync-secret': SYNC_SECRET,
    ...(ANON_KEY ? { apikey: ANON_KEY } : {}),
  };
}

async function uploadBatch(cases, lastError = null, removedPaths = []) {
  if (!SUPABASE_URL || !SYNC_SECRET) {
    throw new Error('Missing SUPABASE_URL or PROTO_SYNC_KEY in sync-agent/.env');
  }
  return postJson(ENDPOINT, buildRequest(cases, getPrinterSnapshot(), lastError, removedPaths), authHeaders());
}

let scanning = false;
let rerunRequested = false;

async function runSyncCycle(reason = 'scheduled') {
  if (scanning) {
    // A change arrived mid-scan: run again afterwards instead of dropping it
    rerunRequested = true;
    return;
  }
  scanning = true;
  try {
    if (!fsSync.existsSync(WATCH_ROOT)) {
      lastSyncError = `Watch root unavailable: ${WATCH_ROOT}`;
      log('WARN', lastSyncError);
      if (!DRY_RUN) await uploadBatch([], lastSyncError);
      return;
    }

    const { entries, scan } = await collectAllEntries(WATCH_ROOT);
    const parsedCases = buildCasesFromFileList(WATCH_ROOT, entries);
    const state = await readState();

    const changed = [];
    for (const c of parsedCases) {
      const h = hashCase(c);
      if (state.hashes[c.folder_path] !== h) {
        changed.push(c);
      }
    }

    const removed = findRemovedCases(Object.keys(state.hashes), parsedCases, { watchRoot: WATCH_ROOT, ...scan });

    log('INFO', `[${reason}] Scanned ${entries.length} files -> ${parsedCases.length} cases (${changed.length} new/updated, ${removed.length} removed)`);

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

    if (toSync.length === 0 && removed.length === 0) {
      // Send lightweight heartbeat every cycle
      await uploadBatch([], null);
      lastSyncError = null;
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

    // After the uploads, so a moved folder appears in its new place before the old one goes
    for (let i = 0; i < removed.length; i += 200) {
      const slice = removed.slice(i, i + 200);
      const res = await uploadBatch([], null, slice);
      if (typeof res?.removed !== 'number') throw new Error('Server did not confirm the removed cases');
      for (const p of slice) delete state.hashes[p];
      await writeState(state);
    }

    lastSyncError = null;
    log('INFO', `Synced ${toSync.length} cases, removed ${removed.length}.`);
  } catch (err) {
    // Unsent cases stay in state.pending, so the next cycle picks them up again
    lastSyncError = `Sync error: ${describeNetworkError(err)}`;
    log('ERROR', lastSyncError);
  } finally {
    scanning = false;
    if (rerunRequested && !ONCE_MODE && !DRY_RUN) {
      rerunRequested = false;
      setTimeout(() => void runSyncCycle('queued-change'), DEBOUNCE_MS);
    }
  }
}

let printerPushBusy = false;
let printerPushFailing = false;

async function pushPrintersOnly(printers) {
  if (printerPushBusy || !SUPABASE_URL || !SYNC_SECRET) return;
  printerPushBusy = true;
  try {
    await postJson(ENDPOINT, buildRequest([], printers, lastSyncError), authHeaders(), {
      attempts: 2,
      timeoutMs: 12_000,
    });
    if (printerPushFailing) log('INFO', 'Printer telemetry upload recovered.');
    printerPushFailing = false;
  } catch (err) {
    // Log the first failure only; the next push retries within seconds
    if (!printerPushFailing) log('WARN', `Printer telemetry upload failed: ${describeNetworkError(err)}`);
    printerPushFailing = true;
  } finally {
    printerPushBusy = false;
  }
}
const watchers = new Map();
let debounceTimer = null;

// Windows fs.watch supports recursive: true natively
function attachWatchers() {
  for (const top of WATCHED_TOP_FOLDERS) {
    const dir = path.join(WATCH_ROOT, top);
    if (watchers.has(dir) || !fsSync.existsSync(dir)) continue;
    try {
      const watcher = fsSync.watch(dir, { recursive: true }, (_eventType, filename) => {
        if (!filename) return;
        const ext = path.extname(filename).toLowerCase();
        if (ext && !PRINTABLE_EXTENSIONS.has(ext) && !ARCHIVE_EXTENSIONS.has(ext)) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          void runSyncCycle(`fs-watch:${top}`);
        }, DEBOUNCE_MS);
      });
      // Without this handler a disconnected drive would crash the whole agent
      watcher.on('error', (err) => {
        log('WARN', `Watcher lost for ${dir}: ${err.message}`);
        watcher.close();
        watchers.delete(dir);
      });
      watchers.set(dir, watcher);
      log('INFO', `Watcher attached to ${dir}`);
    } catch (err) {
      log('WARN', `Could not attach watcher to ${dir}: ${err.message}`);
    }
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

  attachWatchers();
  // Re-attach watchers that were lost (drive unplugged) or whose folder appeared later
  setInterval(attachWatchers, 60_000);
  setInterval(() => {
    void runSyncCycle('reconcile');
  }, RECONCILE_INTERVAL_MS);
}

main();
