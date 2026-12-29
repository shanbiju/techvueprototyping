import { useState } from 'react';
import { AlertTriangle, CheckCircle2, FolderSync, FolderUp, Laptop, Terminal } from 'lucide-react';
import { CONNECTION_META, isAgentAlive, useConnection } from '@/hooks/useConnection';
import { formatIstDateTime } from '@/utils/dates';
import { AddCaseModal } from '@/components/AddCaseModal';

export function SyncStatusPage() {
  const [importOpen, setImportOpen] = useState(false);

  const { state, devices, refetch } = useConnection();
  const isLoading = state === 'checking';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#040A2B]">Folder Sync Centre</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Zero-click background watcher on the production PC plus manual browser folder import.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          className="tv-btn-emerald inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
        >
          <FolderUp className="w-4 h-4" />
          Import Folder Now
        </button>
      </div>

      <div className="tv-card p-5 flex flex-wrap items-center gap-3">
        <span className={`w-3 h-3 rounded-full ${CONNECTION_META[state].dot}`} />
        <div className="flex-1 min-w-48">
          <div className="text-sm font-bold text-slate-900">{CONNECTION_META[state].label}</div>
          <div className="text-xs text-slate-600">{CONNECTION_META[state].detail}</div>
        </div>
        <button type="button" onClick={() => void refetch()} className="px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50">
          Check again
        </button>
      </div>

      {/* Registered Sync Computers */}
      <div className="tv-card p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#040A2B] flex items-center gap-2">
          <Laptop className="w-4 h-4 text-[#0047B3]" />
          Production PC Sync Agents
        </h2>
        {isLoading ? (
          <div className="text-xs text-slate-500">Checking devices...</div>
        ) : devices.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
            No Windows background sync agent has checked in yet. Register it once on the production PC below so{' '}
            <code className="bg-white px-1 py-0.5 rounded border">G:\Sreehari (May 2026)</code> syncs automatically on startup.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {devices.map((dev) => (
              <div key={dev.id} className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#040A2B]">{dev.computer_name}</span>
                  {isAgentAlive(dev) ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      <CheckCircle2 className="w-3 h-3" />
                      Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                      <AlertTriangle className="w-3 h-3" />
                      Not responding
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-600 font-mono truncate">{dev.watch_root}</div>
                <div className="text-xs text-slate-500 pt-1 space-y-0.5">
                  <div>Last check-in: {formatIstDateTime(dev.last_heartbeat_at)}</div>
                  <div>Last change synced: {formatIstDateTime(dev.last_sync_at)} ({dev.last_cases_count} cases)</div>
                </div>
                {dev.last_error && (
                  <div className="text-xs text-rose-700 bg-rose-50 p-2 rounded-lg mt-1">
                    {dev.last_error}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* One-time Windows Autostart Setup Guide */}
      <div className="tv-card p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#040A2B] flex items-center gap-2">
          <Terminal className="w-4 h-4 text-emerald-700" />
          One-Time Windows Background Sync Setup (No Script Needed While Opening Web App)
        </h2>
        <ol className="list-decimal list-inside text-xs text-slate-700 space-y-2 leading-relaxed">
          <li>
            Copy <code className="bg-slate-100 px-1.5 py-0.5 rounded">sync-agent\.env.example</code> to{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">sync-agent\.env</code> and set{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">PROTO_SYNC_KEY</code> matching your Supabase Edge Function secret.
          </li>
          <li>
            Run <code className="bg-slate-100 px-1.5 py-0.5 rounded">powershell -ExecutionPolicy Bypass -File sync-agent\install-autostart.ps1</code> once on the PC connected to <code className="bg-slate-100 px-1.5 py-0.5 rounded">G:\Sreehari (May 2026)</code>.
          </li>
          <li>
            From then on, Windows starts the silent watcher automatically at login — simply open the web app from anywhere and today&apos;s cases are already logged.
          </li>
        </ol>
        <div className="rounded-xl bg-slate-900 text-slate-100 p-3 text-xs font-mono flex items-center gap-2 overflow-x-auto">
          <FolderSync className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Watched roots: 1) FDM · 2) SLA · Dental · Jewellery (ZIP bundles skipped automatically)</span>
        </div>
      </div>

      <AddCaseModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}
