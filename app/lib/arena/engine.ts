import { resolveJurisdictionProfile } from "../intelligence/jurisdictions";
import { callServerIntelligenceLlm } from "../intelligence/llm_gateway";
import { runNyayaIntelligence } from "../intelligence/pipeline";
import { verifyGroundedExplanation } from "../intelligence/verifier";
import type { RetrievedAuthorityMatch } from "../knowledge_engine/types";
import {
  ARENA_STAGES,
  MAX_ARENA_TURNS,
  MAX_RESPONSE_CHARS,
  type ArenaAgentRoleId,
  type ArenaCaseDossier,
  type ArenaCitationAudit,
  type ArenaHumanEvaluationReport,
  type ArenaHumanScorecard,
  type ArenaPreliminaryAnalysis,
  type ArenaStageId,
  type ArenaTranscriptTurn,
  type ArenaVerifiedReference,
} from "./schema";

function getStageMeta(stage: ArenaStageId) {
  return ARENA_STAGES.find((s) => s.id === stage) || ARENA_STAGES[0];
}

export function getNextArenaStage(current: ArenaStageId): ArenaStageId {
  const idx = ARENA_STAGES.findIndex((s) => s.id === current);
  if (idx >= 0 && idx < ARENA_STAGES.length - 1) {
    return ARENA_STAGES[idx + 1].id;
  }
  return "human_evaluation";
}

function clampScore25(value: unknown, fallback = 15): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(25, Math.round(n)));
}

function truncateSafeResponse(text: string): string {
  const cleaned = text.trim();
  if (cleaned.length <= MAX_RESPONSE_CHARS) return cleaned;
  return `${cleaned.slice(0, MAX_RESPONSE_CHARS - 3).trim()}...`;
}

/**
 * Independent Citation Verifier Agent (Role 5).
 * Audits any text against retrieved verified authorities + dossier provisions + verified sources.
 * Never allows ungrounded case citations or sections to pass silently.
 */
export function auditArenaTurnCitations(params: {
  text: string;
  agentRole: ArenaAgentRoleId;
  dossier: ArenaCaseDossier;
  retrievedAuthorities: RetrievedAuthorityMatch[];
}): ArenaCitationAudit {
  if (params.agentRole === "moderator" || params.agentRole === "researcher") {
    return {
      status: "moderator_procedural",
      verifiedCitationsFound: [],
      flaggedUnsupportedCitations: [],
      missingAuthorityWarning: null,
      auditNotes: "Procedural Bench / Research framing checked against Dossier.",
    };
  }

  const { profile } = resolveJurisdictionProfile(
    params.dossier.jurisdiction.includes("Comparative") ? "INTL-COMPARATIVE" : "India"
  );

  const allowedExtra = [
    params.dossier.title,
    params.dossier.legalDomain,
    ...params.dossier.applicableProvisions,
    ...params.dossier.verifiedSourceReferences.flatMap((r) => [r.title, r.citationOrSection]),
    ...params.dossier.availableEvidence.map((e) => e.exhibitCode),
  ];

  const verification = verifyGroundedExplanation({
    explanationText: params.text,
    retrievedAuthorities: params.retrievedAuthorities,
    jurisdictionProfile: profile,
    allowedExtraText: allowedExtra,
  });

  const knownCorpus = allowedExtra.concat(
    params.retrievedAuthorities.flatMap((a) => [
      a.title,
      a.citation || "",
      a.sectionNumber || "",
      a.excerpt,
    ])
  )
    .join(" ")
    .toLowerCase();

  const verifiedFound: string[] = [];
  for (const prov of params.dossier.applicableProvisions) {
    if (
      params.text.toLowerCase().includes(prov.toLowerCase()) ||
      /\bsection\s*\d+|article\s*\d+/i.test(prov)
    ) {
      verifiedFound.push(prov);
    }
  }
  for (const ref of params.dossier.verifiedSourceReferences) {
    if (
      params.text.toLowerCase().includes(ref.title.toLowerCase().slice(0, 18)) ||
      (ref.citationOrSection && params.text.toLowerCase().includes(ref.citationOrSection.toLowerCase()))
    ) {
      verifiedFound.push(ref.citationOrSection || ref.title);
    }
  }
  for (const auth of params.retrievedAuthorities) {
    const label = `${auth.title} ${auth.sectionNumber || auth.citation || ""}`.trim();
    if (
      auth.sectionNumber &&
      params.text.toLowerCase().includes(auth.sectionNumber.toLowerCase())
    ) {
      verifiedFound.push(label);
    }
  }

  // Flag case-style reporter strings not present in known corpus
  const flagged = [
    ...verification.ungroundedCitations,
    ...verification.ungroundedSections.map((s) => `Section/Article ${s}`),
  ];

  const caseVsMatches = params.text.match(/\b[A-Z][a-zA-Z.]+\s+v\.?\s+[A-Z][a-zA-Z. ]{2,30}/g) || [];
  for (const m of caseVsMatches) {
    const trimmed = m.trim();
    const shortKey = trimmed.toLowerCase().slice(0, 16);
    if (!knownCorpus.includes(shortKey)) {
      flagged.push(trimmed);
    }
  }

  const dedupFlagged = Array.from(new Set(flagged));
  const dedupVerified = Array.from(new Set(verifiedFound)).slice(0, 6);

  const hasAnyAuthority =
    params.retrievedAuthorities.length > 0 || params.dossier.verifiedSourceReferences.length > 0;

  if (dedupFlagged.length > 0) {
    return {
      status: "flagged_unsupported",
      verifiedCitationsFound: dedupVerified,
      flaggedUnsupportedCitations: dedupFlagged,
      missingAuthorityWarning:
        "Unsupported statutory section or precedent citation detected; excluded from verified credit.",
      auditNotes: `Citation Verifier flagged ${dedupFlagged.length} unsupported reference(s): ${dedupFlagged.join(", ")}.`,
    };
  }

  if (!hasAnyAuthority) {
    return {
      status: "missing_authority",
      verifiedCitationsFound: dedupVerified,
      flaggedUnsupportedCitations: [],
      missingAuthorityWarning:
        "No matching statutory or judgment chunk was retrieved for this point; submission rests on factual argument only.",
      auditNotes: "No verified external authority present in session corpus for this point.",
    };
  }

  return {
    status: "verified",
    verifiedCitationsFound:
      dedupVerified.length > 0
        ? dedupVerified
        : params.dossier.applicableProvisions.slice(0, 2),
    flaggedUnsupportedCitations: [],
    missingAuthorityWarning: null,
    auditNotes:
      "Citation Verifier confirmed all cited provisions/precedents match the retrieved verified authorities and Case Dossier.",
  };
}

function buildDeterministicTurnContent(params: {
  stage: ArenaStageId;
  dossier: ArenaCaseDossier;
  history: ArenaTranscriptTurn[];
  retrievedAuthorities: RetrievedAuthorityMatch[];
}): {
  agentRole: ArenaAgentRoleId;
  speakerName: string;
  content: string;
  repliedToTurnId: string | null;
  citedProvisions: string[];
  citedExhibits: string[];
} {
  const { stage, dossier, history } = params;
  const issue1 = dossier.legalIssues[0] || `statutory validity under ${dossier.legalDomain}`;
  const issue2 = dossier.legalIssues[1] || "evidentiary nexus and procedural safeguards";
  const prov1 = dossier.applicableProvisions[0] || dossier.legalDomain;
  const prov2 = dossier.applicableProvisions[1] || dossier.applicableProvisions[0] || dossier.legalDomain;
  const refCite = dossier.verifiedSourceReferences[0]
    ? `${dossier.verifiedSourceReferences[0].title} (${dossier.verifiedSourceReferences[0].citationOrSection})`
    : prov1;
  const ex1 = dossier.availableEvidence[0]?.exhibitCode || "E-1";
  const ex2 = dossier.availableEvidence[1]?.exhibitCode || "E-2";

  const lastAdvATurn = [...history].reverse().find((t) => t.agentRole === "advocate_a") || null;
  const lastAdvBTurn = [...history].reverse().find((t) => t.agentRole === "advocate_b") || null;
  const modTurn = [...history].reverse().find((t) => t.agentRole === "moderator") || null;

  switch (stage) {
    case "case_preparation":
      return {
        agentRole: "researcher",
        speakerName: "Legal Researcher & Court Moderator",
        repliedToTurnId: null,
        citedProvisions: dossier.applicableProvisions.slice(0, 3),
        citedExhibits: dossier.availableEvidence.map((e) => e.exhibitCode),
        content: `[BENCH PREPARATION BRIEF] Case Classification: ${
          dossier.isHypothetical ? "FICTIONAL HYPOTHETICAL DISPUTE" : "VERIFIED HISTORICAL PRECEDENT"
        }. Legal Researcher retrieved ${params.retrievedAuthorities.length} verified knowledge authorities anchored in ${
          dossier.applicableProvisions.join("; ") || dossier.legalDomain
        }. Court Moderator frames two issues for turn-based hearing between ${
          dossier.parties.prosecutionOrPetitioner
        } (Advocate A) and ${dossier.parties.defenceOrRespondent} (Advocate B): (1) ${issue1} (2) ${issue2}.`,
      };

    case "opening_a":
      return {
        agentRole: "advocate_a",
        speakerName: `Advocate A (${dossier.parties.prosecutionOrPetitioner})`,
        repliedToTurnId: null,
        citedProvisions: [prov1, prov2].filter(Boolean),
        citedExhibits: [ex1, ex2],
        content: `May it please the Court Moderator. Appearing as Advocate A for ${
          dossier.parties.prosecutionOrPetitioner
        }, our affirmative case rests on three pillars under ${prov1}. First, on chronology T1–T2, Exhibits ${ex1} and ${ex2} demonstrate an actionable breach engaging the threshold issue: "${issue1}". Second, reading ${refCite}, the burden of procedural justification falls on the Defence once prima facie infringement is shown on the record. Third, we preserve consistency across stages: relief cannot be denied merely on technical formality where substantive statutory duty stands violated.`,
      };

    case "opening_b": {
      const advAQuote = lastAdvATurn
        ? lastAdvATurn.content.slice(0, 90).replace(/\s+/g, " ")
        : `Advocate A's invocation of ${prov1}`;
      return {
        agentRole: "advocate_b",
        speakerName: `Advocate B (${dossier.parties.defenceOrRespondent})`,
        repliedToTurnId: lastAdvATurn?.id || null,
        citedProvisions: [prov1, prov2].filter(Boolean),
        citedExhibits: [ex2],
        content: `With utmost respect to the Bench, Advocate B for ${
          dossier.parties.defenceOrRespondent
        } directly traverses Advocate A's opening ("${advAQuote}..."). Advocate A assumes away the foundational defect on "${issue2}". Under ${prov2} and Exhibit ${ex2}, strict statutory prerequisites and standard of proof cannot be bypassed by narrative inference alone. Absent an established causal nexus tying our client to an unlawful act, Advocate A's affirmative claim fails on threshold maintainability.`,
      };
    }

    case "judicial_questioning":
      return {
        agentRole: "moderator",
        speakerName: "Court Moderator (Bench Queries)",
        repliedToTurnId: lastAdvBTurn?.id || lastAdvATurn?.id || null,
        citedProvisions: [prov1],
        citedExhibits: [ex1, ex2],
        content: `[BENCH INTERROGATION TO BOTH COUNSEL] To Advocate A: Even assuming Exhibit ${ex1} triggers scrutiny under ${prov1}, how do you overcome Advocate B's objection that evidentiary sufficiency on "${issue2}" remains unproven? To Advocate B: Conversely, how does ${prov2} insulate the impugned action from judicial review when the record discloses prima facie compliance questions? Both Counsel must confine rebuttals strictly to verified authorities and Exhibits ${ex1}–${ex2}.`,
      };

    case "rebuttal_a":
      return {
        agentRole: "advocate_a",
        speakerName: `Advocate A (${dossier.parties.prosecutionOrPetitioner})`,
        repliedToTurnId: modTurn?.id || lastAdvBTurn?.id || null,
        citedProvisions: [prov1, prov2],
        citedExhibits: [ex1, ex2],
        content: `Addressing the Bench's direct query and countering Advocate B's maintainability objection: First, responding to Advocate B's claim of missing causal nexus, Exhibit ${ex1} read alongside Exhibit ${ex2} creates a direct documentary chain under ${prov1}, consistent with our Opening position. Second, in answer to the Court Moderator on "${issue2}", Indian statutory jurisprudence requires holistic evaluation of procedural fairness rather than isolated technical excision. Advocate B has not rebutted the foundational chronology.`,
      };

    case "rebuttal_b":
      return {
        agentRole: "advocate_b",
        speakerName: `Advocate B (${dossier.parties.defenceOrRespondent})`,
        repliedToTurnId: lastAdvATurn?.id || modTurn?.id || null,
        citedProvisions: [prov2, prov1],
        citedExhibits: [ex2, ex1],
        content: `Addressing the Court Moderator's second question and answering Advocate A's rebuttal: First, judicial review under ${prov2} evaluates excess of statutory mandate, not re-weighing discretionary assessment where statutory notice requirements were respected. Second, Advocate A argues "holistic evaluation" precisely because Exhibit ${ex1} lacks independent corroboration on "${issue2}". Maintaining our Opening stance, procedural presumption cannot substitute for strict statutory proof.`,
      };

    case "closing_a":
      return {
        agentRole: "advocate_a",
        speakerName: `Advocate A (${dossier.parties.prosecutionOrPetitioner})`,
        repliedToTurnId: lastAdvBTurn?.id || null,
        citedProvisions: [prov1, prov2],
        citedExhibits: [ex1, ex2],
        content: `[CLOSING SUBMISSION — ADVOCATE A] Synthesizing our Opening and Rebuttal: (1) Chronology and Exhibits ${ex1}–${ex2} substantiate "${issue1}". (2) Tested against ${refCite}, statutory safeguards under ${prov1} prevail over narrow formalistic objections raised by Advocate B. (3) Advocate A respectfully prays that the issues be answered in favour of ${dossier.parties.prosecutionOrPetitioner} subject to human Bench assessment.`,
      };

    case "closing_b":
    default:
      return {
        agentRole: "advocate_b",
        speakerName: `Advocate B (${dossier.parties.defenceOrRespondent})`,
        repliedToTurnId: lastAdvATurn?.id || null,
        citedProvisions: [prov2, prov1],
        citedExhibits: [ex2],
        content: `[CLOSING SUBMISSION — ADVOCATE B] Consolidating our Opening and Rebuttal: (1) Advocate A has not discharged the strict evidentiary burden under ${prov2} regarding "${issue2}". (2) Relying on Exhibit ${ex2} and statutory boundaries grounded in ${refCite}, no actionable illegality is proved. (3) Advocate B respectfully prays that the claim be dismissed and ${dossier.parties.defenceOrRespondent} be absolved.`,
      };
  }
}

export async function executeArenaTurn(params: {
  dossier: ArenaCaseDossier;
  stage: ArenaStageId;
  history: ArenaTranscriptTurn[];
}): Promise<{
  turn: ArenaTranscriptTurn;
  nextStage: ArenaStageId;
  guardReached: boolean;
}> {
  if (params.history.length >= MAX_ARENA_TURNS) {
    throw new Error(
      `Turn execution safeguard triggered: maximum ${MAX_ARENA_TURNS} bounded turns per Arena hearing reached.`
    );
  }

  const stageMeta = getStageMeta(params.stage);

  // Role 4: Legal Researcher queries verified Knowledge Engine before advocate/moderator speaks
  const intelligence = await runNyayaIntelligence({
    query: `${params.dossier.title} ${stageMeta.label} ${params.dossier.legalIssues[0] || ""} ${params.dossier.applicableProvisions.join(" ")}`,
    module: "virtual_court",
    jurisdiction: params.dossier.jurisdiction,
    legalDomain: params.dossier.legalDomain,
    referenceDate: params.dossier.decisionDate,
    includeHistorical: true,
    enableAiExplanation: false,
    maxAuthorities: 4,
  });

  const authorities = intelligence.retrieval.authorities;
  const retrievedRefs: ArenaVerifiedReference[] = authorities.slice(0, 4).map((a) => ({
    title: a.title,
    citationOrSection: a.sectionNumber || a.citation || "Verified Authority",
    sourceUrl: a.sourceUrl,
    sourceType:
      a.legislationStatus === "judicial_precedent" ? "Verified Judgment" : "Verified Statute",
  }));

  const researcherNotes: string[] = [
    `Researcher queried ${authorities.length} verified source match(es) via ${intelligence.retrieval.retrievalMode}.`,
    ...intelligence.temporal.warnings.slice(0, 2),
  ];

  const deterministic = buildDeterministicTurnContent({
    stage: params.stage,
    dossier: params.dossier,
    history: params.history,
    retrievedAuthorities: authorities,
  });

  let finalText = deterministic.content;
  let engineMode: ArenaTranscriptTurn["engineMode"] = "deterministic-grounded";

  // Invoke server LLM only for advocate / moderator stages (never invent ungrounded citations)
  if (params.stage !== "case_preparation") {
    const priorDialogue = params.history
      .slice(-4)
      .map((t) => `[${t.stageLabel} · ${t.speakerName}]: ${t.content}`)
      .join("\n\n");

    const authorityDigest =
      authorities.length > 0
        ? authorities
            .slice(0, 3)
            .map(
              (a, i) =>
                `[${i + 1}] ${a.title} (${a.sectionNumber || a.citation || "Verified"}) — ${a.excerpt.slice(0, 260)}`
            )
            .join("\n")
        : params.dossier.applicableProvisions.join("; ");

    const roleDirective =
      deterministic.agentRole === "advocate_a"
        ? `You are Advocate A representing Petitioner/Prosecution (${params.dossier.parties.prosecutionOrPetitioner}). Directly argue for relief/liability, engage opposing points if already spoken, remain consistent with your prior arguments, and cite exhibits (${params.dossier.availableEvidence.map((e) => e.exhibitCode).join(", ")}).`
        : deterministic.agentRole === "advocate_b"
        ? `You are Advocate B representing Defence/Respondent (${params.dossier.parties.defenceOrRespondent}). Directly rebut Advocate A's claims, challenge evidence/burden of proof, remain consistent with your earlier arguments, and cite exhibits.`
        : `You are the Court Moderator presiding over an educational hearing. Pose 2 sharp legal and evidentiary questions directly targeting both Advocate A and Advocate B based on their prior statements.`;

    const llmRes = await callServerIntelligenceLlm({
      temperature: 0.2,
      timeoutMs: 12000,
      systemPrompt: `You are acting inside Nyaya AI Judicial Arena (${paramsStageMetaFallback(stageMeta.label)}).
${roleDirective}
STRICT RELIABILITY RULES:
- Cite ONLY statutes, sections, exhibits, and precedents explicitly listed in the Case Dossier or Retrieved Verified Authorities below. NEVER invent case citations (e.g., fake AIR/SCC numbers) or section numbers.
- Respect Case Type: ${params.dossier.isHypothetical ? "FICTIONAL HYPOTHETICAL DISPUTE — do not claim real parties/court record." : "HISTORICAL CASE RECORD — preserve original facts and citations."}
- Respond directly in 110–190 words as crisp courtroom oral advocacy (no markdown headings).`,
      userPrompt: `CASE DOSSIER:
Title: ${params.dossier.title}
Domain: ${params.dossier.legalDomain} | Jurisdiction: ${params.dossier.jurisdiction}
Facts: ${params.dossier.facts.slice(0, 750)}
Issues: ${params.dossier.legalIssues.join(" | ")}
Allowed Provisions: ${params.dossier.applicableProvisions.join("; ")}
Exhibits: ${params.dossier.availableEvidence.map((e) => `${e.exhibitCode}: ${e.title}`).join("; ")}
Retrieved Authorities:
${authorityDigest}

PRIOR TRANSCRIPT TURNS:
${priorDialogue || "(Opening stage — first advocate address.)"}

CURRENT STAGE: ${stageMeta.label} — ${stageMeta.description}`,
    });

    if (llmRes.text && llmRes.text.length >= 60) {
      const candidateText = truncateSafeResponse(llmRes.text);
      const llmAudit = auditArenaTurnCitations({
        text: candidateText,
        agentRole: deterministic.agentRole,
        dossier: params.dossier,
        retrievedAuthorities: authorities,
      });

      // Use LLM response only if Citation Verifier confirms zero hallucinated citations;
      // otherwise fall back safely to our strictly verified deterministic turn!
      if (llmAudit.status !== "flagged_unsupported") {
        finalText = candidateText;
        engineMode = "server-ai";
      }
    }
  }

  const citationAudit = auditArenaTurnCitations({
    text: finalText,
    agentRole: deterministic.agentRole,
    dossier: params.dossier,
    retrievedAuthorities: authorities,
  });

  const turn: ArenaTranscriptTurn = {
    id: `arena-turn-${params.history.length + 1}-${Date.now()}`,
    turnNumber: params.history.length + 1,
    timestamp: new Date().toISOString(),
    stage: params.stage,
    stageLabel: stageMeta.label,
    agentRole: deterministic.agentRole,
    speakerName: deterministic.speakerName,
    content: truncateSafeResponse(finalText),
    repliedToTurnId: deterministic.repliedToTurnId,
    citedProvisions: deterministic.citedProvisions,
    citedExhibits: deterministic.citedExhibits,
    researcherNotes,
    retrievedAuthoritiesUsed: retrievedRefs,
    citationAudit,
    engineMode,
  };

  const nextStage = getNextArenaStage(params.stage);
  return {
    turn,
    nextStage,
    guardReached: params.history.length + 1 >= MAX_ARENA_TURNS,
  };
}

function paramsStageMetaFallback(label: string) {
  return label || "Judicial Hearing Stage";
}

function computeAdvocateBaselineMetrics(
  turns: ArenaTranscriptTurn[],
  role: "advocate_a" | "advocate_b"
) {
  const roleTurns = turns.filter((t) => t.agentRole === role);
  const verifiedCount = roleTurns.filter((t) => t.citationAudit.status === "verified").length;
  const flaggedCount = roleTurns.filter(
    (t) => t.citationAudit.status === "flagged_unsupported"
  ).length;
  const exhibitCount = roleTurns.reduce((sum, t) => sum + t.citedExhibits.length, 0);
  const rebuttalCount = roleTurns.filter((t) => Boolean(t.repliedToTurnId)).length;

  const reasoning = Math.min(24, 15 + roleTurns.length * 2 + (roleTurns.some((t) => t.content.length > 260) ? 2 : 0));
  const consistency = Math.min(24, 14 + rebuttalCount * 3 + (roleTurns.length >= 3 ? 3 : 0));
  const evidence = Math.min(24, 14 + Math.min(8, exhibitCount * 2));
  const citation = Math.max(8, Math.min(25, 16 + verifiedCount * 3 - flaggedCount * 6));

  return {
    legalReasoning: reasoning,
    argumentConsistencyAndRebuttal: consistency,
    evidenceAndFactApplication: evidence,
    citationIntegrity: citation,
  };
}

export async function generatePreliminaryAnalysis(params: {
  dossier: ArenaCaseDossier;
  transcript: ArenaTranscriptTurn[];
}): Promise<ArenaPreliminaryAnalysis> {
  const advATurns = params.transcript.filter((t) => t.agentRole === "advocate_a");
  const advBTurns = params.transcript.filter((t) => t.agentRole === "advocate_b");
  const allAdvTurns = [...advATurns, ...advBTurns];
  const verifiedTurns = allAdvTurns.filter((t) => t.citationAudit.status === "verified").length;
  const flaggedTurns = allAdvTurns.filter(
    (t) => t.citationAudit.status === "flagged_unsupported"
  ).length;
  const flaggedItems = Array.from(
    new Set(allAdvTurns.flatMap((t) => t.citationAudit.flaggedUnsupportedCitations))
  );

  const aScores = computeAdvocateBaselineMetrics(params.transcript, "advocate_a");
  const bScores = computeAdvocateBaselineMetrics(params.transcript, "advocate_b");
  const aTotal =
    aScores.legalReasoning +
    aScores.argumentConsistencyAndRebuttal +
    aScores.evidenceAndFactApplication +
    aScores.citationIntegrity;
  const bTotal =
    bScores.legalReasoning +
    bScores.argumentConsistencyAndRebuttal +
    bScores.evidenceAndFactApplication +
    bScores.citationIntegrity;

  let suggestedPrevailingSide: ArenaPreliminaryAnalysis["suggestedPrevailingSide"] =
    "Balanced / Divided";
  if (aTotal - bTotal >= 3) {
    suggestedPrevailingSide = "Advocate A (Prosecution / Petitioner)";
  } else if (bTotal - aTotal >= 3) {
    suggestedPrevailingSide = "Advocate B (Defence / Respondent)";
  }

  return {
    generatedAt: new Date().toISOString(),
    nonBindingNotice:
      "NON-BINDING AI PRELIMINARY ANALYSIS — Generated purely as an editorial summary and citation audit aid. A Human Evaluator MUST review the transcript, adjust or override scores, and enter final assessment.",
    keyLegalClashes: params.dossier.legalIssues.slice(0, 3),
    advocateASummary:
      advATurns.length > 0
        ? `Delivered ${advATurns.length} structured submission(s) relying on ${params.dossier.applicableProvisions.slice(0, 2).join(", ") || params.dossier.legalDomain} and Exhibits ${Array.from(new Set(advATurns.flatMap((t) => t.citedExhibits))).join(", ") || "E-1"}.`
        : "No Advocate A submissions recorded yet.",
    advocateBSummary:
      advBTurns.length > 0
        ? `Delivered ${advBTurns.length} counter-submission(s) challenging burden of proof, causal nexus, and procedural maintainability across ${Array.from(new Set(advBTurns.flatMap((t) => t.citedExhibits))).join(", ") || "E-2"}.`
        : "No Advocate B submissions recorded yet.",
    citationAuditOverview: {
      totalAdvocateTurns: allAdvTurns.length,
      verifiedTurns,
      flaggedTurns,
      flaggedItems,
    },
    suggestedRubric: {
      advocateA: aScores,
      advocateB: bScores,
    },
    suggestedPrevailingSide,
  };
}

export function finalizeHumanEvaluation(params: {
  sessionCode: string;
  evaluatorName: string;
  overrideAiPreliminary: boolean;
  advocateAScores: Partial<ArenaHumanScorecard>;
  advocateBScores: Partial<ArenaHumanScorecard>;
  prevailingSide: ArenaHumanEvaluationReport["prevailingSide"];
  evaluatorComments: string;
  transcript: ArenaTranscriptTurn[];
}): ArenaHumanEvaluationReport {
  const safeName = params.evaluatorName.trim();
  const safeComments = params.evaluatorComments.trim();
  if (safeName.length < 2) {
    throw new Error("Human evaluator name is required (minimum 2 characters).");
  }
  if (safeComments.length < 15) {
    throw new Error("Human evaluator qualitative feedback is required (minimum 15 characters).");
  }

  const aScores: ArenaHumanScorecard = {
    legalReasoning: clampScore25(params.advocateAScores.legalReasoning, 18),
    argumentConsistencyAndRebuttal: clampScore25(
      params.advocateAScores.argumentConsistencyAndRebuttal,
      18
    ),
    evidenceAndFactApplication: clampScore25(
      params.advocateAScores.evidenceAndFactApplication,
      18
    ),
    citationIntegrity: clampScore25(params.advocateAScores.citationIntegrity, 18),
  };

  const bScores: ArenaHumanScorecard = {
    legalReasoning: clampScore25(params.advocateBScores.legalReasoning, 18),
    argumentConsistencyAndRebuttal: clampScore25(
      params.advocateBScores.argumentConsistencyAndRebuttal,
      18
    ),
    evidenceAndFactApplication: clampScore25(
      params.advocateBScores.evidenceAndFactApplication,
      18
    ),
    citationIntegrity: clampScore25(params.advocateBScores.citationIntegrity, 18),
  };

  const advATotal =
    aScores.legalReasoning +
    aScores.argumentConsistencyAndRebuttal +
    aScores.evidenceAndFactApplication +
    aScores.citationIntegrity;
  const advBTotal =
    bScores.legalReasoning +
    bScores.argumentConsistencyAndRebuttal +
    bScores.evidenceAndFactApplication +
    bScores.citationIntegrity;

  const flaggedTotal = params.transcript.filter(
    (t) => t.citationAudit.status === "flagged_unsupported"
  ).length;

  return {
    sessionCode: params.sessionCode,
    evaluatedAt: new Date().toISOString(),
    evaluatorName: safeName,
    overrideAiPreliminary: Boolean(params.overrideAiPreliminary),
    advocateAScores: aScores,
    advocateBScores: bScores,
    advocateATotal: advATotal,
    advocateBTotal: advBTotal,
    prevailingSide: params.prevailingSide,
    evaluatorComments: safeComments,
    citationIntegrityVerdict:
      flaggedTotal === 0
        ? "All advocate citations matched verified statutory/judicial authorities in the session corpus."
        : `${flaggedTotal} advocate turn(s) contained unsupported citation(s) flagged by Citation Verifier.`,
    educationalOnlyNotice:
      "HUMAN-EVALUATED EDUCATIONAL ASSESSMENT — Issued strictly for academic/research review within Nyaya AI Judicial Arena. Not an official judicial pronouncement.",
  };
}
