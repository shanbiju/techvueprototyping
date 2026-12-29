-- TechVue Prototyping — 0009_printer_assignment_and_ops.sql
-- Adds multi-category & FDM/SLA assignment per printer, case priority/operator assignment,
-- material consumption tracking, and Shop Tasks / Maintenance tracking.

-- 1. Extend proto_printers with Admin assignment & working mode options
ALTER TABLE public.proto_printers
  ADD COLUMN IF NOT EXISTS assigned_categories text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS working_mode text NOT NULL DEFAULT 'auto' CHECK (working_mode IN ('auto', 'active', 'maintenance', 'disabled')),
  ADD COLUMN IF NOT EXISTS assigned_staff_id uuid REFERENCES public.proto_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS default_material text,
  ADD COLUMN IF NOT EXISTS notes text;

-- Seed sensible assigned_categories for existing printers if empty
UPDATE public.proto_printers
SET assigned_categories = ARRAY['FDM']::text[]
WHERE technology = 'FDM' AND cardinality(assigned_categories) = 0;

UPDATE public.proto_printers
SET assigned_categories = ARRAY['SLA_DENTAL', 'SLA_JEWELLERY']::text[]
WHERE technology = 'SLA' AND name IN ('P1', 'P2', 'P3') AND cardinality(assigned_categories) = 0;

UPDATE public.proto_printers
SET assigned_categories = ARRAY['SLA_NORMAL', 'SLA_DENTAL']::text[]
WHERE technology = 'SLA' AND name = 'F4' AND cardinality(assigned_categories) = 0;

-- 2. Extend proto_cases with operator assignment, priority, and material usage
ALTER TABLE public.proto_cases
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES public.proto_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS material_used_amount numeric;

-- 3. proto_tasks (Shop Tasks, Maintenance & Delivery Checklist)
CREATE TABLE IF NOT EXISTS public.proto_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  category text NOT NULL DEFAULT 'print_prep' CHECK (category IN ('print_prep', 'post_process', 'maintenance', 'reprint', 'delivery')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done')),
  printer_id uuid REFERENCES public.proto_printers(id) ON DELETE SET NULL,
  case_id uuid REFERENCES public.proto_cases(id) ON DELETE SET NULL,
  assigned_to uuid REFERENCES public.proto_profiles(id) ON DELETE SET NULL,
  due_date date DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  notes text,
  created_by uuid REFERENCES public.proto_profiles(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proto_tasks_status_due ON public.proto_tasks (status, due_date);

DROP TRIGGER IF EXISTS trg_proto_tasks_updated_at ON public.proto_tasks;
CREATE TRIGGER trg_proto_tasks_updated_at
  BEFORE UPDATE ON public.proto_tasks
  FOR EACH ROW EXECUTE FUNCTION public.proto_set_updated_at();

ALTER TABLE public.proto_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS proto_tasks_select_active ON public.proto_tasks;
CREATE POLICY proto_tasks_select_active ON public.proto_tasks
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_tasks_insert_active ON public.proto_tasks;
CREATE POLICY proto_tasks_insert_active ON public.proto_tasks
  FOR INSERT TO authenticated
  WITH CHECK (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_tasks_update_active ON public.proto_tasks;
CREATE POLICY proto_tasks_update_active ON public.proto_tasks
  FOR UPDATE TO authenticated
  USING (public.proto_is_active_user())
  WITH CHECK (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_tasks_delete_admin ON public.proto_tasks;
CREATE POLICY proto_tasks_delete_admin ON public.proto_tasks
  FOR DELETE TO authenticated
  USING (public.proto_is_admin());

-- Allow authenticated staff/admins to update printer notes/assignments cleanly when Admin
-- (proto_printers_manage_admin already grants Admin FOR ALL; let active users view proto_profiles directory for assignment dropdowns)
DROP POLICY IF EXISTS proto_profiles_select_active_team ON public.proto_profiles;
CREATE POLICY proto_profiles_select_active_team ON public.proto_profiles
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user());
