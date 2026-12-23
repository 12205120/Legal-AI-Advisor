import os
import re
import sys
import json
import base64
import random
import secrets
import logging
import time
import asyncio
import subprocess
import urllib.request
import urllib.error
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import edge_tts
import sqlite3
from knowledge_vault import vault
from passlib.context import CryptContext
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail
from twilio.rest import Client as TwilioClient
from datetime import datetime, timedelta
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))
load_dotenv(os.path.join(os.path.dirname(BASE_DIR), ".env.local"))

# Password/OTP Hashing Context
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# ==============================
# 1. ENVIRONMENT & SAFETY HELPERS
# ==============================
USERS_DB_PATH = os.path.join(BASE_DIR, "nyaya_users.db")
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB upload cap
MAX_QUERY_LENGTH = 2000
LEGAL_DISCLAIMER = (
    "General legal information for educational and research purposes only. "
    "This is not legal advice and does not substitute for a qualified lawyer."
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("NyayaAI_Neural_Engine")


def sanitize_upload_filename(filename: str | None, allowed_extensions: tuple[str, ...] = (".pdf",)) -> str:
    """Strip directory components and reject disallowed characters or extensions."""
    if not filename or not filename.strip():
        raise HTTPException(status_code=400, detail="A valid filename is required.")
    base = os.path.basename(filename.strip()).replace("\x00", "")
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    if not safe or safe in {".", ".."}:
        raise HTTPException(status_code=400, detail="Invalid filename.")
    if allowed_extensions and not safe.lower().endswith(allowed_extensions):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type. Allowed: {', '.join(allowed_extensions)}",
        )
    return safe


def validate_query_text(raw: object, field_name: str = "query", min_len: int = 2, max_len: int = MAX_QUERY_LENGTH) -> str:
    """Ensure text inputs are non-empty strings within safe bounds."""
    if not isinstance(raw, str):
        raise HTTPException(status_code=400, detail=f"{field_name} must be a text string.")
    cleaned = raw.strip()
    if len(cleaned) < min_len:
        raise HTTPException(status_code=400, detail=f"{field_name} must be at least {min_len} characters.")
    if len(cleaned) > max_len:
        raise HTTPException(status_code=400, detail=f"{field_name} must not exceed {max_len} characters.")
    return cleaned


def get_allowed_origins() -> list[str]:
    """Parse ALLOWED_ORIGINS env var; default to safe local dev origins."""
    raw = os.environ.get("ALLOWED_ORIGINS", "http://localhost:3005,http://127.0.0.1:3005")
    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    return origins or ["http://localhost:3005", "http://127.0.0.1:3005"]


def extract_json(text: str) -> dict:
    """Safely extract a JSON object from LLM output even when wrapped in prose or markdown fences."""
    cleaned = text.strip()
    if "```json" in cleaned:
        cleaned = cleaned.split("```json", 1)[1].split("```", 1)[0]
    elif "```" in cleaned:
        cleaned = cleaned.split("```", 1)[1].split("```", 1)[0]
    cleaned = cleaned.strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if match:
            return json.loads(match.group(0))
        raise


# ==============================
# 2. NEURAL ENGINE (LOCAL OLLAMA + CLOUD FALLBACK)
# ==============================

class NeuralRotator:
    def __init__(self):
        self.ollama_base = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
        self.ollama_url = f"{self.ollama_base}/api/generate"
        self.ollama_model = os.environ.get("OLLAMA_MODEL", "llama3:latest")
        self.last_provider = "uninitialized"
        self._ollama_ok = None
        self._ollama_checked_at = 0.0

    def is_ollama_reachable(self) -> bool:
        now = time.time()
        if self._ollama_ok is not None and (now - self._ollama_checked_at) < 30:
            return self._ollama_ok
        try:
            req = urllib.request.Request(f"{self.ollama_base}/api/tags", method="GET")
            with urllib.request.urlopen(req, timeout=1.5) as resp:
                self._ollama_ok = resp.status == 200
        except Exception:
            self._ollama_ok = False
        self._ollama_checked_at = now
        return self._ollama_ok

    def _call_ollama(self, prompt: str) -> str:
        payload = {
            "model": self.ollama_model,
            "prompt": prompt,
            "stream": False,
        }
        req = urllib.request.Request(
            self.ollama_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=90) as response:
            result = json.loads(response.read().decode("utf-8"))
            self.last_provider = f"ollama:{self.ollama_model}"
            return result.get("response", "").strip()

    def _call_openai_compat(self, prompt: str, api_url: str, api_key: str, model: str, label: str) -> str:
        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": "You are Nyaya AI, an authoritative Indian legal intelligence assistant."},
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.4,
        }
        req = urllib.request.Request(
            api_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=45) as response:
            result = json.loads(response.read().decode("utf-8"))
            self.last_provider = f"{label}:{model}"
            return result["choices"][0]["message"]["content"].strip()

    def _call_gemini(self, prompt: str, api_key: str, model: str) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        payload = {"contents": [{"parts": [{"text": prompt}]}]}
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=45) as response:
            result = json.loads(response.read().decode("utf-8"))
            self.last_provider = f"gemini:{model}"
            return result["candidates"][0]["content"]["parts"][0]["text"].strip()

    def has_cloud_llm(self) -> bool:
        return bool(
            os.environ.get("GROQ_API_KEY")
            or os.environ.get("LLM_API_KEY")
            or os.environ.get("OPENAI_API_KEY")
            or os.environ.get("GEMINI_API_KEY")
        )

    def generate(self, prompt: str, use_vault: bool = True) -> str:
        """Hybrid Neural Execution: Local Ollama Llama 3 -> Cloud Llama 3 (Groq/OpenAI-compat) -> Gemini."""
        if use_vault:
            context = vault.query(prompt)
            if context:
                prompt = (
                    f"{context}\n\n(IMPORTANT: Use the provided RELEVANT LEGAL CONTEXT above to anchor "
                    f"your answer if applicable. If the context contains specific sections or previous cases, CITE them directly.)\n\n"
                    f"USER QUERY: {prompt}"
                )

        entropy = (
            f"\n\n[SYSTEM_SEED: {random.randint(1000, 9999)}-{int(time.time())}]"
            "\n[INSTRUCTION: Ensure this response is unique and focuses on Indian statutory & judicial precision.]"
        )
        full_prompt = prompt + entropy

        # 1. Local Ollama (when reachable)
        if self.is_ollama_reachable():
            try:
                text = self._call_ollama(full_prompt)
                if text:
                    logger.info(f"Ollama execution success using {self.ollama_model}.")
                    return text
            except Exception as e:
                logger.warning(f"Ollama failed ({e}), checking cloud providers...")
                self._ollama_ok = False
                self._ollama_checked_at = time.time()

        # 2. Groq Llama 3 (Cloud Llama 3 API)
        groq_key = os.environ.get("GROQ_API_KEY")
        if groq_key:
            try:
                groq_model = os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile")
                return self._call_openai_compat(
                    full_prompt,
                    "https://api.groq.com/openai/v1/chat/completions",
                    groq_key,
                    groq_model,
                    "groq",
                )
            except Exception as e:
                logger.warning(f"Groq execution failed: {e}")

        # 3. Custom OpenAI-compatible / OpenAI API
        llm_key = os.environ.get("LLM_API_KEY") or os.environ.get("OPENAI_API_KEY")
        if llm_key:
            try:
                llm_url = os.environ.get("LLM_API_URL", "https://api.openai.com/v1/chat/completions")
                llm_model = os.environ.get("LLM_MODEL", "gpt-4o-mini")
                return self._call_openai_compat(full_prompt, llm_url, llm_key, llm_model, "openai-compat")
            except Exception as e:
                logger.warning(f"OpenAI-compatible execution failed: {e}")

        # 4. Gemini API
        gemini_key = os.environ.get("GEMINI_API_KEY")
        if gemini_key:
            try:
                gemini_model = os.environ.get("GEMINI_MODEL", "gemini-2.0-flash")
                return self._call_gemini(full_prompt, gemini_key, gemini_model)
            except Exception as e:
                logger.warning(f"Gemini execution failed: {e}")

        self.last_provider = "faiss-retrieval"
        raise RuntimeError("No local Ollama or cloud LLM API key is currently reachable.")

rotator = NeuralRotator()

# ==============================
# 3. LAW DATABASE
# ==============================
LAW_DATABASE = {
    # Homicide & Attempt
    "302": {"bns": "101 / 103", "name": "Murder (defined in BNS 101; punishment in BNS 103)"},
    "307": {"bns": "109", "name": "Attempt to Murder"},
    "304B": {"bns": "80", "name": "Dowry Death"},
    
    # Sexual Offences
    "376": {"bns": "64", "name": "Rape"},
    "376D": {"bns": "70", "name": "Gang Rape"},
    
    # Theft & Property
    "379": {"bns": "303", "name": "Theft"},
    "380": {"bns": "305", "name": "Theft in Dwelling House"},
    "392": {"bns": "309", "name": "Robbery"},
    "411": {"bns": "317", "name": "Receiving Stolen Property"},
    
    # Fraud & Dishonesty
    "420": {"bns": "318", "name": "Cheating and Dishonestly inducing delivery of property"},
    "406": {"bns": "316", "name": "Criminal Breach of Trust"},
    
    # Hurt & Assault
    "323": {"bns": "115", "name": "Voluntarily Causing Hurt"},
    "324": {"bns": "118", "name": "Voluntarily Causing Hurt by Dangerous Weapons"},
    "354": {"bns": "74", "name": "Assault or criminal force to woman with intent to outrage her modesty"},
    
    # Others
    "498A": {"bns": "85", "name": "Cruelty by Husband or Relatives"},
    "506": {"bns": "351", "name": "Criminal Intimidation"},
    "120B": {"bns": "61", "name": "Criminal Conspiracy"},
    "143": {"bns": "189", "name": "Unlawful Assembly"},
    "34": {"bns": "3", "name": "Common Intention"}
}

LEGAL_LIBRARY = {
    "criminal": "IPC/BNS offences like murder, theft, fraud.",
    "constitutional": "Fundamental Rights, Writs, Structure.",
    "family": "Marriage, Divorce, Maintenance.",
    "contract": "Indian Contract Act principles."
}

# ==============================
# 4. SLANG ENGINE
# ==============================
class IndianLegalSlangEngine:
    def __init__(self):
        self.slang_map = {
            "lawyer": ["Vakil Sahab", "Counsel", "Advocate", "learned friend"],
            "document": ["Vakalatnama", "Parcha", "affidavit", "evidence"]
        }

    def inject_slang(self, text):
        # Only inject if not already using formal terms to avoid over-cluttering
        if "Milord" in text or "Counsel" in text:
            return text
        
        slang_l = random.choice(self.slang_map["lawyer"])
        return f"Milord, {text}"

slang_engine = IndianLegalSlangEngine()

# ==============================
# 5. TTS + VIDEO
# ==============================
async def generate_sara_audio(text: str, output_id: str) -> str | None:
    """Generate TTS audio using edge-tts and return base64 data URI."""
    temp_dir = os.path.join(BASE_DIR, "temp")
    os.makedirs(temp_dir, exist_ok=True)
    audio_path = os.path.join(temp_dir, f"{output_id}.mp3")
    try:
        communicate = edge_tts.Communicate(text, "en-IN-NeerjaNeural")
        await communicate.save(audio_path)
        with open(audio_path, "rb") as f:
            encoded = base64.b64encode(f.read()).decode()
        return f"data:audio/mp3;base64,{encoded}"
    except Exception as e:
        logger.error(f"TTS audio error: {e}")
    return None


async def generate_sara_voice_and_video(text, output_id):
    """Try Wav2Lip video first; fall back to audio-only."""
    temp_dir = os.path.join(BASE_DIR, "temp")
    os.makedirs(temp_dir, exist_ok=True)
    audio_path = os.path.join(temp_dir, f"{output_id}.mp3")
    video_path = os.path.join(temp_dir, f"{output_id}.mp4")

    checkpoint = os.path.join(BASE_DIR, "checkpoints", "wav2lip_gan.pth")
    face_img = os.path.join(os.path.dirname(BASE_DIR), "public", "sara-human.jpg")
    wav2lip_script = os.path.join(BASE_DIR, "Wav2Lip", "inference.py")
    checkpoint_valid = os.path.exists(checkpoint) and os.path.getsize(checkpoint) > 1_000_000
    face_valid = os.path.exists(face_img) and os.path.exists(wav2lip_script)

    # Generate audio first (always)
    audio_b64 = await generate_sara_audio(text, output_id)

    # Try video if weights are ready
    if checkpoint_valid and face_valid:
        try:
            cmd = [
                sys.executable, wav2lip_script,
                "--checkpoint_path", checkpoint,
                "--face", face_img,
                "--audio", audio_path,
                "--outfile", video_path,
                "--nosmooth"
            ]
            process = await asyncio.create_subprocess_exec(*cmd)
            await process.wait()
            if os.path.exists(video_path):
                with open(video_path, "rb") as f:
                    encoded = base64.b64encode(f.read()).decode()
                return f"data:video/mp4;base64,{encoded}", audio_b64
        except Exception as e:
            logger.warning(f"Wav2Lip failed, using audio-only: {e}")
    else:
        logger.info("Wav2Lip weights not ready — using audio-only mode")

    return None, audio_b64

# ==============================
# 6. FASTAPI INIT
# ==============================
@asynccontextmanager
async def lifespan(app: FastAPI):
    os.makedirs(os.path.join(BASE_DIR, "temp"), exist_ok=True)
    os.makedirs(os.path.join(BASE_DIR, "checkpoints"), exist_ok=True)
    
    # Init DB
    conn = sqlite3.connect(USERS_DB_PATH)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            email TEXT PRIMARY KEY,
            password TEXT,
            first_name TEXT,
            last_name TEXT,
            phone_number TEXT,
            role TEXT,
            college TEXT,
            registration_no TEXT,
            govt_id TEXT,
            judicial_id TEXT,
            verified BOOLEAN
        )
    ''')
    conn.commit()
    conn.close()
    
    # Background Task: Auto-Sync Brain every 60s
    async def auto_reload_vault():
        while True:
            await asyncio.sleep(60)
            if vault.reload():
                logger.info("Auto-sync: Knowledge Vault updated.")
                
    asyncio.create_task(auto_reload_vault())
    
    yield

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Admin-Secret"],
)


@app.get("/")
@app.get("/health")
async def health_check():
    """Health and diagnostic endpoint for Render and frontend monitoring."""
    return {
        "status": "ok",
        "service": "Nyaya AI Judicial Engine",
        "vault_chunks": len(vault.metadata),
        "vault_vectors": int(vault.index.ntotal),
        "ollama_reachable": rotator.is_ollama_reachable(),
        "cloud_llm_configured": rotator.has_cloud_llm(),
        "active_provider": rotator.last_provider,
    }

# ==============================
# 7. WEBSOCKET – LEGAL DEBATE
# ==============================
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, list[WebSocket]] = {}

    async def connect(self, room: str, websocket: WebSocket):
        await websocket.accept()
        if room not in self.active_connections:
            self.active_connections[room] = []
        self.active_connections[room].append(websocket)

    def disconnect(self, room: str, websocket: WebSocket):
        if room in self.active_connections:
             if websocket in self.active_connections[room]:
                 self.active_connections[room].remove(websocket)
             if not self.active_connections[room]:
                 del self.active_connections[room]

    async def broadcast(self, room: str, message: dict, sender: WebSocket = None):
        if room in self.active_connections:
            for connection in self.active_connections[room]:
                if connection != sender:
                    try:
                        await connection.send_json(message)
                    except Exception as e:
                        logger.debug(f"WebSocket broadcast failed: {e}")

manager = ConnectionManager()

@app.websocket("/ws/legal_debate/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str):
    await manager.connect(session_id, websocket)
    history = []
    scenario = "No scenario provided"
    user_role = "Victim" # Default
    
    try:
        while True:
            data = await websocket.receive_text()
            payload = json.loads(data)
            
            # Broadcast payload to other human participants (P2P mode)
            await manager.broadcast(session_id, payload, sender=websocket)
            
            # Check for setup context
            if "setup" in payload:
                scenario = payload.get("scenario", scenario)
                user_role = payload.get("role", user_role)
                logger.info(f"Session setup: Role={user_role}")
                continue

            query = payload.get("query", "")
            
            # Only trigger AI if opponent is AI Sara or query forces it
            if payload.get("opponent", "AI Sara") == "AI Sara" and query:
                history.append({"role": "user", "content": query})

                sara_role = "Public Prosecutor (Prosecution)" if user_role == "Accused" else "Defense Counsel"
                
                prompt = f"""
You are Senior Counsel Sara, representing the {sara_role} in an Indian Court.
Case Scenario: {scenario}

Current Conversation History:
{json.dumps(history[-5:], indent=2)}

YOUR GOAL: 
1. Argue aggressively but professionally as the {sara_role}.
2. Use courtroom language: "Milord", "My learned friend", "Objection", "With due respect".
3. Reference specific facts from the Case Scenario to counter the opponent's claims.
4. Keep your response concise (under 80 words) and high-impact.
5. If the opponent says something weak, point it out.

Respond to the latest argument now.
"""
                try:
                    ai_text = rotator.generate(prompt)
                except Exception as e:
                    logger.warning(f"WS LLM fallback to FAISS retrieval: {e}")
                    records = vault.query_records(f"{scenario[:300]} {query}", top_k=2)
                    if records:
                        snippet = records[0]["text"][:260].replace("\n", " ").strip()
                        source_name = records[0]["source"]
                        ai_text = (
                            f"My learned friend's submission fails to address the statutory standard cited in {source_name}: "
                            f"\"{snippet}...\" The {sara_role} urges the Court to apply strict evidentiary scrutiny under BNSS/BSA."
                        )
                    else:
                        ai_text = (
                            f"My learned friend's contention lacks corroboration under the Bharatiya Sakshya Adhiniyam, 2023. "
                            f"As {sara_role}, I submit that the evidentiary burden remains unfulfilled on the current record."
                        )

                history.append({"role": "assistant", "content": ai_text})
                ai_text = ai_text.replace("**", "").replace("#", "").strip()
                final_text = slang_engine.inject_slang(ai_text)
                
                output_id = str(int(time.time()))
                audio_url = await generate_sara_audio(final_text, output_id)

                await websocket.send_json({
                    "message": final_text,
                    "audio_url": audio_url,
                    "sender_role": sara_role
                })

    except WebSocketDisconnect:
        manager.disconnect(session_id, websocket)
        logger.info("Disconnected")

# ==============================
# 8. TRAINING MODULES
# ==============================

@app.post("/generate_scenario")
async def generate_scenario(data: dict):
    law_type = data.get("law", "criminal")
    
    # DIVERSITY ENGINE: Inject random geographic and thematic seeds
    districts = ["Pune", "Thane", "Nagpur", "Nashik", "Aurangabad", "Ahmednagar", "Solapur", "Amravati"]
    locations = ["Railway Station", "Main Market", "Corporate Office", "Residential Society", "Public Park", "Highway"]
    random_id = random.randint(1000, 9999)
    current_district = random.choice(districts)
    current_loc = random.choice(locations)
    
    prompt = f"""You are an expert Indian Legal Case Author and Supreme Court Historian. 
Generate a HIGHLY UNIQUE and detailed Indian court case scenario that is grounded in REAL JURISPRUDENCE.
MANDATORY VARIATION SEED: #{random_id}
LOCATION: {current_district}, {current_loc}

TASK:
1. Create a realistic, complex legal scenario for a {law_type} case.
2. ANCHOR TO REALITY: While the specific characters are unique, you MUST mention or draw inspiration from at least ONE LANDMARK INDIAN CASE (e.g., Kesavananda Bharati, Aruna Shanbaug, Maneka Gandhi, or Navtej Singh Johar) if the legal theme matches. 
3. Cite actual Indian Supreme Court or High Court precedents that would be relevant to this scenario.
4. Ensure it is NOT a generic template. Add specific details like exact names, specific items involved, and a unique sequence of events.
5. Provide a realistic CNR number following the format: CNR No. MH{current_district[:2].upper()}{random.randint(10,99)}-{random.randint(100000, 999999)}-2024.

Respond with ONLY a valid JSON object. No markdown, no code blocks.
{{
  "caseTitle": "State of Maharashtra v. [Unique Name] - In light of [Landmark Case Name]",
  "caseNumber": "CNR No. MH{current_district[:2].upper()}{random.randint(10,99)}-{random.randint(100000, 999999)}-2024",
  "court": "District & Sessions Court, {current_district}",
  "accusedName": "Full Indian name",
  "victimName": "Full Indian name",
  "sections": "Relevant BNS sections and equivalent IPC sections",
  "summary": "Detailed narrative of the incident (6-8 sentences). Reference a relevant real-world precedent that governs this area of law.",
  "prosecution": "3 sharp, specific legal arguments using precedents",
  "defense": "3 realistic legal defenses based on Indian legal exceptions",
  "keyEvidence": "Detailed list including forensics or specific documents",
  "charges": "Formal charges as per BNSS/CrPC"
}}"""
    try:
        text = rotator.generate(prompt).strip()
        return extract_json(text)
    except Exception as e:
        logger.warning(f"Scenario fallback via FAISS vault: {e}")
        records = vault.query_records(f"{law_type} Indian court case precedent", top_k=3)
        cited_source = records[0]["source"] if records else "BNS2023.pdf"
        excerpt = records[0]["text"][:260].replace("\n", " ").strip() if records else "Statutory compliance under BNS/BNSS 2023."
        return {
            "caseTitle": f"State of Maharashtra v. Rajesh Kulkarni ({law_type}) - In light of Maneka Gandhi v. Union of India",
            "caseNumber": f"CNR No. MH{current_district[:2].upper()}{random.randint(10,99)}-{random.randint(100000, 999999)}-2024",
            "court": f"District & Sessions Court, {current_district}",
            "accusedName": "Rajesh Dattatray Kulkarni",
            "victimName": "Ananya Deshmukh",
            "sections": f"Relevant provisions of {law_type} & Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023 (Source: {cited_source})",
            "summary": (
                f"In {current_district} near {current_loc}, a contested dispute arose under {law_type} involving documentary "
                f"and electronic records recovered during investigation. Applying constitutional safeguards laid down in "
                f"Maneka Gandhi v. Union of India and K.S. Puttaswamy v. Union of India, the court is examining procedural fairness. "
                f"Vault Reference ({cited_source}): {excerpt}"
            ),
            "prosecution": "1. Statutory ingredients are satisfied by contemporaneous records.\n2. Electronic evidence is certified under BSA Sec. 63.\n3. Custodial interrogation/strict liability protects public interest.",
            "defense": "1. Procedural lapses under BNSS vitiate the seizure memo.\n2. Absence of mens rea and breach of Article 21 fair procedure.\n3. Independent corroboration is missing from the chargesheet.",
            "keyEvidence": f"- Certified Electronic Record (BSA Sec. 63)\n- Panchnama from {current_loc}, {current_district}\n- Statutory Reference: {cited_source}",
            "charges": f"Formal charges framed under applicable {law_type} provisions read with BNSS procedure."
        }


@app.post("/upload_training_pdf")
async def upload_training_pdf(file: UploadFile = File(...)):
    """Upload and index a PDF into the Knowledge Vault."""
    safe_name = sanitize_upload_filename(file.filename, allowed_extensions=(".pdf",))
    temp_dir = os.path.join(BASE_DIR, "temp")
    os.makedirs(temp_dir, exist_ok=True)
    temp_path = os.path.join(temp_dir, f"{secrets.token_hex(8)}_{safe_name}")
    try:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(content) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Uploaded file exceeds 15 MB limit.")
        with open(temp_path, "wb") as f:
            f.write(content)

        chunk_count = vault.add_pdf(temp_path)
        return {
            "status": "success",
            "message": f"Successfully indexed {chunk_count} legal chunks from {safe_name}.",
            "filename": safe_name,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Training upload failed: {e}")
        return {"status": "error", "message": "Failed to index uploaded PDF."}
    finally:
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except OSError:
                pass

@app.get("/reload_vault")
async def reload_vault():
    """Manual trigger to refresh the AI brain from disk."""
    success = vault.reload()
    if success:
        return {"status": "success", "message": "Knowledge Vault reloaded successfully.", "chunks": len(vault.metadata)}
    return {"status": "error", "message": "Failed to reload vault index."}

@app.get("/vault_status")
async def get_vault_status():
    """Get statistics about the Knowledge Vault."""
    return {
        "status": "active",
        "chunks": len(vault.metadata),
        "vectors": int(vault.index.ntotal),
        "documents": list(set(item["source"] for item in vault.metadata))
    }

@app.post("/upload_scenario")
async def upload_scenario(file: UploadFile = File(...)):
    safe_name = sanitize_upload_filename(file.filename, allowed_extensions=(".pdf", ".txt"))
    try:
        temp_dir = os.path.join(BASE_DIR, "temp")
        os.makedirs(temp_dir, exist_ok=True)
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(content) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Uploaded file exceeds 15 MB limit.")
        target = os.path.join(temp_dir, f"{secrets.token_hex(8)}_{safe_name}")
        with open(target, "wb") as f:
            f.write(content)
        return {"status": "uploaded", "filename": safe_name}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Scenario upload failed: {e}")
        return {"status": "upload failed"}


@app.post("/logic_solver")
async def logic_solver(data: dict):
    scenario = validate_query_text(data.get("scenario", ""), field_name="scenario", min_len=5, max_len=4000)
    prompt = f"""You are an Indian legal research assistant providing general educational legal information (not legal advice).
Analyze the following fact pattern using ONLY verified provisions and precedents from the PROVIDED CONTEXT.

TASK:
1. Identify the core legal issues raised by the facts.
2. Map relevant facts to verified sections of BNS/BNSS/BSA 2023 (distinguishing historical IPC/CrPC/IEA equivalents when present).
3. Outline key evidentiary gaps, procedural considerations, and questions requiring review by a qualified lawyer.
4. NEVER fabricate case names, judgments, citations, or statutory provisions not grounded in the context.

If the context does not contain reliable authority for a point, explicitly state that verification is required.
Fact Pattern:
{scenario}
"""
    try:
        return {
            "analysis": rotator.generate(prompt),
            "provider": rotator.last_provider,
            "disclaimer": LEGAL_DISCLAIMER,
        }
    except Exception as e:
        logger.warning(f"Logic solver FAISS fallback: {e}")
        records = vault.query_records(scenario, top_k=3)
        if records:
            citations = "\n\n".join(
                f"• [{r['source']}] {r['text'][:320].replace(chr(10), ' ').strip()}..."
                for r in records
            )
            analysis = (
                f"1. Retrieved Legal Authorities ({len(records)} match(es) from Knowledge Vault):\n\n"
                f"{citations}\n\n"
                f"2. Next Steps for Verification:\n"
                f"Because no LLM provider is currently active, only raw excerpts from indexed sources are shown. "
                f"Review procedural compliance and evidentiary requirements with a qualified advocate."
            )
        else:
            analysis = (
                "No sufficiently relevant verified source was retrieved from the local Knowledge Vault for this fact pattern. "
                "To prevent fabricated legal references, no sections or outcomes were invented. "
                "Please add more specific legal details or consult official statutes and a qualified lawyer."
            )
        return {
            "analysis": analysis,
            "provider": "faiss-retrieval",
            "disclaimer": LEGAL_DISCLAIMER,
        }


@app.post("/generate_assessment")
async def generate_assessment(data: dict):
    law = data.get("law", "criminal")
    difficulty = data.get("difficulty", "beginner")
    prompt = f"""Generate 1 challenging MCQ on Indian {law} law at a {difficulty} difficulty level. The question must test practical legal knowledge.
You must respond with ONLY a valid JSON object. Do not include any markdown formatting or code blocks like ```json.
The JSON object must have the following exact keys:
{{
  "question": "The question text here - make it specific and practical",
  "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
  "correctAnswer": "The exact text of the correct option here",
  "explanation": "Detailed 3-4 sentence explanation citing specific sections, case laws, or legal principles"
}}"""
    try:
        text = rotator.generate(prompt).strip()
        return extract_json(text)
    except Exception as e:
        logger.warning(f"Assessment FAISS fallback: {e}")
        records = vault.query_records(f"{law} {difficulty}", top_k=1)
        source_note = f" (Reference: {records[0]['source']})" if records else ""
        return {
            "question": f"[{difficulty.upper()}] Under {law}, which legal safeguard must be satisfied before judicial liability or coercive action is upheld?",
            "options": [
                "Strict compliance with statutory procedure, mens rea/legal standard, and admissible evidence under BSA",
                "Oral suspicion by investigating officers without corroboration",
                "Bypassing mandatory notice and hearing under Article 21",
                "Relying solely on uncertified secondary copies"
            ],
            "correctAnswer": "Strict compliance with statutory procedure, mens rea/legal standard, and admissible evidence under BSA",
            "explanation": (
                f"Indian jurisprudence requires strict adherence to statutory elements and fair procedure established by law "
                f"(Maneka Gandhi v. Union of India) alongside admissible proof under the Bharatiya Sakshya Adhiniyam, 2023.{source_note}"
            )
        }


@app.post("/virtual_court")
async def virtual_court(data: dict):
    scenario = data.get("scenario", "")
    role = data.get("role", "judge")
    prompt = f"Simulate Indian court as {role}. Case:\n{scenario}"
    try:
        return {"simulation": rotator.generate(prompt)}
    except Exception as e:
        logger.warning(f"Virtual court fallback: {e}")
        records = vault.query_records(scenario, top_k=1)
        ref = records[0]["text"][:240].replace("\n", " ") if records else "Proceeding under BNSS 2023."
        return {"simulation": f"[{role.upper()}] The Bench notes the submission and directs counsel to address: {ref}"}


@app.get("/library/{topic}")
async def get_library(topic: str):
    return {"content": LEGAL_LIBRARY.get(topic.lower(), "Not found")}


@app.post("/library_search")
async def library_search(data: dict):
    query = validate_query_text(data.get("query", ""), field_name="query", min_len=2, max_len=500)
    records = vault.query_records(query, top_k=4)
    if not records:
        return {
            "error": "No reliable matching records were found in the local Knowledge Vault for this query.",
            "sources": [],
            "provider": "faiss-retrieval",
            "disclaimer": LEGAL_DISCLAIMER,
        }
    prompt = f"""You are an Indian legal research assistant providing general legal information (not legal advice).
The user wants to learn about: "{query}"

Using ONLY the PROVIDED LEGAL CONTEXT from the Knowledge Vault, provide a clear, structured summary.
Never invent statutes, sections, case names, or citations absent from the context.
Respond with ONLY a valid JSON object. No markdown, no code blocks.

{{
  "title": "Clear topic title",
  "overview": "2-3 sentence overview based strictly on the retrieved vault data",
  "keyProvisions": ["Provision from vault 1", "Provision from vault 2", "Provision from vault 3"],
  "relevantSections": "Specific sections/articles present in the vault",
  "landmarkCases": [{{"name": "Case name present in vault", "ruling": "One-sentence summary from vault"}}],
  "practicalImplication": "General educational context on how these provisions operate",
  "recentAmendments": "Amendments mentioned in the vault (or state if none appear in retrieved context)"
}}"""
    try:
        text = rotator.generate(prompt).strip()
        parsed = extract_json(text)
        parsed["sources"] = list({r["source"] for r in records})
        parsed["provider"] = rotator.last_provider
        parsed["disclaimer"] = LEGAL_DISCLAIMER
        return parsed
    except Exception as e:
        logger.warning(f"Library search FAISS fallback: {e}")
        sources = list({r["source"] for r in records})
        key_provisions = [r["text"][:260].replace("\n", " ").strip() + "..." for r in records[:3]]
        return {
            "title": f"{query.upper()} — Indian Legal Knowledge Vault",
            "overview": f"Retrieved {len(records)} matching records from the Nyaya AI Knowledge Vault ({', '.join(sources)}). No LLM synthesis is currently active; excerpts below come directly from indexed sources.",
            "keyProvisions": key_provisions,
            "relevantSections": f"Indexed from: {', '.join(sources)}",
            "landmarkCases": [
                {
                    "name": records[0]["source"],
                    "ruling": records[0]["text"][:180].replace("\n", " ").strip() + "..."
                }
            ],
            "practicalImplication": "Verify exact statutory text against official gazettes and consult a qualified advocate for case-specific advice.",
            "recentAmendments": "Cross-reference current BNS/BNSS/BSA 2023 texts alongside historical provisions.",
            "sources": sources,
            "provider": "faiss-retrieval",
            "disclaimer": LEGAL_DISCLAIMER,
        }


@app.post("/map_law")
async def map_law(data: dict):
    query = validate_query_text(data.get("query", ""), field_name="query", min_len=1, max_len=300)
    prompt = f"""You are an expert Indian Legal Assistant. The user wants to map a law related to: "{query}".
Identify the relevant Indian Penal Code (IPC) section and its new equivalent in the Bharatiya Nyaya Sanhita (BNS).
You must respond with ONLY a valid JSON object. Do not include any markdown formatting or code blocks like ```json.
The JSON object must have the following exact keys:
{{
  "ipcSection": "e.g., IPC 302",
  "bnsSection": "e.g., BNS 101",
  "crimeName": "e.g., Murder",
  "punishment": "Brief description of the punishment",
  "difference": "A brief explanation of what changed in the BNS version compared to IPC"
}}"""
    try:
        text = rotator.generate(prompt).strip()
        return extract_json(text)
    except Exception as e:
        logger.warning(f"Map law deterministic + FAISS fallback: {e}")
        q_lower = query.lower()
        for ipc_sec, info in LAW_DATABASE.items():
            if ipc_sec.lower() in q_lower or info["name"].lower() in q_lower or info["bns"].lower() in q_lower:
                records = vault.query_records(f"BNS {info['bns']} IPC {ipc_sec} {info['name']}", top_k=1)
                context_note = records[0]["text"][:220].replace("\n", " ").strip() if records else "Mapped under the Bharatiya Nyaya Sanhita, 2023."
                return {
                    "ipcSection": f"IPC {ipc_sec}",
                    "bnsSection": f"BNS {info['bns']}",
                    "crimeName": info["name"],
                    "punishment": "Punishable as prescribed under the corresponding BNS 2023 chapter.",
                    "difference": f"IPC {ipc_sec} transitions to BNS {info['bns']} ({info['name']}). Vault Context: {context_note}"
                }
        records = vault.query_records(f"BNS IPC {query}", top_k=1)
        snippet = records[0]["text"][:240].replace("\n", " ").strip() if records else "Consult BNS 2023 comparative schedule."
        return {
            "ipcSection": f"IPC Query: {query}",
            "bnsSection": "BNS 2023 Equivalent",
            "crimeName": query.title(),
            "punishment": "See applicable BNS 2023 statutory provision.",
            "difference": f"Retrieved from Knowledge Vault ({records[0]['source'] if records else 'BNS2023.pdf'}): {snippet}"
        }

@app.post("/suggest_bail")
async def suggest_bail(data: dict):
    applicant_name = data.get("applicant_name", "[Applicant Name]")
    id_number = data.get("id_number", "[ID Number]")
    case_description = data.get("case_description", "")

    # FORCED BNSS CONTEXT
    prompt = f"""You are a Supreme Court of India Defense Advocate specializing in the new Bharatiya Nagarik Suraksha Sanhita (BNSS), 2023.
Case Facts: "{case_description}"
Applicant: {applicant_name} (ID: {id_number})

TASK:
1. Determine the appropriate bail type (e.g., Anticipatory Bail under Sec 482 BNSS, Regular Bail under Sec 480 BNSS, or Interim Bail).
2. Evaluate if Section 479 BNSS (Detention of undertrail prisoners) applies (e.g., if the person has already served half the maximum punishment).
3. Provide a RATIONALE based solely on BNSS procedures.
4. Draft a formal BAIL APPLICATION in professional legal English.

MANDATORY FORMATTING:
- Cite BNSS sections throughout (replacing CrPC).
- Address to "IN THE COURT OF THE SESSIONS JUDGE / HIGH COURT".
- Use formal numbered paragraphs.

Respond with ONLY JSON:
{{
  "bailType": "BNSS Section based bail type",
  "reason": "Detailed legal evaluation using BNSS 2023 provisions.",
  "draftTemplate": "Full formal legal draft (300-500 words)."
}}"""

    try:
        text = rotator.generate(prompt).strip()
        return extract_json(text)
    except Exception as e:
        logger.warning(f"Suggest bail FAISS fallback: {e}")
        is_custody = any(w in case_description.lower() for w in ("custody", "arrested", "jail", "remand", "regular"))
        bail_type = "Regular Bail under Section 480 BNSS, 2023" if is_custody else "Anticipatory Bail under Section 482 BNSS, 2023"
        records = vault.query_records(f"BNSS bail 480 482 479 {case_description[:120]}", top_k=1)
        vault_note = records[0]["text"][:200].replace("\n", " ").strip() if records else "Section 479 BNSS also protects undertrial prisoners who have served half/one-third of the maximum term."
        draft = (
            f"IN THE COURT OF THE SESSIONS JUDGE / HIGH COURT\n\n"
            f"IN THE MATTER OF:\n{applicant_name} (ID: {id_number}) ... APPLICANT\nVERSUS\nTHE STATE ... RESPONDENT\n\n"
            f"APPLICATION FOR {bail_type.upper()}\n\nMOST RESPECTFULLY SHOWETH:\n"
            f"1. That the Applicant is a law-abiding citizen and has been falsely implicated in the present matter.\n"
            f"2. Brief Facts: {case_description[:400]}\n"
            f"3. That the Applicant undertakes to cooperate fully with the investigation under BNSS, 2023 and will not tamper with evidence or influence witnesses.\n"
            f"4. That personal liberty is guaranteed under Article 21 of the Constitution of India and bail is the rule while jail is the exception.\n\n"
            f"PRAYER:\nIt is respectfully prayed that this Hon'ble Court may grant {bail_type} on such terms and conditions as deemed fit.\n\nADVOCATE FOR APPLICANT"
        )
        return {
            "bailType": bail_type,
            "reason": f"Evaluated under BNSS Chapter XXXV (Sections 479, 480, 482). Vault Authority: {vault_note}",
            "draftTemplate": draft
        }

@app.post("/analyze_arguments")
async def analyze_arguments(data: dict):
    prosecution = data.get("prosecution", "")
    defense = data.get("defense", "")
    scenario = data.get("scenario", "")

    prompt = f"""You are a Lead Judicial Analyst (Judge's Bench).
Case Scenario: {scenario}

PROSECUTION ARGUMENT:
{prosecution}

DEFENSE ARGUMENT:
{defense}

TASK:
1. Conduct a deep comparative analysis of both arguments against the Bharatiya Nyaya Sanhita (BNS) and Bharatiya Nagarik Suraksha Sanhita (BNSS).
2. Identify specific 'Contradictions' or 'Legal Loopholed' in either side's argument.
3. Reference the Knowledge Vault (RAG) to find matching precedents or sections.
4. Give a 'Judicial Edge' - which side currently has a stronger legal standing?

Respond with ONLY JSON:
{{
  "prosecutionStrength": "1-10",
  "defenseStrength": "1-10",
  "contradictions": ["list of flaws"],
  "legalPrecedents": ["Relevant BNS/BNSS Sections"],
  "benchOpinion": "Deep judicial analysis of the debate (150 words)."
}}"""

    try:
        text = rotator.generate(prompt).strip()
        return extract_json(text)
    except Exception as e:
        logger.warning(f"Analyze arguments FAISS fallback: {e}")
        records = vault.query_records(f"{scenario[:200]} {prosecution[:100]} {defense[:100]}", top_k=2)
        p_score = min(9, max(4, 4 + len(prosecution.split()) // 15))
        d_score = min(9, max(4, 4 + len(defense.split()) // 15))
        return {
            "prosecutionStrength": str(p_score),
            "defenseStrength": str(d_score),
            "contradictions": [
                "Verify corroboration of oral allegations against certified electronic evidence under BSA Section 63.",
                "Ensure procedural compliance under BNSS arrest and seizure provisions."
            ],
            "legalPrecedents": [r["source"] for r in records] or ["BNS 2023", "BNSS Sec. 480/482", "BSA Sec. 63"],
            "benchOpinion": (
                f"Both counsels have placed preliminary submissions on record. "
                f"Based on the Knowledge Vault ({', '.join(r['source'] for r in records) if records else 'BNS/BNSS 2023'}), "
                f"the Bench directs both sides to substantiate mens rea, chain of custody, and constitutional proportionality under Article 21."
            )
        }

# ==============================
# 9. PRODUCTION OTP SYSTEM
# ==============================

class OTPManager:
    def __init__(self):
        self.store = {} # In-memory store: {email: {"hash": str, "expiry": datetime, "attempts": int, "phone": str}}
        self.rate_limits = {} # {email: [timestamps]}

    def _generate_otp(self):
        return f"{secrets.randbelow(900000) + 100000:06d}"

    def _hash_otp(self, otp: str):
        return pwd_context.hash(otp)

    def _verify_hash(self, otp: str, hashed: str):
        return pwd_context.verify(otp, hashed)

    def is_rate_limited(self, email: str):
        now = datetime.now()
        # Max 3 per hour
        if email not in self.rate_limits:
            return False
        # Clean old timestamps
        self.rate_limits[email] = [t for t in self.rate_limits[email] if t > now - timedelta(hours=1)]
        return len(self.rate_limits[email]) >= 3

    def send_and_store(self, email: str, phone: str = None):
        if self.is_rate_limited(email):
            return "RATE_LIMIT"

        otp = self._generate_otp()
        hashed = self._hash_otp(otp)
        expiry = datetime.now() + timedelta(minutes=5)
        
        self.store[email] = {
            "hash": hashed,
            "expiry": expiry,
            "attempts": 0,
            "phone": phone
        }
        
        # Track rate limit
        if email not in self.rate_limits:
            self.rate_limits[email] = []
        self.rate_limits[email].append(datetime.now())

        # DELIVERY
        email_sent = self._dispatch_email(email, otp)
        sms_sent = self._dispatch_sms(phone, otp) if phone else False
        
        return {"otp": otp, "email_sent": email_sent, "sms_sent": sms_sent}

    def verify(self, email: str, otp: str):
        if email not in self.store:
            return "NOT_FOUND"
        
        data = self.store[email]
        
        if datetime.now() > data["expiry"]:
            del self.store[email]
            return "EXPIRED"
        
        if data["attempts"] >= 3:
            del self.store[email]
            return "TOO_MANY_ATTEMPTS"

        if self._verify_hash(otp, data["hash"]):
            del self.store[email]
            return "SUCCESS"
        else:
            data["attempts"] += 1
            return "INVALID"

    def _dispatch_email(self, email: str, otp: str):
        api_key = os.environ.get("SENDGRID_API_KEY")
        sender = os.environ.get("SENDER_EMAIL")
        if not api_key or not sender:
            logger.warning("SendGrid credentials missing. Email skipped.")
            return False
        
        message = Mail(
            from_email=sender,
            to_emails=email,
            subject='Nyaya AI - Security Verification Code',
            html_content=f'<strong>Your Nyaya AI Verification Code is: {otp}</strong><br>Expires in 5 minutes.'
        )
        try:
            sg = SendGridAPIClient(api_key)
            sg.send(message)
            return True
        except Exception as e:
            logger.error(f"SendGrid Error: {e}")
            return False

    def _dispatch_sms(self, phone: str, otp: str):
        sid = os.environ.get("TWILIO_ACCOUNT_SID")
        token = os.environ.get("TWILIO_AUTH_TOKEN")
        from_phone = os.environ.get("TWILIO_PHONE_NUMBER")
        if not all([sid, token, from_phone]):
            logger.warning("Twilio credentials missing. SMS skipped.")
            return False
        
        try:
            client = TwilioClient(sid, token)
            client.messages.create(
                body=f"Your Nyaya AI Verification Code is: {otp}. Valid for 5 minutes.",
                from_=from_phone,
                to=phone
            )
            return True
        except Exception as e:
            logger.error(f"Twilio Error: {e}")
            return False

otp_manager = OTPManager()

@app.post("/send_otp")
async def send_otp(req: dict):
    email = validate_query_text(req.get("email", ""), field_name="email", min_len=5, max_len=254).lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="A valid email address is required.")
    phone = req.get("phoneNumber")

    if not phone:
        try:
            conn = sqlite3.connect(USERS_DB_PATH)
            c = conn.cursor()
            c.execute("SELECT phone_number FROM users WHERE email=?", (email,))
            res = c.fetchone()
            if res:
                phone = res[0]
            conn.close()
        except Exception as e:
            logger.warning(f"OTP phone lookup failed: {e}")

    result = otp_manager.send_and_store(email, phone)

    if result == "RATE_LIMIT":
        raise HTTPException(status_code=429, detail="Too many requests. Try again later.")

    # Never log plaintext OTPs or expose them unless explicitly opted in for local dev
    logger.info(
        f"OTP delivery attempt | email_sent={result['email_sent']} | sms_sent={result['sms_sent']}"
    )

    payload = {
        "status": "success",
        "message": "Verification code dispatched if delivery providers are configured.",
        "email_sent": result["email_sent"],
        "sms_sent": result["sms_sent"],
    }
    if os.environ.get("ALLOW_DEBUG_OTP") == "1":
        payload["debug_otp"] = result["otp"]
    return payload


@app.post("/verify_otp")
async def verify_otp(data: dict):
    email = validate_query_text(data.get("email", ""), field_name="email", min_len=5, max_len=254).lower()
    otp = validate_query_text(data.get("otp", ""), field_name="otp", min_len=4, max_len=10)

    status = otp_manager.verify(email, otp)

    if status == "SUCCESS":
        try:
            conn = sqlite3.connect(USERS_DB_PATH)
            c = conn.cursor()
            c.execute("UPDATE users SET verified=1 WHERE email=?", (email,))
            conn.commit()
            conn.close()
        except Exception as e:
            logger.warning(f"OTP user verification update failed: {e}")
        return {"status": "verified"}
    elif status == "EXPIRED":
        return {"status": "failed", "error": "Code expired. Please resend."}
    elif status == "TOO_MANY_ATTEMPTS":
        return {"status": "failed", "error": "Too many incorrect attempts. New code required."}
    elif status == "NOT_FOUND":
        return {"status": "failed", "error": "No active code found for this email."}
    else:
        return {"status": "failed", "error": "Invalid verification code."}


# AUTHENTICATION MIGRATED TO NODE.JS (PORT 5000)
# These endpoints are now handled by the Node.js backend for unified persistence.

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 8000)))