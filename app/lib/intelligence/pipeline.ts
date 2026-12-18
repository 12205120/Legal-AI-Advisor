import { searchKnowledgeEngine } from "../knowledge_engine/retriever";
import type { RetrievedAuthorityMatch } from "../knowledge_engine/types";
import { resolveJurisdictionProfile, type JurisdictionProfile } from "./jurisdictions";
import { callServerIntelligenceLlm } from "./llm_gateway";
import { evaluateTemporalApplicability, type TemporalEvaluationReport } from "./temporal";
import { verifyGroundedExplanation, type CitationVerificationResult } from "./verifier";

export const LEGAL_INFORMATION_DISCLAIMER =
  "EDUCATIONAL LEGAL INFORMATION ONLY — Outputs synthesize retrieved verified statutes and precedents for academic/research use and do not constitute formal legal advice or establish an advocate-client relationship.";

export const INSUFFICIENT_EVIDENCE_NOTICE =
  "Insufficient verified authority was found in the Nyaya AI Knowledge Engine to substantiate a conclusion. To prevent fabricated provisions or citations, no answer was invented. Provide more specific jurisdiction/statutory details or submit an official source for Admin verification.";

const MIN_RELIABLE_AUTHORITY_SCORE = 0.2;

export type IntelligenceModuleContext =
  | "trainer"
  | "mapper"
  | "bail"
  | "virtual_court"
  | "library";

export interface NyayaIntelligenceRequest {
  query: string;
  module: IntelligenceModuleContext;
  jurisdiction?: string | null;
  legalDomain?: string | null;
  referenceDate?: string | null;
  includeHistorical?: boolean;
  maxAuthorities?: number;
  factsOrEvidence?: string[];
  enableAiExplanation?: boolean;
}

export interface IssueAndFactFrame {
  jurisdictionProfile: JurisdictionProfile;
  jurisdictionNotice: string | null;
  extractedIssues: string[];
  extractedEvidenceSignals: string[];
  statuteNumbersMentioned: string[];
}

export interface NyayaIntelligenceResponse {
  query: string;
  module: IntelligenceModuleContext;
  authorityFound: boolean;
  insufficientEvidence: boolean;
  insufficientEvidenceNotice: string | null;
  frame: IssueAndFactFrame;
  temporal: TemporalEvaluationReport;
  retrieval: {
    retrievalMode: "postgresql_pgvector" | "hybrid_verified_index";
    totalRetrieved: number;
    currentLegislation: RetrievedAuthorityMatch[];
    historicalLegislation: RetrievedAuthorityMatch[];
    judicialPrecedents: RetrievedAuthorityMatch[];
    authorities: RetrievedAuthorityMatch[];
  };
  explanation: {
    text: string | null;
    sourceMode: "verified-grounded-ai" | "verified-extraction-only" | "insufficient-evidence";
    provider: "groq" | "openai-compatible" | "gemini" | "none";
    verification: CitationVerificationResult;
  };
  legalInformationNotice: string;
}

export function analyzeFactsIssuesEvidence(params: {
  query: string;
  jurisdiction?: string | null;
  factsOrEvidence?: string[];
}): IssueAndFactFrame {
  const { profile, fallbackNotice } = resolveJurisdictionProfile(params.jurisdiction);
  const fullText = [params.query, ...(params.factsOrEvidence || [])].join(" ");

  const statuteNums = Array.from(
    new Set(
      (fullText.match(/\b(?:Section|Sec\.?|Article|Art\.?)\s*\d+[A-Za-z]?\b/gi) || []).map((s) =>
        s.replace(/\s+/g, " ").trim()
      )
    )
  ).slice(0, 10);

  const evidenceSignals: string[] = [];
  if (/\b(?:exhibit|e-\d+|document|electronic|video|audio|65b|section\s*63|certificate)\b/i.test(fullText)) {
    evidenceSignals.push("Documentary / electronic record admissibility raised");
  }
  if (/\b(?:arrest|warrant|bail|custody|remand|fir|detention|notice|41a|section\s*35|480|482|479)\b/i.test(fullText)) {
    evidenceSignals.push("Personal liberty, arrest threshold, or bail custody conditions");
  }
  if (/\b(?:fundamental right|article\s*(?:14|19|21)|privacy|speech|proportionality|basic structure)\b/i.test(fullText)) {
    evidenceSignals.push("Constitutional proportionality / Fundamental Rights scrutiny");
  }

  const rawSentences = fullText
    .split(/(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  const extractedIssues = rawSentences
    .filter((s) => /\?|whether|issue|validity|bail|violation|admissib|liab|constitutional/i.test(s))
    .slice(0, 4);

  if (extractedIssues.length === 0 && rawSentences.length > 0) {
    extractedIssues.push(rawSentences[0].slice(0, 200));
  }

  return {
    jurisdictionProfile: profile,
    jurisdictionNotice: fallbackNotice,
    extractedIssues,
    extractedEvidenceSignals: evidenceSignals,
    statuteNumbersMentioned: statuteNums,
  };
}

function buildDeterministicSummary(
  authorities: RetrievedAuthorityMatch[],
  temporal: TemporalEvaluationReport
): string {
  const bullets = authorities.slice(0, 5).map((m) => {
    const loc = [m.sectionNumber, m.paragraphNumber].filter(Boolean).join(", ");
    const tag =
      m.legislationStatus === "current_legislation"
        ? "CURRENT"
        : m.legislationStatus === "historical_legislation"
        ? "HISTORICAL/REPEALED"
        : "PRECEDENT";
    return `• [${tag}] ${m.title}${loc ? ` (${loc})` : ""}${
      m.citation ? ` [${m.citation}]` : ""
    } (${m.documentDate}): ${m.excerpt}`;
  });

  const warningBlock =
    temporal.warnings.length > 0
      ? `\n\nTemporal & Transition Notes:\n• ${temporal.warnings.join("\n• ")}`
      : "";

  return `${bullets.join("\n")}${warningBlock}`;
}

/**
 * Unified server-side Nyaya Intelligence pipeline across Trainer, Mapper, Bail,
 * Virtual Courtroom, and Library AI.
 * Strictly separates verified retrieval from optional LLM explanation.
 */
export async function runNyayaIntelligence(
  request: NyayaIntelligenceRequest
): Promise<NyayaIntelligenceResponse> {
  const query = request.query.trim();
  const frame = analyzeFactsIssuesEvidence({
    query,
    jurisdiction: request.jurisdiction,
    factsOrEvidence: request.factsOrEvidence,
  });

  // Only filter pgvector / local index when caller explicitly passed a specific registered jurisdiction
  // other than country-wide default (avoid hiding central/SC verified results unintentionally).
  const filterJurisdiction =
    request.jurisdiction &&
    frame.jurisdictionProfile.code !== "IN-CENTRAL" &&
    frame.jurisdictionProfile.code !== "INTL-COMPARATIVE"
      ? frame.jurisdictionProfile.label
      : undefined;

  const { matches, retrievalMode } = await searchKnowledgeEngine({
    query: [query, ...(request.factsOrEvidence || [])].join(" ").trim(),
    jurisdiction: filterJurisdiction,
    legalDomain: request.legalDomain || undefined,
    includeHistorical: request.includeHistorical ?? true,
    limit: request.maxAuthorities ?? 6,
  });

  const reliable = matches.filter((m) => m.combinedScore >= MIN_RELIABLE_AUTHORITY_SCORE);
  const temporal = evaluateTemporalApplicability({
    matches: reliable,
    jurisdictionProfile: frame.jurisdictionProfile,
    explicitDate: request.referenceDate,
    queryText: [query, ...(request.factsOrEvidence || [])].join(" "),
  });

  // Insufficient evidence hard stop — never invoke LLM when no reliable authority was retrieved
  if (reliable.length === 0) {
    return {
      query,
      module: request.module,
      authorityFound: false,
      insufficientEvidence: true,
      insufficientEvidenceNotice: INSUFFICIENT_EVIDENCE_NOTICE,
      frame,
      temporal,
      retrieval: {
        retrievalMode,
        totalRetrieved: 0,
        currentLegislation: [],
        historicalLegislation: [],
        judicialPrecedents: [],
        authorities: [],
      },
      explanation: {
        text: INSUFFICIENT_EVIDENCE_NOTICE,
        sourceMode: "insufficient-evidence",
        provider: "none",
        verification: {
          passed: true,
          verifiedExplanation: null,
          ungroundedCitations: [],
          ungroundedSections: [],
          verificationNotice: null,
        },
      },
      legalInformationNotice: LEGAL_INFORMATION_DISCLAIMER,
    };
  }

  const currentLegislation = reliable.filter((m) => m.legislationStatus === "current_legislation");
  const historicalLegislation = reliable.filter(
    (m) => m.legislationStatus === "historical_legislation"
  );
  const judicialPrecedents = reliable.filter((m) => m.legislationStatus === "judicial_precedent");

  let aiCandidateText: string | null = null;
  let aiProvider: NyayaIntelligenceResponse["explanation"]["provider"] = "none";

  if (request.enableAiExplanation !== false) {
    const contextSources = reliable
      .map(
        (m, idx) =>
          `[Source ${idx + 1}] ${m.title} | Status: ${m.legislationStatus} | Sec/Para: ${
            m.sectionNumber || m.paragraphNumber || "N/A"
          } | Date: ${m.documentDate} | Citation: ${m.citation || "N/A"} | URL: ${
            m.sourceUrl
          }\nExcerpt: ${m.excerpt}`
      )
      .join("\n\n");

    const systemPrompt = [
      `You are Nyaya AI's Legal Intelligence Engine (${frame.jurisdictionProfile.label}).`,
      "STRICT RULES:",
      "1. Rely ONLY on the verified Sources in the prompt.",
      "2. NEVER invent section numbers, case names, reporter citations, or URLs.",
      "3. Distinguish CURRENT legislation from HISTORICAL/REPEALED provisions and note effective dates.",
      "4. Present educational legal information, never formal legal advice.",
    ].join("\n");

    const userPrompt = [
      `Module Context: ${request.module}`,
      `Query: ${query}`,
      temporal.applicableDateSummary,
      temporal.warnings.length > 0 ? `Temporal Warnings: ${temporal.warnings.join(" | ")}` : "",
      `Verified Sources:\n${contextSources}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const llmRes = await callServerIntelligenceLlm({
      systemPrompt,
      userPrompt,
      temperature: 0.15,
    });
    aiCandidateText = llmRes.text;
    aiProvider = llmRes.provider;
  }

  const verification = verifyGroundedExplanation({
    explanationText: aiCandidateText,
    retrievedAuthorities: reliable,
    jurisdictionProfile: frame.jurisdictionProfile,
  });

  if (verification.verifiedExplanation) {
    return {
      query,
      module: request.module,
      authorityFound: true,
      insufficientEvidence: false,
      insufficientEvidenceNotice: null,
      frame,
      temporal,
      retrieval: {
        retrievalMode,
        totalRetrieved: reliable.length,
        currentLegislation,
        historicalLegislation,
        judicialPrecedents,
        authorities: reliable,
      },
      explanation: {
        text: verification.verifiedExplanation,
        sourceMode: "verified-grounded-ai",
        provider: aiProvider,
        verification,
      },
      legalInformationNotice: LEGAL_INFORMATION_DISCLAIMER,
    };
  }

  // Deterministic grounded extraction fallback (zero-hallucination guarantee)
  return {
    query,
    module: request.module,
    authorityFound: true,
    insufficientEvidence: false,
    insufficientEvidenceNotice: null,
    frame,
    temporal,
    retrieval: {
      retrievalMode,
      totalRetrieved: reliable.length,
      currentLegislation,
      historicalLegislation,
      judicialPrecedents,
      authorities: reliable,
    },
    explanation: {
      text: buildDeterministicSummary(reliable, temporal),
      sourceMode: "verified-extraction-only",
      provider: "none",
      verification,
    },
    legalInformationNotice: LEGAL_INFORMATION_DISCLAIMER,
  };
}
