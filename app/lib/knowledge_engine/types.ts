export type LegislationStatus =
  | "current_legislation"
  | "historical_legislation"
  | "judicial_precedent";

export type KnowledgeVerificationStatus = "pending_review" | "verified" | "rejected";

export type SourceFormat = "curated_json" | "pdf" | "html" | "text";

export interface JurisdictionDefinition {
  code: string;
  label: string;
  country: string;
  hierarchyLevel: "constitutional" | "central" | "supreme" | "high_court" | "tribunal" | "state";
}

export interface LegalDomainDefinition {
  id: string;
  label: string;
}

/** Modular registry allowing additional jurisdictions & legal domains without schema changes */
export const KNOWLEDGE_JURISDICTIONS: JurisdictionDefinition[] = [
  { code: "IN-CENTRAL", label: "India — Central Legislation", country: "India", hierarchyLevel: "central" },
  { code: "IN-SC", label: "Supreme Court of India", country: "India", hierarchyLevel: "supreme" },
  { code: "IN-HC-DL", label: "High Court of Delhi", country: "India", hierarchyLevel: "high_court" },
  { code: "IN-HC-MH", label: "High Court of Bombay", country: "India", hierarchyLevel: "high_court" },
  { code: "IN-TRIBUNAL", label: "National Tribunals (NCLAT / NGT)", country: "India", hierarchyLevel: "tribunal" },
];

export const KNOWLEDGE_DOMAINS: LegalDomainDefinition[] = [
  { id: "constitutional", label: "Constitutional Law" },
  { id: "criminal_substantive", label: "Criminal Law (BNS / IPC)" },
  { id: "criminal_procedure", label: "Criminal Procedure (BNSS / CrPC)" },
  { id: "evidence", label: "Evidence Law (BSA / IEA)" },
  { id: "cyber_it", label: "Cyber & IT Law" },
  { id: "civil_contract", label: "Contract & Commercial Law" },
  { id: "family_workplace", label: "Family, Dignity & Workplace Law" },
];

export interface KnowledgeChunkRecord {
  id: string;
  documentId: string;
  chunkIndex: number;
  sectionNumber: string | null;
  paragraphNumber: string | null;
  heading: string | null;
  content: string;
  embedding: number[];
}

export interface KnowledgeDocumentRecord {
  id: string;
  title: string;
  issuingAuthority: string;
  documentDate: string;
  jurisdiction: string;
  legalDomain: string;
  legislationStatus: LegislationStatus;
  citation: string | null;
  supersededBy: string | null;
  supersedes: string | null;
  sourceUrl: string;
  version: string;
  sourceFormat: SourceFormat;
  verificationStatus: KnowledgeVerificationStatus;
  reviewNotes: string | null;
  uploadedBy: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  chunks: KnowledgeChunkRecord[];
}

export interface RetrievedAuthorityMatch {
  chunkId: string;
  documentId: string;
  title: string;
  issuingAuthority: string;
  documentDate: string;
  jurisdiction: string;
  legalDomain: string;
  legislationStatus: LegislationStatus;
  citation: string | null;
  supersededBy: string | null;
  supersedes: string | null;
  sourceUrl: string;
  version: string;
  sectionNumber: string | null;
  paragraphNumber: string | null;
  heading: string | null;
  excerpt: string;
  keywordScore: number;
  semanticScore: number;
  combinedScore: number;
  retrievalMethod: "pgvector_hybrid" | "local_hybrid";
}

export interface KnowledgeSearchAnswerResponse {
  query: string;
  authorityFound: boolean;
  answer: string;
  noAuthorityNotice: string | null;
  currentLegislationCitations: RetrievedAuthorityMatch[];
  historicalLegislationCitations: RetrievedAuthorityMatch[];
  judicialPrecedentCitations: RetrievedAuthorityMatch[];
  allMatches: RetrievedAuthorityMatch[];
  retrievalMode: "postgresql_pgvector" | "hybrid_verified_index";
  sourceMode: "ai-server" | "verified-extraction";
}
