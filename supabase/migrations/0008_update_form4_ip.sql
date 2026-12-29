-- Update Formlabs Form 4B IP to 192.168.1.54
UPDATE public.proto_printers
SET ip_address = '192.168.1.54',
    model = 'Formlabs Form 4B',
    serial_or_id = 'Form4-GoofyPhoenix'
WHERE name = 'F4';
