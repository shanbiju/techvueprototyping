-- TechVue Prototyping — 0007_admin_delete_policies.sql
-- Allows Admins to remove unwanted Prototyping users (except themselves)
-- and cleans up unused generic placeholder printer rows from 0005.

DROP POLICY IF EXISTS proto_profiles_delete_admin ON public.proto_profiles;
CREATE POLICY proto_profiles_delete_admin ON public.proto_profiles
  FOR DELETE TO authenticated
  USING (public.proto_is_admin() AND id <> auth.uid());

DELETE FROM public.proto_printers
WHERE name IN ('Bambu Lab X1C / P1S', 'Formlabs Form 3/4', 'Phrozen Sonic Mighty / Mega')
  AND serial_or_id IS NULL;
