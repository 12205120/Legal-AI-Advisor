import type { RetrievedAuthorityMatch } from "../knowledge_engine/types";
import type { JurisdictionProfile } from "./jurisdictions";

export interface CitationVerificationResult {
  passed: boolean;
  verifiedExplanation: string | null;
  ungroundedCitations: string[];
  ungroundedSections: string[];
  verificationNotice: string | null;
}

function collectAllowedCorpus(
  authorities: RetrievedAuthorityMatch[],
  extraAllowedText: string[] = []
): string {
  const parts: string[] = [];
  for (const a of authorities) {
    parts.push(
      a.title,
      a.citation || "",
      a.sectionNumber || "",
      a.paragraphNumber || "",
      a.supersededBy || "",
      a.supersedes || "",
      a.heading || "",
      a.excerpt
    );
  }
  parts.push(...extraAllowedText);
  return parts.join(" ").toLowerCase();
}

function extractSectionNumbers(text: string, pattern: RegExp): string[] {
  const regex = new RegExp(pattern.source, pattern.flags);
  const found: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match[1]) {
      found.push(match[1].toLowerCase());
    }
  }
  return Array.from(new Set(found));
}

function extractCitations(text: string, patterns: RegExp[]): string[] {
  const found: string[] = [];
  for (const pat of patterns) {
    const regex = new RegExp(pat.source, pat.flags);
    const matches = text.match(regex) || [];
    for (const m of matches) {
      found.push(m.trim());
    }
  }
  return Array.from(new Set(found));
}

const SAFE_HISTORICAL_YEAR_OR_SAVINGS = new Set([
  "1860",
  "1872",
  "1950",
  "1973",
  "1974",
  "2000",
  "2023",
  "2024",
]);

/**
 * Verifies that AI-generated explanation text only references case citations and statutory
 * sections/articles backed by the retrieved verified authorities. If any ungrounded citation
 * or section appears, the AI explanation is suppressed cleanly.
 */
export function verifyGroundedExplanation(params: {
  explanationText: string | null;
  retrievedAuthorities: RetrievedAuthorityMatch[];
  jurisdictionProfile: JurisdictionProfile;
  allowedExtraText?: string[];
}): CitationVerificationResult {
  const text = params.explanationText?.trim() || "";
  if (!text) {
    return {
      passed: true,
      verifiedExplanation: null,
      ungroundedCitations: [],
      ungroundedSections: [],
      verificationNotice: null,
    };
  }

  if (params.retrievedAuthorities.length === 0) {
    return {
      passed: false,
      verifiedExplanation: null,
      ungroundedCitations: [],
      ungroundedSections: [],
      verificationNotice:
        "No verified authorities were retrieved; AI explanation suppressed to prevent ungrounded legal statements.",
    };
  }

  const corpus = collectAllowedCorpus(params.retrievedAuthorities, params.allowedExtraText);

  // 1. Verify case reporter citations
  const citedCases = extractCitations(text, params.jurisdictionProfile.citationPatterns);
  const ungroundedCitations = citedCases.filter((c) => !corpus.includes(c.toLowerCase()));

  // 2. Verify Section / Article numbers mentioned in AI explanation
  const mentionedSections = extractSectionNumbers(
    text,
    params.jurisdictionProfile.sectionReferencePattern
  );
  const allowedNumbersInCorpus = new Set<string>(corpus.match(/\b\d+[a-z]?\b/g) || []);

  const ungroundedSections = mentionedSections.filter((secNum) => {
    if (SAFE_HISTORICAL_YEAR_OR_SAVINGS.has(secNum)) return false;
    return !allowedNumbersInCorpus.has(secNum);
  });

  if (ungroundedCitations.length > 0 || ungroundedSections.length > 0) {
    const reasons: string[] = [];
    if (ungroundedCitations.length > 0) {
      reasons.push(`unverified citations (${ungroundedCitations.join(", ")})`);
    }
    if (ungroundedSections.length > 0) {
      reasons.push(`unverified statutory sections (${ungroundedSections.join(", ")})`);
    }
    return {
      passed: false,
      verifiedExplanation: null,
      ungroundedCitations,
      ungroundedSections,
      verificationNotice: `AI explanation suppressed after post-generation verification flagged ${reasons.join(" and ")} outside retrieved verified sources. Only verified source excerpts are displayed.`,
    };
  }

  return {
    passed: true,
    verifiedExplanation: text,
    ungroundedCitations: [],
    ungroundedSections: [],
    verificationNotice: null,
  };
}
