import os
import re
import json
import math
import time
import logging
import urllib.request
from collections import Counter
import numpy as np
import faiss
from pypdf import PdfReader

logger = logging.getLogger("NyayaAI_Vault")

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "into", "under", "shall", "may", "can",
    "any", "all", "such", "been", "being", "which", "who", "whom", "whose",
    "what", "when", "where", "how", "why", "about", "indian", "law", "act",
    "case", "legal", "explain", "tell", "give", "provide", "please", "code",
}


class KnowledgeVault:
    def __init__(self, index_path="knowledge_vault.index", meta_path="knowledge_meta.json"):
        base_dir = os.path.dirname(os.path.abspath(__file__))
        self.index_path = index_path if os.path.isabs(index_path) else os.path.join(base_dir, index_path)
        self.meta_path = meta_path if os.path.isabs(meta_path) else os.path.join(base_dir, meta_path)
        self.ollama_base = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
        self.ollama_url = f"{self.ollama_base}/api/embeddings"
        self.ollama_model = os.environ.get("OLLAMA_EMBED_MODEL", "nomic-embed-text")
        self.dimension = 768  # nomic-embed-text dimension
        self._ollama_available = None
        self._ollama_checked_at = 0.0

        # Initialize FAISS index
        if os.path.exists(self.index_path) and os.path.exists(self.meta_path):
            try:
                self.index = faiss.read_index(self.index_path)
                with open(self.meta_path, "r", encoding="utf-8") as f:
                    self.metadata = json.load(f)
                logger.info(f"Loaded existing vault with {len(self.metadata)} chunks.")
            except Exception as e:
                logger.warning(f"Could not load existing index ({e}), initializing new.")
                self.index = faiss.IndexFlatL2(self.dimension)
                self.metadata = []
        else:
            self.index = faiss.IndexFlatL2(self.dimension)
            self.metadata = []
            logger.info("Initialized new empty Knowledge Vault.")

    def reload(self):
        """Reload the index and metadata from disk to sync with indexer."""
        if os.path.exists(self.index_path) and os.path.exists(self.meta_path):
            try:
                self.index = faiss.read_index(self.index_path)
                with open(self.meta_path, "r", encoding="utf-8") as f:
                    self.metadata = json.load(f)
                logger.info(f"Vault reloaded: {len(self.metadata)} chunks.")
                return True
            except Exception as e:
                logger.error(f"Reload error: {e}")
        return False

    def _can_reach_ollama(self) -> bool:
        """Cache Ollama availability for 30s so cloud deployments fail fast."""
        now = time.time()
        if self._ollama_available is not None and (now - self._ollama_checked_at) < 30:
            return self._ollama_available
        try:
            req = urllib.request.Request(f"{self.ollama_base}/api/tags", method="GET")
            with urllib.request.urlopen(req, timeout=1.5) as resp:
                self._ollama_available = resp.status == 200
        except Exception:
            self._ollama_available = False
        self._ollama_checked_at = now
        return self._ollama_available

    def get_embedding(self, text: str, timeout: int = 15):
        """Get vector embedding from local/remote Ollama when reachable."""
        if not self._can_reach_ollama():
            return None

        payload = {
            "model": self.ollama_model,
            "prompt": text[:4000],
        }
        try:
            req = urllib.request.Request(
                self.ollama_url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=timeout) as response:
                result = json.loads(response.read().decode("utf-8"))
                return np.array(result["embedding"], dtype="float32")
        except Exception as e:
            logger.warning(f"Embedding fallback triggered ({e})")
            self._ollama_available = False
            self._ollama_checked_at = time.time()
            return None

    def add_pdf(self, pdf_path: str) -> int:
        """Parse PDF, chunk it by legal sections, and add to FAISS index."""
        reader = PdfReader(pdf_path)
        text_content = ""
        for page in reader.pages:
            extracted = page.extract_text() or ""
            text_content += extracted + "\n"

        sections = re.split(r"(\n(?:Section|SEC\.|Article)\s+\d+)", text_content)

        chunks = []
        if len(sections) > 1:
            for i in range(1, len(sections), 2):
                header = sections[i].strip()
                body = sections[i + 1][:2000] if i + 1 < len(sections) else ""
                chunks.append(f"{header}\n{body}")
        else:
            chunk_size = 700
            overlap = 150
            for i in range(0, len(text_content), chunk_size - overlap):
                chunks.append(text_content[i : i + chunk_size])

        new_embeddings = []
        new_meta = []

        for i, chunk in enumerate(chunks):
            clean_chunk = chunk.strip()
            if len(clean_chunk) < 50:
                continue

            embedding = None
            for attempt in range(3):
                embedding = self.get_embedding(clean_chunk, timeout=180)
                if embedding is not None:
                    break
                time.sleep(2)

            if embedding is not None:
                new_embeddings.append(embedding)
                new_meta.append({
                    "text": clean_chunk,
                    "source": os.path.basename(pdf_path),
                    "chunk_id": i,
                })

        if new_embeddings:
            self.index.add(np.array(new_embeddings))
            self.metadata.extend(new_meta)
            self.save()
            return len(new_meta)
        return 0

    def _tokenize(self, text: str):
        tokens = re.findall(r"[a-z0-9]+", text.lower())
        return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]

    def lexical_search(self, text: str, top_k: int = 5):
        """Zero-dependency lexical retrieval over the 4,073 FAISS metadata chunks when Ollama embeddings are offline."""
        if not self.metadata:
            return []

        tokens = self._tokenize(text)
        if not tokens:
            return []

        query_counts = Counter(tokens)
        numbers = set(re.findall(r"\b\d+[a-z]?\b", text.lower()))
        phrase = text.lower().strip()

        scored = []
        for idx, item in enumerate(self.metadata):
            doc_text = item.get("text", "")
            doc_lower = doc_text.lower()
            score = 0.0
            matched_distinct = 0

            if len(phrase) >= 4 and phrase in doc_lower:
                score += 14.0

            for num in numbers:
                if re.search(rf"\b{re.escape(num)}\b", doc_lower):
                    score += 8.0
                    matched_distinct += 1

            for tok, q_freq in query_counts.items():
                if tok in numbers:
                    continue
                hits = len(re.findall(rf"\b{re.escape(tok)}\b", doc_lower))
                if hits:
                    matched_distinct += 1
                    score += (1.5 + math.log(hits)) * q_freq * (1.8 if len(tok) > 4 else 1.0)

            if score > 0:
                score += matched_distinct * 6.0
                src = item.get("source", "")
                if any(k in src.lower() for k in ("bns", "bnss", "bsa", "ipc", "criminal")):
                    score *= 1.15
                scored.append((score, idx, item))

        scored.sort(key=lambda x: x[0], reverse=True)
        results = []
        seen = set()
        for score, _, item in scored:
            sig = re.sub(r"\s+", " ", item.get("text", "")[:120].lower()).strip()
            if sig in seen:
                continue
            seen.add(sig)
            results.append({
                "source": item.get("source", "Indian Legal Archive"),
                "text": item.get("text", ""),
                "score": round(score, 2),
                "mode": "lexical",
            })
            if len(results) >= top_k:
                break
        return results

    def query_records(self, text: str, top_k: int = 5):
        """Return structured records from FAISS vector search, falling back to lexical search over indexed chunks."""
        if not self.metadata:
            return []

        query_embedding = self.get_embedding(text)
        if query_embedding is not None and self.index.ntotal > 0:
            distances, indices = self.index.search(np.array([query_embedding]), top_k)
            records = []
            for rank, idx in enumerate(indices[0]):
                if 0 <= idx < len(self.metadata):
                    item = self.metadata[idx]
                    records.append({
                        "source": item.get("source", "Unknown"),
                        "text": item.get("text", ""),
                        "score": round(float(distances[0][rank]), 4),
                        "mode": "faiss-vector",
                    })
            if records:
                return records

        return self.lexical_search(text, top_k=top_k)

    def query(self, text: str, top_k: int = 5) -> str:
        """Search vault with FAISS vectors (or lexical fallback) and return formatted legal context."""
        records = self.query_records(text, top_k=top_k)
        if not records:
            return ""

        context = "\n--- RELEVANT LEGAL CONTEXT ---\n"
        for item in records:
            context += f"[Source: {item['source']}]\n{item['text']}\n\n"
        return context

    def save(self):
        faiss.write_index(self.index, self.index_path)
        with open(self.meta_path, "w", encoding="utf-8") as f:
            json.dump(self.metadata, f)


vault = KnowledgeVault()
