export const env = {
  appName: import.meta.env.VITE_APP_NAME || 'TechVue Prototyping',
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL || '').trim(),
  supabasePublishableKey: (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim(),
  companyTimezone: import.meta.env.VITE_COMPANY_TIMEZONE || 'Asia/Kolkata',
};

export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabasePublishableKey);
