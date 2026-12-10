import crypto from "node:crypto";
import { createAdminSupabaseClient } from "../supabase/admin";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "../supabase/config";
import { createServerSupabaseClient } from "../supabase/server";
import { chunkLegalDocument, extractTextFromHtml, extractTextFromPdfBuffer } from "./extractor";
import { formatPgVectorLiteral } from "./embeddings";
import type {
  KnowledgeDocumentRecord,
  KnowledgeVerificationStatus,
  LegislationStatus,
  SourceFormat,
} from "./types";

export interface IngestDocumentInput {
  title: string;
  issuingAuthority: string;
  documentDate: string;
  jurisdiction: string;
  legalDomain: string;
  legislationStatus: LegislationStatus;
  citation?: string | null;
  supersededBy?: string | null;
  supersedes?: string | null;
  sourceUrl: string;
  version: string;
  sourceFormat: Exclude<SourceFormat, "curated_json">;
  rawHtml?: string;
  rawText?: string;
  pdfBuffer?: Buffer;
  uploadedBy?: string | null;
}

/**
 * In-memory staging & review store used strictly when Supabase is not configured locally.
 * Uses globalThis so Next.js route modules share state consistently across requests.
 */
const globalKnowledgeState = globalThis as unknown as {
  __nyayaIngestedDocs?: Map<string, KnowledgeDocumentRecord>;
};

function getLocalIngestedMap(): Map<string, KnowledgeDocumentRecord> {
  if (!globalKnowledgeState.__nyayaIngestedDocs) {
    globalKnowledgeState.__nyayaIngestedDocs = new Map<string, KnowledgeDocumentRecord>();
  }
  return globalKnowledgeState.__nyayaIngestedDocs;
}

export function getLocalIngestedDocuments(
  statusFilter?: KnowledgeVerificationStatus
): KnowledgeDocumentRecord[] {
  const all = Array.from(getLocalIngestedMap().values());
  if (!statusFilter) return all;
  return all.filter((d) => d.verificationStatus === statusFilter);
}

export function resetLocalKnowledgeStoreForTests() {
  getLocalIngestedMap().clear();
}

export function validateIngestInput(
  raw: Record<string, unknown>
): { ok: true; value: Omit<IngestDocumentInput, "pdfBuffer" | "uploadedBy"> } | { ok: false; error: string } {
  const reqStr = (key: string, min = 2): string | null => {
    const v = raw[key];
    return typeof v === "string" && v.trim().length >= min ? v.trim() : null;
  };

  const title = reqStr("title", 3);
  const issuingAuthority = reqStr("issuingAuthority", 3);
  const documentDate = reqStr("documentDate", 4);
  const jurisdiction = reqStr("jurisdiction", 2);
  const legalDomain = reqStr("legalDomain", 2);
  const sourceUrl = reqStr("sourceUrl", 8);
  const version = reqStr("version", 1) || "v1.0";
  const legislationStatus = raw.legislationStatus as LegislationStatus;
  const sourceFormat = raw.sourceFormat as IngestDocumentInput["sourceFormat"];

  if (!title) return { ok: false, error: "Document title (min 3 chars) is required." };
  if (!issuingAuthority) return { ok: false, error: "Court or issuing authority is required." };
  if (!documentDate) return { ok: false, error: "Document date (YYYY-MM-DD) is required." };
  if (!jurisdiction) return { ok: false, error: "Jurisdiction is required." };
  if (!legalDomain) return { ok: false, error: "Legal domain is required." };
  if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) {
    return { ok: false, error: "A valid https:// or http:// sourceUrl is required." };
  }
  if (
    legislationStatus !== "current_legislation" &&
    legislationStatus !== "historical_legislation" &&
    legislationStatus !== "judicial_precedent"
  ) {
    return {
      ok: false,
      error:
        "legislationStatus must be 'current_legislation', 'historical_legislation', or 'judicial_precedent'.",
    };
  }
  if (sourceFormat !== "pdf" && sourceFormat !== "html" && sourceFormat !== "text") {
    return { ok: false, error: "sourceFormat must be 'pdf', 'html', or 'text'." };
  }

  return {
    ok: true,
    value: {
      title,
      issuingAuthority,
      documentDate,
      jurisdiction,
      legalDomain,
      legislationStatus,
      citation: typeof raw.citation === "string" && raw.citation.trim() ? raw.citation.trim() : null,
      supersededBy:
        typeof raw.supersededBy === "string" && raw.supersededBy.trim()
          ? raw.supersededBy.trim()
          : null,
      supersedes:
        typeof raw.supersedes === "string" && raw.supersedes.trim()
          ? raw.supersedes.trim()
          : null,
      sourceUrl,
      version,
      sourceFormat,
      rawHtml: typeof raw.rawHtml === "string" ? raw.rawHtml : undefined,
      rawText: typeof raw.rawText === "string" ? raw.rawText : undefined,
    },
  };
}

/**
 * Extracts structural text & chunks from PDF, HTML, or structured text and persists
 * the document strictly with `verificationStatus = "pending_review"`.
 */
export async function ingestLegalDocument(input: IngestDocumentInput): Promise<{
  document: KnowledgeDocumentRecord;
  storageTarget: "supabase" | "local_staging";
}> {
  let extractedText = "";
  if (input.sourceFormat === "pdf") {
    if (!input.pdfBuffer || input.pdfBuffer.length === 0) {
      throw new Error("A PDF binary buffer is required when sourceFormat is 'pdf'.");
    }
    extractedText = extractTextFromPdfBuffer(input.pdfBuffer).text;
  } else if (input.sourceFormat === "html") {
    if (!input.rawHtml || input.rawHtml.trim().length < 20) {
      throw new Error("HTML content is required when sourceFormat is 'html'.");
    }
    extractedText = extractTextFromHtml(input.rawHtml);
  } else {
    if (!input.rawText || input.rawText.trim().length < 20) {
      throw new Error("Document text (minimum 20 characters) is required.");
    }
    extractedText = input.rawText.trim();
  }

  if (extractedText.length < 25) {
    throw new Error("Extracted legal document content is too short for structural indexing.");
  }

  const docId = `doc-ingested-${crypto.randomUUID().slice(0, 12)}`;
  const checksum = crypto.createHash("sha256").update(extractedText).digest("hex");
  const chunks = chunkLegalDocument({
    documentId: docId,
    documentTitle: input.title,
    issuingAuthority: input.issuingAuthority,
    rawText: extractedText,
  });

  // Security invariant: Never allow uploaded/ingested documents to become verified automatically.
  const record: KnowledgeDocumentRecord = {
    id: docId,
    title: input.title,
    issuingAuthority: input.issuingAuthority,
    documentDate: input.documentDate,
    jurisdiction: input.jurisdiction,
    legalDomain: input.legalDomain,
    legislationStatus: input.legislationStatus,
    citation: input.citation ?? null,
    supersededBy: input.supersededBy ?? null,
    supersedes: input.supersedes ?? null,
    sourceUrl: input.sourceUrl,
    version: input.version,
    sourceFormat: input.sourceFormat,
    verificationStatus: "pending_review",
    reviewNotes: null,
    uploadedBy: input.uploadedBy ?? null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date().toISOString(),
    chunks,
  };

  if (isSupabaseConfigured()) {
    const writer = (isSupabaseAdminConfigured() ? createAdminSupabaseClient() : null) ||
      (await createServerSupabaseClient());

    if (writer) {
      const { error: docErr } = await writer.from("knowledge_documents").insert({
        id: record.id,
        title: record.title,
        issuing_authority: record.issuingAuthority,
        document_date: record.documentDate,
        jurisdiction: record.jurisdiction,
        legal_domain: record.legalDomain,
        legislation_status: record.legislationStatus,
        citation: record.citation,
        superseded_by: record.supersededBy,
        supersedes: record.supersedes,
        source_url: record.sourceUrl,
        version: record.version,
        source_format: record.sourceFormat,
        raw_text_checksum: checksum,
        verification_status: "pending_review",
        uploaded_by: record.uploadedBy,
      });

      if (docErr) {
        throw new Error(`Failed to store document in Supabase: ${docErr.message}`);
      }

      const chunkRows = record.chunks.map((c) => ({
        id: c.id,
        document_id: record.id,
        chunk_index: c.chunkIndex,
        section_number: c.sectionNumber,
        paragraph_number: c.paragraphNumber,
        heading: c.heading,
        content: c.content,
        embedding: formatPgVectorLiteral(c.embedding),
      }));

      const { error: chunkErr } = await writer.from("knowledge_chunks").insert(chunkRows);
      if (chunkErr) {
        throw new Error(`Document created, but chunk indexing failed: ${chunkErr.message}`);
      }

      return { document: record, storageTarget: "supabase" };
    }
  }

  getLocalIngestedMap().set(record.id, record);
  return { document: record, storageTarget: "local_staging" };
}

export async function reviewIngestedDocument(params: {
  documentId: string;
  decision: "verified" | "rejected";
  reviewNotes?: string;
  reviewerId?: string | null;
}): Promise<KnowledgeDocumentRecord | null> {
  const nowIso = new Date().toISOString();

  if (isSupabaseAdminConfigured()) {
    const admin = createAdminSupabaseClient();
    if (admin) {
      const { data, error } = await admin
        .from("knowledge_documents")
        .update({
          verification_status: params.decision,
          review_notes:
            params.reviewNotes ||
            (params.decision === "verified"
              ? "Verified by admin review."
              : "Rejected during admin verification review."),
          reviewed_by: params.reviewerId ?? null,
          reviewed_at: nowIso,
        })
        .eq("id", params.documentId)
        .select("*")
        .maybeSingle();

      if (error || !data) return null;

      return {
        id: data.id,
        title: data.title,
        issuingAuthority: data.issuing_authority,
        documentDate: data.document_date,
        jurisdiction: data.jurisdiction,
        legalDomain: data.legal_domain,
        legislationStatus: data.legislation_status,
        citation: data.citation,
        supersededBy: data.superseded_by,
        supersedes: data.supersedes,
        sourceUrl: data.source_url,
        version: data.version,
        sourceFormat: data.source_format,
        verificationStatus: data.verification_status,
        reviewNotes: data.review_notes,
        uploadedBy: data.uploaded_by,
        reviewedBy: data.reviewed_by,
        reviewedAt: data.reviewed_at,
        createdAt: data.created_at,
        chunks: [],
      };
    }
  }

  const localDoc = getLocalIngestedMap().get(params.documentId);
  if (!localDoc) return null;

  const updated: KnowledgeDocumentRecord = {
    ...localDoc,
    verificationStatus: params.decision,
    reviewNotes:
      params.reviewNotes ||
      (params.decision === "verified"
        ? "Verified by admin review."
        : "Rejected during admin verification review."),
    reviewedBy: params.reviewerId ?? "admin-reviewer",
    reviewedAt: nowIso,
  };
  getLocalIngestedMap().set(updated.id, updated);
  return updated;
}

export async function listKnowledgeDocumentsForReview(
  statusFilter?: KnowledgeVerificationStatus
): Promise<KnowledgeDocumentRecord[]> {
  if (isSupabaseAdminConfigured()) {
    const admin = createAdminSupabaseClient();
    if (admin) {
      let query = admin
        .from("knowledge_documents")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (statusFilter) {
        query = query.eq("verification_status", statusFilter);
      }

      const { data } = await query;
      if (data) {
        return data.map((row) => ({
          id: row.id,
          title: row.title,
          issuingAuthority: row.issuing_authority,
          documentDate: row.document_date,
          jurisdiction: row.jurisdiction,
          legalDomain: row.legal_domain,
          legislationStatus: row.legislation_status,
          citation: row.citation,
          supersededBy: row.superseded_by,
          supersedes: row.supersedes,
          sourceUrl: row.source_url,
          version: row.version,
          sourceFormat: row.source_format,
          verificationStatus: row.verification_status,
          reviewNotes: row.review_notes,
          uploadedBy: row.uploaded_by,
          reviewedBy: row.reviewed_by,
          reviewedAt: row.reviewed_at,
          createdAt: row.created_at,
          chunks: [],
        }));
      }
    }
  }

  return getLocalIngestedDocuments(statusFilter);
}
