-- TechVue Prototyping — 0005_prototyping_logs.sql
-- Additive schema for TechVue Prototyping on shared Supabase project (cissrywgdgbgmyltvtle).
-- All tables are prefixed with proto_ so TechVue Sales tables remain completely untouched.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Sequences
CREATE SEQUENCE IF NOT EXISTS public.proto_staff_code_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.proto_case_seq START WITH 1 INCREMENT BY 1;

-- 1. proto_profiles (isolated user directory for TechVue Prototyping login)
CREATE TABLE IF NOT EXISTS public.proto_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  staff_code text NOT NULL UNIQUE DEFAULT ('PR' || lpad(nextval('public.proto_staff_code_seq')::text, 3, '0')),
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email text NOT NULL UNIQUE,
  phone text,
  department text NOT NULL DEFAULT 'Prototyping',
  designation text NOT NULL DEFAULT '3D Printing Operator',
  role text NOT NULL DEFAULT 'STAFF' CHECK (role IN ('ADMIN', 'STAFF')),
  is_active boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

-- 2. proto_cases (one row per customer/patient/design batch, automatically logged by date)
CREATE TABLE IF NOT EXISTS public.proto_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_code text NOT NULL UNIQUE DEFAULT ('PRT-' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.proto_case_seq')::text, 4, '0')),
  category text NOT NULL CHECK (category IN ('FDM', 'SLA_NORMAL', 'SLA_DENTAL', 'SLA_JEWELLERY')),
  client_name text NOT NULL,
  case_name text NOT NULL,
  case_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  folder_path text NOT NULL UNIQUE,
  lower_trays integer NOT NULL DEFAULT 0 CHECK (lower_trays >= 0),
  lower_range text,
  upper_trays integer NOT NULL DEFAULT 0 CHECK (upper_trays >= 0),
  upper_range text,
  template_count integer NOT NULL DEFAULT 0 CHECK (template_count >= 0),
  total_units integer NOT NULL DEFAULT 0 CHECK (total_units >= 0),
  tray_summary text,
  file_count integer NOT NULL DEFAULT 0 CHECK (file_count >= 0),
  primary_format text,
  printer_name text,
  material_name text,
  reprint_count integer NOT NULL DEFAULT 0 CHECK (reprint_count >= 0),
  status text NOT NULL DEFAULT 'logged' CHECK (status IN ('logged', 'printing', 'failed', 'reprint')),
  source text NOT NULL DEFAULT 'folder_sync' CHECK (source IN ('folder_sync', 'manual', 'browser_import')),
  logged_by uuid REFERENCES public.proto_profiles(id) ON DELETE SET NULL,
  notes text,
  folder_modified_at timestamptz,
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proto_cases_date ON public.proto_cases (case_date DESC);
CREATE INDEX IF NOT EXISTS idx_proto_cases_category_date ON public.proto_cases (category, case_date DESC);
CREATE INDEX IF NOT EXISTS idx_proto_cases_client ON public.proto_cases (client_name);

-- 3. proto_case_files (exact STL/3MF/FORM/STEP breakdown per case)
CREATE TABLE IF NOT EXISTS public.proto_case_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.proto_cases(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  relative_path text NOT NULL,
  file_ext text NOT NULL,
  file_size_bytes bigint NOT NULL DEFAULT 0,
  arch text NOT NULL DEFAULT 'none' CHECK (arch IN ('lower', 'upper', 'none')),
  tray_number integer,
  part_kind text NOT NULL DEFAULT 'part' CHECK (part_kind IN ('model', 'template', 'part', 'archive')),
  file_modified_at timestamptz,
  UNIQUE (case_id, relative_path)
);

CREATE INDEX IF NOT EXISTS idx_proto_case_files_case_id ON public.proto_case_files (case_id);

-- 4. proto_case_notes (reprint log, failures, remarks & audit trail per case)
CREATE TABLE IF NOT EXISTS public.proto_case_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.proto_cases(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.proto_profiles(id) ON DELETE SET NULL,
  author_name text,
  event_type text NOT NULL CHECK (event_type IN ('note', 'reprint', 'failure', 'edit', 'synced')),
  reprint_units integer NOT NULL DEFAULT 0,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proto_case_notes_case_id ON public.proto_case_notes (case_id, created_at DESC);

-- 5. proto_printers
CREATE TABLE IF NOT EXISTS public.proto_printers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  technology text NOT NULL CHECK (technology IN ('FDM', 'SLA')),
  default_category text CHECK (default_category IN ('FDM', 'SLA_NORMAL', 'SLA_DENTAL', 'SLA_JEWELLERY')),
  model text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. proto_sync_devices (local Windows watcher status / heartbeat)
CREATE TABLE IF NOT EXISTS public.proto_sync_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_key text NOT NULL UNIQUE,
  computer_name text NOT NULL,
  watch_root text NOT NULL,
  last_heartbeat_at timestamptz,
  last_sync_at timestamptz,
  last_cases_count integer NOT NULL DEFAULT 0,
  last_error text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. proto_activity_logs
CREATE TABLE IF NOT EXISTS public.proto_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.proto_profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proto_activity_created ON public.proto_activity_logs (created_at DESC);

-- Helper trigger for updated_at
CREATE OR REPLACE FUNCTION public.proto_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proto_profiles_updated_at ON public.proto_profiles;
CREATE TRIGGER trg_proto_profiles_updated_at
  BEFORE UPDATE ON public.proto_profiles
  FOR EACH ROW EXECUTE FUNCTION public.proto_set_updated_at();

DROP TRIGGER IF EXISTS trg_proto_cases_updated_at ON public.proto_cases;
CREATE TRIGGER trg_proto_cases_updated_at
  BEFORE UPDATE ON public.proto_cases
  FOR EACH ROW EXECUTE FUNCTION public.proto_set_updated_at();

-- Helper RLS functions isolated to proto_profiles
CREATE OR REPLACE FUNCTION public.proto_is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT p.is_active FROM public.proto_profiles p WHERE p.id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.proto_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT p.role = 'ADMIN' AND p.is_active FROM public.proto_profiles p WHERE p.id = auth.uid()),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.proto_is_active_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.proto_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.proto_is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.proto_is_admin() TO authenticated;

-- Enable RLS
ALTER TABLE public.proto_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proto_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proto_case_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proto_case_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proto_printers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proto_sync_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proto_activity_logs ENABLE ROW LEVEL SECURITY;

-- Policies for proto_profiles
DROP POLICY IF EXISTS proto_profiles_select_own_or_admin ON public.proto_profiles;
CREATE POLICY proto_profiles_select_own_or_admin ON public.proto_profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.proto_is_admin());

DROP POLICY IF EXISTS proto_profiles_update_own ON public.proto_profiles;
CREATE POLICY proto_profiles_update_own ON public.proto_profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() AND public.proto_is_active_user())
  WITH CHECK (id = auth.uid() AND public.proto_is_active_user());

CREATE OR REPLACE FUNCTION public.proto_guard_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.proto_is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
      OR NEW.is_active IS DISTINCT FROM OLD.is_active
      OR NEW.staff_code IS DISTINCT FROM OLD.staff_code
      OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Unauthorized modification of protected prototyping profile fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proto_guard_profile_update ON public.proto_profiles;
CREATE TRIGGER trg_proto_guard_profile_update
  BEFORE UPDATE ON public.proto_profiles
  FOR EACH ROW EXECUTE FUNCTION public.proto_guard_profile_update();

-- Policies for proto_cases
DROP POLICY IF EXISTS proto_cases_select_active ON public.proto_cases;
CREATE POLICY proto_cases_select_active ON public.proto_cases
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_cases_insert_active ON public.proto_cases;
CREATE POLICY proto_cases_insert_active ON public.proto_cases
  FOR INSERT TO authenticated
  WITH CHECK (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_cases_update_active ON public.proto_cases;
CREATE POLICY proto_cases_update_active ON public.proto_cases
  FOR UPDATE TO authenticated
  USING (public.proto_is_active_user())
  WITH CHECK (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_cases_delete_admin ON public.proto_cases;
CREATE POLICY proto_cases_delete_admin ON public.proto_cases
  FOR DELETE TO authenticated
  USING (public.proto_is_admin());

-- Policies for proto_case_files
DROP POLICY IF EXISTS proto_case_files_select_active ON public.proto_case_files;
CREATE POLICY proto_case_files_select_active ON public.proto_case_files
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_case_files_insert_active ON public.proto_case_files;
CREATE POLICY proto_case_files_insert_active ON public.proto_case_files
  FOR INSERT TO authenticated
  WITH CHECK (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_case_files_delete_active ON public.proto_case_files;
CREATE POLICY proto_case_files_delete_active ON public.proto_case_files
  FOR DELETE TO authenticated
  USING (public.proto_is_active_user());

-- Policies for proto_case_notes
DROP POLICY IF EXISTS proto_case_notes_select_active ON public.proto_case_notes;
CREATE POLICY proto_case_notes_select_active ON public.proto_case_notes
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_case_notes_insert_active ON public.proto_case_notes;
CREATE POLICY proto_case_notes_insert_active ON public.proto_case_notes
  FOR INSERT TO authenticated
  WITH CHECK (public.proto_is_active_user());

-- Policies for proto_printers
DROP POLICY IF EXISTS proto_printers_select_active ON public.proto_printers;
CREATE POLICY proto_printers_select_active ON public.proto_printers
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_printers_manage_admin ON public.proto_printers;
CREATE POLICY proto_printers_manage_admin ON public.proto_printers
  FOR ALL TO authenticated
  USING (public.proto_is_admin())
  WITH CHECK (public.proto_is_admin());

-- Policies for proto_sync_devices
DROP POLICY IF EXISTS proto_sync_devices_select_active ON public.proto_sync_devices;
CREATE POLICY proto_sync_devices_select_active ON public.proto_sync_devices
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_sync_devices_manage_admin ON public.proto_sync_devices;
CREATE POLICY proto_sync_devices_manage_admin ON public.proto_sync_devices
  FOR ALL TO authenticated
  USING (public.proto_is_admin())
  WITH CHECK (public.proto_is_admin());

-- Policies for proto_activity_logs
DROP POLICY IF EXISTS proto_activity_logs_select_active ON public.proto_activity_logs;
CREATE POLICY proto_activity_logs_select_active ON public.proto_activity_logs
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user());

DROP POLICY IF EXISTS proto_activity_logs_insert_active ON public.proto_activity_logs;
CREATE POLICY proto_activity_logs_insert_active ON public.proto_activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.proto_is_active_user());

-- Seed default printers safely
INSERT INTO public.proto_printers (name, technology, default_category, model)
VALUES
  ('Bambu Lab X1C / P1S', 'FDM', 'FDM', 'Bambu Studio'),
  ('Formlabs Form 3/4', 'SLA', 'SLA_NORMAL', 'PreForm'),
  ('Phrozen Sonic Mighty / Mega', 'SLA', 'SLA_DENTAL', 'Dental & Jewellery SLA')
ON CONFLICT (name) DO NOTHING;
