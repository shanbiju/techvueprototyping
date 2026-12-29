import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Box, Cpu, Layers, Plus, ShieldCheck, Smile, Trash2, UserPlus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { protoService } from '@/services/protoService';
import type { ProtoCategory } from '@/types/domain';
import { formatIstDateTime } from '@/utils/dates';

const CARD_ACCENTS = [
  'bg-[#4B8DF8]',
  'bg-[#65C449]',
  'bg-[#EB5058]',
  'bg-[#F7B844]',
  'bg-indigo-500',
  'bg-teal-500',
];

export function PrintersStaffPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const { data: printers = [] } = useQuery({
    queryKey: ['printers'],
    queryFn: () => protoService.listPrinters(),
    refetchInterval: 10_000,
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['protoProfiles'],
    queryFn: () => protoService.listProfiles(),
    enabled: isAdmin,
  });

  // Add Printer state
  const [printerName, setPrinterName] = useState('');
  const [printerTech, setPrinterTech] = useState<'FDM' | 'SLA'>('SLA');
  const [printerCat, setPrinterCat] = useState<ProtoCategory>('SLA_DENTAL');
  const [printerModel, setPrinterModel] = useState('');
  const [printerIp, setPrinterIp] = useState('');
  const [printerMsg, setPrinterMsg] = useState<string | null>(null);
  const [printerErr, setPrinterErr] = useState<string | null>(null);

  // Add Staff state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'STAFF' | 'ADMIN'>('STAFF');
  const [userMsg, setUserMsg] = useState<string | null>(null);
  const [userErr, setUserErr] = useState<string | null>(null);

  const handleAddPrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrinterMsg(null);
    setPrinterErr(null);
    if (!printerName.trim()) return;
    try {
      await protoService.createPrinter({
        name: printerName,
        technology: printerTech,
        default_category: printerCat,
        model: printerModel,
        ip_address: printerIp,
      });
      setPrinterName('');
      setPrinterModel('');
      setPrinterIp('');
      setPrinterMsg('Printer added cleanly.');
      await queryClient.invalidateQueries({ queryKey: ['printers'] });
    } catch (err) {
      setPrinterErr(err instanceof Error ? err.message : 'Unable to add printer');
    }
  };

  const handleDeletePrinter = async (printerId: string, name: string) => {
    if (!window.confirm(`Remove printer "${name}"?`)) return;
    setPrinterMsg(null);
    setPrinterErr(null);
    try {
      await protoService.deletePrinter(printerId);
      setPrinterMsg(`Removed printer "${name}".`);
      await queryClient.invalidateQueries({ queryKey: ['printers'] });
    } catch (err) {
      setPrinterErr(err instanceof Error ? err.message : 'Failed to delete printer');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserMsg(null);
    setUserErr(null);
    try {
      const created = await protoService.createProtoUser({
        full_name: fullName,
        email,
        password,
        role,
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setUserMsg(`Created Prototyping login for ${created.email} (${created.staff_code})`);
      await queryClient.invalidateQueries({ queryKey: ['protoProfiles'] });
    } catch (err) {
      setUserErr(err instanceof Error ? err.message : 'Unable to create user');
    }
  };

  const handleDeleteUser = async (userId: string, userEmail: string) => {
    if (!window.confirm(`Remove Prototyping user "${userEmail}"? They will immediately lose access to TechVue Prototyping.`)) {
      return;
    }
    setUserMsg(null);
    setUserErr(null);
    try {
      await protoService.deleteProtoUser(userId);
      setUserMsg(`Removed user ${userEmail}.`);
      await queryClient.invalidateQueries({ queryKey: ['protoProfiles'] });
    } catch (err) {
      setUserErr(err instanceof Error ? err.message : 'Failed to remove user');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          Printers &amp; Prototyping Team
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Live FDM &amp; SLA telemetry, Admin printer controls, and Prototyping user accounts.
        </p>
      </div>

      {/* Printers Section */}
      <div className="tv-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#4B8DF8]" />
            3D Printer Registry ({printers.length})
          </h2>
          <span className="text-[11px] font-semibold text-slate-400">Live 10s auto-refresh</span>
        </div>

        {printerErr && <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl">{printerErr}</div>}
        {printerMsg && <div className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-xl">{printerMsg}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {printers.map((p, idx) => {
            const st = (p.live_status || 'OFFLINE').toUpperCase();
            const isPrinting = ['PRINTING', 'RUNNING', 'PREPARE', 'BUSY'].includes(st);
            const isDone = ['FINISH', 'FINISHED', 'COMPLETED', 'ONLINE', 'IDLE', 'READY'].includes(st);
            const isOff = st === 'OFFLINE';
            const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length];
            const Icon = p.technology === 'FDM' ? Box : p.name.startsWith('P') ? Smile : Layers;

            return (
              <div key={p.id} className="rounded-2xl border border-slate-100 p-4 bg-[#F8FAFC] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-2xl ${isOff ? 'bg-slate-300' : accent} text-white flex items-center justify-center shrink-0`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {p.technology} {p.model ? `· ${p.model}` : ''}
                        {p.ip_address ? ` · ${p.ip_address}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isPrinting
                          ? 'bg-blue-100 text-blue-700'
                          : isDone
                            ? 'bg-emerald-100 text-emerald-700'
                            : isOff
                              ? 'bg-slate-200 text-slate-500'
                              : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {st}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeletePrinter(p.id, p.name)}
                        title={`Delete ${p.name}`}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {p.current_job && (
                  <div className="text-xs font-semibold text-slate-800 truncate" title={p.current_job}>
                    {p.current_job}
                  </div>
                )}

                {p.progress_pct !== null && p.progress_pct !== undefined && !isOff && (
                  <div className="space-y-1">
                    <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isDone ? 'bg-[#65C449]' : 'bg-[#4B8DF8]'}`}
                        style={{ width: `${Math.min(100, Math.max(0, p.progress_pct))}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                      <span>
                        {p.progress_pct}%
                        {p.total_layers ? ` · Layer ${p.current_layer ?? 0}/${p.total_layers}` : ''}
                      </span>
                      <span>
                        {p.nozzle_temp ? `N${p.nozzle_temp}° / B${p.bed_temp ?? 0}°` : ''}
                        {p.remaining_minutes ? ` · ${p.remaining_minutes}m` : ''}
                      </span>
                    </div>
                  </div>
                )}

                {p.last_telemetry_at && (
                  <div className="text-[10px] text-slate-400">
                    Updated: {formatIstDateTime(p.last_telemetry_at)}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {isAdmin && (
          <form onSubmit={handleAddPrinter} className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <input
              type="text"
              required
              value={printerName}
              onChange={(e) => setPrinterName(e.target.value)}
              placeholder="Name (e.g. P4 or A1)"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            />
            <select
              value={printerTech}
              onChange={(e) => setPrinterTech(e.target.value as 'FDM' | 'SLA')}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="SLA">SLA</option>
              <option value="FDM">FDM</option>
            </select>
            <select
              value={printerCat}
              onChange={(e) => setPrinterCat(e.target.value as ProtoCategory)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="SLA_DENTAL">Dental</option>
              <option value="SLA_JEWELLERY">Jewellery</option>
              <option value="SLA_NORMAL">Normal SLA</option>
              <option value="FDM">FDM</option>
            </select>
            <input
              type="text"
              value={printerModel}
              onChange={(e) => setPrinterModel(e.target.value)}
              placeholder="Model (optional)"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            />
            <input
              type="text"
              value={printerIp}
              onChange={(e) => setPrinterIp(e.target.value)}
              placeholder="IP (optional)"
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            />
            <button type="submit" className="tv-btn-primary inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-bold">
              <Plus className="w-3.5 h-3.5" /> Add Printer
            </button>
          </form>
        )}
      </div>

      {/* Team Section (Admin Only) */}
      {isAdmin && (
        <div className="tv-card p-5 space-y-4">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#65C449]" />
            Prototyping User Logins ({staff.length})
          </h2>

          {userErr && <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl">{userErr}</div>}
          {userMsg && <div className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-xl">{userMsg}</div>}

          <div className="overflow-x-auto border border-slate-200/80 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((u) => {
                  const isSelf = u.id === profile?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-700">{u.staff_code}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{u.full_name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{u.email}</td>
                      <td className="py-2.5 px-3 font-semibold">{u.role}</td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={async () => {
                            await protoService.toggleUserActive(u.id, !u.is_active);
                            await queryClient.invalidateQueries({ queryKey: ['protoProfiles'] });
                          }}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold disabled:opacity-60 ${
                            u.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {u.is_active ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleDeleteUser(u.id, u.email)}
                          title={isSelf ? 'Cannot delete yourself' : `Remove ${u.email}`}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:pointer-events-none"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleCreateUser} className="pt-2 border-t border-slate-100 space-y-3">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-[#4B8DF8]" /> Add New Prototyping User
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
              <div className="flex gap-2">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'STAFF' | 'ADMIN')}
                  className="px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="STAFF">STAFF</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
                <button type="submit" className="flex-1 tv-btn-emerald px-3 py-2 rounded-xl text-xs font-bold">
                  Create
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
