import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Cpu, Plus, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { protoService } from '@/services/protoService';
import type { ProtoCategory } from '@/types/domain';
import { formatIstDateTime } from '@/utils/dates';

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

  // Add Printer form
  const [printerName, setPrinterName] = useState('');
  const [printerTech, setPrinterTech] = useState<'FDM' | 'SLA'>('SLA');
  const [printerCat, setPrinterCat] = useState<ProtoCategory>('SLA_DENTAL');
  const [printerModel, setPrinterModel] = useState('');
  const [printerMsg, setPrinterMsg] = useState<string | null>(null);

  // Add Staff form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'STAFF' | 'ADMIN'>('STAFF');
  const [userMsg, setUserMsg] = useState<string | null>(null);
  const [userErr, setUserErr] = useState<string | null>(null);

  const handleAddPrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!printerName.trim()) return;
    await protoService.createPrinter({
      name: printerName,
      technology: printerTech,
      default_category: printerCat,
      model: printerModel,
    });
    setPrinterName('');
    setPrinterModel('');
    setPrinterMsg('Printer added.');
    await queryClient.invalidateQueries({ queryKey: ['printers'] });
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#040A2B]">Printers &amp; Prototyping Team</h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Manage 3D printers and Prototyping-only user accounts (isolated from TechVue Sales logins).
        </p>
      </div>

      {/* Printers Section */}
      <div className="tv-card p-5 space-y-4">
        <h2 className="text-sm font-bold text-[#040A2B] flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#0047B3]" />
          3D Printer Registry ({printers.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {printers.map((p) => {
            const st = (p.live_status || 'OFFLINE').toUpperCase();
            const isPrinting = ['PRINTING', 'RUNNING', 'PREPARE', 'BUSY'].includes(st);
            const isDone = ['FINISH', 'FINISHED', 'COMPLETED'].includes(st);
            return (
              <div key={p.id} className="rounded-xl border border-slate-200 p-4 bg-slate-50 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#040A2B]">{p.name}</div>
                    <div className="text-xs text-slate-500">
                      {p.technology} {p.model ? `· ${p.model}` : ''}
                      {p.ip_address ? ` · ${p.ip_address}` : ''}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isPrinting
                        ? 'bg-sky-100 text-sky-800'
                        : isDone
                          ? 'bg-emerald-100 text-emerald-800'
                          : st === 'OFFLINE'
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {st}
                  </span>
                </div>

                {p.current_job && (
                  <div className="text-xs font-medium text-slate-800 truncate" title={p.current_job}>
                    Job: {p.current_job}
                  </div>
                )}

                {(p.progress_pct !== null && p.progress_pct !== undefined && st !== 'OFFLINE') && (
                  <div className="space-y-1">
                    <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isDone ? 'bg-emerald-500' : 'bg-[#0047B3]'}`}
                        style={{ width: `${Math.min(100, Math.max(0, p.progress_pct))}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-600">
                      <span>
                        {p.progress_pct}%
                        {p.total_layers ? ` (Layer ${p.current_layer ?? 0}/${p.total_layers})` : ''}
                      </span>
                      <span>
                        {p.nozzle_temp ? `N${p.nozzle_temp}° / B${p.bed_temp ?? 0}°` : ''}
                        {p.remaining_minutes ? ` · ${p.remaining_minutes}m left` : ''}
                      </span>
                    </div>
                  </div>
                )}

                {p.last_telemetry_at && (
                  <div className="text-[10px] text-slate-400">
                    Live updated: {formatIstDateTime(p.last_telemetry_at)}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {isAdmin && (
          <form onSubmit={handleAddPrinter} className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              required
              value={printerName}
              onChange={(e) => setPrinterName(e.target.value)}
              placeholder="Printer Name (e.g. Phrozen 8K #2)"
              className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
            <select
              value={printerTech}
              onChange={(e) => setPrinterTech(e.target.value as 'FDM' | 'SLA')}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
            >
              <option value="SLA">SLA</option>
              <option value="FDM">FDM</option>
            </select>
            <select
              value={printerCat}
              onChange={(e) => setPrinterCat(e.target.value as ProtoCategory)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
            >
              <option value="SLA_DENTAL">Dental</option>
              <option value="SLA_JEWELLERY">Jewellery</option>
              <option value="SLA_NORMAL">Normal SLA</option>
              <option value="FDM">FDM</option>
            </select>
            <button type="submit" className="tv-btn-primary inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold">
              <Plus className="w-3.5 h-3.5" /> Add Printer
            </button>
            {printerMsg && <div className="sm:col-span-5 text-xs text-emerald-700">{printerMsg}</div>}
          </form>
        )}
      </div>

      {/* Team Section (Admin Only) */}
      {isAdmin && (
        <div className="tv-card p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#040A2B] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            Prototyping User Logins ({staff.length})
          </h2>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3 font-mono font-semibold">{u.staff_code}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{u.full_name}</td>
                    <td className="py-2.5 px-3 text-slate-600">{u.email}</td>
                    <td className="py-2.5 px-3">{u.role}</td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        disabled={u.id === profile?.id}
                        onClick={async () => {
                          await protoService.toggleUserActive(u.id, !u.is_active);
                          await queryClient.invalidateQueries({ queryKey: ['protoProfiles'] });
                        }}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleCreateUser} className="pt-2 border-t border-slate-100 space-y-3">
            <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" /> Add New Prototyping User
            </div>
            {userErr && <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg">{userErr}</div>}
            {userMsg && <div className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">{userMsg}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
              <div className="flex gap-2">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'STAFF' | 'ADMIN')}
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                >
                  <option value="STAFF">STAFF</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
                <button type="submit" className="flex-1 tv-btn-emerald px-3 py-2 rounded-xl text-xs font-semibold">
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
