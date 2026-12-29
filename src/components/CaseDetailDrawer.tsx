import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileBox,
  FolderOpen,
  History,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { protoService } from '@/services/protoService';
import {
  CATEGORY_META,
  type CasePriority,
  type CaseStatus,
  type ProtoCase,
} from '@/types/domain';
import { formatAddedTime, formatDisplayDate, formatFileSize, formatIstDateTime } from '@/utils/dates';
import { formatDentalBreakdown } from '@/utils/export';

interface Props {
  protoCase: ProtoCase | null;
  onClose: () => void;
}

export function CaseDetailDrawer({ protoCase, onClose }: Props) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [printer, setPrinter] = useState(protoCase?.printer_name ?? '');
  const [material, setMaterial] = useState(protoCase?.material_name ?? '');
  const [materialUsed, setMaterialUsed] = useState(
    protoCase?.material_used_amount ? String(protoCase.material_used_amount) : '',
  );
  const [assignedTo, setAssignedTo] = useState(protoCase?.assigned_to ?? '');
  const [priority, setPriority] = useState<CasePriority>(protoCase?.priority ?? 'normal');
  const [status, setStatus] = useState<CaseStatus>(protoCase?.status ?? 'logged');
  const [noteText, setNoteText] = useState('');
  const [reprintAdd, setReprintAdd] = useState(1);
  const [saving, setSaving] = useState(false);
  const [reprintCount, setReprintCount] = useState(protoCase?.reprint_count ?? 0);

  useEffect(() => {
    if (!protoCase) return;
    setPrinter(protoCase.printer_name ?? '');
    setMaterial(protoCase.material_name ?? '');
    setMaterialUsed(protoCase.material_used_amount ? String(protoCase.material_used_amount) : '');
    setAssignedTo(protoCase.assigned_to ?? '');
    setPriority(protoCase.priority ?? 'normal');
    setStatus(protoCase.status ?? 'logged');
    setNoteText('');
    setReprintCount(protoCase.reprint_count ?? 0);
  }, [protoCase]);

  const { data: files = [], isLoading: loadingFiles } = useQuery({
    queryKey: ['caseFiles', protoCase?.id],
    queryFn: () => (protoCase ? protoService.listCaseFiles(protoCase.id) : Promise.resolve([])),
    enabled: Boolean(protoCase),
  });

  const { data: notes = [] } = useQuery({
    queryKey: ['caseNotes', protoCase?.id],
    queryFn: () => (protoCase ? protoService.listCaseNotes(protoCase.id) : Promise.resolve([])),
    enabled: Boolean(protoCase),
  });

  const { data: printers = [] } = useQuery({
    queryKey: ['printers'],
    queryFn: () => protoService.listPrinters(),
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['protoProfiles'],
    queryFn: () => protoService.listProfiles(),
  });

  if (!protoCase) return null;

  const meta = CATEGORY_META[protoCase.category];
  const fdmPrinters = printers.filter((p) => p.technology === 'FDM' && p.working_mode !== 'disabled');
  const slaPrinters = printers.filter((p) => p.technology === 'SLA' && p.working_mode !== 'disabled');

  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      await protoService.updateCase(
        protoCase.id,
        {
          printer_name: printer || null,
          material_name: material || null,
          material_used_amount: materialUsed ? Number(materialUsed) : null,
          assigned_to: assignedTo || null,
          priority,
          status,
          notes: noteText.trim() || protoCase.notes,
        },
        profile,
        noteText.trim()
          ? { event_type: 'note', message: noteText.trim() }
          : undefined,
      );
      setNoteText('');
      await queryClient.invalidateQueries({ queryKey: ['cases'] });
      await queryClient.invalidateQueries({ queryKey: ['caseNotes', protoCase.id] });
    } finally {
      setSaving(false);
    }
  };

  const handleLogReprint = async () => {
    setSaving(true);
    try {
      const nextCount = reprintCount + reprintAdd;
      await protoService.updateCase(
        protoCase.id,
        {
          reprint_count: nextCount,
          status: 'reprint',
        },
        profile,
        {
          event_type: 'reprint',
          reprint_units: reprintAdd,
          message: noteText.trim() || `Logged ${reprintAdd} reprint unit(s)`,
        },
      );
      // protoCase is a snapshot, so logging twice in a row must build on the new count
      setReprintCount(nextCount);
      setStatus('reprint');
      setNoteText('');
      await queryClient.invalidateQueries({ queryKey: ['cases'] });
      await queryClient.invalidateQueries({ queryKey: ['caseNotes', protoCase.id] });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete case ${protoCase.case_name} (${protoCase.case_code})?`)) return;
    setSaving(true);
    try {
      await protoService.deleteCase(protoCase.id);
      await queryClient.invalidateQueries({ queryKey: ['cases'] });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl bg-surface h-full shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                {meta.shortLabel}
              </span>
              <span className="text-xs font-mono text-slate-500">{protoCase.case_code}</span>
              <span className="text-xs text-slate-500">· {formatDisplayDate(protoCase.case_date)}</span>
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 mt-1 truncate">
              {protoCase.client_name} — {protoCase.case_name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Summary Box */}
          <div className="rounded-2xl bg-canvas-soft border border-slate-200/80 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Parsed Output Summary
              </span>
              <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Auto-Logged
              </span>
            </div>
            <div className="text-base font-extrabold text-slate-900">{formatDentalBreakdown(protoCase)}</div>
            {protoCase.category === 'SLA_DENTAL' && (
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-xl bg-surface border border-slate-200/70 p-2">
                  <div className="text-[11px] text-slate-500">Lower Trays</div>
                  <div className="text-sm font-bold text-slate-900">{protoCase.lower_trays}</div>
                  {protoCase.lower_range && (
                    <div className="text-[11px] text-slate-500 truncate">{protoCase.lower_range}</div>
                  )}
                </div>
                <div className="rounded-xl bg-surface border border-slate-200/70 p-2">
                  <div className="text-[11px] text-slate-500">Upper Trays</div>
                  <div className="text-sm font-bold text-slate-900">{protoCase.upper_trays}</div>
                  {protoCase.upper_range && (
                    <div className="text-[11px] text-slate-500 truncate">{protoCase.upper_range}</div>
                  )}
                </div>
                <div className="rounded-xl bg-surface border border-slate-200/70 p-2">
                  <div className="text-[11px] text-slate-500">Template (T)</div>
                  <div className="text-sm font-bold text-sky-700">
                    {protoCase.template_count > 0 ? `${protoCase.template_count}T` : '0'}
                  </div>
                </div>
              </div>
            )}
            <div className="text-xs text-slate-500 flex items-center gap-1.5 pt-1 break-all">
              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
              <span>{protoCase.folder_path}</span>
            </div>
            {protoCase.last_file_added_at && (
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Newest file added {formatIstDateTime(protoCase.last_file_added_at)}</span>
              </div>
            )}
          </div>

          {/* Assignment & Tracking Fields */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Assigned Printer (FDM / SLA)
                </label>
                <select
                  value={printer}
                  onChange={(e) => {
                    const name = e.target.value;
                    setPrinter(name);
                    const hit = printers.find((p) => p.name === name);
                    if (hit?.default_material && !material) {
                      setMaterial(hit.default_material);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50"
                >
                  <option value="">Select printer...</option>
                  {slaPrinters.length > 0 && (
                    <optgroup label="SLA Printers">
                      {slaPrinters.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name} (SLA{p.model ? ` · ${p.model}` : ''})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {fdmPrinters.length > 0 && (
                    <optgroup label="FDM Printers">
                      {fdmPrinters.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name} (FDM{p.model ? ` · ${p.model}` : ''})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Assigned Operator</label>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50"
                >
                  <option value="">Unassigned</option>
                  {staff.filter((s) => s.is_active).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.staff_code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Material / Resin</label>
                <input
                  type="text"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="Dental Model, PLA+..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Used (mL / g)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={materialUsed}
                  onChange={(e) => setMaterialUsed(e.target.value)}
                  placeholder="e.g. 42.5"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as CasePriority)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Case Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CaseStatus)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50"
                >
                  <option value="logged">Logged (Done)</option>
                  <option value="printing">In Printing</option>
                  <option value="reprint">Reprint Required</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Quick Reprint Log (Current: {protoCase.reprint_count})
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={reprintAdd}
                    onChange={(e) => setReprintAdd(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 px-2.5 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleLogReprint}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Add Reprint
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Remarks / Failure Note</label>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={protoCase.notes || 'Optional note (e.g. tray 4 failed support, reprinted)...'}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveChanges}
                className="tv-btn-primary px-5 py-2 rounded-xl text-xs font-bold"
              >
                {saving ? 'Saving...' : 'Save Updates'}
              </button>
              {profile?.role === 'ADMIN' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Case
                </button>
              )}
            </div>
          </div>

          {/* Detected Files */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <FileBox className="w-3.5 h-3.5" />
                Files inside Folder ({files.length || protoCase.file_count})
              </h3>
            </div>
            {loadingFiles ? (
              <div className="text-xs text-slate-500 py-3">Loading file breakdown...</div>
            ) : files.length === 0 ? (
              <div className="text-xs text-slate-500 rounded-xl bg-slate-50 p-3 border border-slate-200">
                File-level rows appear automatically once synced from the folder watcher or browser folder import.
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {files.map((f) => (
                  <div key={f.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{f.file_name}</div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                        <span>{f.file_ext.toUpperCase()}</span>
                        <span>{formatFileSize(f.file_size_bytes)}</span>
                        {f.arch !== 'none' && <span className="capitalize">{f.arch}</span>}
                        {f.tray_number !== null && <span>#{f.tray_number}</span>}
                        {f.file_added_at && <span>Added {formatAddedTime(f.file_added_at)}</span>}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        f.part_kind === 'template'
                          ? 'bg-sky-100 text-sky-800'
                          : f.part_kind === 'archive'
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {f.part_kind === 'template' ? 'T' : f.part_kind}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Note History */}
          {notes.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                <History className="w-3.5 h-3.5" />
                Case Activity Notes
              </h3>
              <div className="space-y-2">
                {notes.map((n) => (
                  <div key={n.id} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">{n.author_name || 'Staff'}</span>
                      <span>{formatIstDateTime(n.created_at)}</span>
                    </div>
                    <div className="text-slate-800 mt-0.5 flex items-center gap-1.5">
                      {n.event_type === 'reprint' && <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                      <span>{n.message}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
