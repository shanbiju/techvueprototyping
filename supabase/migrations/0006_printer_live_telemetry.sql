-- TechVue Prototyping — 0006_printer_live_telemetry.sql
-- Adds live telemetry fields to proto_printers for FDM (Bambu) & SLA (Phrozen / Formlabs).

ALTER TABLE public.proto_printers
  ADD COLUMN IF NOT EXISTS ip_address text,
  ADD COLUMN IF NOT EXISTS serial_or_id text,
  ADD COLUMN IF NOT EXISTS live_status text NOT NULL DEFAULT 'OFFLINE',
  ADD COLUMN IF NOT EXISTS progress_pct integer,
  ADD COLUMN IF NOT EXISTS remaining_minutes integer,
  ADD COLUMN IF NOT EXISTS current_layer integer,
  ADD COLUMN IF NOT EXISTS total_layers integer,
  ADD COLUMN IF NOT EXISTS current_job text,
  ADD COLUMN IF NOT EXISTS nozzle_temp numeric,
  ADD COLUMN IF NOT EXISTS bed_temp numeric,
  ADD COLUMN IF NOT EXISTS resin_or_material text,
  ADD COLUMN IF NOT EXISTS last_telemetry_at timestamptz;

INSERT INTO public.proto_printers (name, technology, default_category, model, serial_or_id, ip_address)
VALUES
  ('H2D', 'FDM', 'FDM', 'Bambu Lab H2D', '0948BB560301768', '192.168.1.33'),
  ('X1C', 'FDM', 'FDM', 'Bambu Lab X1 Carbon', '00M09C441700066', '192.168.1.37'),
  ('P1', 'SLA', 'SLA_DENTAL', 'Phrozen Sonic Mighty', 'a84e2db7305e0100', '192.168.1.50'),
  ('P2', 'SLA', 'SLA_DENTAL', 'Sonic Mighty Revo 14K', 'da85c91c16a60100', '192.168.1.42'),
  ('P3', 'SLA', 'SLA_DENTAL', 'Sonic Mighty Revo 16K', '9185b66685f00100', '192.168.1.35'),
  ('F4', 'SLA', 'SLA_NORMAL', 'Formlabs Form 4B', 'Form4-GoofyPhoenix', '192.168.1.40')
ON CONFLICT (name) DO UPDATE SET
  serial_or_id = COALESCE(EXCLUDED.serial_or_id, public.proto_printers.serial_or_id),
  ip_address = COALESCE(EXCLUDED.ip_address, public.proto_printers.ip_address),
  model = COALESCE(EXCLUDED.model, public.proto_printers.model);
