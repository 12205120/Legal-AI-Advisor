# Nyaya AI Legal Knowledge Engine v1 — Architecture & Setup Guide

This document describes the modular Indian Legal Knowledge Engine implemented under `app/lib/knowledge_engine/`, its API routes, PostgreSQL + `pgvector` schema, and admin verification workflow.

---

## 1. Curated Starter Dataset (`curated_dataset.ts`)

Includes verified official Indian statutes and selected Supreme Court precedents from official / legally permitted sources (`https://www.indiacode.nic.in/`, `https://indiankanoon.org/`):
- **Current Legislation**:
  - **The Constitution of India** (Preamble, Articles 14, 19, 21, 32, 368; effective 1950-01-26)
  - **The Bharatiya Nyaya Sanhita, 2023 (BNS)** (Act No. 45 of 2023, effective 2024-07-01)
  - **The Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS)** (Act No. 46 of 2023, effective 2024-07-01)
  - **The Bharatiya Sakshya Adhiniyam, 2023 (BSA)** (Act No. 47 of 2023, effective 2024-07-01)
- **Historical / Repealed Legislation** (explicitly distinguished with `supersededBy` metadata):
  - **Indian Penal Code, 1860 (IPC)**
  - **Code of Criminal Procedure, 1973 (CrPC)**
  - **Indian Evidence Act, 1872 (IEA)**
- **Selected Verified Supreme Court Judgments** (preserving court, date, citations, paragraph markers, and verified Indian Kanoon / SCI links).

---

## 2. Document Ingestion & Admin Review Workflow

1. **PDF & HTML Extraction (`extractor.ts`, `ingest.ts`)**:
   - Extracts clean text from digital PDFs (supporting uncompressed and `/FlateDecode` streams) and HTML documents (stripping scripts/styles while preserving section/paragraph breaks).
   - Segments chunks preserving `sectionNumber` (`Section X`, `Article Y`), `paragraphNumber` (`Para Z`), heading, and `vector(384)` semantic embeddings (`embeddings.ts`).
   - Records `title`, `issuingAuthority`, `documentDate`, `jurisdiction`, `legalDomain`, `legislationStatus`, `sourceUrl`, `version`, and `verificationStatus`.
2. **Mandatory Pending Queue**:
   - All uploaded or ingested records **always** start with `verificationStatus = "pending_review"` (enforced both in `ingestLegalDocument` and at PostgreSQL RLS level in `006_legal_knowledge_engine.sql`).
   - Pending or rejected documents are **excluded** from search and grounded AI answers.
3. **Admin Review (`POST /api/knowledge/admin/review`)**:
   - Requires either an authenticated Supabase profile with `role = 'admin'` & `verification_status = 'verified'`, OR a valid server `ADMIN_VERIFICATION_SECRET` passed in the `x-admin-secret` header.

---

## 3. PostgreSQL + pgvector Setup (Supabase)

1. Run `001_nyaya_schema.sql`, `002_rls_policies.sql`, `003_seed_sample_data.sql` *(optional)*, `004_scenario_generator.sql`, and `005_logic_solver.sql`, then execute `supabase/migrations/006_legal_knowledge_engine.sql` in the **Supabase SQL Editor**.
2. *(Optional)* Run `supabase/migrations/007_seed_curated_knowledge.sql` afterwards if you want the 17 curated starter Indian law documents and 57 `pgvector` chunks loaded directly into PostgreSQL (`ON CONFLICT (id) DO NOTHING`).
3. This enables `pgvector`, creates `public.knowledge_documents` and `public.knowledge_chunks` (with `tsvector` GIN + `pgvector` HNSW cosine indexes), enforces strict RLS, and registers the `public.search_knowledge_chunks` hybrid retrieval RPC.
4. Set `.env.local` server keys:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(accepts your Supabase Publishable Key or Legacy Anon Key; `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is also accepted)*
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_VERIFICATION_SECRET` (strong random server secret for admin review automation)

---

## 4. Running Tests

```bash
npm run build
# Run all verification suites against http://127.0.0.1:3012:
npm run test:scenario
npm run test:logic
ADMIN_VERIFICATION_SECRET=your-test-secret npm run test:knowledge
```
