-- Cases whose folder was deleted or moved on the production PC are hidden, not erased:
-- if the folder comes back, the next sync clears removed_at and the case returns with its notes.
ALTER TABLE public.proto_cases ADD COLUMN IF NOT EXISTS removed_at timestamptz;

-- Hidden here once, so every screen, report and older open tab leaves removed cases out
DROP POLICY IF EXISTS proto_cases_select_active ON public.proto_cases;
CREATE POLICY proto_cases_select_active ON public.proto_cases
  FOR SELECT TO authenticated
  USING (public.proto_is_active_user() AND removed_at IS NULL);

-- Paths go in the request body: PostgREST URL filters drop the backslashes in Windows paths
CREATE OR REPLACE FUNCTION public.proto_mark_cases_removed(p_paths text[])
RETURNS integer
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH hidden AS (
    UPDATE public.proto_cases
       SET removed_at = now()
     WHERE folder_path = ANY (p_paths)
       AND source = 'folder_sync'
       AND removed_at IS NULL
    RETURNING 1
  )
  SELECT count(*)::integer FROM hidden;
$$;

REVOKE ALL ON FUNCTION public.proto_mark_cases_removed(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.proto_mark_cases_removed(text[]) TO service_role;
