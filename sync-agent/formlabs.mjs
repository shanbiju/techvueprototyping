/**
 * Formlabs Form 4B readings, taken from PreFormServer's local API (v1.0.0-alpha.2).
 * PreFormServer reports status, time left and resin, but no job name, layer or percentage.
 */

const COLORS = { BK: 'Black', WH: 'White', GR: 'Grey', CL: 'Clear' };

export function resinName(code) {
  const c = String(code || '').toUpperCase().trim();
  if (!c || c === 'NONE' || c === 'UNKNOWN') return null;
  if (c.startsWith('FLOPEN')) return 'Open material';
  const general = c.match(/^FLGP([A-Z]{2})(\d{2})$/);
  if (general && COLORS[general[1]]) return `${COLORS[general[1]]} V${Number(general[2])}`;
  return c;
}

/** Maps Formlabs wording onto the statuses the web app already understands. */
export function mapFormlabsStatus(raw) {
  const s = String(raw || '').toLowerCase().trim();
  if (!s) return 'ONLINE';
  if (/error|fail|abort|cancel/.test(s)) return 'ERROR';
  if (/paus/.test(s)) return 'PAUSE';
  if (/finish|complete/.test(s)) return 'FINISH';
  if (/^(idle|ready)/.test(s)) return 'IDLE';
  if (/heat|fill|coat|prepar/.test(s)) return 'PREPARE';
  if (/^printing/.test(s)) return 'PRINTING';
  if (s === 'connected') return 'ONLINE';
  return s.toUpperCase().slice(0, 40);
}

/** Picks our printer, ignoring the virtual printer PreFormServer lists for every model. */
export function findFormlabsPrinter(json, serial) {
  const list = Array.isArray(json) ? json : json?.devices || [];
  const real = list.filter((d) => d && String(d.connection_type || '').toUpperCase() !== 'VIRTUAL');
  return real.find((d) => String(d.id || '').toLowerCase() === serial.toLowerCase()) || null;
}

/** Just after connecting, PreFormServer says "Connected" until the first real reading arrives. */
export const isPlaceholder = (d) => String(d?.status || '').toLowerCase() === 'connected' && !d.tank_id;

export function readFormlabsDevice(d) {
  const ms = d.estimated_print_time_remaining_ms;
  const status = mapFormlabsStatus(d.status);
  const active = ['PRINTING', 'PREPARE', 'PAUSE'].includes(status);
  const cartridges = Object.values(d.cartridge_data || {}).map((c) => resinName(c?.cartridgeMaterialCode));
  return {
    status,
    active,
    remainingMs: active && typeof ms === 'number' && ms > 0 ? ms : null,
    material: cartridges.find(Boolean) || resinName(d.tank_material_code),
  };
}

/**
 * Works out progress from the time left. Only possible when the start of the print was seen;
 * joining halfway through gives null rather than a made-up percentage.
 */
export function createProgressTracker() {
  let wasActive = null;
  let totalMs = null;
  return ({ active, remainingMs }) => {
    if (!active) {
      wasActive = false;
      totalMs = null;
      return null;
    }
    const started = wasActive === false;
    wasActive = true;
    if (remainingMs === null) {
      // The estimate can arrive a little after the print starts
      if (started) wasActive = false;
      return null;
    }
    if (started) totalMs = remainingMs;
    if (totalMs === null) return null;
    totalMs = Math.max(totalMs, remainingMs);
    return Math.min(99, Math.max(0, Math.round(100 * (1 - remainingMs / totalMs))));
  };
}

/** PreFormServer has no use for this agent's keys, so they are left out of its environment. */
export function preformEnv(env) {
  const clean = Object.fromEntries(
    Object.entries(env).filter(([k]) => !/^(PROTO_|SUPABASE_|BAMBU_|FORMLABS_)/i.test(k)),
  );
  return { ...clean, DISABLE_PREFORMSERVER_TELEMETRY: '1' };
}
