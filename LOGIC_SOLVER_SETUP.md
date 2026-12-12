# Nyaya AI — Logic Solver Setup & Verification Guide

This guide covers configuration, database migrations, architecture guarantees, and testing for the **Nyaya AI Logic Solver** (`app/modules/trainer/submodules/Solve.tsx`) and its integration with the **Scenario Generator**.

---

## 1. Key Capabilities Implemented

1. **Scenario Generator Integration (`Solve with Logic AI`)**
   - Clicking **Solve with Logic AI** in `app/modules/trainer/submodules/Generator.tsx` automatically transfers the **Scenario ID**, verified/hypothetical **case facts**, statutory focus, issues, and any draft student answer via `app/modules/trainer/TrainerModule.tsx` into `Solve.tsx`.
2. **Dual Modes (`Scenario-Linked` & `Independent`)**
   - **Scenario-Linked Reasoning**: Locks onto the transferred Scenario ID and case facts (or hydrates curated/DB scenario IDs server-side).
   - **Independent Legal Question**: Lets students type or voice-dictate any Indian legal question with domain and forum selectors.
3. **Three Progressive Hint Levels (Anti-Spoiler Mode)**
   - **Level 1 (Conceptual Hint)**: Frames legal issues and questions without revealing statutory checklists (`statutoryPointers: []`) or model answers (`modelAnalysis: null`).
   - **Level 2 (Statutory & Legal Reasoning Guidance)**: Points to governing Indian statutes, sections, ingredients, and verified precedents while still withholding the final conclusion (`modelAnalysis: null`).
   - **Level 3 (Detailed Explanation & Model Analysis)**: Reveals the full IRAC walkthrough only when unlocked.
4. **Verified Legal Knowledge Retrieval (Zero Fabricated Authorities)**
   - `app/lib/logic_solver/knowledge_base.ts` retrieves strictly from:
     - Supabase `public.verified_legal_cases` (when configured)
     - Curated `VERIFIED_INDIAN_CASES` (`app/lib/scenario/verified_cases.ts`)
     - Local `app/data/legal/constitution.json` and `app/data/legal/bns_2023.json`
     - Verified central statutory references (BNS, BNSS, BSA, Indian Contract Act, IT Act, POSH Act, Environment Protection Act) citing India Code (`https://www.indiacode.nic.in/`).
   - Every authority displays its statute, section, case name, court, decision date, citation, and verified source URL when available.
5. **Epistemic Separation**
   - Every Logic Solver output separates:
     - **Established Legal Rules**
     - **Disputed Interpretations**
     - **Hypothetical Reasoning**
6. **5-Criterion Structured Answer Evaluation & Secure History**
   - Evaluates student answers across **Issue Identification**, **Legal Authority**, **Application of Facts**, **Argument Quality**, and **Missing Considerations** (`0–20` each, `0–100` total).
   - Saves conversations and evaluated answers via `/api/trainer/logic-solver/history` to Supabase `public.conversations` and `public.student_answers` (under user RLS) with browser-local fallback when offline/unconfigured.

---

## 2. Database Migration & Environment Variables

Run `supabase/migrations/005_logic_solver.sql` in the **Supabase SQL Editor** after `001_nyaya_schema.sql`, `002_rls_policies.sql`, `003_seed_sample_data.sql` *(optional)*, and `004_scenario_generator.sql`.

Required environment variables (keep all secret keys server-side without `NEXT_PUBLIC_`):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(accepts your Supabase Publishable Key or Legacy Anon Key; `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is also accepted)*
- `SUPABASE_SERVICE_ROLE_KEY`
- Optional AI provider key (`GROQ_API_KEY`, `OPENAI_API_KEY`, or `GEMINI_API_KEY`). If unset, the deterministic `verified-engine` handles progressive hints and rubric evaluation with zero external network failures.

---

## 3. Running Verification Tests

```bash
npm run build
npx next start -p 3012
# In another shell or combined test command:
npm run test:logic
npm run test:scenario
```
