/*
 * Tech Vue Mochi - Electron main process
 * Transparent frameless widget window + tray + all data workers.
 *
 * Setup:  install Node.js LTS ->  cd this folder ->  npm install  ->  npm start
 *
 * >>> TO FILL IN: FORMLABS_CLIENT_ID / FORMLABS_CLIENT_SECRET
 */
const { app, BrowserWindow, Tray, Menu, Notification, nativeImage, ipcMain, screen, nativeTheme } = require("electron");
const mqtt = require("mqtt");
const path = require("path");

// ------------------ CONFIG ------------------
const BAMBU_PRINTERS = [
  { name: "H2D", ip: "192.168.1.33", serial: "0948BB560301768", access_code: "2b9ae770" },
  { name: "X1C", ip: "192.168.1.37", serial: "00M09C441700066", access_code: "479158d1" },
];

// Phrozen resin printers via SDCP (Chitu 3.0) - live local status over WebSocket.
// Discovered by MainboardID (stable) so a changing IP doesn't matter.
const PHROZENS = [
  { name: "P1", mbid: "a84e2db7305e0100", ip: "192.168.1.50" },
  { name: "P2", mbid: "da85c91c16a60100", ip: "192.168.1.42" },
  { name: "P3", mbid: "9185b66685f00100", ip: "192.168.1.35" },
];
const SDCP_UDP_PORT = 3000;
const SDCP_WS_PORT = 3030;

// Formlabs: "local" uses PreFormServer (no Dashboard account needed).
// Download it from Formlabs' "API downloads and release notes" support page,
// extract to C:\mochi\PreFormServer, and this app auto-starts it.
const FORMLABS_MODE = "local";                 // "local" or "web"
const PREFORM_SERVER_PATH = "C:\\mochi\\PreFormServer\\PreFormServer.exe";
const PREFORM_PORT = 44388;
let FORMLABS_PRINTER_IP = "192.168.1.54";      // Form 4B IP - auto-refreshed via mDNS
// Formlabs Dashboard login - lets PreFormServer see printers registered to your
// account (needed on PCs where local network discovery is blocked). Same email/
// password you use for the Formlabs Dashboard / Phrozen... er, Formlabs GO app.
const FORMLABS_EMAIL = "PASTE_FORMLABS_EMAIL";
const FORMLABS_PASSWORD = "PASTE_FORMLABS_PASSWORD";
const FORMLABS_CLIENT_ID = "PASTE_CLIENT_ID";        // only used in "web" mode
const FORMLABS_CLIENT_SECRET = "PASTE_CLIENT_SECRET";
const FORMLABS_PRINTER_MATCH = "Form4-GoofyPhoenix";   // matches GoofyPhoenix / GoofyPheonix
const FORMLABS_POLL_MS = 60000;

const RAILRADAR_API_KEY = "rg_76b0444c94ef4538886a51f7a4887e66";
const TRAIN_NUMBER_WK  = "16306";   // Mon-Fri train
const TRAIN_NUMBER_SAT = "16792";   // Saturday train
const TRAIN_POLL_MS = 10 * 60000;
const TRAIN_START = [17, 30];       // weekdays: track from 5:30 PM
const TRAIN_START_SAT = [16, 0];    // Saturdays: track from 4:00 PM
const TRAIN_END = [23, 59];
const ALERT_STATION = "SHORANUR";   // notify on arrival (code SRR)
function trainNumber() { return new Date().getDay() === 6 ? TRAIN_NUMBER_SAT : TRAIN_NUMBER_WK; }

// Weather (Open-Meteo, free, no key).
const WEATHER_LAT = 10.5276, WEATHER_LON = 76.2144;   // Thrissur
const WEATHER_NAME = "Thrissur";                       // shown on the weather page
const WEATHER_POLL_MS = 30 * 60000;

const WIN_W = 372, WIN_H = 276;
// ---------------------------------------------

const state = {
  H2D: { st: "..." }, X1C: { st: "..." }, F4: { st: "..." },
  P1: { st: "..." }, P2: { st: "..." }, P3: { st: "..." },
  train: { st: "inactive" }, wx: { st: "loading" },
};
let win = null, tray = null, srrDay = null;

// ============ Helpers: ARP neighbors + Bambu TLS serial discovery ============
function getLanNeighbors() {
  try {
    const { execSync } = require("child_process");
    const out = execSync("arp -a", { encoding: "utf8", timeout: 3000 });
    const ips = [];
    for (const m of out.matchAll(/\b(192\.168\.\d+\.\d+)\b/g)) {
      const ip = m[1];
      if (!ip.endsWith(".255") && !ip.endsWith(".1") && !ips.includes(ip)) {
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
    const tls = require("tls");
    const sock = tls.connect(
      { host: ip, port, rejectUnauthorized: false, timeout: timeoutMs },
      () => {
        try {
          const cert = sock.getPeerCertificate();
          sock.destroy();
          resolve(cert && cert.subject && cert.subject.CN ? String(cert.subject.CN) : null);
        } catch {
          sock.destroy();
          resolve(null);
        }
      },
    );
    sock.setTimeout(timeoutMs, () => { try { sock.destroy(); } catch {} resolve(null); });
    sock.on("error", () => { try { sock.destroy(); } catch {} resolve(null); });
  });
}

// ============ Bambu via MQTT ============
const bambuHandles = {};

function bambuWorker(p) {
  let c = null;
  let pushTimer = null;
  let activeIp = p.ip;

  function startMqtt(targetIp) {
    activeIp = targetIp;
    if (pushTimer) { clearInterval(pushTimer); pushTimer = null; }
    if (c) { try { c.end(true); } catch {} c = null; }

    c = mqtt.connect(`mqtts://${targetIp}:8883`, {
      username: "bblp", password: p.access_code,
      rejectUnauthorized: false, reconnectPeriod: 12000,
      connectTimeout: 5000,
      clientId: "tvmochi-" + p.name + "-" + Math.random().toString(36).slice(2, 6),
    });

    const requestPushAll = () => {
      if (c && c.connected) {
        c.publish(`device/${p.serial}/request`,
          JSON.stringify({ pushing: { command: "pushall" } }));
      }
    };

    c.on("connect", () => {
      console.log(`[${p.name}] MQTT connected to ${targetIp}`);
      c.subscribe(`device/${p.serial}/report`);
      requestPushAll();
      if (pushTimer) clearInterval(pushTimer);
      pushTimer = setInterval(requestPushAll, 30000);
    });
    c.on("message", (_t, payload) => {
      let pr;
      try { pr = JSON.parse(payload).print; } catch { return; }
      if (!pr) return;
      const s = state[p.name];
      const map = { gcode_state: "st", mc_percent: "pc", mc_remaining_time: "min",
                    layer_num: "l", total_layer_num: "lt", subtask_name: "job",
                    gcode_file: "jobf",
                    nozzle_temper: "nt", bed_temper: "bt" };
      for (const [src, dst] of Object.entries(map))
        if (src in pr) s[dst] = pr[src];
      try {  // material + full AMS slot inventory (type + color)
        const ams = pr.ams;
        if (ams && Array.isArray(ams.ams)) {
          const slots = [];
          const tn = ams.tray_now !== undefined ? String(ams.tray_now) : null;
          for (const unit of ams.ams) {
            const base = parseInt(unit.id || 0) * 4;
            for (const tray of unit.tray || []) {
              const gid = base + parseInt(tray.id || 0);
              slots.push({
                id: gid,
                t: tray.tray_type || "",                 // "" = empty slot
                c: String(tray.tray_color || "").slice(0, 6),
                now: tn !== null && String(gid) === tn,
              });
            }
          }
          if (slots.length) s.ams = slots;
          if (tn === "254") {
            if (pr.vt_tray && pr.vt_tray.tray_type) s.mat = pr.vt_tray.tray_type;
          } else if (tn !== null && tn !== "255") {
            const hit = slots.find(x => String(x.id) === tn);
            if (hit && hit.t) s.mat = hit.t;
          }
        } else if (ams && ams.tray_now !== undefined) {
          const tn = String(ams.tray_now);
          if (tn === "254" && pr.vt_tray && pr.vt_tray.tray_type)
            s.mat = pr.vt_tray.tray_type;
        }
        if (pr.vt_tray && pr.vt_tray.tray_type)   // external spool info
          s.ext = { t: pr.vt_tray.tray_type,
                    c: String(pr.vt_tray.tray_color || "").slice(0, 6) };
      } catch {}
    });
    c.on("error", (e) => { console.log(`[${p.name}] MQTT error:`, e && e.message);
      state[p.name].st = "offline"; });
    c.on("offline", () => { console.log(`[${p.name}] MQTT offline`);
      state[p.name].st = "offline"; });
  }

  bambuHandles[p.name] = {
    retarget: (newIp) => {
      if (newIp && newIp !== activeIp) {
        console.log(`[${p.name}] IP updated ${activeIp} -> ${newIp}`);
        p.ip = newIp;
        startMqtt(newIp);
      }
    },
  };
  startMqtt(p.ip);
}

async function bambuDiscover() {
  const candidates = [...new Set([...BAMBU_PRINTERS.map(p => p.ip), ...getLanNeighbors()])];
  await Promise.all(candidates.map(async (ip) => {
    const cn = await probeTlsSerial(ip, 8883, 1200);
    if (!cn) return;
    const hit = BAMBU_PRINTERS.find(p => p.serial === cn);
    if (hit && hit.ip !== ip) {
      hit.ip = ip;
      if (bambuHandles[hit.name]) bambuHandles[hit.name].retarget(ip);
    }
  }));
}

// ============ Phrozen via SDCP (Chitu 3.0 WebSocket) ============
// Status codes seen: PrintInfo.Status 1=idle/complete-ish, 2/3/4=printing phases.
// CurrentStatus [1]=busy/printing. We map to friendly text + progress from layers.
function phrozenStatusText(printStatus, curStatus) {
  const cs = Array.isArray(curStatus) ? curStatus[0] : curStatus;
  const ps = printStatus;
  if (ps === undefined) return cs === 1 ? "BUSY" : "IDLE";
  // PrintInfo.Status: 1 ready, 2-4 printing/exposing/lifting, 8/9 done, 16 paused
  if ([2, 3, 4, 5, 6, 7].includes(ps)) return "PRINTING";
  if ([8, 9, 20].includes(ps)) return "FINISH";
  if (ps === 16) return "PAUSE";
  if (ps === 0 || ps === 1) return cs === 1 ? "PRINTING" : "IDLE";
  return cs === 1 ? "PRINTING" : "IDLE";
}

const phrozenHandles = {};

function phrozenWorker(p) {
  let ws = null, reconnectT = null, pollT = null, activeIp = p.ip;
  function setOffline() {
    const s = state[p.name];
    if (s) { s.st = "offline"; }
  }
  function sendStatusReq() {
    if (!ws || ws.readyState !== 1) return;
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
      old.on("error", () => {});
      if (old.readyState === 0) old.terminate();
      else old.close();
    } catch {}
  }
  function connect(targetIp) {
    activeIp = targetIp || p.ip;
    if (pollT) { clearInterval(pollT); pollT = null; }
    closeOldWs();
    let WS;
    try { WS = require("ws"); } catch { setOffline(); return; }
    try {
      ws = new WS(`ws://${activeIp}:${SDCP_WS_PORT}/websocket`,
                  { handshakeTimeout: 4000 });
    } catch { setOffline(); scheduleReconnect(); return; }

    ws.on("open", () => {
      console.log(`[${p.name}] SDCP WS connected to ${activeIp}`);
      sendStatusReq();
      if (pollT) clearInterval(pollT);
      pollT = setInterval(sendStatusReq, 5000);
    });
    ws.on("message", (buf) => {
      let msg;
      try { msg = JSON.parse(buf.toString()); } catch { return; }
      const st = msg.Status;
      if (!st) return;
      const pi = st.PrintInfo || {};
      const s = state[p.name] = state[p.name] || {};
      s.st = phrozenStatusText(pi.Status, st.CurrentStatus);
      if (pi.CurrentLayer !== undefined) s.l = pi.CurrentLayer;
      if (pi.TotalLayer !== undefined) s.lt = pi.TotalLayer;
      // progress % from ticks (time-accurate) with layer fallback
      if (pi.TotalTicks > 0 && pi.CurrentTicks !== undefined) {
        s.pc = Math.min(100, Math.max(0,
          Math.round(100 * pi.CurrentTicks / pi.TotalTicks)));
        // remaining seconds: ticks are ms on Chitu boards
        const remMs = pi.TotalTicks - pi.CurrentTicks;
        s.min = Math.max(0, Math.round(remMs / 60000));
      } else if (pi.TotalLayer > 0 && pi.CurrentLayer !== undefined) {
        s.pc = Math.round(100 * pi.CurrentLayer / pi.TotalLayer);
      }
      // clean filename: strip the slicer suffix, keep the model name
      if (pi.Filename) {
        let f = String(pi.Filename);
        f = f.replace(/\.ctb$/i, "").replace(/\.(stl|goo|cbddlp|pwmx)_.*$/i, "");
        f = f.split("/").pop().split("\\").pop();
        s.job = f.slice(0, 40);
      }
      if (p.model && !s.model) s.model = p.model;
    });
    ws.on("close", () => { if (pollT) { clearInterval(pollT); pollT = null; } scheduleReconnect(); });
    ws.on("error", () => { try { ws.close(); } catch {} });
  }
  function scheduleReconnect() {
    if (reconnectT) return;
    setOffline();
    reconnectT = setTimeout(() => { reconnectT = null; connect(p.ip); }, 8000);
  }
  phrozenHandles[p.name] = {
    retarget: (newIp) => {
      if (!newIp) return;
      const aliveOrConnecting = ws && (ws.readyState === 0 || ws.readyState === 1);
      if (newIp !== activeIp || !aliveOrConnecting) {
        console.log(`[${p.name}] IP updated ${activeIp} -> ${newIp}`);
        p.ip = newIp;
        if (reconnectT) { clearTimeout(reconnectT); reconnectT = null; }
        connect(newIp);
      }
    },
  };
  connect(p.ip);
}

// UDP discovery: refresh each Phrozen's IP by MainboardID (handles DHCP drift)
function phrozenDiscover() {
  try {
    const dgram = require("dgram");
    const sock = dgram.createSocket("udp4");
    sock.bind(() => {
      try { sock.setBroadcast(true); } catch {}
      const probe = Buffer.from("M99999");
      sock.send(probe, 0, probe.length, SDCP_UDP_PORT, "255.255.255.255");
      sock.send(probe, 0, probe.length, SDCP_UDP_PORT, "192.168.1.255");
      for (const ip of [...new Set([...PHROZENS.map(p => p.ip), ...getLanNeighbors()])]) {
        sock.send(probe, 0, probe.length, SDCP_UDP_PORT, ip);
      }
    });
    sock.on("message", (buf) => {
      let msg; try { msg = JSON.parse(buf.toString()); } catch { return; }
      const d = msg.Data;
      if (!d || !d.MainboardID) return;
      const hit = PHROZENS.find(p => p.mbid === d.MainboardID);
      if (hit) {
        if (d.MachineName) {
          hit.model = d.MachineName;
          (state[hit.name] = state[hit.name] || {}).model = d.MachineName;
        }
        if (d.MainboardIP && d.MainboardIP !== hit.ip) {
          hit.ip = d.MainboardIP;
        }
        if (phrozenHandles[hit.name]) {
          phrozenHandles[hit.name].retarget(d.MainboardIP || hit.ip);
        }
      }
    });
    setTimeout(() => { try { sock.close(); } catch {} }, 2500);
  } catch {}
}

// ============ Formlabs - LOCAL mode (PreFormServer) ============
function preformExePath() {
  const path = require("path"), fs = require("fs");
  // 1) bundled with the installed app (extraResources) -> resources/PreFormServer/
  try {
    if (app.isPackaged) {
      const bundled = path.join(process.resourcesPath, "PreFormServer", "PreFormServer.exe");
      if (fs.existsSync(bundled)) return bundled;
    } else {
      const dev = path.join(__dirname, "PreFormServer", "PreFormServer.exe");
      if (fs.existsSync(dev)) return dev;
    }
  } catch {}
  // 2) fallback: manual install location
  return PREFORM_SERVER_PATH;
}
function startPreformServer() {
  if (FORMLABS_MODE !== "local") return;
  try {
    const fs = require("fs");
    const exe = preformExePath();
    console.log("[Formlabs] looking for PreFormServer at:", exe);
    if (!fs.existsSync(exe)) {
      console.log("[Formlabs] PreFormServer.exe NOT FOUND. Put it at",
        PREFORM_SERVER_PATH, "or in a PreFormServer/ folder next to main.js");
      return;
    }
    console.log("[Formlabs] starting PreFormServer...");
    const { spawn } = require("child_process");
    const ps = spawn(exe, ["--port", String(PREFORM_PORT)],
                     { stdio: "ignore", cwd: require("path").dirname(exe) });
    ps.on("error", (e) => { console.log("[Formlabs] PreFormServer spawn error:", e.message); });
    app.on("before-quit", () => { try { ps.kill(); } catch {} });
  } catch (e) { console.log("[Formlabs] startPreformServer failed:", e.message); }
}

function deepFind(obj, pred, out = [], depth = 0) {
  if (obj && typeof obj === "object" && depth < 6)
    for (const [k, v] of Object.entries(obj)) {
      if (pred(k, v)) out.push([k, v]);
      if (v && typeof v === "object") deepFind(v, pred, out, depth + 1);
    }
  return out;
}
function resinName(code) {
  const c = String(code || "").toUpperCase().trim();
  if (!c) return "";
  const KNOWN = {
    FLGPBK04:"Black V4", FLGPBK05:"Black V5", FLGPGR04:"Grey V4",
    FLGPWH04:"White V4", FLGPCL04:"Clear V4", FLGPCL05:"Clear V5",
    FLTCLV01:"TrueCast", FLTCLV02:"TrueCast", FLTC0001:"TrueCast",
    FLTO2001:"Tough 2000 V1", FLTOTL05:"Tough V5",
    FLT15001:"Tough 1500 V1", FLT15002:"Tough 1500 V2",
    FLDUCL02:"Durable V2", FLDUCL03:"Durable V3",
    FLRGCL01:"Rigid 4000 V1", FLRG4KWH:"Rigid 4000",
    FLRG10WH:"Rigid 10K", FLRG10K1:"Rigid 10K V1",
    FLHTAM02:"High Temp V2", FLHTAM03:"High Temp V3",
    FLFLGR02:"Flexible 80A", FLFL8001:"Flexible 80A",
    FLELCL01:"Elastic 50A", FLEL5001:"Elastic 50A",
    FLDR1BL01:"Draft V1", FLDRBL04:"Draft V4",
    FLCABL01:"Castable V1", FLCWPU01:"Castable Wax",
    FLPRGR01:"Grey Pro", FLBMGR01:"BioMed",
  };
  if (KNOWN[c]) return KNOWN[c];
  const COL = { BK:"Black", WH:"White", GR:"Grey", CL:"Clear", AM:"Amber",
    BL:"Blue", TA:"Tan", BE:"Beige", RD:"Red", GN:"Green", OR:"Orange",
    YL:"Yellow", PU:"Purple", PK:"Pink", NA:"Natural", IV:"Ivory" };
  const FAM = { GP:"", RG:"Rigid", DU:"Durable", HT:"High Temp",
    FL:"Flexible", EL:"Elastic", DR:"Draft", CA:"Castable",
    CW:"Castable Wax", PR:"Pro", GY:"Grey Pro", BM:"BioMed", SL:"Silicone" };
  let m = c.match(/^FLGP([A-Z]{2})(\d{2})$/);
  if (m) return (COL[m[1]] || m[1]) + " V" + parseInt(m[2]);
  m = c.match(/^FL([A-Z]{2})([A-Z]{2})V?(\d{2})$/);
  if (m && FAM[m[1]] !== undefined) {
    const fam = FAM[m[1]], col = COL[m[2]] || "";
    return ((fam ? fam + " " : "") + col).trim() + " V" + parseInt(m[3]);
  }
  if (c.startsWith("FLTC")) return "TrueCast";
  if (c.startsWith("FLTO") || c.startsWith("FLT15") || c.startsWith("FLT20"))
    return "Tough";
  m = c.match(/^FL([A-Z]{2})/);
  if (m && FAM[m[1]]) return FAM[m[1]];
  return c;
}

function extractFL(p) {
  const info = { st: "?" };
  // status: exact field "status" (e.g. "Printing", "Idle", "Ready")
  if (typeof p.status === "string") info.st = p.status.toUpperCase();
  // time remaining: exact field, in ms (accurate). Printer sends no total/percent,
  // so we derive a progress fraction from peak-remaining seen (bar only, no number).
  const ms = p.estimated_print_time_remaining_ms;
  if (typeof ms === "number" && ms > 0) {
    info.min = Math.floor(ms / 60000);
    const printing = String(p.status || "").toUpperCase() === "PRINTING";
    if (printing) {
      const fs = require("fs"), path = require("path"), os = require("os");
      const f = path.join(os.homedir(), ".techvue_f4.json");
      let d = { total: 0 };
      try { d = { total: 0, ...JSON.parse(fs.readFileSync(f, "utf8")) }; } catch {}
      // new print if remaining jumped up >2 min; otherwise keep this print's baseline
      if (!d.total || ms > d.total + 120000) d.total = ms;
      try { fs.writeFileSync(f, JSON.stringify(d)); } catch {}
      if (d.total > 0)
        info.pc = Math.min(100, Math.max(0, Math.round(100 * (1 - ms / d.total))));
    }
  }
  // job name if present
  if (p.current_print_run && p.current_print_run.name)
    info.job = String(p.current_print_run.name).slice(0, 40);
  else if (p.print_run_name) info.job = String(p.print_run_name).slice(0, 40);
  // ---- consumables ----
  // resin (cartridge) material code lives in cartridge_data[*].cartridgeMaterialCode
  let cartCode = "", origVol = 0, dispVol = 0;
  if (p.cartridge_data && typeof p.cartridge_data === "object") {
    for (const cd of Object.values(p.cartridge_data)) {
      if (cd && cd.cartridgeMaterialCode) cartCode = cd.cartridgeMaterialCode;
      if (cd && typeof cd.cartridgeOriginalVolume_mL === "number")
        origVol = cd.cartridgeOriginalVolume_mL;
      if (cd && typeof cd.cartridgeEstimatedVolumeDispensed_mL === "number")
        dispVol = cd.cartridgeEstimatedVolumeDispensed_mL;
    }
  }
  if (cartCode) info.cart = resinName(cartCode);
  if (origVol > 0) info.cml = Math.max(0, Math.round(origVol - dispVol));
  // tank material
  if (p.tank_material_code) info.tank = resinName(p.tank_material_code);
  return info;
}
async function discoverFormlabsMdns() {
  return new Promise((resolve) => {
    try {
      const dgram = require("dgram");
      const sock = dgram.createSocket({ type: "udp4", reuseAddr: true });
      let foundIp = null;
      sock.on("message", (msg, rinfo) => {
        const str = msg.toString("utf8").replace(/[^\x20-\x7E]+/g, " ").toLowerCase();
        if (str.includes("formlabs") && str.includes("goofyphoenix")) {
          foundIp = rinfo.address;
        }
      });
      sock.on("error", () => { try { sock.close(); } catch {} resolve(null); });
      sock.bind(5353, () => {
        try { sock.addMembership("224.0.0.251"); } catch {}
        const q = Buffer.from(
          "000000000001000000000000" +
          "11" + Buffer.from("_formlabs_formule").toString("hex") +
          "04" + Buffer.from("_tcp").toString("hex") +
          "05" + Buffer.from("local").toString("hex") +
          "00000c0001",
          "hex"
        );
        try { sock.send(q, 0, q.length, 5353, "224.0.0.251"); } catch {}
      });
      setTimeout(() => { try { sock.close(); } catch {} resolve(foundIp); }, 1800);
    } catch {
      resolve(null);
    }
  });
}

function checkTcpPort(ip, port, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const net = require("net");
    const s = new net.Socket();
    let done = false;
    const end = (ok) => { if (!done) { done = true; try { s.destroy(); } catch {} resolve(ok); } };
    s.setTimeout(timeoutMs);
    s.once("connect", () => end(true));
    s.once("timeout", () => end(false));
    s.once("error", () => end(false));
    s.connect(port, ip);
  });
}

let flLoggedIn = false;
async function formlabsLocalPoll() {
  const discoveredIp = await discoverFormlabsMdns();
  if (discoveredIp && discoveredIp !== FORMLABS_PRINTER_IP) {
    console.log(`[Formlabs] mDNS updated IP ${FORMLABS_PRINTER_IP} -> ${discoveredIp}`);
    FORMLABS_PRINTER_IP = discoveredIp;
  }
  const base = `http://127.0.0.1:${PREFORM_PORT}`;
  // Log into Formlabs account once - makes Dashboard-registered printers visible
  // on PCs where local network discovery is blocked (per Formlabs Local API docs).
  if (!flLoggedIn && FORMLABS_EMAIL && !FORMLABS_EMAIL.startsWith("PASTE")) {
    for (const ep of ["/login/", "/login", "/api/login/"]) {
      try {
        const r = await fetch(base + ep, { method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ username: FORMLABS_EMAIL,
                                 password: FORMLABS_PASSWORD }) });
        if (r.ok) { flLoggedIn = true; break; }
      } catch {}
    }
  }
  // Access the device by name directly - documented to establish the connection
  // on a new PC / after an IP change.
  try { await fetch(`${base}/devices/${encodeURIComponent(FORMLABS_PRINTER_MATCH)}`); } catch {}
  // Discover the printer at its specific IP (the documented DiscoverAtSpecificIP method).
  // POST /discover-devices/ with { ip_address }. This is what registers a printer on a
  // new PC / after a DHCP change so it then appears in /devices/.
  if (FORMLABS_PRINTER_IP) {
    try {
      await fetch(`${base}/discover-devices/`, { method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ip_address: FORMLABS_PRINTER_IP, timeout_seconds: 8 }) });
    } catch {}
  }
  // also a broad discovery sweep as a fallback
  try {
    await fetch(`${base}/discover-devices/`, { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ timeout_seconds: 6 }) });
  } catch {}
  let anyResponse = false, info = null;
  for (const ep of ["/devices/", "/printers/", "/api/devices/", "/devices", "/printers"]) {
    try {
      const r = await fetch(base + ep);
      if (!r.ok) continue;
      anyResponse = true;
      let list = await r.json();
      if (!Array.isArray(list))
        list = list.devices || list.printers || list.results || [];
      if (!Array.isArray(list)) continue;
      // PreFormServer lists a VIRTUAL placeholder for every printer model - drop them
      list = list.filter(d =>
        String((d || {}).connection_type || "").toUpperCase() !== "VIRTUAL");
      if (!list.length) continue;
      const target = list.find(pr => JSON.stringify(pr).toLowerCase()
        .includes(FORMLABS_PRINTER_MATCH.toLowerCase()));
      if (target) { info = extractFL(target); break; }
      console.log("[Formlabs] real printers seen:", list.map(d =>
        (d.id||d.product_name||"?") + "@" + (d.ip_address||"?")).join(", ") || "none");
      info = { st: "not found (" + list.length + " real)" };
    } catch { /* server not up yet */ }
  }
  if (!info && !anyResponse) {
    const port35Alive = FORMLABS_PRINTER_IP ? await checkTcpPort(FORMLABS_PRINTER_IP, 35, 1000) : false;
    if (FORMLABS_CLIENT_ID && !FORMLABS_CLIENT_ID.startsWith("PASTE") &&
        FORMLABS_CLIENT_SECRET && !FORMLABS_CLIENT_SECRET.startsWith("PASTE")) {
      await formlabsPoll();
      return;
    }
    state.F4 = port35Alive
      ? { st: "ONLINE", job: `LAN ${FORMLABS_PRINTER_IP} (needs PreFormServer)` }
      : { st: "PreFormServer off" };
    return;
  }
  state.F4 = info || { st: anyResponse ? "no printers found" : "PreFormServer off" };
}

// ============ Formlabs - WEB mode (Dashboard) ============
let flTok = null, flExp = 0;
async function flToken() {
  if (flTok && Date.now() < flExp - 60000) return flTok;
  const r = await fetch("https://api.formlabs.com/developer/v1/o/token/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials",
      client_id: FORMLABS_CLIENT_ID, client_secret: FORMLABS_CLIENT_SECRET }),
  });
  const d = await r.json();
  flTok = d.access_token;
  flExp = Date.now() + (d.expires_in || 3600) * 1000;
  return flTok;
}
async function formlabsPoll() {
  let info = { st: "offline" };
  try {
    const tok = await flToken();
    const r = await fetch("https://api.formlabs.com/developer/v1/printers/",
      { headers: { Authorization: "bearer " + tok } });
    if (r.status === 401) { flTok = null; throw new Error("auth"); }
    let printers = await r.json();
    if (!Array.isArray(printers))
      printers = printers.results || printers.printers || [];
    let target = printers.find(pr =>
      JSON.stringify(pr).toLowerCase().includes(FORMLABS_PRINTER_MATCH.toLowerCase()))
      || printers[0];
    if (target) {
      const ps = target.printer_status || {};
      info = { st: String(ps.status || "?") };
      const run = ps.current_print_run || target.current_print_run || {};
      if (run && Object.keys(run).length) {
        if (run.name) info.job = String(run.name).slice(0, 40);
        if (run.material_name || run.material)
          info.mat = String(run.material_name || run.material).slice(0, 16);
        let prog = run.progress ?? run.percent_complete;
        if (prog !== undefined && prog !== null) {
          prog = parseFloat(prog);
          if (prog <= 1.001) prog *= 100;
          info.pc = Math.round(prog);
        }
        const ms = run.estimated_time_remaining_ms || run.print_time_remaining_ms;
        if (ms) info.min = Math.floor(ms / 60000);
      }
    }
  } catch (e) { info = { st: "err " + (e.name || "fetch") }; }
  state.F4 = info;
}

// ============ Weather (Open-Meteo) ============
async function weatherPoll() {
  try {
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${WEATHER_LAT}` +
      `&longitude=${WEATHER_LON}` +
      `&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&timezone=auto&forecast_days=1`);
    const d = await r.json();
    const c = d.current || {}, dy = d.daily || {};
    state.wx = {
      t: Math.round(c.temperature_2m),
      h: c.relative_humidity_2m,
      w: Math.round(c.wind_speed_10m),
      code: c.weather_code,
      hi: Math.round((dy.temperature_2m_max || [])[0]),
      lo: Math.round((dy.temperature_2m_min || [])[0]),
      rain: (dy.precipitation_probability_max || [])[0],
      loc: WEATHER_NAME,
      up: new Date().toTimeString().slice(0, 5),
    };
  } catch { state.wx = { st: "offline" }; }
}

// ============ Train (RailRadar) ============
function trainActive() {
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
  const start = n.getDay() === 6 ? TRAIN_START_SAT : TRAIN_START;
  return m >= start[0] * 60 + start[1]
      && m <= TRAIN_END[0] * 60 + TRAIN_END[1];
}
async function trainPoll() {
  if (!trainActive()) { state.train = { st: "inactive" }; return; }
  const info = { up: new Date().toTimeString().slice(0, 5) };
  try {
    const r = await fetch(
      `https://api.railradar.in/v1/trains/${trainNumber()}/live?haltsOnly=true`,
      { headers: { Authorization: "Bearer " + RAILRADAR_API_KEY } });
    const d = await r.json();
    if (d.success) {
      const data = d.data || {};
      info.st = data.status || "?";
      if (info.st === "running") {
        info.dm = data.delayMinutes || 0;
        const cur = data.currentLocation || {}, prv = data.previousHalt || {},
              nxt = data.nextHalt || {};
        info.pv = prv.stationCode || "";
        info.nx = nxt.stationCode || "";
        info.nn = (nxt.stationName || "").slice(0, 24);
        info.pr = parseFloat(cur.segmentProgress || 0);
        if (cur.speedKmh !== undefined) info.sp = Math.round(cur.speedKmh);
        for (const stop of data.route || [])
          if (stop.sequence === nxt.sequence) {
            const sa = stop.scheduledArrival || "";
            if (sa.length >= 16) info.eta = sa.slice(11, 16);
            if (stop.platform) info.pf = String(stop.platform);
            break;
          }
        const blob = [cur.stationCode, cur.stationName,
                      prv.stationCode, prv.stationName]
                      .map(x => String(x || "")).join(" ").toUpperCase();
        if (blob.split(/\s+/).includes("SRR") || blob.includes(ALERT_STATION)) {
          info.srr = 1;
          const today = new Date().toDateString();
          if (srrDay !== today) {
            srrDay = today;
            new Notification({ title: "Tech Vue Mochi",
              body: `Train ${trainNumber()} has reached Shoranur Junction!` }).show();
          }
        }
      }
    } else info.st = (d.error || {}).code || "api error";
  } catch (e) { info.st = "err fetch"; }
  state.train = info;
}

// ============ window + tray ============
const ICON_B64 = "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAzElEQVR4nO1WwQ2EMAyD083DaGzA6zZgNBaCb9WLHacEgUT9rWObNBEdho6OmzG2FE3LuqOz7TeHNGUyMz0TxiW0GEeC0ADInAlGa2Sh6N2qGp+rzK06qzt/AbLM1RBmB7LMFR0aoMa0rLu3FQoHBigLWeuQAeOUeuVZqANXQA5QfgG6U4VT46sGUEWjg/usK0CDkgE04OE1zOS5ASwhtufojAUyB0bdYQTGr4e0+W9oBfE41oY89z3gCUbQ/CI6GyTlTRgNk/UL73gPDhGLmgaeectMAAAAAElFTkSuQmCC";

const STRIP_W = 260, STRIP_H = 46;   // collapsed taskbar-widget strip size
function createWindow() {
  const disp = screen.getPrimaryDisplay();
  const { height: sh } = disp.workAreaSize;
  // start collapsed as a slim strip at the very bottom-left, against the taskbar
  win = new BrowserWindow({
    width: WIN_W, height: WIN_H,        // full canvas; content decides collapsed/expanded
    x: 8, y: sh - STRIP_H - 4,          // bottom-left corner
    transparent: true, frame: false, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, hasShadow: false,
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  win.loadFile("index.html");
  win.setAlwaysOnTop(true, "screen-saver");
  // begin in collapsed strip mode
  win.webContents.on("did-finish-load", () => positionCollapsed());
}

function positionCollapsed() {
  const { height: sh } = screen.getPrimaryDisplay().workAreaSize;
  win.setBounds({ x: 8, y: sh - STRIP_H - 4, width: STRIP_W, height: STRIP_H });
  win.webContents.send("dock-state", true);
}
function positionExpanded() {
  const { height: sh } = screen.getPrimaryDisplay().workAreaSize;
  win.setBounds({ x: 8, y: sh - WIN_H - 4, width: WIN_W, height: WIN_H });
  win.webContents.send("dock-state", false);
  win.setAlwaysOnTop(true, "screen-saver");
}

function isAutoStart() {
  try { return app.getLoginItemSettings().openAtLogin; } catch { return false; }
}
function setAutoStart(on) {
  try {
    app.setLoginItemSettings({
      openAtLogin: on,
      path: process.execPath,
      args: [],
    });
  } catch {}
}

function buildTrayMenu() {
  const show = () => { win.show(); win.setAlwaysOnTop(true, "screen-saver"); };
  return Menu.buildFromTemplate([
    { label: "Show", click: show },
    { type: "separator" },
    {
      label: "Start with Windows",
      type: "checkbox",
      checked: isAutoStart(),
      click: (item) => { setAutoStart(item.checked); },
    },
    { type: "separator" },
    { label: "Quit", click: () => { app.quit(); } },
  ]);
}

function createTray() {
  tray = new Tray(nativeImage.createFromDataURL("data:image/png;base64," + ICON_B64));
  tray.setToolTip("Tech Vue Mochi");
  tray.setContextMenu(buildTrayMenu());
  tray.on("click", () => { win.show(); expand();
    win.setAlwaysOnTop(true, "screen-saver"); });
}

app.whenReady().then(() => {
  nativeTheme.themeSource = "light";   // keep acrylic light even in system dark mode
  // enable "start with Windows" automatically on first launch (once)
  try {
    const fs = require("fs"), path = require("path"), os = require("os");
    const flag = path.join(os.homedir(), ".techvue_autostart_set");
    if (!fs.existsSync(flag)) {
      setAutoStart(true);
      fs.writeFileSync(flag, "1");
    }
  } catch {}
  createWindow();
  createTray();
  BAMBU_PRINTERS.forEach(bambuWorker);
  bambuDiscover();
  setInterval(bambuDiscover, 45000);
  phrozenDiscover();                       // find current IPs by MainboardID
  setTimeout(() => PHROZENS.forEach(phrozenWorker), 2600);  // then connect WS
  setInterval(phrozenDiscover, 45000);     // re-check IPs periodically
  startPreformServer();
  const flPoll = FORMLABS_MODE === "local" ? formlabsLocalPoll : formlabsPoll;
  setTimeout(flPoll, 10000);           // give PreFormServer time to boot
  setInterval(flPoll, FORMLABS_POLL_MS);
  trainPoll();    setInterval(trainPoll, TRAIN_POLL_MS);
  weatherPoll();  setInterval(weatherPoll, WEATHER_POLL_MS);
  setInterval(() => {
    if (win && !win.isDestroyed())
      win.webContents.send("state",
        { ...state, _train_no: trainNumber(), _train_on: trainActive() });
  }, 1000);
});

// ---- bottom-left taskbar widget: collapsed strip <-> full Mochi ----
let collapsed = true, animating = false;

function animateBounds(target, done) {
  if (animating) return;
  animating = true;
  const b = win.getBounds();
  const DURATION = 260;
  const t0 = Date.now();
  const iv = setInterval(() => {
    const t = Math.min(1, (Date.now() - t0) / DURATION);
    const e = t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2;
    win.setBounds({
      x: Math.round(b.x + (target.x - b.x) * e),
      y: Math.round(b.y + (target.y - b.y) * e),
      width: Math.round(b.width + (target.width - b.width) * e),
      height: Math.round(b.height + (target.height - b.height) * e),
    });
    if (t >= 1) { clearInterval(iv); animating = false; if (done) done(); }
  }, 8);
}

function collapse() {
  if (collapsed || animating) return;
  const { height: sh } = screen.getPrimaryDisplay().workAreaSize;
  win.webContents.send("dock-state", true);   // switch UI to strip first
  animateBounds({ x: 8, y: sh - STRIP_H - 4, width: STRIP_W, height: STRIP_H },
    () => { collapsed = true; });
}
function expand() {
  if (!collapsed || animating) return;
  const { height: sh } = screen.getPrimaryDisplay().workAreaSize;
  win.webContents.send("dock-state", false);   // reveal full UI as it grows
  animateBounds({ x: 8, y: sh - WIN_H - 4, width: WIN_W, height: WIN_H },
    () => { collapsed = false; win.setAlwaysOnTop(true, "screen-saver"); });
}

ipcMain.on("minimize", () => collapse());
ipcMain.on("undock", () => expand());
ipcMain.on("toggle-dock", () => { collapsed ? expand() : collapse(); });
ipcMain.on("quit", () => app.quit());
ipcMain.on("notify", (_e, title, body) =>
  new Notification({ title, body }).show());

app.on("window-all-closed", () => app.quit());
