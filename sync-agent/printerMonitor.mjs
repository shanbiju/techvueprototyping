/**
 * TechVue Prototyping — Live FDM (Bambu) & SLA (Phrozen / Formlabs) Telemetry Monitor
 * Runs inside the background sync agent, auto-discovers DHCP IP changes via TLS serial CN
 * (Bambu) and UDP M99999 MainboardID (Phrozen), and exposes normalized live printer snapshots.
 */

import { execSync } from 'node:child_process';
import dgram from 'node:dgram';
import tls from 'node:tls';
import mqtt from 'mqtt';
import WebSocket from 'ws';

const BAMBU_PRINTERS = [
  { name: 'H2D', ip: '192.168.1.33', serial: '0948BB560301768', access_code: '2b9ae770', model: 'Bambu Lab H2D' },
  { name: 'X1C', ip: '192.168.1.37', serial: '00M09C441700066', access_code: '479158d1', model: 'Bambu Lab X1 Carbon' },
];

const PHROZENS = [
  { name: 'P1', mbid: 'a84e2db7305e0100', ip: '192.168.1.50', model: 'Phrozen Sonic Mighty' },
  { name: 'P2', mbid: 'da85c91c16a60100', ip: '192.168.1.42', model: 'Sonic Mighty Revo 14K' },
  { name: 'P3', mbid: '9185b66685f00100', ip: '192.168.1.35', model: 'Sonic Mighty Revo 16K' },
];

const FORMLABS = {
  name: 'F4',
  ip: '192.168.1.40',
  serial: 'Form4-GoofyPhoenix',
  model: 'Formlabs Form 4B',
  preformPort: 44388,
};

const printerState = new Map();

function initEntry(cfg, tech, cat) {
  printerState.set(cfg.name, {
    name: cfg.name,
    technology: tech,
    default_category: cat,
    model: cfg.model,
    ip_address: cfg.ip,
    serial_or_id: cfg.serial || cfg.mbid,
    live_status: 'OFFLINE',
    progress_pct: null,
    remaining_minutes: null,
    current_layer: null,
    total_layers: null,
    current_job: null,
    nozzle_temp: null,
    bed_temp: null,
    resin_or_material: null,
  });
}

for (const b of BAMBU_PRINTERS) initEntry(b, 'FDM', 'FDM');
for (const p of PHROZENS) initEntry(p, 'SLA', 'SLA_DENTAL');
initEntry(FORMLABS, 'SLA', 'SLA_NORMAL');

function getLanNeighbors() {
  try {
    const out = execSync('arp -a', { encoding: 'utf8', timeout: 3000 });
    const ips = [];
    for (const m of out.matchAll(/\b(192\.168\.\d+\.\d+)\b/g)) {
      const ip = m[1];
      if (!ip.endsWith('.255') && !ip.endsWith('.1') && !ips.includes(ip)) {
        ips.push(ip);
      }
    }
    return ips;
  } catch {
    return [];
  }
}

function probeTlsSerial(ip, port = 8883, timeoutMs = 1200) {
  return new Promise((resolve) => {
    const sock = tls.connect({ host: ip, port, rejectUnauthorized: false, timeout: timeoutMs }, () => {
      try {
        const cert = sock.getPeerCertificate();
        sock.destroy();
        resolve(cert?.subject?.CN ? String(cert.subject.CN) : null);
      } catch {
        sock.destroy();
        resolve(null);
      }
    });
    sock.setTimeout(timeoutMs, () => { try { sock.destroy(); } catch {} resolve(null); });
    sock.on('error', () => { try { sock.destroy(); } catch {} resolve(null); });
  });
}

function cleanJobName(raw) {
  if (!raw) return null;
  return String(raw)
    .split('/').pop().split('\\').pop()
    .replace(/\.(gcode\.3mf|3mf|gcode|ctb|goo|cbddlp|pwmx|form)$/i, '')
    .slice(0, 80) || null;
}

function mapPhrozenStatus(printStatus, curStatus) {
  const cs = Array.isArray(curStatus) ? curStatus[0] : curStatus;
  if (printStatus === undefined) return cs === 1 ? 'BUSY' : 'IDLE';
  if ([2, 3, 4, 5, 6, 7].includes(printStatus)) return 'PRINTING';
  if ([8, 9, 20].includes(printStatus)) return 'FINISH';
  if (printStatus === 16) return 'PAUSE';
  if (printStatus === 0 || printStatus === 1) return cs === 1 ? 'PRINTING' : 'IDLE';
  return cs === 1 ? 'PRINTING' : 'IDLE';
}

const bambuWorkers = {};
const phrozenWorkers = {};

function startBambuWorker(p) {
  let client = null;
  let pushTimer = null;
  let activeIp = p.ip;

  function connect(ip) {
    activeIp = ip;
    if (pushTimer) { clearInterval(pushTimer); pushTimer = null; }
    if (client) { try { client.end(true); } catch {} client = null; }

    client = mqtt.connect(`mqtts://${ip}:8883`, {
      username: 'bblp',
      password: p.access_code,
      rejectUnauthorized: false,
      reconnectPeriod: 15000,
      connectTimeout: 5000,
      clientId: `tvproto-${p.name}-${Math.random().toString(36).slice(2, 6)}`,
    });

    const pushAll = () => {
      if (client?.connected) {
        client.publish(`device/${p.serial}/request`, JSON.stringify({ pushing: { command: 'pushall' } }));
      }
    };

    client.on('connect', () => {
      client.subscribe(`device/${p.serial}/report`);
      pushAll();
      if (pushTimer) clearInterval(pushTimer);
      pushTimer = setInterval(pushAll, 30000);
    });

    client.on('message', (_topic, payload) => {
      let pr;
      try { pr = JSON.parse(payload.toString()).print; } catch { return; }
      if (!pr) return;
      const cur = printerState.get(p.name);
      cur.ip_address = activeIp;
      if (pr.gcode_state !== undefined) cur.live_status = String(pr.gcode_state).toUpperCase();
      if (typeof pr.mc_percent === 'number') cur.progress_pct = pr.mc_percent;
      if (typeof pr.mc_remaining_time === 'number') cur.remaining_minutes = pr.mc_remaining_time;
      if (typeof pr.layer_num === 'number') cur.current_layer = pr.layer_num;
      if (typeof pr.total_layer_num === 'number') cur.total_layers = pr.total_layer_num;
      if (typeof pr.nozzle_temper === 'number') cur.nozzle_temp = Math.round(pr.nozzle_temper);
      if (typeof pr.bed_temper === 'number') cur.bed_temp = Math.round(pr.bed_temper);
      const job = cleanJobName(pr.subtask_name) || cleanJobName(pr.gcode_file);
      if (job) cur.current_job = job;

      const ams = pr.ams;
      if (ams && Array.isArray(ams.ams)) {
        const tn = ams.tray_now !== undefined ? String(ams.tray_now) : null;
        if (tn === '254' && pr.vt_tray?.tray_type) {
          cur.resin_or_material = pr.vt_tray.tray_type;
        } else if (tn && tn !== '255') {
          for (const unit of ams.ams) {
            const base = parseInt(unit.id || 0, 10) * 4;
            for (const tray of unit.tray || []) {
              if (String(base + parseInt(tray.id || 0, 10)) === tn && tray.tray_type) {
                cur.resin_or_material = tray.tray_type;
              }
            }
          }
        }
      } else if (pr.vt_tray?.tray_type) {
        cur.resin_or_material = pr.vt_tray.tray_type;
      }
    });

    client.on('error', () => { printerState.get(p.name).live_status = 'OFFLINE'; });
    client.on('offline', () => { printerState.get(p.name).live_status = 'OFFLINE'; });
  }

  bambuWorkers[p.name] = {
    retarget: (newIp) => {
      if (newIp && newIp !== activeIp) {
        p.ip = newIp;
        connect(newIp);
      }
    },
  };
  connect(p.ip);
}

async function discoverBambu() {
  const candidates = [...new Set([...BAMBU_PRINTERS.map((p) => p.ip), ...getLanNeighbors()])];
  await Promise.all(candidates.map(async (ip) => {
    const cn = await probeTlsSerial(ip, 8883, 1200);
    if (!cn) return;
    const hit = BAMBU_PRINTERS.find((p) => p.serial === cn);
    if (hit && hit.ip !== ip) {
      hit.ip = ip;
      bambuWorkers[hit.name]?.retarget(ip);
    }
  }));
}

function startPhrozenWorker(p) {
  let ws = null;
  let pollTimer = null;
  let reconnectTimer = null;
  let activeIp = p.ip;

  function sendStatusReq() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify({
        Id: p.mbid,
        Data: {
          Cmd: 0,
          Data: {},
          RequestID: String(Date.now()),
          MainboardID: p.mbid,
          TimeStamp: Math.floor(Date.now() / 1000),
          From: 0,
        },
        Topic: `sdcp/request/${p.mbid}`,
      }));
    } catch {}
  }

  function closeOldWs() {
    if (!ws) return;
    const old = ws;
    ws = null;
    try {
      old.removeAllListeners();
      old.on('error', () => {});
      if (old.readyState === WebSocket.CONNECTING) old.terminate();
      else old.close();
    } catch {}
  }

  function connect(ip) {
    activeIp = ip || p.ip;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    closeOldWs();

    try {
      ws = new WebSocket(`ws://${activeIp}:3030/websocket`, { handshakeTimeout: 4000 });
    } catch {
      scheduleReconnect();
      return;
    }

    ws.on('open', () => {
      sendStatusReq();
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = setInterval(sendStatusReq, 5000);
    });

    ws.on('message', (buf) => {
      let msg;
      try { msg = JSON.parse(buf.toString()); } catch { return; }
      const st = msg.Status;
      if (!st) return;
      const pi = st.PrintInfo || {};
      const cur = printerState.get(p.name);
      cur.ip_address = activeIp;
      cur.live_status = mapPhrozenStatus(pi.Status, st.CurrentStatus);
      if (typeof pi.CurrentLayer === 'number') cur.current_layer = pi.CurrentLayer;
      if (typeof pi.TotalLayer === 'number') cur.total_layers = pi.TotalLayer;
      if (pi.TotalTicks > 0 && pi.CurrentTicks !== undefined) {
        cur.progress_pct = Math.min(100, Math.max(0, Math.round((100 * pi.CurrentTicks) / pi.TotalTicks)));
        cur.remaining_minutes = Math.max(0, Math.round((pi.TotalTicks - pi.CurrentTicks) / 60000));
      } else if (pi.TotalLayer > 0 && pi.CurrentLayer !== undefined) {
        cur.progress_pct = Math.min(100, Math.round((100 * pi.CurrentLayer) / pi.TotalLayer));
      }
      const job = cleanJobName(pi.Filename);
      if (job) cur.current_job = job;
    });

    ws.on('close', () => {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      scheduleReconnect();
    });
    ws.on('error', () => { try { ws.close(); } catch {} });
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    printerState.get(p.name).live_status = 'OFFLINE';
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect(p.ip);
    }, 8000);
  }

  phrozenWorkers[p.name] = {
    retarget: (newIp) => {
      if (!newIp) return;
      const aliveOrConnecting = ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING);
      if (newIp !== activeIp || !aliveOrConnecting) {
        p.ip = newIp;
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        connect(newIp);
      }
    },
  };
  connect(p.ip);
}

function discoverPhrozen() {
  try {
    const sock = dgram.createSocket('udp4');
    sock.bind(() => {
      try { sock.setBroadcast(true); } catch {}
      const probe = Buffer.from('M99999');
      sock.send(probe, 0, probe.length, 3000, '255.255.255.255');
      sock.send(probe, 0, probe.length, 3000, '192.168.1.255');
      for (const ip of [...new Set([...PHROZENS.map((p) => p.ip), ...getLanNeighbors()])]) {
        sock.send(probe, 0, probe.length, 3000, ip);
      }
    });
    sock.on('message', (buf) => {
      let msg;
      try { msg = JSON.parse(buf.toString()); } catch { return; }
      const d = msg.Data;
      if (!d?.MainboardID) return;
      const hit = PHROZENS.find((p) => p.mbid === d.MainboardID);
      if (hit) {
        const cur = printerState.get(hit.name);
        if (d.MachineName) cur.model = d.MachineName;
        if (d.MainboardIP) {
          cur.ip_address = d.MainboardIP;
          phrozenWorkers[hit.name]?.retarget(d.MainboardIP);
        }
      }
    });
    setTimeout(() => { try { sock.close(); } catch {} }, 2500);
  } catch {}
}

async function pollFormlabsLocal() {
  const cur = printerState.get(FORMLABS.name);
  const base = `http://127.0.0.1:${FORMLABS.preformPort}`;
  try {
    const r = await fetch(`${base}/devices/`, { signal: AbortSignal.timeout(2500) });
    if (!r.ok) throw new Error('not ok');
    const json = await r.json();
    const list = (Array.isArray(json) ? json : json.devices || json.printers || json.results || [])
      .filter((d) => String(d?.connection_type || '').toUpperCase() !== 'VIRTUAL');
    const target = list.find((d) => JSON.stringify(d).toLowerCase().includes('goofy')) || list[0];
    if (!target) {
      cur.live_status = 'OFFLINE';
      return;
    }
    cur.live_status = String(target.status || 'IDLE').toUpperCase();
    cur.ip_address = target.ip_address || FORMLABS.ip;
    if (typeof target.estimated_print_time_remaining_ms === 'number' && target.estimated_print_time_remaining_ms > 0) {
      cur.remaining_minutes = Math.floor(target.estimated_print_time_remaining_ms / 60000);
    } else {
      cur.remaining_minutes = null;
    }
    cur.current_job = cleanJobName(target.current_print_run?.name || target.print_run_name);
    if (target.tank_material_code) cur.resin_or_material = String(target.tank_material_code);
  } catch {
    // PreFormServer.exe not running locally
    cur.live_status = 'OFFLINE';
  }
}

export function startPrinterMonitor(onHeartbeatPush) {
  BAMBU_PRINTERS.forEach(startBambuWorker);
  PHROZENS.forEach(startPhrozenWorker);

  void discoverBambu();
  discoverPhrozen();
  void pollFormlabsLocal();

  setInterval(() => { void discoverBambu(); }, 45_000);
  setInterval(discoverPhrozen, 45_000);
  setInterval(() => { void pollFormlabsLocal(); }, 30_000);

  let lastSig = '';
  setInterval(() => {
    const snapshot = [...printerState.values()];
    const sig = JSON.stringify(snapshot);
    if (sig !== lastSig) {
      lastSig = sig;
      onHeartbeatPush?.(snapshot);
    }
  }, 8_000);

  // Also force a heartbeat refresh every 45s even when idle so timestamps stay fresh
  setInterval(() => {
    onHeartbeatPush?.([...printerState.values()]);
  }, 45_000);
}

export function getPrinterSnapshot() {
  return [...printerState.values()];
}
