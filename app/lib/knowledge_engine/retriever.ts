import { isSupabaseConfigured } from "../supabase/config";
import { createServerSupabaseClient } from "../supabase/server";
import { CURATED_KNOWLEDGE_DOCUMENTS } from "./curated_dataset";
import {
  computeDeterministicEmbedding,
  cosineSimilarity,
  formatPgVectorLiteral,
  tokenizeLegalText,
} from "./embeddings";
import { getLocalIngestedDocuments } from "./ingest";
import type { KnowledgeDocumentRecord, RetrievedAuthorityMatch } from "./types";

export interface HybridSearchOptions {
  query: string;
  jurisdiction?: string;
  legalDomain?: string;
  includeHistorical?: boolean;
  limit?: number;
}

function computeKeywordScore(
  query: string,
  queryTerms: string[],
  doc: KnowledgeDocumentRecord,
  sectionNumber: string | null,
  paragraphNumber: string | null,
  heading: string | null,
  content: string
): number {
  const normalizedQuery = query.toLowerCase().trim();
  const searchable = [
    doc.title,
    doc.issuingAuthority,
    doc.legalDomain,
    doc.citation || "",
    sectionNumber || "",
    paragraphNumber || "",
    heading || "",
    content,
  ]
    .join(" ")
    .toLowerCase();

  let hits = 0;
  for (const term of queryTerms) {
    if (searchable.includes(term)) {
      hits += 1;
    }
  }

  let baseScore = queryTerms.length > 0 ? hits / queryTerms.length : 0;

  // Boost exact statute section / article numbers (e.g., "section 35", "article 21", "66a", "303")
  const queryNums = normalizedQuery.match(/\b(?:article|section|sec|art)?\s*(\d+[a-z]?)\b/gi) || [];
  if (queryNums.length > 0 && sectionNumber) {
    const secLower = sectionNumber.toLowerCase();
    for (const qn of queryNums) {
      const code = qn.replace(/^(article|section|sec|art)\s*/i, "").trim().toLowerCase();
      if (code && secLower.includes(code)) {
        baseScore += 0.45;
      }
    }
  }

  // Exact case title or statute phrase boost
  if (doc.title.toLowerCase().includes(normalizedQuery) && normalizedQuery.length >= 4) {
    baseScore += 0.35;
  }

  return Math.min(1, Number(baseScore.toFixed(4)));
}

export async function searchKnowledgeEngine(options: HybridSearchOptions): Promise<{
  matches: RetrievedAuthorityMatch[];
  retrievalMode: "postgresql_pgvector" | "hybrid_verified_index";
}> {
  const query = options.query.trim();
  const limit = Math.max(1, Math.min(20, options.limit ?? 6));
  const includeHistorical = options.includeHistorical ?? true;
  const queryEmbedding = computeDeterministicEmbedding(query);

  // 1. Attempt PostgreSQL + pgvector hybrid retrieval if Supabase is configured & seeded
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const { data, error } = await supabase.rpc("search_knowledge_chunks", {
          query_text: query,
          query_embedding: formatPgVectorLiteral(queryEmbedding),
          filter_jurisdiction:
            options.jurisdiction && options.jurisdiction !== "All" ? options.jurisdiction : null,
          filter_domain:
            options.legalDomain && options.legalDomain !== "All" ? options.legalDomain : null,
          include_historical: includeHistorical,
          match_count: limit,
        });

        if (!error && Array.isArray(data) && data.length > 0) {
          const matches: RetrievedAuthorityMatch[] = data.map((row) => ({
            chunkId: String(row.chunk_id),
            documentId: String(row.document_id),
            title: String(row.title),
            issuingAuthority: String(row.issuing_authority),
            documentDate: String(row.document_date),
            jurisdiction: String(row.jurisdiction),
            legalDomain: String(row.legal_domain),
            legislationStatus: row.legislation_status,
            citation: row.citation || null,
            supersededBy: row.superseded_by || null,
            supersedes: row.supersedes || null,
            sourceUrl: String(row.source_url),
            version: String(row.version),
            sectionNumber: row.section_number || null,
            paragraphNumber: row.paragraph_number || null,
            heading: row.heading || null,
            excerpt: String(row.content),
            keywordScore: Number(row.keyword_score ?? 0),
            semanticScore: Number(row.semantic_score ?? 0),
            combinedScore: Number(row.combined_score ?? 0),
            retrievalMethod: "pgvector_hybrid",
          }));
          return { matches, retrievalMode: "postgresql_pgvector" };
        }
      }
    } catch {
      // Fall back smoothly to verified in-process index if RPC isn't migrated yet
    }
  }

  // 2. Hybrid keyword + vector retrieval strictly over VERIFIED documents
  const verifiedDocs: KnowledgeDocumentRecord[] = [
    ...CURATED_KNOWLEDGE_DOCUMENTS,
    ...getLocalIngestedDocuments("verified"),
  ];

  const queryTerms = Array.from(new Set(tokenizeLegalText(query)));
  const candidates: RetrievedAuthorityMatch[] = [];

  for (const doc of verifiedDocs) {
    // Hard invariant: never leak unverified or rejected records
    if (doc.verificationStatus !== "verified") continue;
    if (!includeHistorical && doc.legislationStatus === "historical_legislation") continue;
    if (
      options.jurisdiction &&
      options.jurisdiction !== "All" &&
      doc.jurisdiction.toLowerCase() !== options.jurisdiction.toLowerCase()
    ) {
      continue;
    }
    if (
      options.legalDomain &&
      options.legalDomain !== "All" &&
      !doc.legalDomain.toLowerCase().includes(options.legalDomain.toLowerCase())
    ) {
      continue;
    }

    for (const chunk of doc.chunks) {
      const keywordScore = computeKeywordScore(
        query,
        queryTerms,
        doc,
        chunk.sectionNumber,
        chunk.paragraphNumber,
        chunk.heading,
        chunk.content
      );
      const semanticScore = Number(cosineSimilarity(queryEmbedding, chunk.embedding).toFixed(4));
      const combinedScore = Number((keywordScore * 0.65 + semanticScore * 0.35).toFixed(4));

      if (keywordScore > 0 || semanticScore >= 0.25) {
        candidates.push({
          chunkId: chunk.id,
          documentId: doc.id,
          title: doc.title,
          issuingAuthority: doc.issuingAuthority,
          documentDate: doc.documentDate,
          jurisdiction: doc.jurisdiction,
          legalDomain: doc.legalDomain,
          legislationStatus: doc.legislationStatus,
          citation: doc.citation,
          supersededBy: doc.supersededBy,
          supersedes: doc.supersedes,
          sourceUrl: doc.sourceUrl,
          version: doc.version,
          sectionNumber: chunk.sectionNumber,
          paragraphNumber: chunk.paragraphNumber,
          heading: chunk.heading,
          excerpt: chunk.content,
          keywordScore,
          semanticScore,
          combinedScore,
          retrievalMethod: "local_hybrid",
        });
      }
    }
  }

  candidates.sort((a, b) => b.combinedScore - a.combinedScore);
  return {
    matches: candidates.slice(0, limit),
    retrievalMode: "hybrid_verified_index",
  };
}
