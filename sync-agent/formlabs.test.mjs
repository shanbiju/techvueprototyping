import { describe, expect, it } from 'vitest';
import {
  createProgressTracker, findFormlabsPrinter, isPlaceholder, mapFormlabsStatus, preformEnv, readFormlabsDevice, resinName,
} from './formlabs.mjs';

// Captured from the real printer
const printing = {
  cartridge_data: { NONE: { cartridgeMaterialCode: 'NONE', cartridgeOriginalVolume_mL: 0 } },
  connection_type: 'WIFI',
  estimated_print_time_remaining_ms: 1850641.625388,
  id: 'Form4-GoofyPhoenix',
  product_name: 'Form 4B',
  status: 'Printing',
  tank_id: '045d2c02be1e90',
  tank_material_code: 'FLOPEN01',
};
const virtual = { connection_type: 'VIRTUAL', id: 'Form 4B', status: 'Virtual Printer' };

describe('Formlabs readings', () => {
  it('finds the real printer among the virtual ones', () => {
    expect(findFormlabsPrinter({ devices: [virtual, printing] }, 'form4-goofyphoenix')).toBe(printing);
    expect(findFormlabsPrinter({ devices: [virtual] }, 'Form4-GoofyPhoenix')).toBeNull();
  });

  it('reads status, time left and resin', () => {
    expect(readFormlabsDevice(printing)).toEqual({
      status: 'PRINTING', active: true, remainingMs: 1850641.625388, material: 'Open material',
    });
    expect(readFormlabsDevice({ status: 'Idle', estimated_print_time_remaining_ms: -1 }).remainingMs).toBeNull();
  });

  it('spots the reading sent before real data arrives', () => {
    expect(isPlaceholder({ status: 'Connected', tank_id: '' })).toBe(true);
    expect(isPlaceholder(printing)).toBe(false);
  });

  it('maps status wording and resin codes', () => {
    expect(mapFormlabsStatus('Ready to Print')).toBe('IDLE');
    expect(mapFormlabsStatus('Print Error')).toBe('ERROR');
    expect(mapFormlabsStatus('Paused')).toBe('PAUSE');
    expect(mapFormlabsStatus('Finished')).toBe('FINISH');
    expect(resinName('FLGPGR05')).toBe('Grey V5');
    expect(resinName('NONE')).toBeNull();
  });

  it('only gives progress for a print it saw start', () => {
    const joinedLate = createProgressTracker();
    expect(joinedLate({ active: true, remainingMs: 500 })).toBeNull();

    const track = createProgressTracker();
    track({ active: false, remainingMs: null });
    expect(track({ active: true, remainingMs: null })).toBeNull();
    expect(track({ active: true, remainingMs: 1000 })).toBe(0);
    expect(track({ active: true, remainingMs: 250 })).toBe(75);
    expect(track({ active: false, remainingMs: null })).toBeNull();
    expect(track({ active: true, remainingMs: 4000 })).toBe(0);
  });

  it('keeps private keys away from PreFormServer', () => {
    const env = preformEnv({ PATH: 'x', PROTO_SYNC_KEY: 's', BAMBU_ACCESS_CODE_H2D: 's', SUPABASE_ANON_KEY: 's' });
    expect(env).toEqual({ PATH: 'x', DISABLE_PREFORMSERVER_TELEMETRY: '1' });
  });
});
