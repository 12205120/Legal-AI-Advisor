import { runNyayaIntelligence } from "../intelligence/pipeline";
import { extractTextFromPdfBuffer } from "../knowledge_engine/extractor";
import { generateServerHypotheticalScenario } from "../scenario/hypothetical_engine";
import type { DifficultyLevel, Jurisdiction, LegalDomain } from "../scenario/schema";
import { VERIFIED_INDIAN_CASES, type VerifiedCaseRecord } from "../scenario/verified_cases";
import {
  ARENA_DISCLAIMER,
  type ArenaCaseDossier,
  type ArenaChronologyItem,
  type ArenaEvidenceItem,
  type ArenaVerifiedReference,
} from "./schema";

const MAX_UPLOAD_TEXT_CHARS = 18000;

function extractChronologyFromFacts(
  facts: string,
  decisionDate: string | null,
  proceduralBackground: string,
  isHypothetical: boolean
): ArenaChronologyItem[] {
  const sentences = facts
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  const items: ArenaChronologyItem[] = [];
  if (sentences[0]) {
    items.push({ dateOrStage: "T1 — Genesis of Dispute", event: sentences[0] });
  }
  if (sentences[1]) {
    items.push({ dateOrStage: "T2 — Material Event", event: sentences[1] });
  }
  if (sentences[2]) {
    items.push({ dateOrStage: "T3 — Statutory Action / Investigation", event: sentences[2] });
  }
  if (proceduralBackground) {
    items.push({
      dateOrStage: isHypothetical ? "T4 — Hypothetical Forum Cognizance" : `Decision: ${decisionDate || "Recorded"}`,
      event: proceduralBackground,
    });
  }
  return items.length > 0
    ? items
    : [{ dateOrStage: "Record Summary", event: facts.slice(0, 280) }];
}

function buildEvidenceFromText(
  statutoryFocus: string[],
  legalIssues: string[],
  sourceLabel: string,
  extraUploadedSnippet?: string
): ArenaEvidenceItem[] {
  const items: ArenaEvidenceItem[] = [
    {
      exhibitCode: "E-1",
      title: "Primary Record & Factual Petition",
      summary: legalIssues[0] || "Core complaint/petition setting out foundational disputed events.",
      sourceLabel,
    },
    {
      exhibitCode: "E-2",
      title: "Statutory Framework & Compliance Record",
      summary: `Provisions placed in issue: ${statutoryFocus.join("; ") || "Applicable Indian law provisions"}.`,
      sourceLabel,
    },
    {
      exhibitCode: "E-3",
      title: extraUploadedSnippet ? "Submitted Case Brief Extract" : "Procedural Chronology & Notice Exhibit",
      summary:
        extraUploadedSnippet ||
        legalIssues[1] ||
        "Record reflecting compliance with procedural fairness, notice, and evidentiary standards.",
      sourceLabel,
    },
  ];
  return items;
}

export async function buildHistoricalArenaDossier(
  verifiedCaseId: string
): Promise<ArenaCaseDossier> {
  const record: VerifiedCaseRecord | undefined = VERIFIED_INDIAN_CASES.find(
    (c) => c.id === verifiedCaseId
  );
  if (!record) {
    throw new Error(`Verified historical case not found: ${verifiedCaseId}`);
  }

  const intelligence = await runNyayaIntelligence({
    query: `${record.caseName} ${record.statutoryFocus.join(" ")} ${record.legalDomain}`,
    module: "virtual_court",
    jurisdiction: record.jurisdiction,
    legalDomain: record.legalDomain,
    referenceDate: record.decisionDate,
    includeHistorical: true,
    enableAiExplanation: false,
    maxAuthorities: 4,
  });

  const refs: ArenaVerifiedReference[] = [
    ...record.sourceLinks.map((link) => ({
      title: record.caseName,
      citationOrSection: record.citations.join(", ") || link.label,
      sourceUrl: link.url,
      sourceType: "Verified Judgment" as const,
    })),
    ...intelligence.retrieval.authorities.slice(0, 3).map((auth) => ({
      title: auth.title,
      citationOrSection: auth.sectionNumber || auth.citation || "Verified Authority",
      sourceUrl: auth.sourceUrl,
      sourceType: (auth.legislationStatus === "judicial_precedent"
        ? "Verified Judgment"
        : "Verified Statute") as ArenaVerifiedReference["sourceType"],
    })),
  ];

  const dedupedRefs = Array.from(
    new Map(refs.map((r) => [`${r.title}::${r.sourceUrl}`, r])).values()
  );

  return {
    id: record.id,
    title: record.caseName,
    sourceKind: "historical",
    isHypothetical: false,
    classificationLabel: "VERIFIED HISTORICAL PRECEDENT — ORIGINAL SOURCES PRESERVED",
    jurisdiction: record.jurisdiction,
    courtType: record.court,
    legalDomain: record.legalDomain,
    difficulty: record.difficulty,
    decisionDate: record.decisionDate,
    parties: {
      prosecutionOrPetitioner: record.parties.petitionerOrProsecution,
      defenceOrRespondent: record.parties.respondentOrAccused,
    },
    facts: record.caseFacts,
    chronology: extractChronologyFromFacts(
      record.caseFacts,
      record.decisionDate,
      record.proceduralBackground,
      false
    ),
    legalIssues: record.legalIssues,
    availableEvidence: buildEvidenceFromText(
      record.statutoryFocus,
      record.legalIssues,
      `${record.court} (${record.decisionDate})`
    ),
    applicableProvisions: record.statutoryFocus,
    verifiedSourceReferences: dedupedRefs,
    disclaimer: ARENA_DISCLAIMER,
  };
}

export async function buildHypotheticalArenaDossier(params: {
  jurisdiction: Jurisdiction;
  legalDomain: LegalDomain;
  difficulty: DifficultyLevel;
  focusTopic?: string;
}): Promise<ArenaCaseDossier> {
  const scenario = await generateServerHypotheticalScenario({
    jurisdiction: params.jurisdiction,
    legalDomain: params.legalDomain,
    difficulty: params.difficulty,
    scenarioType: "hypothetical",
    focusTopic: params.focusTopic,
  });

  const intelligence = await runNyayaIntelligence({
    query: `${params.legalDomain} ${scenario.statutoryFocus.join(" ")} ${params.focusTopic || ""}`,
    module: "virtual_court",
    jurisdiction: params.jurisdiction,
    legalDomain: params.legalDomain,
    includeHistorical: true,
    enableAiExplanation: false,
    maxAuthorities: 4,
  });

  const verifiedSourceReferences: ArenaVerifiedReference[] = intelligence.retrieval.authorities
    .slice(0, 4)
    .map((auth) => ({
      title: auth.title,
      citationOrSection: auth.sectionNumber || auth.citation || "Verified Provision",
      sourceUrl: auth.sourceUrl,
      sourceType:
        auth.legislationStatus === "judicial_precedent"
          ? "Verified Judgment"
          : "Verified Statute",
    }));

  if (verifiedSourceReferences.length === 0) {
    verifiedSourceReferences.push({
      title: "India Code — Official Digital Repository of Central Acts",
      citationOrSection: scenario.statutoryFocus[0] || params.legalDomain,
      sourceUrl: "https://www.indiacode.nic.in/",
      sourceType: "Official Portal",
    });
  }

  return {
    id: scenario.id,
    title: scenario.title,
    sourceKind: "hypothetical",
    isHypothetical: true,
    classificationLabel: "FICTIONAL HYPOTHETICAL DISPUTE — EDUCATIONAL MOCK BENCH ONLY",
    jurisdiction: scenario.jurisdiction,
    courtType: scenario.court,
    legalDomain: scenario.legalDomain,
    difficulty: scenario.difficulty,
    decisionDate: null,
    parties: {
      prosecutionOrPetitioner: scenario.parties.petitionerOrProsecution,
      defenceOrRespondent: scenario.parties.respondentOrAccused,
    },
    facts: scenario.caseFacts,
    chronology: extractChronologyFromFacts(
      scenario.caseFacts,
      null,
      scenario.proceduralBackground,
      true
    ),
    legalIssues: scenario.legalIssues,
    availableEvidence: buildEvidenceFromText(
      scenario.statutoryFocus,
      scenario.legalIssues,
      "Fictional Simulation Dossier"
    ),
    applicableProvisions: scenario.statutoryFocus,
    verifiedSourceReferences,
    disclaimer: `${scenario.disclaimerLabel} ${ARENA_DISCLAIMER}`,
  };
}

export async function buildUploadedArenaDossier(params: {
  fileName: string;
  rawText?: string;
  pdfBase64?: string;
  jurisdiction: Jurisdiction;
  legalDomain: LegalDomain;
  difficulty: DifficultyLevel;
}): Promise<ArenaCaseDossier> {
  let extractedText = (params.rawText || "").trim();

  if (params.pdfBase64) {
    const cleanB64 = params.pdfBase64.replace(/^data:application\/pdf;base64,/i, "").trim();
    const buf = Buffer.from(cleanB64, "base64");
    if (buf.byteLength > 2 * 1024 * 1024) {
      throw new Error("Uploaded case file exceeds the 2 MB safety limit.");
    }
    const parsed = extractTextFromPdfBuffer(buf);
    extractedText = parsed.text.trim();
  }

  extractedText = extractedText
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .slice(0, MAX_UPLOAD_TEXT_CHARS)
    .trim();

  if (extractedText.length < 40) {
    throw new Error(
      "Uploaded case file contains insufficient readable legal text (minimum 40 characters)."
    );
  }

  const intelligence = await runNyayaIntelligence({
    query: `${params.legalDomain} ${extractedText.slice(0, 600)}`,
    module: "virtual_court",
    jurisdiction: params.jurisdiction,
    legalDomain: params.legalDomain,
    includeHistorical: true,
    enableAiExplanation: false,
    maxAuthorities: 4,
  });

  const sectionsFound = Array.from(
    new Set(
      (extractedText.match(/\b(?:Section|Sec\.?|Article|Art\.?)\s*\d+[A-Za-z]?\b/gi) || []).map(
        (s) => s.replace(/\s+/g, " ").trim()
      )
    )
  ).slice(0, 6);

  const verifiedSourceReferences: ArenaVerifiedReference[] = intelligence.retrieval.authorities
    .slice(0, 4)
    .map((auth) => ({
      title: auth.title,
      citationOrSection: auth.sectionNumber || auth.citation || "Verified Authority",
      sourceUrl: auth.sourceUrl,
      sourceType:
        auth.legislationStatus === "judicial_precedent"
          ? "Verified Judgment"
          : "Verified Statute",
    }));

  const safeTitle = params.fileName.replace(/[^\w.\-\s()]/g, "").slice(0, 80) || "Submitted Case Brief";

  return {
    id: `upload-${Date.now()}`,
    title: `[User Case Brief] ${safeTitle}`,
    sourceKind: "uploaded_file",
    isHypothetical: true,
    classificationLabel: "USER-UPLOADED CASE BRIEF (UNVERIFIED RECORD — GROUNDED AGAINST VERIFIED STATUTES)",
    jurisdiction: params.jurisdiction,
    courtType: `${params.jurisdiction} (Submitted Brief Simulation)`,
    legalDomain: params.legalDomain,
    difficulty: params.difficulty,
    decisionDate: null,
    parties: {
      prosecutionOrPetitioner: "Petitioner / Moving Party (As per Uploaded Brief)",
      defenceOrRespondent: "Respondent / Opposing Party (As per Uploaded Brief)",
    },
    facts: extractedText.slice(0, 1800),
    chronology: extractChronologyFromFacts(
      extractedText.slice(0, 1200),
      null,
      `Extracted from uploaded file "${safeTitle}" for supervised moot argument.`,
      true
    ),
    legalIssues: [
      `Prima facie maintainability and statutory compliance under ${params.legalDomain}`,
      `Evidentiary sufficiency and procedural safeguards arising from "${safeTitle}"`,
    ],
    availableEvidence: buildEvidenceFromText(
      sectionsFound.length > 0 ? sectionsFound : [params.legalDomain],
      [`Factual extract from ${safeTitle}`],
      `Uploaded Case File: ${safeTitle}`,
      extractedText.slice(0, 320)
    ),
    applicableProvisions:
      sectionsFound.length > 0
        ? sectionsFound
        : intelligence.retrieval.authorities.slice(0, 3).map((a) => `${a.title} ${a.sectionNumber || ""}`.trim()),
    verifiedSourceReferences,
    disclaimer: `USER-UPLOADED PRIVATE BRIEF — Kept in session scope only and NOT promoted to verified law. ${ARENA_DISCLAIMER}`,
  };
}

export function listArenaHistoricalCases() {
  return VERIFIED_INDIAN_CASES.map((c) => ({
    id: c.id,
    caseName: c.caseName,
    court: c.court,
    jurisdiction: c.jurisdiction,
    legalDomain: c.legalDomain,
    difficulty: c.difficulty,
    decisionDate: c.decisionDate,
    citations: c.citations,
  }));
}
