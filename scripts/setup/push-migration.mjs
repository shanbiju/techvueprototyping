import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const token = process.env.SUPABASE_ACCESS_TOKEN;
const projectRef = process.env.SUPABASE_PROJECT_REF || 'cissrywgdgbgmyltvtle';
const argFile = process.argv[2];
const sqlFile = argFile
  ? path.resolve(process.cwd(), argFile)
  : path.resolve(__dirname, '../../supabase/migrations/0005_prototyping_logs.sql');

if (!token) {
  console.error('Missing SUPABASE_ACCESS_TOKEN');
  process.exit(1);
}

const sql = fs.readFileSync(sqlFile, 'utf8');
const headers = {
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
};

const r1 = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
  method: 'POST',
  headers,
  body: JSON.stringify({ query: sql }),
});
const resText = await r1.text();
if (!r1.ok) {
  console.error('Migration failed:', r1.status, resText);
  process.exit(1);
}
console.log('Migration applied:', r1.status, resText);

const r2 = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
  method: 'POST',
  headers,
  body: JSON.stringify({
    query: "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'proto_%' ORDER BY table_name",
  }),
});
console.log('Verified tables:', await r2.text());
