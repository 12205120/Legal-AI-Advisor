# Nyaya AI — Legal AI Advisor

<p>
  <img src="https://img.shields.io/badge/Python-0B1528?style=flat-square&logo=python&logoColor=38BDF8" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-0B1528?style=flat-square&logo=fastapi&logoColor=3B82F6" alt="FastAPI" />
  <img src="https://img.shields.io/badge/FAISS-0B1528?style=flat-square&logo=meta&logoColor=8B5CF6" alt="FAISS" />
  <img src="https://img.shields.io/badge/Next.js%2016-0B1528?style=flat-square&logo=nextdotjs&logoColor=F1F5F9" alt="Next.js 16" />
</p>

> **Legal Information Disclaimer:** Nyaya AI provides **general legal information for educational and research purposes only**. It does **not** constitute legal advice, does not establish an advocate-client relationship, and is not a substitute for a qualified lawyer.

## Project Overview

**Nyaya AI (`Legal-AI-Advisor`)** is a full-stack Indian legal information, research, and training platform built around Indian statutory workflows (Constitution of India, BNS, BNSS, and BSA 2023 alongside historical IPC/CrPC/IEA context). It combines a **Next.js 16 / React 19 / TypeScript** web interface with a shared verification-first RAG intelligence layer and an optional **FastAPI + FAISS** Python backend supporting hybrid local/cloud LLM routing.

## Problem Statement

Students, researchers, and legal learners navigating lengthy statutory PDFs and criminal-code transitions (IPC → BNS, CrPC → BNSS, IEA → BSA) need structured retrieval grounded in verified sources without fabricated citations or ungrounded outcomes.

## System Architecture

```mermaid
flowchart LR
    U[User: Student / Researcher] --> FE[Next.js 16 + React 19 UI<br/>Midnight Navy Theme]
    FE --> NEXT[Next.js API Routes<br/>Search · Ingest · Admin Review]
    NEXT --> VER[Citation Verifier &<br/>Insufficient-Evidence Guard]
    NEXT --> SUPA[(Supabase PostgreSQL<br/>+ pgvector / Curated Index)]
    FE -.Optional.-> BE[FastAPI AI Backend]
    BE --> KV[(FAISS Knowledge Vault<br/>768-dim IndexFlatL2)]
    KV -.Offline Fallback.-> LEX[Lexical Search Fallback]
    BE --> LLM[Hybrid LLM Router<br/>Ollama -> Groq -> OpenAI-compat -> Gemini]
```

## Main Features

- **Grounded Legal Knowledge Engine (`Library.tsx` + `/api/knowledge/*`)**
  - Hybrid keyword + vector retrieval over curated verified records (and optional Supabase `pgvector`).
  - Strict non-fabrication guard: returns an explicit insufficient-evidence notice when no reliable match meets threshold.
  - Post-generation citation verifier (`app/lib/intelligence/verifier.ts`) suppresses AI explanations that reference ungrounded statutes or case citations.
  - Persistent client-side **Query History** (`localStorage`), **Copy Answer & Citations** action, jurisdiction/domain filters, historical-code toggle, and permanent Legal Information Disclaimer banner.
  - Document ingestion (`pending_review` workflow) with admin verification queue.
- **Modular Training & Research Suite**: Scenario Generator, Logic Solver, Assessment drills, Law Mapper (IPC ↔ BNS), Bail Drafter, Virtual Courtroom Bench (WebSocket + optional 3D VRM avatar / Edge-TTS), and Judicial Arena.
- **Hardened Python AI Backend (`backend/main.py`)**:
  - Hybrid LLM routing (`Ollama llama3` → `Groq` → `OpenAI-compatible` → `Gemini`).
  - TLS verification enabled by default (removed global unverified SSL override).
  - Env-configured CORS (`ALLOWED_ORIGINS`), upload filename sanitization (`.pdf`/`.txt` allow-list + 15 MB cap + `try/finally` cleanup), input length validation, cryptographic OTP generation (`secrets.randbelow`), and no plaintext OTP logging or default `debug_otp` leaks.
  - IPC `302` clarified as mapping to `BNS 101` (definition) / `103` (punishment).

## Technology Stack (Actually Used)

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16.2, React 19, TypeScript 5.7, Tailwind CSS 4, Framer Motion, Three.js, `@pixiv/three-vrm`, MediaPipe Tasks Vision, jsPDF, Lucide React |
| **Next.js Server** | Route Handlers, rate limiter, server-only LLM gateway, deterministic 384-dim feature hashing + cosine similarity retriever, citation verifier |
| **Python Backend** | Python, FastAPI, Uvicorn, WebSockets, FAISS (`faiss-cpu`), PyPDF, NumPy, Pydantic, Edge-TTS, SendGrid / Twilio (optional) |
| **Data & Auth** | Supabase SSR / PostgreSQL migrations (`001`–`008`), SQLite (legacy local OTP/user store), `bcryptjs`, `passlib` |

## Installation & Setup

### 1. Clone the repository

```bash
git clone https://github.com/12205120/Legal-AI-Advisor.git
cd Legal-AI-Advisor
```

### 2. Configure Environment Variables

Copy the example templates and fill in **only** the services you want to enable (never commit `.env` or `.env.local`):

```bash
cp .env.example .env.local
cp backend/.env.example backend/.env
```

- **Frontend / Next.js `.env.local`:** `NEXT_PUBLIC_BACKEND_URL`, optional `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_VERIFICATION_SECRET`, and optional server-side `GROQ_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY`.
- **Python Backend `backend/.env`:** `PORT`, `ALLOWED_ORIGINS`, optional `OLLAMA_URL` / `OLLAMA_MODEL`, optional cloud LLM keys (`GROQ_API_KEY`, `LLM_API_KEY`/`OPENAI_API_KEY`, `GEMINI_API_KEY`), and optional SendGrid/Twilio keys for OTP.

### 3. Install & Run the Frontend

```bash
npm install
npm run dev
```

Open `http://localhost:3005`.

### 4. Install & Run the Python AI Backend (Optional)

```bash
cd backend
python -m venv venv
# Windows (PowerShell)
.\venv\Scripts\Activate.ps1
# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
python main.py
```

### 5. Run Both Services Together

```bash
npm run dev:all
```

### 6. Database Migrations (Optional — Supabase)

Run `supabase/migrations/001_nyaya_schema.sql` through `008_permissions_grants.sql` in order in your Supabase SQL Editor.

## Running Tests & Build Checks

```bash
# Python backend safety & validation unit tests (stdlib unittest)
python -m unittest backend/tests/test_main_safety.py -v

# Next.js lint & production build
npm run lint
npm run build

# Existing Node module verification scripts
npm run test:intelligence
npm run test:knowledge
npm run test:mapper
npm run test:scenario
npm run test:logic
npm run test:bail-assessment
npm run test:court
npm run test:arena
```

> *No genuine UI screenshots are currently committed in this repository (`public/` holds runtime media assets only).*

## Known Limitations & Future Improvements

- **Repository Hygiene:** Upstream GitHub history currently tracks `node_modules/`, `.next/`, `backend-node/node_modules/`, legacy SQLite files (`nyaya_users.db`, `users_db.json`), bulk PDFs, and `wav2lip_gan.pth`. Removing these from Git tracking (without losing local copies) and using Git LFS or external storage is strongly recommended.
- **Unified Auth & Rate Limiting:** Authentication spans Supabase SSR and legacy SQLite/`backend-node`; consolidate onto a single auth provider and replace the in-memory rate limiter with Redis for multi-instance production deployment.
- **Neural Embeddings & Evaluation:** Upgrade deterministic 384-dim feature-hashing embeddings (`embeddings.ts`) to neural legal embeddings when hosted, and publish reproducible evaluation scripts with raw logs for retrieval recall and citation precision.
- **Full Submodule Theme Alignment:** The workspace shell, design tokens, and Library AI research view have been updated to the midnight-navy / blue / cyan / violet palette; remaining secondary submodules can be migrated to the same tokens incrementally.
- **External Keys Required:** Live LLM synthesis, Supabase `pgvector`, and OTP email/SMS delivery require user-supplied credentials.

## Author

**Shaik Rameez** — [GitHub @12205120](https://github.com/12205120) · [LinkedIn](https://www.linkedin.com/in/rameez15)
