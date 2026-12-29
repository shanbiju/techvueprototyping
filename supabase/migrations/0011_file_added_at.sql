-- When each file arrived in its folder on the production PC. file_modified_at is when the file
-- was last saved, which is often earlier than when it was copied in.
ALTER TABLE public.proto_case_files ADD COLUMN IF NOT EXISTS file_added_at timestamptz;
ALTER TABLE public.proto_cases ADD COLUMN IF NOT EXISTS last_file_added_at timestamptz;
