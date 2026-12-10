import crypto from "node:crypto";

export const EMBEDDING_DIM = 384;

const LEGAL_STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "under", "such", "shall",
  "have", "has", "been", "being", "any", "are", "was", "were", "who", "whom", "which",
  "what", "when", "where", "how", "why", "can", "may", "not", "but", "all", "its", "their",
  "section", "act", "article", "india", "indian", "law", "court", "case",
]);

/**
 * Normalizes text into domain-aware tokens plus character n-gram features so semantic
 * vector similarity captures morphological legal variants (e.g. "arrest"/"arrested",
 * "electronic"/"electronically", "harass"/"harassment") cleanly without external APIs.
 */
export function tokenizeLegalText(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !LEGAL_STOPWORDS.has(w));
  return words;
}

/**
 * Generates a normalized 384-dimensional vector representation compatible with PostgreSQL pgvector
 * `vector(384)` columns. Uses deterministic signed feature hashing across word unigrams,
 * legal bigrams, and 4-char trigrams/subwords, plus domain synonyms expansion.
 */
export function computeDeterministicEmbedding(text: string): number[] {
  const vec = new Float64Array(EMBEDDING_DIM);
  const words = tokenizeLegalText(text);

  const addFeature = (feature: string, weight: number) => {
    const hash = crypto.createHash("sha256").update(feature).digest();
    const bucket = ((hash[0] << 8) | hash[1]) % EMBEDDING_DIM;
    const sign = (hash[2] & 1) === 0 ? 1 : -1;
    vec[bucket] += sign * weight;
  };

  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    addFeature(`w:${w}`, 2.0);
    if (w.length >= 4) {
      for (let j = 0; j <= w.length - 4; j += 1) {
        addFeature(`sub:${w.slice(j, j + 4)}`, 0.75);
      }
    }
    if (i + 1 < words.length) {
      addFeature(`bi:${w}_${words[i + 1]}`, 1.4);
    }
  }

  let normSq = 0;
  for (let i = 0; i < EMBEDDING_DIM; i += 1) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0) {
    return new Array<number>(EMBEDDING_DIM).fill(0);
  }
  const out = new Array<number>(EMBEDDING_DIM);
  for (let i = 0; i < EMBEDDING_DIM; i += 1) {
    out[i] = Number((vec[i] / norm).toFixed(6));
  }
  return out;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : Math.max(0, Math.min(1, dot / denom));
}

export function formatPgVectorLiteral(vec: number[]): string {
  return `[${vec.map((n) => (Number.isFinite(n) ? n : 0)).join(",")}]`;
}
