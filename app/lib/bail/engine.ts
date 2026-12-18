import { runNyayaIntelligence } from "../intelligence/pipeline";
import { callServerIntelligenceLlm } from "../intelligence/llm_gateway";
import { verifyGroundedExplanation } from "../intelligence/verifier";
import { resolveJurisdictionProfile } from "../intelligence/jurisdictions";
import type { RetrievedAuthorityMatch } from "../knowledge_engine/types";

export const ADVOCATE_REVIEW_WARNING =
  "ADVOCATE REVIEW REQUIRED — This bail petition draft is an educational aid under BNSS Chapter XXXV. Before court filing, a licensed Advocate must verify applicable offence schedules (bailable vs. non-bailable under BNSS Schedule I), jurisdiction-specific High Court rules, and exact factual records.";

export interface BailDraftInput {
  applicantName: string;
  idNumber: string;
  firNumber?: string;
  policeStation?: string;
  charges?: string;
  caseDescription: string;
  selectedGrounds?: string[];
  incidentDate?: string;
}

export interface BailReferenceCitation {
  title: string;
  sectionOrCitation: string;
  sourceUrl: string;
}

export interface BailDraftResult {
  bailType: string;
  reason: string;
  draftTemplate: string;
  verifiedReferences: BailReferenceCitation[];
  temporalNotes: string[];
  advocateReviewWarning: string;
  sourceMode: "verified-grounded-ai" | "verified-bnss-template";
}

function classifyBailProvision(input: BailDraftInput): {
  bailType: string;
  sectionHeader: string;
  rationalePrefix: string;
} {
  const combined = [
    input.charges || "",
    input.caseDescription,
    ...(input.selectedGrounds || []),
  ]
    .join(" ")
    .toLowerCase();

  if (/\b479\b|half[- ]term|undertrial|1\/3rd|first[- ]time offender/.test(combined)) {
    return {
      bailType: "Undertrial Maximum Detention Bail (BNSS Section 479)",
      sectionHeader: "SECTION 479 OF BHARATIYA NAGARIK SURAKSHA SANHITA, 2023 (BNSS)",
      rationalePrefix:
        "Evaluated under BNSS Section 479 (replacing CrPC Section 436A): provides statutory release for undertrials who have undergone up to one-half (or one-third for first-time offenders) of maximum prescribed imprisonment.",
    };
  }

  if (/\bbailable\b|schedule i/.test(combined)) {
    return {
      bailType: "Regular Bail in Bailable Offence (BNSS Section 478)",
      sectionHeader: "SECTION 478 OF BHARATIYA NAGARIK SURAKSHA SANHITA, 2023 (BNSS)",
      rationalePrefix:
        "Evaluated under BNSS Section 478 (replacing CrPC Section 436): bail is a statutory right upon readiness to furnish bond/bail in bailable offences.",
    };
  }

  const isSevereNonBailable =
    /\b(302|103|376|64|murder|rape|pocso|ndps|custody|remand|arrested|jail)\b/.test(combined);
  if (isSevereNonBailable) {
    return {
      bailType: "Regular Bail — Non-Bailable Offence (BNSS Section 480 / 483)",
      sectionHeader: "SECTIONS 480 & 483 OF BHARATIYA NAGARIK SURAKSHA SANHITA, 2023 (BNSS)",
      rationalePrefix:
        "Evaluated under BNSS Sections 480 and 483 (replacing CrPC Sections 437 and 439): applies discretionary judicial scrutiny considering gravity of accusation, flight risk, and tampering safeguards.",
    };
  }

  return {
    bailType: "Anticipatory Bail (BNSS Section 482)",
    sectionHeader: "SECTION 482 OF BHARATIYA NAGARIK SURAKSHA SANHITA, 2023 (BNSS)",
    rationalePrefix:
      "Evaluated under BNSS Section 482 (replacing CrPC Section 438): protects an applicant having reason to believe arrest on accusation of a non-bailable offence, subject to BNSS Section 35 / Arnesh Kumar arrest-necessity guidelines.",
  };
}

function buildBaselineReferences(
  authorities: RetrievedAuthorityMatch[]
): BailReferenceCitation[] {
  const seen = new Set<string>();
  const refs: BailReferenceCitation[] = [];

  for (const a of authorities) {
    const key = `${a.title}-${a.sectionNumber || a.citation || ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push({
      title: a.title,
      sectionOrCitation: [a.sectionNumber, a.citation].filter(Boolean).join(" · ") || a.documentDate,
      sourceUrl: a.sourceUrl,
    });
  }

  if (refs.length === 0) {
    refs.push(
      {
        title: "Bharatiya Nagarik Suraksha Sanhita, 2023 (Act No. 46 of 2023)",
        sectionOrCitation: "BNSS §§ 35, 478, 479, 480, 482; Savings § 531",
        sourceUrl: "https://www.indiacode.nic.in/",
      },
      {
        title: "Arnesh Kumar v. State of Bihar & Anr.",
        sectionOrCitation: "(2014) 8 SCC 273 · Supreme Court (2014-07-02)",
        sourceUrl: "https://indiankanoon.org/doc/787495/",
      }
    );
  }
  return refs.slice(0, 6);
}

export async function generateGuidedBailDraft(input: BailDraftInput): Promise<BailDraftResult> {
  const { bailType, sectionHeader, rationalePrefix } = classifyBailProvision(input);
  const grounds = input.selectedGrounds?.filter(Boolean) || [];

  const intelligence = await runNyayaIntelligence({
    query: `bail arrest without warrant BNSS Section 35 Section 479 480 482 Arnesh Kumar ${input.charges || ""}`,
    module: "bail",
    jurisdiction: "IN-CENTRAL",
    legalDomain: "Criminal Procedure (CrPC / BNSS)",
    referenceDate: input.incidentDate || null,
    includeHistorical: true,
    maxAuthorities: 4,
    factsOrEvidence: [input.caseDescription, ...grounds],
    enableAiExplanation: false,
  });

  const verifiedReferences = buildBaselineReferences(intelligence.retrieval.authorities);
  const temporalNotes =
    intelligence.temporal.warnings.length > 0
      ? intelligence.temporal.warnings
      : [
          "BNSS 2023 governs criminal proceedings instituted on or after 1 July 2024; prior pending proceedings remain governed by CrPC 1973 under BNSS Section 531.",
        ];

  const groundsFormatted =
    grounds.length > 0
      ? grounds.map((g, i) => `   (${String.fromCharCode(97 + i)}) ${g}`).join("\n")
      : "   (a) The Applicant undertakes full cooperation with investigation and judicial directions.\n   (b) The Applicant poses no flight risk and no likelihood of tampering with evidence.";

  const baselineDraft = [
    "IN THE COURT OF COMPETENT CRIMINAL JURISDICTION (SESSIONS / HIGH COURT)",
    "",
    "IN THE MATTER OF:",
    `${input.applicantName} (ID Ref: ${input.idNumber}) ... APPLICANT`,
    "VERSUS",
    "THE STATE ... RESPONDENT",
    "",
    `FIR NO.: ${input.firNumber?.trim() || "To be verified from Case Diary"}`,
    `POLICE STATION: ${input.policeStation?.trim() || "Concerned Police Station"}`,
    `ALLEGED PROVISIONS / CHARGES: ${input.charges?.trim() || "To be verified against Charge Sheet / FIR"}`,
    "",
    `APPLICATION FOR BAIL UNDER ${sectionHeader}`,
    "",
    "MOST RESPECTFULLY SHOWETH:",
    "1. That the Applicant is a law-abiding person and is moving this Hon'ble Court for grant of bail.",
    `2. Brief Facts Placed by Applicant: ${input.caseDescription.trim()}`,
    "3. Grounds Pressed:",
    groundsFormatted,
    "4. Statutory & Precedent Safeguards:",
    `   - Reliance is placed on BNSS Chapter XXXV (${bailType}) and arrest necessity principles articulated in Arnesh Kumar v. State of Bihar (2014) 8 SCC 273 (now codified in BNSS Section 35).`,
    "   - The Applicant undertakes to abide by any reasonable conditions imposed by this Hon'ble Court.",
    "",
    "PRAYER:",
    `It is respectfully prayed that this Hon'ble Court may be pleased to release the Applicant on bail in connection with the above matter under ${sectionHeader}.`,
    "",
    "[DRAFT FOR ADVOCATE VERIFICATION — NOT FOR FILING WITHOUT COUNSEL REVIEW]",
    "ADVOCATE FOR APPLICANT",
  ].join("\n");

  let finalReason = rationalePrefix;
  let sourceMode: BailDraftResult["sourceMode"] = "verified-bnss-template";

  const authLines = verifiedReferences
    .map((r) => `- ${r.title} (${r.sectionOrCitation})`)
    .join("\n");

  const aiResp = await callServerIntelligenceLlm({
    systemPrompt: [
      "You are Nyaya AI's Indian Criminal Procedure & Bail Drafting Tutor.",
      "Summarize the preliminary BNSS bail rationale in 2-3 clear sentences using ONLY the verified BNSS/Supreme Court authorities provided.",
      "NEVER invent case citations, FIR facts, or sections not listed.",
    ].join("\n"),
    userPrompt: `Recommended Type: ${bailType}\nCharges: ${input.charges || "Unspecified"}\nGrounds: ${
      grounds.join(", ") || "Standard bail grounds"
    }\nFacts: ${input.caseDescription}\nVerified Authorities:\n${authLines}`,
    temperature: 0.15,
  });

  if (aiResp.text && intelligence.retrieval.authorities.length > 0) {
    const { profile } = resolveJurisdictionProfile("IN-CENTRAL");
    const check = verifyGroundedExplanation({
      explanationText: aiResp.text,
      retrievedAuthorities: intelligence.retrieval.authorities,
      jurisdictionProfile: profile,
      allowedExtraText: ["478", "479", "480", "482", "483", "531", "35", "(2014) 8 SCC 273"],
    });
    if (check.verifiedExplanation) {
      finalReason = check.verifiedExplanation;
      sourceMode = "verified-grounded-ai";
    }
  }

  return {
    bailType,
    reason: finalReason,
    draftTemplate: baselineDraft,
    verifiedReferences,
    temporalNotes,
    advocateReviewWarning: ADVOCATE_REVIEW_WARNING,
    sourceMode,
  };
}
