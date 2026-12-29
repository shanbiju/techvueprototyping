import React, { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FolderUp, Plus, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { protoService } from '@/services/protoService';
import type { ProtoCategory } from '@/types/domain';
import { buildCasesFromFileList, type RawFileEntry } from '@/utils/caseParser';
import { getIstTodayKey } from '@/utils/dates';

const DEFAULT_WATCH_ROOT = 'G:\\Sreehari (May 2026)';

interface Props {
  open: boolean;
  onClose: () => void;
  defaultCategory?: ProtoCategory;
  defaultDate?: string;
}

export function AddCaseModal({ open, onClose, defaultCategory = 'SLA_DENTAL', defaultDate }: Props) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<'folder' | 'manual'>('folder');
  const [category, setCategory] = useState<ProtoCategory>(defaultCategory);
  const [clientName, setClientName] = useState('');
  const [caseName, setCaseName] = useState('');
  const [caseDate, setCaseDate] = useState(defaultDate || getIstTodayKey());
  const [lowerTrays, setLowerTrays] = useState(0);
  const [upperTrays, setUpperTrays] = useState(0);
  const [templateCount, setTemplateCount] = useState(0);
  const [totalUnits, setTotalUnits] = useState(1);
  const [printerName, setPrinterName] = useState('');
  const [materialName, setMaterialName] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFolderPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const entries: RawFileEntry[] = [];
      let rootName = 'Selected Folder';
      for (const file of Array.from(fileList)) {
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const parts = rel.split('/');
        if (parts.length > 1) {
          rootName = parts[0];
        }
        // If user picked "Sreehari (May 2026)", strip the top folder name; if user picked "Dental" directly, keep it
        const lowerFirst = parts[0]?.toLowerCase() ?? '';
        const isTopCategory =
          lowerFirst === 'dental' ||
          lowerFirst === 'jewellery' ||
          lowerFirst === '1) fdm' ||
          lowerFirst === '2) sla';
        const normalizedRel = isTopCategory ? rel : parts.slice(1).join('/');
        if (!normalizedRel) continue;
        entries.push({
          relativePath: normalizedRel,
          sizeBytes: file.size,
          modifiedAt: new Date(file.lastModified).toISOString(),
        });
      }

      // Picking e.g. only "Dental" must give the same paths as the sync agent, or every case is duplicated
      const pickedCategory = /^(dental|jewellery|1\) fdm|2\) sla)$/i.test(rootName);
      const parsed = buildCasesFromFileList(pickedCategory ? DEFAULT_WATCH_ROOT : `G:\\${rootName}`, entries);
      if (parsed.length === 0) {
        setError(
          'No matching FDM / Normal SLA / Dental / Jewellery folders were found. Pick the "Sreehari (May 2026)" folder or one of Dental, Jewellery, 1) FDM, or 2) SLA.',
        );
        return;
      }

      // Upload in chunks of 30
      let totalUpserted = 0;
      for (let i = 0; i < parsed.length; i += 30) {
        const res = await protoService.importParsedCases(parsed.slice(i, i + 30));
        totalUpserted += res.upserted;
      }
      await queryClient.invalidateQueries({ queryKey: ['cases'] });
      setFeedback(`Imported and auto-logged ${totalUpserted} case(s) from "${rootName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Folder import failed');
    } finally {
      setBusy(false);
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const isDental = category === 'SLA_DENTAL';
      const computedUnits = isDental ? lowerTrays + upperTrays + templateCount : totalUnits;
      let summary = `${computedUnits} parts`;
      if (isDental) {
        const parts: string[] = [];
        if (lowerTrays > 0) parts.push(`L: ${lowerTrays}`);
        if (upperTrays > 0) parts.push(`U: ${upperTrays}`);
        if (templateCount > 0) parts.push(`${templateCount}T`);
        summary = parts.join(' | ');
      }
      await protoService.createManualCase(
        {
          category,
          client_name: clientName,
          case_name: caseName,
          case_date: caseDate,
          lower_trays: isDental ? lowerTrays : 0,
          lower_range: isDental && lowerTrays > 0 ? String(lowerTrays) : null,
          upper_trays: isDental ? upperTrays : 0,
          upper_range: isDental && upperTrays > 0 ? String(upperTrays) : null,
          template_count: isDental ? templateCount : 0,
          total_units: computedUnits,
          tray_summary: summary,
          printer_name: printerName || null,
          material_name: materialName || null,
          notes: notes || null,
        },
        profile,
      );
      await queryClient.invalidateQueries({ queryKey: ['cases'] });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log case');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#040A2B]">Import Folder or Log Case</h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-100 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-2 border-b border-slate-100">
          <button
            type="button"
            onClick={() => setTab('folder')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              tab === 'folder'
                ? 'border-[#0047B3] text-[#0047B3]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Import Folder (Auto-Parse STL)
          </button>
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              tab === 'manual'
                ? 'border-[#0047B3] text-[#0047B3]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Manual Case Entry
          </button>
        </div>

        <div className="p-5">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {error}
            </div>
          )}
          {feedback && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
              {feedback}
            </div>
          )}

          {tab === 'folder' ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Select <code className="bg-slate-100 px-1.5 py-0.5 rounded">G:\Sreehari (May 2026)</code> (or one of{' '}
                <strong>Dental</strong>, <strong>Jewellery</strong>, <strong>1) FDM</strong>,{' '}
                <strong>2) SLA</strong>). Files stay on your computer — only STL counts, Upper/Lower tray ranges,
                Templates (<code className="font-bold">T</code>), and dates are synced.
              </p>
              <input
                ref={folderInputRef}
                type="file"
                multiple
                webkitdirectory=""
                onChange={handleFolderPicked}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => folderInputRef.current?.click()}
                className="w-full border-2 border-dashed border-slate-300 hover:border-[#0047B3] rounded-2xl p-8 flex flex-col items-center justify-center gap-2 text-center transition-colors bg-slate-50/70"
              >
                <FolderUp className="w-8 h-8 text-[#0047B3]" />
                <div className="text-sm font-semibold text-[#040A2B]">
                  {busy ? 'Scanning & Uploading Cases...' : 'Choose Local Production Folder'}
                </div>
                <div className="text-xs text-slate-500">
                  Skips ZIP bundles automatically so trays are never double-counted
                </div>
              </button>
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProtoCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="SLA_DENTAL">Dental SLA</option>
                    <option value="SLA_JEWELLERY">Jewellery SLA</option>
                    <option value="FDM">FDM Printing</option>
                    <option value="SLA_NORMAL">Normal SLA</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={caseDate}
                    onChange={(e) => setCaseDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {category === 'SLA_DENTAL' ? 'Doctor / Lab' : 'Customer / Client'}
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g. Nikhil, Design Orbit"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Patient / Case Name</label>
                  <input
                    type="text"
                    required
                    value={caseName}
                    onChange={(e) => setCaseName(e.target.value)}
                    placeholder="e.g. Aagni, Bracket v2"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              {category === 'SLA_DENTAL' ? (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Lower Trays</label>
                    <input
                      type="number"
                      min={0}
                      value={lowerTrays}
                      onChange={(e) => setLowerTrays(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Upper Trays</label>
                    <input
                      type="number"
                      min={0}
                      value={upperTrays}
                      onChange={(e) => setUpperTrays(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Templates (T)</label>
                    <input
                      type="number"
                      min={0}
                      value={templateCount}
                      onChange={(e) => setTemplateCount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Total Parts / Designs</label>
                  <input
                    type="number"
                    min={1}
                    value={totalUnits}
                    onChange={(e) => setTotalUnits(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Printer</label>
                  <input
                    type="text"
                    value={printerName}
                    onChange={(e) => setPrinterName(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Material</label>
                  <input
                    type="text"
                    value={materialName}
                    onChange={(e) => setMaterialName(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional remarks"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="tv-btn-emerald inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  {busy ? 'Saving...' : 'Save Case'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
