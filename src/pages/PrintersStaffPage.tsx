import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Cpu,
  Layers,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Trash2,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { protoService } from '@/services/protoService';
import {
  CATEGORY_META,
  type PrinterWorkingMode,
  type ProtoCategory,
  type ProtoPrinter,
} from '@/types/domain';
import { formatIstDateTime } from '@/utils/dates';
import { formatRemaining, getLiveStatus, groupPrinters } from '@/utils/printers';
import { PrinterGroupHeader } from '@/components/PrinterGroups';

const CARD_ACCENTS = [
  'bg-[#4B8DF8]',
  'bg-[#65C449]',
  'bg-[#EB5058]',
  'bg-[#F7B844]',
  'bg-indigo-500',
  'bg-teal-500',
];

const ALL_CATEGORIES: ProtoCategory[] = ['SLA_DENTAL', 'SLA_JEWELLERY', 'FDM', 'SLA_NORMAL'];

const WORKING_MODE_META: Record<PrinterWorkingMode, { label: string; cls: string }> = {
  auto: { label: 'Auto Live', cls: 'bg-slate-100 text-slate-700' },
  active: { label: 'Active Shift', cls: 'bg-emerald-100 text-emerald-700' },
  maintenance: { label: 'Maintenance', cls: 'bg-amber-100 text-amber-800' },
  disabled: { label: 'Disabled', cls: 'bg-rose-100 text-rose-700' },
};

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
  });

  // Add Printer form state
  const [printerName, setPrinterName] = useState('');
  const [printerTech, setPrinterTech] = useState<'FDM' | 'SLA'>('SLA');
  const [printerCat, setPrinterCat] = useState<ProtoCategory>('SLA_DENTAL');
  const [printerModel, setPrinterModel] = useState('');
  const [printerIp, setPrinterIp] = useState('');
  const [printerMat, setPrinterMat] = useState('');
  const [printerMsg, setPrinterMsg] = useState<string | null>(null);
  const [printerErr, setPrinterErr] = useState<string | null>(null);

  // Edit/Assign Printer modal state
  const [editingPrinter, setEditingPrinter] = useState<ProtoPrinter | null>(null);
  const [editTech, setEditTech] = useState<'FDM' | 'SLA'>('SLA');
  const [editCats, setEditCats] = useState<ProtoCategory[]>([]);
  const [editMode, setEditMode] = useState<PrinterWorkingMode>('auto');
  const [editStaffId, setEditStaffId] = useState<string>('');
  const [editMat, setEditMat] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editIp, setEditIp] = useState('');
  const [editSerial, setEditSerial] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Add Staff form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'STAFF' | 'ADMIN'>('STAFF');
  const [userMsg, setUserMsg] = useState<string | null>(null);
  const [userErr, setUserErr] = useState<string | null>(null);

  const openEditPrinter = (p: ProtoPrinter) => {
    setEditingPrinter(p);
    setEditTech(p.technology);
    const fallbackCat: ProtoCategory = p.technology === 'FDM' ? 'FDM' : 'SLA_DENTAL';
    const initialCats: ProtoCategory[] =
      p.assigned_categories && p.assigned_categories.length > 0
        ? p.assigned_categories
        : p.default_category
          ? [p.default_category]
          : [fallbackCat];
    setEditCats(initialCats);
    setEditMode(p.working_mode || 'auto');
    setEditStaffId(p.assigned_staff_id || '');
    setEditMat(p.default_material || '');
    setEditModel(p.model || '');
    setEditIp(p.ip_address || '');
    setEditSerial(p.serial_or_id || '');
    setEditNotes(p.notes || '');
  };

  const toggleEditCat = (cat: ProtoCategory) => {
    setEditCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handleSavePrinterAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrinter) return;
    setSavingEdit(true);
    setPrinterErr(null);
    setPrinterMsg(null);
    try {
      const finalCats: ProtoCategory[] =
        editCats.length > 0 ? editCats : [editTech === 'FDM' ? 'FDM' : 'SLA_DENTAL'];
      await protoService.updatePrinter(editingPrinter.id, {
        technology: editTech,
        default_category: finalCats[0],
        assigned_categories: finalCats,
        working_mode: editMode,
        assigned_staff_id: editStaffId || null,
        default_material: editMat.trim() || null,
        model: editModel.trim() || null,
        ip_address: editIp.trim() || null,
        serial_or_id: editSerial.trim() || null,
        notes: editNotes.trim() || null,
      });
      setPrinterMsg(`Updated working assignment for ${editingPrinter.name} (${editTech}).`);
      setEditingPrinter(null);
      await queryClient.invalidateQueries({ queryKey: ['printers'] });
    } catch (err) {
      setPrinterErr(err instanceof Error ? err.message : 'Failed to update printer');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickTechSwitch = async (p: ProtoPrinter, newTech: 'FDM' | 'SLA') => {
    setPrinterErr(null);
    try {
      const defaultCat: ProtoCategory = newTech === 'FDM' ? 'FDM' : 'SLA_DENTAL';
      await protoService.updatePrinter(p.id, {
        technology: newTech,
        default_category: defaultCat,
        assigned_categories: [defaultCat],
      });
      await queryClient.invalidateQueries({ queryKey: ['printers'] });
    } catch (err) {
      setPrinterErr(err instanceof Error ? err.message : 'Failed to switch working type');
    }
  };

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
        assigned_categories: [printerCat],
        default_material: printerMat,
        model: printerModel,
        ip_address: printerIp,
      });
      setPrinterName('');
      setPrinterModel('');
      setPrinterIp('');
      setPrinterMat('');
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
      const { profile: created, existingAccount } = await protoService.createProtoUser({
        full_name: fullName,
        email,
        password,
        role,
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setUserMsg(
        existingAccount
          ? `${created.email} (${created.staff_code}) already had a TechVue login and now has Prototyping access. Their existing password still applies.`
          : `Created Prototyping login for ${created.email} (${created.staff_code})`,
      );
      await queryClient.invalidateQueries({ queryKey: ['protoProfiles'] });
    } catch (err) {
      setUserErr(err instanceof Error ? err.message : 'Unable to create user');
    }
  };

  const handleDeleteUser = async (userId: string, userEmail: string) => {
    if (
      !window.confirm(
        `Remove Prototyping user "${userEmail}"? They will immediately lose access to TechVue Prototyping.`,
      )
    ) {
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

  const staffNameById = new Map(staff.map((s) => [s.id, s.full_name]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          Printers &amp; Prototyping Team
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Assign each printer as FDM or SLA, link departments &amp; operators, monitor live status, and manage Prototyping staff.
        </p>
      </div>

      {/* Printers Section */}
      <div className="tv-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#4B8DF8]" />
            3D Printer Registry &amp; Assignments ({printers.length})
          </h2>
          <span className="text-[11px] font-semibold text-slate-400">Live 10s auto-refresh</span>
        </div>

        {printerErr && <div className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl">{printerErr}</div>}
        {printerMsg && <div className="text-xs text-emerald-700 bg-emerald-50 p-2.5 rounded-xl">{printerMsg}</div>}

        {groupPrinters(printers).map((group) => (
          <section key={group.technology} className="space-y-3 pt-4 border-t border-slate-100 first-of-type:border-t-0 first-of-type:pt-0">
            <PrinterGroupHeader group={group} />
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {group.printers.map((p, idx) => {
                const st = getLiveStatus(p);
                const isPrinting = ['PRINTING', 'RUNNING', 'PREPARE', 'BUSY'].includes(st);
                const isDone = ['FINISH', 'FINISHED', 'COMPLETED', 'ONLINE', 'IDLE', 'READY'].includes(st);
                const isOff = st === 'OFFLINE';
                const mode = p.working_mode || 'auto';
                const modeMeta = WORKING_MODE_META[mode];
                const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length];
                const Icon = p.technology === 'FDM' ? Box : p.name.startsWith('P') ? Smile : Layers;
                const assignedCats =
                  p.assigned_categories && p.assigned_categories.length > 0
                    ? p.assigned_categories
                    : p.default_category
                      ? [p.default_category]
                      : [];

                return (
                  <div key={p.id} className="rounded-2xl border border-slate-100 p-4 bg-canvas-soft space-y-3 flex flex-col justify-between">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-2xl ${
                              mode === 'maintenance'
                                ? 'bg-amber-500'
                                : isOff
                                  ? 'bg-slate-300'
                                  : accent
                            } text-white flex items-center justify-center shrink-0`}
                          >
                            {mode === 'maintenance' ? <Wrench className="w-4 h-4" /> : <Icon className="w-5 h-5" />}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 truncate">{p.name}</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {p.model || 'Standard'}
                              {p.ip_address ? ` · ${p.ip_address}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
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
                            <>
                              <button
                                type="button"
                                onClick={() => openEditPrinter(p)}
                                title={`Assign & configure ${p.name}`}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-[#4B8DF8] hover:bg-blue-50 transition-colors"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePrinter(p.id, p.name)}
                                title={`Delete ${p.name}`}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Assigned Mode / Departments / Operator Tags */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${modeMeta.cls}`}>
                          {modeMeta.label}
                        </span>
                        {assignedCats.map((cat) => (
                          <span
                            key={cat}
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${CATEGORY_META[cat].badgeClass}`}
                          >
                            {CATEGORY_META[cat].shortLabel}
                          </span>
                        ))}
                        {p.assigned_staff_id && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface border border-slate-200 text-slate-700">
                            Op: {staffNameById.get(p.assigned_staff_id) || 'Assigned'}
                          </span>
                        )}
                        {p.default_material && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-surface border border-slate-200 text-slate-600">
                            {p.default_material}
                          </span>
                        )}
                      </div>

                      {p.current_job && (
                        <div className="text-xs font-semibold text-slate-800 truncate" title={p.current_job}>
                          {p.current_job}
                        </div>
                      )}

                      {p.progress_pct == null && !isOff && formatRemaining(p.remaining_minutes) && (
                        <div className="text-[11px] font-semibold text-slate-500">{formatRemaining(p.remaining_minutes)}</div>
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
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400">
                        {p.last_telemetry_at ? `Updated ${formatIstDateTime(p.last_telemetry_at)}` : 'Ready'}
                      </span>
                      {isAdmin && (
                        <div className="inline-flex rounded-lg bg-surface border border-slate-200 p-0.5">
                          <button
                            type="button"
                            onClick={() => handleQuickTechSwitch(p, 'FDM')}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition-colors ${
                              p.technology === 'FDM' ? 'bg-emerald-500 text-white' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            FDM
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickTechSwitch(p, 'SLA')}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-md transition-colors ${
                              p.technology === 'SLA' ? 'bg-[#4B8DF8] text-white' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            SLA
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {/* Add New Printer (Admin) */}
        {isAdmin && (
          <form onSubmit={handleAddPrinter} className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-xs font-bold text-slate-700">Add Printer</div>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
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
                onChange={(e) => {
                  const tech = e.target.value as 'FDM' | 'SLA';
                  setPrinterTech(tech);
                  setPrinterCat(tech === 'FDM' ? 'FDM' : 'SLA_DENTAL');
                }}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="SLA">Working as SLA</option>
                <option value="FDM">Working as FDM</option>
              </select>
              <select
                value={printerCat}
                onChange={(e) => setPrinterCat(e.target.value as ProtoCategory)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="SLA_DENTAL">Dental SLA</option>
                <option value="SLA_JEWELLERY">Jewellery SLA</option>
                <option value="SLA_NORMAL">Normal SLA</option>
                <option value="FDM">FDM Printing</option>
              </select>
              <input
                type="text"
                value={printerModel}
                onChange={(e) => setPrinterModel(e.target.value)}
                placeholder="Model (e.g. Phrozen)"
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                value={printerMat}
                onChange={(e) => setPrinterMat(e.target.value)}
                placeholder="Default Material/Resin"
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={printerIp}
                  onChange={(e) => setPrinterIp(e.target.value)}
                  placeholder="IP"
                  className="w-24 px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
                <button type="submit" className="flex-1 tv-btn-primary inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-bold">
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>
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

      {/* Admin Printer Assignment Modal */}
      {editingPrinter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs" onClick={() => setEditingPrinter(null)} />
          <div className="relative z-10 w-full max-w-lg bg-surface rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Assign Printer: {editingPrinter.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Configure FDM/SLA working mode, departments, material &amp; operator
                </p>
              </div>
              <button type="button" onClick={() => setEditingPrinter(null)} className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePrinterAssignment} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Working Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['FDM', 'SLA'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setEditTech(t)}
                      className={`py-2.5 rounded-2xl text-xs font-extrabold border transition-all ${
                        editTech === t
                          ? t === 'FDM'
                            ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm'
                            : 'bg-[#4B8DF8] text-white border-[#4B8DF8] shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Working as {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Assigned Work Departments (Multi-Select)
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_CATEGORIES.map((cat) => {
                    const active = editCats.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleEditCat(cat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                          active
                            ? 'bg-inverse text-white border-inverse'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {CATEGORY_META[cat].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Operational Mode</label>
                  <select
                    value={editMode}
                    onChange={(e) => setEditMode(e.target.value as PrinterWorkingMode)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="auto">Auto Live Telemetry</option>
                    <option value="active">Active Shift</option>
                    <option value="maintenance">Under Maintenance</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Assigned Operator</label>
                  <select
                    value={editStaffId}
                    onChange={(e) => setEditStaffId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="">Unassigned (Any Staff)</option>
                    {staff.filter((s) => s.is_active).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.staff_code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Default Resin / Filament</label>
                  <input
                    type="text"
                    value={editMat}
                    onChange={(e) => setEditMat(e.target.value)}
                    placeholder="e.g. Dental Model Resin, PLA+"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Printer Model</label>
                  <input
                    type="text"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    placeholder="e.g. Sonic Mighty Revo 16K"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">LAN IP Address</label>
                  <input
                    type="text"
                    value={editIp}
                    onChange={(e) => setEditIp(e.target.value)}
                    placeholder="192.168.1.x"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Serial / MainboardID</label>
                  <input
                    type="text"
                    value={editSerial}
                    onChange={(e) => setEditSerial(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional maintenance or bay note"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPrinter(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="tv-btn-primary px-5 py-2 rounded-xl text-xs font-bold"
                >
                  {savingEdit ? 'Saving...' : 'Save Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
