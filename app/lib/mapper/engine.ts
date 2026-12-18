import { resolveJurisdictionProfile } from "../intelligence/jurisdictions";
import { callServerIntelligenceLlm } from "../intelligence/llm_gateway";
import { verifyGroundedExplanation } from "../intelligence/verifier";
import type { RetrievedAuthorityMatch } from "../knowledge_engine/types";
import {
  lookupVerifiedMapping,
  type NewLegislationCode,
  type OldLegislationCode,
  UNAVAILABLE_MAPPING_MESSAGE,
  type VerifiedStatuteMapping,
} from "./verified_mappings";

export interface MapperApiResponse {
  status: "verified_match" | "unverified_or_missing";
  found: boolean;
  verificationPending: boolean;
  message: string;
  mapping: VerifiedStatuteMapping | null;
  relatedMatches: VerifiedStatuteMapping[];
  aiPlainExplanation: string | null;
  discrepancyFlagged: boolean;
  discrepancyNote: string | null;
  sourceMode: "verified-authoritative-table" | "verified-with-ai-explanation";
}

function toAuthorityMatch(mapping: VerifiedStatuteMapping): RetrievedAuthorityMatch {
  return {
    chunkId: mapping.id,
    documentId: mapping.id,
    title: `${mapping.oldCode} ${mapping.oldSection} to ${mapping.newCode} ${mapping.newSection || "Omitted"}`,
    issuingAuthority: mapping.sourceName,
    documentDate: mapping.newLegislationDate,
    jurisdiction: "India — Central Legislation",
    legalDomain: mapping.classification,
    legislationStatus: "current_legislation",
    citation: mapping.sourceSectionRef,
    supersededBy: mapping.newSection,
    supersedes: mapping.oldSection,
    sourceUrl: mapping.sourceUrl,
    version: "2023-2024",
    sectionNumber: mapping.oldSection,
    paragraphNumber: mapping.newSection,
    heading: `${mapping.oldTitle} / ${mapping.newTitle || ""}`,
    excerpt: `${mapping.oldSummary} ${mapping.newSummary} ${mapping.plainLanguageChanges} ${mapping.transitionalAndSavingsNote}`,
    keywordScore: 1,
    semanticScore: 1,
    combinedScore: 1,
    retrievalMethod: "local_hybrid",
  };
}

function detectAiSectionConflict(aiText: string, mapping: VerifiedStatuteMapping): boolean {
  const { profile } = resolveJurisdictionProfile("IN-CENTRAL");
  const verification = verifyGroundedExplanation({
    explanationText: aiText,
    retrievedAuthorities: [toAuthorityMatch(mapping)],
    jurisdictionProfile: profile,
    allowedExtraText: ["358", "531", "170", mapping.oldLegislationDate, mapping.newLegislationDate],
  });
  return !verification.passed;
}

async function generateGroundedExplanation(mapping: VerifiedStatuteMapping): Promise<string | null> {
  const userPrompt = [
    "Summarize ONLY the verified Indian legal transition record below in 2-3 clear sentences for a law student.",
    "STRICT RULE: Do NOT mention any section numbers other than those explicitly listed in the Verified Record.",
    `Verified Record:`,
    `- Old Act & Section: ${mapping.oldCode} ${mapping.oldSection} (${mapping.oldTitle})`,
    `- New Act & Section: ${mapping.newCode} ${mapping.newSection || "None (Omitted)"} (${mapping.newTitle || ""})`,
    `- Classification: ${mapping.classification}`,
    `- Verified Material Change: ${mapping.plainLanguageChanges}`,
    `- Source: ${mapping.sourceSectionRef}`,
  ].join("\n");

  const llm = await callServerIntelligenceLlm({
    systemPrompt:
      "You explain Indian statutory transitions strictly from verified legislative records without adding external section numbers.",
    userPrompt,
    temperature: 0.1,
  });
  return llm.text;
}

export async function resolveLegalMapping(params: {
  oldCode: OldLegislationCode;
  newCode: NewLegislationCode;
  sectionQuery: string;
}): Promise<MapperApiResponse> {
  const lookup = lookupVerifiedMapping(params);

  // Critical non-fabrication rule: never replace missing/unverified records with an AI guess
  if (!lookup.found || !lookup.mapping) {
    return {
      status: "unverified_or_missing",
      found: false,
      verificationPending: lookup.verificationPending,
      message: lookup.errorMessage || UNAVAILABLE_MAPPING_MESSAGE,
      mapping: null,
      relatedMatches: [],
      aiPlainExplanation: null,
      discrepancyFlagged: false,
      discrepancyNote: null,
      sourceMode: "verified-authoritative-table",
    };
  }

  const verified = lookup.mapping;
  const aiText = await generateGroundedExplanation(verified);
  if (aiText) {
    const conflict = detectAiSectionConflict(aiText, verified);
    return {
      status: "verified_match",
      found: true,
      verificationPending: false,
      message: `Verified ${verified.classification} mapping found (${verified.sourceSectionRef}).`,
      mapping: verified,
      relatedMatches: lookup.relatedMatches,
      aiPlainExplanation: conflict ? null : aiText,
      discrepancyFlagged: conflict,
      discrepancyNote: conflict
        ? "AI explanation referenced an unverified section outside the authoritative mapping record and was suppressed. Showing only verified statutory text."
        : null,
      sourceMode: conflict ? "verified-authoritative-table" : "verified-with-ai-explanation",
    };
  }

  return {
    status: "verified_match",
    found: true,
    verificationPending: false,
    message: `Verified ${verified.classification} mapping found (${verified.sourceSectionRef}).`,
    mapping: verified,
    relatedMatches: lookup.relatedMatches,
    aiPlainExplanation: null,
    discrepancyFlagged: false,
    discrepancyNote: null,
    sourceMode: "verified-authoritative-table",
  };
}
