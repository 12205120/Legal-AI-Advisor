# Nyaya AI — Supabase Integration & Setup Guide

## 1. Recommended Architecture for Next.js 16.2.2 (App Router)
This project uses **`@supabase/supabase-js`** paired with **`@supabase/ssr`**, which is the official Supabase integration for Next.js App Router:
- **Browser Client** (`app/lib/supabase/client.ts`): uses `createBrowserClient` with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Server Client** (`app/lib/supabase/server.ts`): uses `createServerClient` + Next.js `cookies()` for Route Handlers and Server Components.
- **Session Refresh Middleware** (`middleware.ts` + `app/lib/supabase/middleware.ts`): calls `supabase.auth.getUser()` to refresh HTTP-only auth cookies on requests.
- **Server-Only Admin Client** (`app/lib/supabase/admin.ts`): uses `SUPABASE_SERVICE_ROLE_KEY` exclusively on the server (never exposed to `NEXT_PUBLIC_*`) for administrative credential verification (`/api/admin/verify-role`).

---

## 2. Step-by-Step Supabase Project Setup

### Step 1: Create a Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and create a new project.
2. Open **Project Settings → API** and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role key** (keep strictly secret!) → `SUPABASE_SERVICE_ROLE_KEY`

### Step 2: Run Database Migrations (SQL Editor or Supabase CLI)
Execute the SQL files in `supabase/migrations/` **in order** inside **Supabase Dashboard → SQL Editor**:
1. `supabase/migrations/001_nyaya_schema.sql` — Creates `universities`, `profiles`, `role_verification_requests`, `scenarios`, `assessments`, `student_answers`, `legal_documents`, `conversations`, `courtroom_sessions`, triggers, and `handle_new_user()`.
2. `supabase/migrations/002_rls_policies.sql` — Enables Row Level Security (RLS) on all tables and attaches `enforce_profile_role_integrity()` to prevent self-promotion to `advocate`, `judge`, or `admin`.
3. `supabase/migrations/003_seed_sample_data.sql` *(optional)* — Seeds sample Indian law universities, one `[SAMPLE]` scenario, and one `[SAMPLE]` assessment.

### Step 3: Configure Auth Redirect URLs
In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL**: `http://localhost:3005` (local) or your Vercel URL (production)
- **Additional Redirect URLs**:
  - `http://localhost:3005/auth/callback`
  - `https://your-vercel-domain.vercel.app/auth/callback`

### Step 4: Configure Environment Variables
Add these to `.env.local` (locally) and **Vercel → Project Settings → Environment Variables** (production):
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
ADMIN_VERIFICATION_SECRET=generate-a-long-random-secret
```

---

## 3. How Role Verification Works (Security Model)
- **Never trusts user-selected professional roles**: Selecting **Advocate** or **Judge** during registration sets `requested_role` to `advocate`/`judge` and `verification_status` to `'pending'`, while the server/database sets active `role = 'student'`.
- **Database Trigger Enforcement**: `enforce_profile_role_integrity()` rejects any client-side `UPDATE` attempting to alter `role` or `verification_status`.
- **Approving an Advocate or Judge**:
  Use `POST /api/admin/verify-role` with header `x-admin-secret: <ADMIN_VERIFICATION_SECRET>` (or an authenticated `admin` profile):
  ```json
  {
    "user_id": "<uuid>",
    "request_id": "<uuid-optional>",
    "decision": "verified",
    "approved_role": "advocate",
    "review_notes": "Bar Council ID verified"
  }
  ```

---

## 4. Testing Checklist Before Marking Production Ready
1. Register a Student account and confirm email via `/auth/callback`.
2. Register an Advocate account and verify `GET /api/auth/me` returns `role: "student"`, `requested_role: "advocate"`, `verification_status: "pending"`, and `verifiedProfessional: false`.
3. Test password recovery via Profile → **Forgot password?** → `/auth/reset-password`.
4. Test `GET /api/data/workspace` unauthenticated (must return `401`) and authenticated (must return only that user's rows).
