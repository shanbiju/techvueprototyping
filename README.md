# TechVue Prototyping — Setup & Deployment Guide

1. **Apply SQL Migration (`supabase/migrations/0005_prototyping_logs.sql`)** on your Supabase project (`cissrywgdgbgmyltvtle`).
2. **Deploy Edge Functions:**
   ```bash
   npx supabase secrets set PROTO_SYNC_KEY=<generate-strong-random-secret>
   npx supabase functions deploy proto-sync-cases proto-create-user
   ```
3. **Create First Prototyping Admin:**
   ```bash
   SUPABASE_URL=https://cissrywgdgbgmyltvtle.supabase.co SUPABASE_SERVICE_ROLE_KEY=<key> ADMIN_EMAIL=<email> ADMIN_PASSWORD=<pass> node scripts/setup/create-first-admin.mjs
   ```
4. **Configure Windows Background Folder Sync (One-Time Setup on Production PC):**
   - Copy `sync-agent/.env.example` to `sync-agent/.env` and set `PROTO_SYNC_KEY`.
   - Run `powershell -ExecutionPolicy Bypass -File sync-agent/install-autostart.ps1`.
5. **Deploy Web App:**
   - Static build (`npm run build` -> `dist/`), deploy to Vercel / Cloudflare Pages (`₹0/month`).
