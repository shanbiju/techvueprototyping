import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Clock, Plus, Trash2, Wrench } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { protoService } from '@/services/protoService';
import type { CasePriority, ShopTaskCategory, ShopTaskStatus } from '@/types/domain';
import { formatDisplayDate, getIstTodayKey } from '@/utils/dates';

const TASK_CAT_LABELS: Record<ShopTaskCategory, string> = {
  print_prep: 'Print Prep',
  post_process: 'Post-Processing',
  maintenance: 'Printer Maintenance',
  reprint: 'Reprint Follow-Up',
  delivery: 'Dispatch / Delivery',
};

export function TasksPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ShopTaskCategory>('maintenance');
  const [priority, setPriority] = useState<CasePriority>('normal');
  const [printerId, setPrinterId] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState(getIstTodayKey());
  const [notes, setNotes] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'done' | 'all'>('active');

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['protoTasks'],
    queryFn: () => protoService.listTasks(),
  });

  const { data: printers = [] } = useQuery({
    queryKey: ['printers'],
    queryFn: () => protoService.listPrinters(),
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['protoProfiles'],
    queryFn: () => protoService.listProfiles(),
  });

  const printerMap = useMemo(() => new Map(printers.map((p) => [p.id, p])), [printers]);
  const staffMap = useMemo(() => new Map(staff.map((s) => [s.id, s.full_name])), [staff]);

  const visibleTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter === 'active') return t.status !== 'done';
      if (statusFilter === 'done') return t.status === 'done';
      return true;
    });
  }, [tasks, statusFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await protoService.createTask(
      {
        title,
        category,
        priority,
        printer_id: printerId || null,
        assigned_to: assignedTo || null,
        due_date: dueDate || null,
        notes,
      },
      profile?.id,
    );
    setTitle('');
    setNotes('');
    await queryClient.invalidateQueries({ queryKey: ['protoTasks'] });
  };

  const toggleStatus = async (taskId: string, cur: ShopTaskStatus) => {
    const next: ShopTaskStatus = cur === 'done' ? 'pending' : 'done';
    await protoService.updateTask(taskId, { status: next });
    await queryClient.invalidateQueries({ queryKey: ['protoTasks'] });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Shop Tasks &amp; Maintenance
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Vat cleaning, FEP replacement, nozzle checks, post-processing &amp; dispatch reminders.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {(['active', 'done', 'all'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize ${
                statusFilter === f ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {f === 'active' ? 'Open Tasks' : f === 'done' ? 'Completed' : 'All'}
            </button>
          ))}
        </div>
      </div>

      {/* Add Task Card */}
      <form onSubmit={handleAdd} className="tv-card p-5 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5 text-[#F7B844]" /> Add Task / Printer Maintenance Item
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Replace FEP on P3, Wash & cure Aagni trays..."
            className="sm:col-span-2 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ShopTaskCategory)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="maintenance">Maintenance</option>
            <option value="print_prep">Print Prep</option>
            <option value="post_process">Post-Process</option>
            <option value="reprint">Reprint</option>
            <option value="delivery">Delivery</option>
          </select>
          <select
            value={printerId}
            onChange={(e) => setPrinterId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="">Any Printer</option>
            {printers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.technology})
              </option>
            ))}
          </select>
          <select
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="">Any Staff</option>
            {staff.filter((s) => s.is_active).map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as CasePriority)}
              className="w-24 px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <button type="submit" className="flex-1 tv-btn-emerald inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-bold">
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes"
            className="sm:col-span-2 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>
      </form>

      {/* Tasks List */}
      <div className="tv-card divide-y divide-slate-100">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading tasks...</div>
        ) : visibleTasks.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No tasks in this view.</div>
        ) : (
          visibleTasks.map((t) => {
            const p = t.printer_id ? printerMap.get(t.printer_id) : null;
            const opName = t.assigned_to ? staffMap.get(t.assigned_to) : null;
            return (
              <div key={t.id} className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleStatus(t.id, t.status)}
                    className="mt-0.5 text-slate-400 hover:text-[#65C449]"
                  >
                    {t.status === 'done' ? (
                      <CheckCircle2 className="w-5 h-5 text-[#65C449]" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>
                  <div className="min-w-0 space-y-1">
                    <div className={`text-sm font-bold ${t.status === 'done' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                      {t.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                        {TASK_CAT_LABELS[t.category]}
                      </span>
                      {t.priority !== 'normal' && (
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold uppercase ${
                            t.priority === 'urgent'
                              ? 'bg-rose-100 text-rose-700'
                              : t.priority === 'high'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {t.priority}
                        </span>
                      )}
                      {p && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">
                          {p.name} ({p.technology})
                        </span>
                      )}
                      {opName && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                          {opName}
                        </span>
                      )}
                      {t.due_date && (
                        <span className="text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {formatDisplayDate(t.due_date)}
                        </span>
                      )}
                    </div>
                    {t.notes && <div className="text-xs text-slate-500">{t.notes}</div>}
                  </div>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={async () => {
                      await protoService.deleteTask(t.id);
                      await queryClient.invalidateQueries({ queryKey: ['protoTasks'] });
                    }}
                    className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
