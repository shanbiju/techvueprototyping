// Supabase Edge Function: proto-create-user
// Admin-only user creation for TechVue Prototyping (proto_profiles).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization') ?? '';

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller }, error: authErr } = await callerClient.auth.getUser();
    if (authErr || !caller) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: callerProfile } = await adminClient
      .from('proto_profiles')
      .select('role, is_active')
      .eq('id', caller.id)
      .single();

    if (!callerProfile || callerProfile.role !== 'ADMIN' || !callerProfile.is_active) {
      return new Response(JSON.stringify({ error: 'Forbidden: Prototyping Admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { email, password, full_name, phone, department, designation, role } = body;
    if (!email || !password || !full_name || password.length < 8) {
      return new Response(
        JSON.stringify({ error: 'Valid email, full_name, and password (min 8 chars) required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const assignedRole = role === 'ADMIN' ? 'ADMIN' : 'STAFF';

    // Check if auth user already exists (e.g., if user existed in Sales or Auth already)
    const { data: existingList } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
    let authUserId = existingList?.users?.find((u) => u.email?.toLowerCase() === normalizedEmail)?.id ?? null;
    let createdNewAuth = false;

    if (!authUserId) {
      const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
      });
      if (createErr || !createdAuth.user) {
        return new Response(JSON.stringify({ error: createErr?.message ?? 'Failed to create auth user' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      authUserId = createdAuth.user.id;
      createdNewAuth = true;
    }
    // An existing account (e.g. a TechVue Sales login) keeps its own password: this project's
    // auth is shared, so resetting it here would let a Prototyping admin take over that login.

    const { data: profile, error: profErr } = await adminClient
      .from('proto_profiles')
      .insert({
        id: authUserId,
        email: normalizedEmail,
        full_name: full_name.trim(),
        phone: phone?.trim() || null,
        department: department?.trim() || 'Prototyping',
        designation: designation?.trim() || '3D Printing Operator',
        role: assignedRole,
        is_active: true,
        must_change_password: false,
      })
      .select()
      .single();

    if (profErr) {
      if (createdNewAuth) {
        await adminClient.auth.admin.deleteUser(authUserId);
      }
      return new Response(JSON.stringify({ error: profErr.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await adminClient.from('proto_activity_logs').insert({
      actor_id: caller.id,
      action: 'proto_user_created',
      entity_type: 'proto_profile',
      entity_id: profile.id,
      metadata: { staff_code: profile.staff_code, role: assignedRole },
    });

    return new Response(JSON.stringify({ profile, existing_account: !createdNewAuth }), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
