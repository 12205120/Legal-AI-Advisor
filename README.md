# Nyaya AI — Legal AI Advisor

<p>
  <img src="https://img.shields.io/badge/Python-0D1629?style=flat-square&logo=python&logoColor=38BDF8" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-0D1629?style=flat-square&logo=fastapi&logoColor=3B82F6" alt="FastAPI" />
  <img src="https://img.shields.io/badge/FAISS-0D1629?style=flat-square&logo=meta&logoColor=8B5CF6" alt="FAISS" />
  <img src="https://img.shields.io/badge/Next.js%2016-0D1629?style=flat-square&logo=nextdotjs&logoColor=F1F5F9" alt="Next.js 16" />
</p>

## Project Overview

**Nyaya AI (`Legal-AI-Advisor`)** is a full-stack legal intelligence, training, and **Retrieval-Augmented Generation (RAG)** platform designed around Indian statutory and judicial workflows (including IPC-to-BNS section mapping). It pairs a **Next.js 16 / React 19 / TypeScript** web application with a **FastAPI** AI backend featuring a **FAISS Knowledge Vault**, lexical retrieval fallback, and hybrid local/cloud LLM routing.

> **Scope & Accuracy Note:** This repository is a technical academic/software project. It does **not** constitute legal advice, and no independent legal-accuracy benchmark is claimed here.

## Problem Statement

Students, researchers, and legal learners navigating lengthy statutory PDFs and criminal-code transitions (IPC to BNS) benefit from structured retrieval grounded in source sections alongside interactive scenario and courtroom practice tools.

## System Architecture

```mermaid
flowchart LR
    U[User: Student / Researcher / Advocate] --> FE[Next.js 16 + React 19 UI]
    FE --> NEXT[Next.js API Routes & Supabase]
    FE --> BE[FastAPI AI Backend]
    BE --> KV[(FAISS Knowledge Vault<br/>768-dim IndexFlatL2)]
    KV -.Offline Fallback.-> LEX[Lexical Search<br/>over metadata chunks]
    BE --> LLM[Hybrid LLM Router<br/>Ollama -> Groq -> OpenAI-compat -> Gemini]
    BE --> TTS[Edge-TTS / Avatar Assets]
```

## Verified Features & Modules

- **Hybrid RAG & Knowledge Vault (`backend/knowledge_vault.py`)**
  - Parses statutory PDFs (`pypdf`), splits text by legal section headers (or overlapping 700-char chunks), and stores 768-dim embeddings (`nomic-embed-text` via Ollama) in a **FAISS `IndexFlatL2`** index.
  - Automatically falls back to zero-dependency **lexical scoring** over indexed metadata chunks (weighting section numbers, keyword frequency, and core criminal-act sources) when Ollama is unreachable.
- **Hybrid LLM Routing (`backend/main.py`)**
  - Sequential provider failover: **local Ollama (`llama3:latest`)** → **Groq Cloud Llama 3** → **OpenAI-compatible endpoint** → **Google Gemini API**.
  - Includes `extract_json()` helper to safely parse structured JSON outputs from prose or fenced LLM responses.
- **Web Application & API Routes (`app/api/*`)**
  - **Virtual Courtroom & Judicial Arena:** `/api/court/*`, `/api/arena/*` (session preparation, turns, invites, evaluation)
  - **Legal Knowledge Engine:** `/api/knowledge/*` (ingest, search, admin review)
  - **Law Mapper & Bail Drafting:** `/api/mapper`, `/api/bail/draft`
  - **Trainer Suite:** `/api/trainer/scenario`, `/api/trainer/logic-solver`, `/api/trainer/assessment`
  - **Auth & Verification:** `/api/auth/*` (register, login, OTP, password reset, Supabase SSR callback)
- **Multimodal Components:** Edge-TTS synthesis, MediaPipe Tasks Vision (`@mediapipe/tasks-vision`), Three.js / VRM (`@pixiv/three-vrm`), and Wav2Lip inference assets in `backend/`.

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Framer Motion, Three.js, `@pixiv/three-vrm`, MediaPipe Tasks Vision, jsPDF, Lucide React |
| **AI Backend** | Python, FastAPI, Uvicorn, WebSockets, FAISS (`faiss-cpu`), PyPDF, NumPy, Pydantic, Edge-TTS |
| **LLM Providers** | Ollama (`llama3`, `nomic-embed-text`), Groq, OpenAI-compatible APIs, Google Gemini |
| **Data & Auth** | Supabase (PostgreSQL migrations 001–008 with RLS), `pg`, `bcryptjs`, `passlib`, SQLite, SendGrid, Twilio, Nodemailer |

## Setup & Execution

> Additional subsystem documentation in this repository: `KNOWLEDGE_ENGINE_SETUP.md`, `LOGIC_SOLVER_SETUP.md`, `SCENARIO_GENERATOR_SETUP.md`, `SUPABASE_SETUP.md`, and `system_documentation.md`.

### 1. Clone the repository

```bash
git clone https://github.com/12205120/Legal-AI-Advisor.git
cd Legal-AI-Advisor
```

### 2. Frontend Setup

```bash
npm install
npm run dev
```

*Runs Next.js on `http://localhost:3005` (`next dev -p 3005 --webpack`).*

### 3. Python AI Backend Setup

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

### 4. Run Frontend & Backend Together

```bash
npm run dev:all
```

### 5. Environment Variables & Database

- Configure `.env.local` (root) and `backend/.env` for only the services you enable (`OLLAMA_URL`, `OLLAMA_MODEL`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, Supabase URL/keys, and optional SendGrid/Twilio settings). **Never commit real API keys.**
- Apply SQL migrations `supabase/migrations/001_nyaya_schema.sql` through `008_permissions_grants.sql` in order in your Supabase project.

### 6. Included Test Scripts

`package.json` defines Node verification scripts: `test:scenario`, `test:logic`, `test:knowledge`, `test:mapper`, `test:court`, `test:intelligence`, `test:bail-assessment`, and `test:arena`.

> *No application UI screenshots are currently committed in this repository (`public/` holds runtime media assets only).*

## Limitations & Future Improvements

- **Repository Footprint & Hygiene:** `node_modules/`, `.next/`, bulk statutory PDFs, and `backend/checkpoints/wav2lip_gan.pth` are currently committed (~475 MB total). Excluding dependencies via `.gitignore` and moving large binary weights to Git LFS or external storage is strongly recommended.
- **Reproducible Evaluation:** `research_tables.md` contains summary tables without accompanying raw benchmark logs or evaluation harness scripts; publishing reproducible evaluation code will strengthen academic credibility.
- **SSL Configuration:** `backend/main.py` disables default SSL certificate verification (`ssl._create_unverified_context`); restore strict TLS verification for production use.
- **Deployment Link:** Re-verify or redeploy before adding a live demo URL (the previous Vercel URL returned HTTP 404).

## Author

**Shaik Rameez** — [GitHub @12205120](https://github.com/12205120) · [LinkedIn](https://www.linkedin.com/in/rameez15)
