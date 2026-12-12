# Nyaya AI — Scenario Generator Setup & Verification Guide

This document explains how to configure, deploy, and test the **Scenario Generator** inside the Nyaya AI **Trainer** module.

---

## 1. Architecture Overview

- **UI Component**: `app/modules/trainer/submodules/Generator.tsx` (embedded in `app/modules/trainer/TrainerModule.tsx`)
  - Lets learners choose **Jurisdiction**, **Legal Domain**, **Difficulty Level** (`Beginner`, `Intermediate`, `Advanced`), **Scenario Type** (`Original Hypothetical Scenario` vs. `Historical Case-Based Learning`), and an optional **Focus Topic**.
  - Provides **Regenerate** (`excludeIds` rotation), **Save** (to Supabase when signed in, with browser-local fallback when offline/unconfigured), **Submit Answer**, and **Proceed to Logic Solver** (hands off case facts and questions to `app/modules/trainer/submodules/Solve.tsx`).
- **Scenario API Route**: `app/api/trainer/scenario/route.ts`
  - **Rate Limiting**: `15` scenario generations per minute per authenticated user ID or client IP (`app/lib/rate_limit.ts`).
  - **Input & Output Schema**: Strictly validated in `app/lib/scenario/schema.ts` (`validateScenarioRequest` and `validateScenarioResponse`).
  - **Original Hypothetical Mode**: `app/lib/scenario/hypothetical_engine.ts` runs server-side AI generation (supporting `GROQ_API_KEY`, `LLM_API_KEY`/`OPENAI_API_KEY`, or `GEMINI_API_KEY`) and falls back to a structured Indian legal template when no cloud key is present. Enforces `isHypothetical: true`, `citations: []`, `sourceLinks: []`, and explicit hypothetical labeling.
  - **Historical Case-Based Learning Mode**: Queries verified records from `public.verified_legal_cases` in Supabase first, then `VERIFIED_INDIAN_CASES` in `app/lib/scenario/verified_cases.ts`. Never uses an LLM to invent case names, dates, citations, or links.
- **History Persistence API Route**: `app/api/trainer/scenario/history/route.ts`
  - `GET` retrieves saved scenarios and submitted written analyses for the authenticated user.
  - `POST` handles `action: "save_scenario"` and `action: "submit_answer"` into Supabase `public.scenarios` and `public.student_answers` with RLS enforcement (`30` requests/min rate limit).

---

## 2. Environment Variables

Configure these in `.env.local` for local development or in Vercel Project Settings for deployment. **Never** prefix AI keys or `SUPABASE_SERVICE_ROLE_KEY` with `NEXT_PUBLIC_`.

```env
# Supabase (required for persistent cloud accounts, history & RLS)
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
# Enter your Supabase Publishable Key (sb_publishable_...) or Legacy Anon Key
# (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is also supported as an alias)
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Optional Server-Side AI Provider for Original Hypothetical Scenarios (pick one)
# Checked in order: GROQ_API_KEY -> LLM_API_KEY / OPENAI_API_KEY -> GEMINI_API_KEY
GROQ_API_KEY=
# GROQ_MODEL=llama-3.3-70b-versatile

# OPENAI_API_KEY=
# OPENAI_MODEL=gpt-4o-mini

# GEMINI_API_KEY=
# GEMINI_MODEL=gemini-2.0-flash
```

> If no LLM API key is configured, Original Hypothetical mode uses the server-side deterministic hypothetical builder so the feature stays functional without failing.

---

## 3. Database Migration Setup (Supabase)

Apply the migrations in order in the Supabase SQL Editor (after `001_nyaya_schema.sql`, `002_rls_policies.sql`, and optionally `003_seed_sample_data.sql`):

1. Open `supabase/migrations/004_scenario_generator.sql` and run it in the **Supabase SQL Editor** (or via `supabase db push`).
2. This creates:
   - `public.verified_legal_cases` with public read RLS (`is_verified = true`) and admin-only write access, plus an idempotent seed of verified Indian judgments (`ON CONFLICT (id) DO NOTHING`).
   - Extended columns on `public.scenarios` (`scenario_type`, `jurisdiction`, `difficulty`, `procedural_background`, `legal_issues`, `questions`, `suggested_research_areas`, `citations`, `source_links`, `is_hypothetical`).
   - Extended columns on `public.student_answers` (`scenario_id`, `scenario_title`, `written_response`).

---

## 4. Running & Testing Locally

1. Install dependencies (if not already installed):
   ```bash
   npm install
   ```
2. Build the production Next.js bundle:
   ```bash
   npm run build
   ```
3. Start the app (default dev port `3005` or custom port `3012` for automated tests):
   ```bash
   npm run dev
   ```
   Or production server:
   ```bash
   npx next start -p 3012
   ```
4. Run the Scenario Generator automated verification suite:
   ```bash
   # Against default http://127.0.0.1:3012
   npm run test:scenario

   # Or specify a custom running server URL
   TEST_BASE_URL=http://127.0.0.1:3005 npm run test:scenario
   ```

The test suite verifies:
1. Original hypothetical schema compliance, explicit hypothetical labeling, and zero fabricated citations/links.
2. Multi-domain hypothetical generation (`Constitutional Law`, `Criminal Procedure (CrPC / BNSS)`).
3. Historical verified judgment retrieval preserving authentic case name, court, decision date, citations, and verified `https://` source links.
4. `excludeIds` rotation on **Regenerate**.
5. HTTP `400` validation errors on malformed or invalid inputs.
6. Scenario History `GET` state reporting.
7. Scenario History `POST` auth/configuration guard (`401` / `503`).
8. Per-IP/user server-side rate limiting (`429` + `Retry-After` after `15` requests/minute).
