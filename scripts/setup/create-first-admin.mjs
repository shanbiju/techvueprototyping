/**
 * TechVue Prototyping — First Administrator Initialization Script
 * Usage (Node):
 *   SUPABASE_URL=https://cissrywgdgbgmyltvtle.supabase.co SUPABASE_SERVICE_ROLE_KEY=... ADMIN_EMAIL=... ADMIN_PASSWORD=... ADMIN_NAME="..." node scripts/setup/create-first-admin.mjs
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const fullName = process.env.ADMIN_NAME || 'Prototyping Administrator';

if (!url || !serviceKey || !email || !password) {
  console.error('Missing required env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD');
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: existingAdmins } = await supabase
  .from('proto_profiles')
  .select('id, email')
  .eq('role', 'ADMIN');

if (existingAdmins && existingAdmins.length > 0) {
  console.log('Prototyping administrator already exists:', existingAdmins[0].email);
  process.exit(0);
}

const { data: listRes } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
let userId = listRes?.users?.find((u) => u.email?.toLowerCase() === email)?.id;
let createdNewAuth = false;

if (!userId) {
  const { data: created, error: authErr } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (authErr || !created.user) {
    console.error('Failed to create auth user:', authErr?.message);
    process.exit(1);
  }
  userId = created.user.id;
  createdNewAuth = true;
} else {
  await supabase.auth.admin.updateUserById(userId, { password });
}

const { data: profile, error: profErr } = await supabase
  .from('proto_profiles')
  .insert({
    id: userId,
    email,
    full_name: fullName,
    department: 'Prototyping',
    designation: 'Prototyping Administrator',
    role: 'ADMIN',
    is_active: true,
    must_change_password: false,
  })
  .select()
  .single();

if (profErr) {
  if (createdNewAuth) {
    await supabase.auth.admin.deleteUser(userId);
  }
  console.error('Failed to create proto_profiles record:', profErr.message);
  process.exit(1);
}

console.log('Prototyping administrator created:', profile.staff_code, profile.email);
