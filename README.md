# Legal AI Advisor (Nyaya AI)

<p>
  <img src="https://img.shields.io/badge/Python-0B1221?style=flat-square&logo=python&logoColor=22D3EE" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-0B1221?style=flat-square&logo=fastapi&logoColor=38BDF8" alt="FastAPI" />
  <img src="https://img.shields.io/badge/FAISS-0B1221?style=flat-square&logo=meta&logoColor=8B5CF6" alt="FAISS" />
  <img src="https://img.shields.io/badge/Next.js%2016-0B1221?style=flat-square&logo=nextdotjs&logoColor=F8FAFC" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/TypeScript-0B1221?style=flat-square&logo=typescript&logoColor=3B82F6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Supabase-0B1221?style=flat-square&logo=supabase&logoColor=3ECF8E" alt="Supabase" />
</p>

## Project Overview

**Nyaya AI (Legal AI Advisor)** is a full-stack legal intelligence, training, and Retrieval-Augmented Generation (RAG) platform focused on Indian statutory and judicial workflows (including IPC-to-BNS mapping). It combines a **Next.js 16 / React 19** frontend with a **FastAPI** AI backend featuring a **FAISS Knowledge Vault**, hybrid local/cloud LLM routing, and a virtual courtroom simulation engine.

## Problem Statement

Legal students, advocates, and learners often struggle to navigate large statutory texts, track IPC-to-BNS transitions, and practise courtroom argumentation interactively. Nyaya AI brings semantic legal document retrieval, structured reasoning tools, and simulation workflows together into a single platform.

## Key Features

- **Hybrid RAG & Knowledge Vault (`backend/knowledge_vault.py`)**:
  - PDF ingestion and section-aware chunking (`pypdf`) into a 768-dimension **FAISS** `IndexFlatL2` vector index (`nomic-embed-text` via Ollama).
  - Automatic zero-dependency **lexical search fallback** across indexed metadata chunks when local Ollama embeddings are offline.
- **Hybrid LLM Routing (`backend/main.py`)**:
  - Falls through cleanly from **local Ollama (`llama3:latest`)** → **Groq Cloud Llama 3** → **OpenAI-compatible endpoint** → **Google Gemini API**.
  - Built-in JSON extraction helper for resilient structured LLM output parsing.
- **Interactive Modules (Next.js API Routes)**:
  - **Virtual Courtroom & Judicial Arena**: Multi-turn session preparation, WebSocket support, turn execution, and evaluation (`/api/court/*`, `/api/arena/*`).
  - **IPC-to-BNS Law Mapper & Bail Drafting**: Statutory mapping and bail assessment/drafting endpoints (`/api/mapper`, `/api/bail/draft`).
  - **Knowledge Engine**: Document ingestion, search, and admin review routes (`/api/knowledge/*`).
  - **Trainer Suite**: Scenario generator, logic solver, and assessment history (`/api/trainer/*`).
  - **Authentication & Verification**: Register/login, OTP verification, and Supabase SSR integration (`/api/auth/*`, `supabase/migrations/`).
- **Multimodal Components**: Edge-TTS speech generation, MediaPipe hand-tracking integration (`@mediapipe/tasks-vision`), Three.js / VRM avatar rendering (`@pixiv/three-vrm`), and Wav2Lip backend assets.

## Architecture Overview

```mermaid
flowchart LR
    U[User: Student / Advocate] --> FE[Next.js 16 + React 19 Frontend]
    FE --> API[Next.js API Routes & Supabase]
    FE --> BE[FastAPI AI Backend]
    BE --> KV[(FAISS Knowledge Vault)]
    KV -.Fallback.-> LEX[Lexical Search]
    BE --> LLM[Hybrid LLM Router: Ollama / Groq / OpenAI / Gemini]
    BE --> TTS[Edge-TTS / Avatar Pipeline]
```

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Framer Motion, Three.js, `@pixiv/three-vrm`, MediaPipe Tasks Vision, jsPDF, Lucide React |
| **AI Backend** | Python, FastAPI, Uvicorn, WebSockets, FAISS (`faiss-cpu`), PyPDF, NumPy, Pydantic, Edge-TTS |
| **LLM Providers** | Ollama (Llama 3, `nomic-embed-text`), Groq, OpenAI-compatible APIs, Google Gemini |
| **Data & Auth** | Supabase (PostgreSQL + RLS migrations), `pg`, `bcryptjs`, `passlib`, SQLite, SendGrid, Twilio, Nodemailer |

## Setup & Installation

> Additional subsystem setup guides are included in this repository:
> `KNOWLEDGE_ENGINE_SETUP.md`, `LOGIC_SOLVER_SETUP.md`, `SCENARIO_GENERATOR_SETUP.md`, and `SUPABASE_SETUP.md`.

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

*Note: `npm run dev` runs Next.js on port `3005` (`next dev -p 3005 --webpack`).*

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

### 4. Run Both Services

```bash
npm run dev:all
```

### 5. Environment Variables

Configure `.env.local` (root) and `backend/.env` with only the providers you use (e.g. `OLLAMA_URL`, `OLLAMA_MODEL`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, Supabase credentials, and optional SendGrid/Twilio keys). Never commit real API keys.

### 6. Database Migrations

Apply the SQL files in `supabase/migrations/` (`001_nyaya_schema.sql` through `008_permissions_grants.sql`) in order inside your Supabase project.

## Documentation & Test Scripts

- `system_documentation.md`: Mermaid DFDs, ERD, and architectural flow diagrams.
- `presentation_slides.md` / `research_tables.md`: Accompanying project documentation.
- Node test scripts defined in `package.json`: `test:scenario`, `test:logic`, `test:knowledge`, `test:mapper`, `test:court`, `test:intelligence`, `test:bail-assessment`, `test:arena`.

## Limitations & Future Improvements

- **Repository Size & Hygiene**: The repository currently includes committed dependencies (`node_modules/` and `.next/`), large binary checkpoint files (`backend/checkpoints/wav2lip_gan.pth`), and bulk PDF data, resulting in a ~475 MB repo footprint. Moving dependencies to `.gitignore` and large models to Git LFS or external storage is strongly recommended.
- **Deployment Status**: Update or verify the Vercel deployment URL (the previous homepage link `https://legal-ai-advisor-lyart.vercel.app` currently returns HTTP 404).
- **SSL Verification**: `backend/main.py` disables default SSL certificate verification globally (`ssl._create_unverified_context`); this should be tightened for production deployments.
- **Benchmark Verification**: Add reproducible evaluation scripts and raw logs for any latency or accuracy figures documented in `research_tables.md`.

## Author

**Shaik Rameez** — [GitHub @12205120](https://github.com/12205120)
