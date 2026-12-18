import { resolveJurisdictionProfile } from "../intelligence/jurisdictions";
import { callServerIntelligenceLlm } from "../intelligence/llm_gateway";
import { verifyGroundedExplanation } from "../intelligence/verifier";
import type { RetrievedAuthorityMatch } from "../knowledge_engine/types";
import type {
  AnswerEvaluationPayload,
  EpistemicBreakdown,
  FeedbackCriterion,
  HintLevel,
  HintResponsePayload,
  LogicSolverRequestInput,
  VerifiedLegalAuthority,
} from "./schema";

function buildDeterministicEpistemicBreakdown(
  input: LogicSolverRequestInput,
  authorities: VerifiedLegalAuthority[],
  hintLevel: HintLevel
): EpistemicBreakdown {
  const isHypotheticalScenario =
    input.mode === "independent" || Boolean(input.scenarioContext?.isHypothetical);
  const topStatutes = authorities.filter((a) => a.authorityType === "statute");
  const topCases = authorities.filter((a) => a.authorityType === "case");

  const establishedRules: string[] = [];
  if (hintLevel === 1) {
    establishedRules.push(
      `Under Indian jurisprudence in ${input.legalDomain || "this domain"}, relief or liability turns strictly on proving each statutory or constitutional ingredient sequentially.`
    );
    if (topCases.length > 0) {
      establishedRules.push(
        "Binding constitutional or Supreme Court precedent establishes threshold tests before discretion or facts are weighed."
      );
    }
  } else {
    for (const st of topStatutes.slice(0, 2)) {
      establishedRules.push(
        `${st.statute} (${st.section || "Statute"}): ${st.summary}`
      );
    }
    for (const cs of topCases.slice(0, 2)) {
      establishedRules.push(
        `${cs.caseName} (${cs.court}${cs.decisionDate ? `, ${cs.decisionDate}` : ""}${cs.citation ? `, ${cs.citation}` : ""}) — established precedent retrieved from verified knowledge base.`
      );
    }
  }

  if (establishedRules.length === 0) {
    establishedRules.push(
      "Every statutory claim or criminal ingredient must be established by admissible evidence satisfying burden-of-proof rules."
    );
  }

  const disputedInterpretations: string[] = [
    hintLevel === 1
      ? "Identify where competing counsel would clash over the threshold standard (e.g., reasonableness, proportionality, or requisite mental element)."
      : "Compete cleanly on fact-sensitive thresholds: statutory exceptions, evidentiary admissibility objections (such as BSA § 63 / IEA § 65B certificates), and proportionality balancing under Article 21.",
  ];
  if (input.legalDomain?.includes("Criminal") || /bns|bnss|bsa|ipc|crpc/i.test(input.questionOrFacts)) {
    disputedInterpretations.push(
      "Transitional applicability: verify whether substantive acts precede or follow the July 1, 2024 commencement of BNS/BNSS/BSA 2023 when framing charges and procedural compliance."
    );
  }

  const hypotheticalReasoning: string[] = [];
  if (isHypotheticalScenario) {
    hypotheticalReasoning.push(
      input.mode === "scenario"
        ? "Hypothetical Reasoning Boundary: The case facts transferred from this hypothetical scenario are fictional; conditional application assumes these facts are proved at trial and creates no binding precedent."
        : "Hypothetical Analytical Assumption: Because this query was entered in Independent Mode, conclusions depend on assuming your stated facts hold true under cross-examination and formal proof."
    );
  } else {
    hypotheticalReasoning.push(
      "Verified Historical Contrast: While the historical record reflects a decided court judgment, exploring alternative factual variations ('what if the procedural safeguard had been met?') constitutes hypothetical reasoning."
    );
  }

  return {
    establishedRules,
    disputedInterpretations,
    hypotheticalReasoning,
  };
}

function buildDeterministicHint(
  input: LogicSolverRequestInput,
  authorities: VerifiedLegalAuthority[]
): HintResponsePayload {
  const hintLevel = input.hintLevel ?? 1;
  const domain = input.legalDomain || input.scenarioContext?.legalDomain || "Indian Law";
  const epistemic = buildDeterministicEpistemicBreakdown(input, authorities, hintLevel);

  const issuePrompts =
    input.scenarioContext?.legalIssues && input.scenarioContext.legalIssues.length > 0
      ? input.scenarioContext.legalIssues
      : [
          `Frame the core legal dispute arising from these ${domain} facts without jumping straight to the verdict.`,
          "Separate threshold maintainability / procedural compliance questions from substantive liability.",
        ];

  if (hintLevel === 1) {
    return {
      action: "hint",
      mode: input.mode,
      hintLevel: 1,
      hintTitle: "Level 1 — Conceptual Hint (Issue & Doctrinal Framing)",
      guidanceSummary:
        `Focus first on conceptual architecture in ${domain}. Do not look up the final holding yet—map who is seeking what legal remedy, which right or statutory duty is triggered, and what burden of proof applies.`,
      promptsToConsider: [
        ...issuePrompts.slice(0, 2).map((iss) => `Think through: ${iss}`),
        "Ask yourself: Is there a threshold procedural barrier (jurisdiction, limitation, sanction, or admissibility) before reaching the merits?",
        "Distinguish settled principles from open factual assumptions before drafting your submission.",
      ],
      statutoryPointers: [],
      epistemicBreakdown: epistemic,
      modelAnalysis: null,
      supportingAuthorities: authorities.slice(0, 2),
      nextLevelAvailable: 2,
      antiSpoilerNotice:
        "Level 1 intentionally holds back statutory checklists and the model conclusion so you can practice issue spotting independently.",
      sourceMode: "verified-engine",
    };
  }

  if (hintLevel === 2) {
    const statutoryPointers = authorities.map((auth) => {
      if (auth.authorityType === "statute") {
        return `Inspect ${auth.statute} (${auth.section || "Provision"}): check each essential ingredient against the case timeline.`;
      }
      return `Examine ${auth.caseName} (${auth.court}${auth.decisionDate ? `, ${auth.decisionDate}` : ""}) — identify the legal test laid down and test whether the present facts satisfy it.`;
    });

    return {
      action: "hint",
      mode: input.mode,
      hintLevel: 2,
      hintTitle: "Level 2 — Statutory & Legal Reasoning Guidance",
      guidanceSummary:
        `Connect the identified issues to binding ${domain} authorities below using IRAC (Issue → Rule → Application → Conclusion). Evaluate counter-arguments before deciding whether each statutory requirement is met.`,
      promptsToConsider: [
        "Walk element-by-element through the statutory sections cited below—never assume an offence or right breach without factual proof.",
        "Test procedural safeguards (notice, hearing, proportionality, or electronic evidence certificate where relevant).",
        "Explicitly note which factual premises would shift the outcome if contested by opposing counsel.",
      ],
      statutoryPointers:
        statutoryPointers.length > 0
          ? statutoryPointers
          : [
              "Identify the governing Act and specific section, list all constituent elements, and test each fact chronologically.",
            ],
      epistemicBreakdown: epistemic,
      modelAnalysis: null,
      supportingAuthorities: authorities,
      nextLevelAvailable: 3,
      antiSpoilerNotice:
        "Level 2 provides statutory and precedential signposts without revealing the complete model answer. Unlock Level 3 only after attempting your own reasoning.",
      sourceMode: "verified-engine",
    };
  }

  // Level 3: Full Detailed Explanation & Model Analysis
  const statuteSummary = authorities
    .filter((a) => a.authorityType === "statute")
    .map((a) => `${a.statute} (${a.section || "Section"}): ${a.summary}`)
    .join(" ");
  const caseSummary = authorities
    .filter((a) => a.authorityType === "case")
    .map(
      (a) =>
        `${a.caseName} [${a.citation || a.court || "Verified Record"}, ${a.decisionDate || "Date"}]: ${a.summary}`
    )
    .join(" ");

  const firstQuestion =
    input.scenarioContext?.questions?.[0] ||
    "Determine maintainability, substantive statutory/constitutional liability, and appropriate judicial relief.";

  return {
    action: "hint",
    mode: input.mode,
    hintLevel: 3,
    hintTitle: "Level 3 — Detailed Explanation & Model Analysis",
    guidanceSummary:
      `Complete IRAC analytical walkthrough for ${domain}, strictly separating verified authorities from factual application and hypothetical assumptions.`,
    promptsToConsider: [
      "Compare your written analysis against each section of the Model Analysis below.",
      "Review the Disputed Interpretations and Missing Considerations checklist before finalizing.",
    ],
    statutoryPointers: authorities.map(
      (a) =>
        `${a.title}${a.citation ? ` [${a.citation}]` : ""}${a.decisionDate ? ` (${a.decisionDate})` : ""}`
    ),
    epistemicBreakdown: epistemic,
    modelAnalysis: {
      issueFraming: `${issuePrompts.join(" | ")} Primary analytical question: ${firstQuestion}`,
      applicableLawAndPrecedent:
        `${statuteSummary || "Governing constitutional and statutory principles apply."}\n\n${
          caseSummary || "Relevant verified Indian Supreme Court precedent governs interpretation."
        }`.trim(),
      applicationToFacts:
        `Applying the verified rules to the stated facts (${input.questionOrFacts.slice(0, 260)}${
          input.questionOrFacts.length > 260 ? "..." : ""
        }): First verify procedural threshold conditions (${input.jurisdiction || input.scenarioContext?.jurisdiction || "competent Indian court"} maintainability and evidentiary admissibility). Next test whether the respondent's actions satisfy proportionality, statutory ingredients, or contractual/constitutional duties, weighing any defenses or counter-interpretations raised by the record.`,
      tentativeConclusion: input.scenarioContext?.isHypothetical || input.mode === "independent"
        ? "Hypothetical Conclusion: Subject to formal evidentiary proof at trial and resolution of the disputed interpretations above, a reasoned Indian court would decide relief based on strict compliance with the cited statutory elements and constitutional proportionality."
        : `Historical Grounding: In the verified record (${input.scenarioContext?.caseName || input.scenarioContext?.title}), the court resolved these issues strictly within the doctrinal boundaries recorded in the verified judgment citations listed below.`,
    },
    supportingAuthorities: authorities,
    nextLevelAvailable: null,
    antiSpoilerNotice:
      "Level 3 unlocked: Full structured explanation and IRAC model analysis are now displayed.",
    sourceMode: "verified-engine",
  };
}

function scoreRating(score: number): FeedbackCriterion["rating"] {
  if (score >= 15) return "Strong";
  if (score >= 10) return "Developing";
  return "Needs Work";
}

function buildDeterministicEvaluation(
  input: LogicSolverRequestInput,
  authorities: VerifiedLegalAuthority[]
): AnswerEvaluationPayload {
  const ans = (input.studentAnswer || "").trim();
  const lower = ans.toLowerCase();
  const wordCount = ans.split(/\s+/).filter(Boolean).length;
  const scenarioIssues = input.scenarioContext?.legalIssues || [];
  const statutoryTerms = [
    ...(input.scenarioContext?.statutoryFocus || []),
    ...authorities.map((a) => a.section || "").filter(Boolean),
    ...authorities.map((a) => a.caseName || "").filter(Boolean),
  ];

  // 1. Issue Identification (0-20)
  const issueCueMatches = ["issue", "whether", "question", "maintainab", "constitution", "offence", "liability", "breach", "right", "jurisdiction"].filter((k) =>
    lower.includes(k)
  ).length;
  let scenarioIssueOverlap = 0;
  for (const iss of scenarioIssues) {
    const tokens = iss.toLowerCase().split(/\W+/).filter((t) => t.length > 4);
    if (tokens.some((t) => lower.includes(t))) scenarioIssueOverlap += 1;
  }
  const issueScore = Math.min(
    20,
    6 + Math.min(6, issueCueMatches * 2) + Math.min(5, scenarioIssueOverlap * 3) + (wordCount > 50 ? 3 : 1)
  );

  // 2. Legal Authority (0-20)
  const statTokens = ["section", "sec.", "§", "article", "art.", "act", "bns", "bnss", "bsa", "ipc", "crpc", "contract act", "constitution", "v.", "vs"];
  const citedTokens = statTokens.filter((t) => lower.includes(t)).length;
  let verifiedRefMatches = 0;
  for (const term of statutoryTerms) {
    const firstKey = term.toLowerCase().split(/\W+/).find((w) => w.length >= 3);
    if (firstKey && lower.includes(firstKey)) verifiedRefMatches += 1;
  }
  const authorityScore = Math.min(20, 4 + Math.min(8, citedTokens * 2) + Math.min(8, verifiedRefMatches * 3));

  // 3. Application of Facts (0-20)
  const factTokens = Array.from(
    new Set(
      input.questionOrFacts
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => w.length >= 5)
    )
  ).slice(0, 20);
  const factOverlap = factTokens.filter((w) => lower.includes(w)).length;
  const applicationCues = ["because", "therefore", "here", "facts", "applied", "applying", "since", "however"].filter((c) =>
    lower.includes(c)
  ).length;
  const appScore = Math.min(20, 5 + Math.min(9, factOverlap * 2) + Math.min(6, applicationCues * 2));

  // 4. Argument Quality (0-20)
  const structureCues = ["however", "conversely", "on the other hand", "defense", "prosecution", "petitioner", "respondent", "conclude", "conclusion", "proportionality", "burden"].filter(
    (c) => lower.includes(c)
  ).length;
  const lengthBonus = wordCount >= 120 ? 6 : wordCount >= 70 ? 4 : wordCount >= 35 ? 2 : 0;
  const argScore = Math.min(20, 6 + Math.min(8, structureCues * 2) + lengthBonus);

  // 5. Missing Considerations (0-20 — higher score = fewer missing points)
  const omittedPoints: string[] = [];
  if (!/(however|counter|alternatively|defense|respondent|rebut)/i.test(ans)) {
    omittedPoints.push("Counter-arguments or likely objections from the opposing side were not explicitly addressed.");
  }
  if (!/(section|article|§|bns|bnss|bsa|act|v\.)/i.test(ans)) {
    omittedPoints.push("Specific statutory section numbers or verified precedent names should be anchored directly.");
  }
  if (!/(procedure|jurisdiction|maintainab|evidence|burden|certificate|bail|notice|65b|63|35)/i.test(ans)) {
    omittedPoints.push("Procedural compliance, burden of proof, or evidentiary admissibility checkpoints need explicit treatment.");
  }
  if (!/(hypothetical|assumed|subject to proof|if established)/i.test(ans) && (input.scenarioContext?.isHypothetical || input.mode === "independent")) {
    omittedPoints.push("Explicitly distinguish settled legal doctrine from conditional hypothetical reasoning based on unproved facts.");
  }
  const missingScore = Math.max(6, 20 - omittedPoints.length * 4);

  const overallScore = issueScore + authorityScore + appScore + argScore + missingScore;
  const gradeBand: AnswerEvaluationPayload["gradeBand"] =
    overallScore >= 85
      ? "Distinction"
      : overallScore >= 70
      ? "Proficient"
      : overallScore >= 50
      ? "Foundational"
      : "Needs Revision";

  const expectedLabels = authorities.map((a) =>
    a.authorityType === "case" ? `${a.caseName} (${a.citation || a.court})` : `${a.statute} (${a.section})`
  );

  const epistemic = buildDeterministicEpistemicBreakdown(input, authorities, 3);

  return {
    action: "evaluate_answer",
    mode: input.mode,
    overallScore,
    maxScore: 100,
    gradeBand,
    overallSummary:
      overallScore >= 75
        ? "Strong structured legal reasoning. Refine the omitted nuances below to make your submission court-ready."
        : "Good foundational attempt. Anchor your analysis more tightly in exact statutory elements, verified precedent, and fact-to-rule linkage.",
    criteria: {
      issueIdentification: {
        criterion: "Issue Identification",
        score: issueScore,
        maxScore: 20,
        rating: scoreRating(issueScore),
        feedback:
          issueScore >= 15
            ? "Clearly identifies core legal issues and frames what the court must decide."
            : "State each legal issue explicitly ('Whether...') before discussing statutory outcomes.",
        highlights: scenarioIssues.slice(0, 3),
      },
      legalAuthority: {
        criterion: "Legal Authority",
        score: authorityScore,
        maxScore: 20,
        rating: scoreRating(authorityScore),
        feedback:
          authorityScore >= 15
            ? "Demonstrates concrete citation of governing statutes and judicial standards."
            : "Cite the exact governing section/Article and relevant verified precedent listed below instead of general principles alone.",
        highlights: expectedLabels.slice(0, 3),
      },
      applicationOfFacts: {
        criterion: "Application of Facts",
        score: appScore,
        maxScore: 20,
        rating: scoreRating(appScore),
        feedback:
          appScore >= 15
            ? "Connects specific factual events directly to statutory requirements."
            : "Map specific facts (dates, actions, knowledge, procedural omissions) explicitly to each statutory ingredient.",
        highlights: factOverlap > 0 ? [`Matched ${factOverlap} key factual terms from prompt`] : ["Reference specific facts directly"],
      },
      argumentQuality: {
        criterion: "Argument Quality",
        score: argScore,
        maxScore: 20,
        rating: scoreRating(argScore),
        feedback:
          argScore >= 15
            ? "Balanced, well-structured IRAC flow addressing both sides cleanly."
            : "Organize into clear IRAC paragraphs and weigh opposing counsel's strongest counter-submission before concluding.",
        highlights: [`Response length: ${wordCount} words`],
      },
      missingConsiderations: {
        criterion: "Missing Considerations",
        score: missingScore,
        maxScore: 20,
        rating: scoreRating(missingScore),
        feedback:
          omittedPoints.length === 0
            ? "Addresses substantive rules, procedure, opposing views, and evidentiary caveats thoroughly."
            : `Identified ${omittedPoints.length} area(s) where deeper statutory or procedural precision will elevate your analysis.`,
        highlights:
          omittedPoints.length > 0
            ? omittedPoints
            : ["All core analytical dimensions addressed"],
      },
    },
    epistemicBreakdown: epistemic,
    supportingAuthorities: authorities,
    nextStepRecommendation:
      omittedPoints.length > 0
        ? `Revise your draft to cover: ${omittedPoints[0]}`
        : "Try testing a counter-argument or move to Virtual Court Bench to defend this position orally.",
    sourceMode: "verified-engine",
  };
}

function toRetrievedMatches(authorities: VerifiedLegalAuthority[]): RetrievedAuthorityMatch[] {
  return authorities.map((a) => ({
    chunkId: a.id,
    documentId: a.id,
    title: a.title,
    issuingAuthority: a.court || "Verified Legal Authority",
    documentDate: a.decisionDate || "",
    jurisdiction: "India — Central Legislation",
    legalDomain: a.legalDomain,
    legislationStatus: a.authorityType === "case" ? "judicial_precedent" : "current_legislation",
    citation: a.citation,
    supersededBy: null,
    supersedes: null,
    sourceUrl: a.sourceUrl || "https://www.indiacode.nic.in/",
    version: "v1.0",
    sectionNumber: a.section,
    paragraphNumber: null,
    heading: a.statute || a.caseName || a.title,
    excerpt: a.summary,
    keywordScore: 1,
    semanticScore: 1,
    combinedScore: 1,
    retrievalMethod: "local_hybrid",
  }));
}

async function callServerLlmJson(prompt: string): Promise<Record<string, unknown> | null> {
  const res = await callServerIntelligenceLlm({
    systemPrompt:
      "You are Nyaya AI's Legal Logic Tutor. Never invent cases, citations, sections, or URLs outside the verified authorities supplied in the prompt. Respond strictly in JSON.",
    userPrompt: prompt,
    temperature: 0.2,
    jsonMode: true,
  });

  if (!res.text) return null;
  try {
    const cleaned = res.text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function sanitizeGroundedText(
  candidate: string,
  authorities: VerifiedLegalAuthority[],
  fallback: string,
  extraContext?: string
): string {
  const { profile } = resolveJurisdictionProfile("IN-CENTRAL");
  const check = verifyGroundedExplanation({
    explanationText: candidate,
    retrievedAuthorities: toRetrievedMatches(authorities),
    jurisdictionProfile: profile,
    allowedExtraText: extraContext ? [extraContext] : [],
  });
  return check.verifiedExplanation || fallback;
}

export async function generateProgressiveHint(
  input: LogicSolverRequestInput,
  authorities: VerifiedLegalAuthority[]
): Promise<HintResponsePayload> {
  const baseline = buildDeterministicHint(input, authorities);
  const level = input.hintLevel ?? 1;

  const authSummary = authorities
    .map(
      (a) =>
        `- ${a.title} | Statute: ${a.statute || "N/A"} | Section: ${a.section || "N/A"} | Citation: ${a.citation || "N/A"} | Court: ${a.court || "N/A"} | Date: ${a.decisionDate || "N/A"}`
    )
    .join("\n");

  const llmPrompt = [
    `Generate a Level ${level} Indian law tutor hint JSON for mode="${input.mode}".`,
    `STRICT RULES:`,
    `- NEVER fabricate cases, statutes, dates, citations, or URLs. Use ONLY the Verified Authorities below.`,
    `- Level 1: Conceptual framing ONLY. DO NOT name final answer/conclusion. Return statutoryPointers: [], modelAnalysis: null.`,
    `- Level 2: Statutory & legal reasoning signposts using the verified authorities, NO final conclusion/solution. Return modelAnalysis: null.`,
    `- Level 3: Full detailed explanation + modelAnalysis object { issueFraming, applicableLawAndPrecedent, applicationToFacts, tentativeConclusion }.`,
    `- Always separate epistemicBreakdown into { establishedRules: string[], disputedInterpretations: string[], hypotheticalReasoning: string[] }.`,
    `Question/Facts:\n${input.questionOrFacts}`,
    `Verified Authorities:\n${authSummary}`,
    `Return JSON with keys: guidanceSummary (string), promptsToConsider (string[]), statutoryPointers (string[]), epistemicBreakdown ({ establishedRules, disputedInterpretations, hypotheticalReasoning }), modelAnalysis (${level === 3 ? "object" : "null"}).`,
  ].join("\n\n");

  const aiJson = await callServerLlmJson(llmPrompt);
  if (!aiJson) return baseline;

  const guidanceSummary =
    typeof aiJson.guidanceSummary === "string" && aiJson.guidanceSummary.trim().length > 15
      ? sanitizeGroundedText(
          aiJson.guidanceSummary.trim(),
          authorities,
          baseline.guidanceSummary,
          input.questionOrFacts
        )
      : baseline.guidanceSummary;

  const promptsToConsider =
    Array.isArray(aiJson.promptsToConsider) &&
    aiJson.promptsToConsider.every((p) => typeof p === "string" && p.trim().length > 0) &&
    aiJson.promptsToConsider.length > 0
      ? (aiJson.promptsToConsider as string[])
      : baseline.promptsToConsider;

  const statutoryPointers =
    level === 1
      ? []
      : Array.isArray(aiJson.statutoryPointers) &&
        aiJson.statutoryPointers.every((p) => typeof p === "string" && p.trim().length > 0) &&
        aiJson.statutoryPointers.length > 0
      ? (aiJson.statutoryPointers as string[])
      : baseline.statutoryPointers;

  const rawEp = aiJson.epistemicBreakdown as Partial<EpistemicBreakdown> | undefined;
  const epistemicBreakdown: EpistemicBreakdown = {
    establishedRules:
      Array.isArray(rawEp?.establishedRules) && rawEp.establishedRules.length > 0
        ? rawEp.establishedRules.filter((x): x is string => typeof x === "string")
        : baseline.epistemicBreakdown.establishedRules,
    disputedInterpretations:
      Array.isArray(rawEp?.disputedInterpretations) && rawEp.disputedInterpretations.length > 0
        ? rawEp.disputedInterpretations.filter((x): x is string => typeof x === "string")
        : baseline.epistemicBreakdown.disputedInterpretations,
    hypotheticalReasoning:
      Array.isArray(rawEp?.hypotheticalReasoning) && rawEp.hypotheticalReasoning.length > 0
        ? rawEp.hypotheticalReasoning.filter((x): x is string => typeof x === "string")
        : baseline.epistemicBreakdown.hypotheticalReasoning,
  };

  let modelAnalysis: HintResponsePayload["modelAnalysis"] = null;
  if (level === 3 && aiJson.modelAnalysis && typeof aiJson.modelAnalysis === "object") {
    const m = aiJson.modelAnalysis as Record<string, unknown>;
    if (
      typeof m.issueFraming === "string" &&
      typeof m.applicableLawAndPrecedent === "string" &&
      typeof m.applicationToFacts === "string" &&
      typeof m.tentativeConclusion === "string"
    ) {
      modelAnalysis = {
        issueFraming: m.issueFraming.trim(),
        applicableLawAndPrecedent: m.applicableLawAndPrecedent.trim(),
        applicationToFacts: m.applicationToFacts.trim(),
        tentativeConclusion: m.tentativeConclusion.trim(),
      };
    } else {
      modelAnalysis = baseline.modelAnalysis;
    }
  } else if (level === 3) {
    modelAnalysis = baseline.modelAnalysis;
  }

  return {
    ...baseline,
    guidanceSummary,
    promptsToConsider,
    statutoryPointers,
    epistemicBreakdown,
    modelAnalysis,
    supportingAuthorities: authorities,
    sourceMode: "ai-server",
  };
}

export async function evaluateStudentAnswer(
  input: LogicSolverRequestInput,
  authorities: VerifiedLegalAuthority[]
): Promise<AnswerEvaluationPayload> {
  const baseline = buildDeterministicEvaluation(input, authorities);
  const authSummary = authorities
    .map(
      (a) =>
        `- ${a.title} | Statute: ${a.statute || "N/A"} | Section: ${a.section || "N/A"} | Citation: ${a.citation || "N/A"}`
    )
    .join("\n");

  const llmPrompt = [
    `Evaluate the student's Indian legal answer across 5 criteria (0-20 each): issueIdentification, legalAuthority, applicationOfFacts, argumentQuality, missingConsiderations.`,
    `Do NOT invent cases or citations outside these verified authorities:\n${authSummary}`,
    `Case Facts / Question:\n${input.questionOrFacts}`,
    `Student Answer:\n${input.studentAnswer}`,
    `Return strict JSON matching keys: overallSummary (string), nextStepRecommendation (string), criteria ({ issueIdentification: {score, feedback, highlights}, legalAuthority: {score, feedback, highlights}, applicationOfFacts: {score, feedback, highlights}, argumentQuality: {score, feedback, highlights}, missingConsiderations: {score, feedback, highlights} }).`,
  ].join("\n\n");

  const aiJson = await callServerLlmJson(llmPrompt);
  if (!aiJson || !aiJson.criteria || typeof aiJson.criteria !== "object") {
    return baseline;
  }

  const rawCriteria = aiJson.criteria as Record<string, unknown>;
  const mergeCriterion = (
    key: keyof AnswerEvaluationPayload["criteria"],
    fallback: FeedbackCriterion
  ): FeedbackCriterion => {
    const item = rawCriteria[key] as Record<string, unknown> | undefined;
    if (!item || typeof item !== "object") return fallback;
    const numScore =
      typeof item.score === "number" && Number.isFinite(item.score)
        ? Math.max(0, Math.min(20, Math.round(item.score)))
        : fallback.score;
    return {
      criterion: fallback.criterion,
      score: numScore,
      maxScore: 20,
      rating: scoreRating(numScore),
      feedback:
        typeof item.feedback === "string" && item.feedback.trim().length > 10
          ? item.feedback.trim()
          : fallback.feedback,
      highlights:
        Array.isArray(item.highlights) && item.highlights.every((x) => typeof x === "string")
          ? (item.highlights as string[]).slice(0, 4)
          : fallback.highlights,
    };
  };

  const criteria = {
    issueIdentification: mergeCriterion("issueIdentification", baseline.criteria.issueIdentification),
    legalAuthority: mergeCriterion("legalAuthority", baseline.criteria.legalAuthority),
    applicationOfFacts: mergeCriterion("applicationOfFacts", baseline.criteria.applicationOfFacts),
    argumentQuality: mergeCriterion("argumentQuality", baseline.criteria.argumentQuality),
    missingConsiderations: mergeCriterion(
      "missingConsiderations",
      baseline.criteria.missingConsiderations
    ),
  };

  const overallScore =
    criteria.issueIdentification.score +
    criteria.legalAuthority.score +
    criteria.applicationOfFacts.score +
    criteria.argumentQuality.score +
    criteria.missingConsiderations.score;

  const gradeBand: AnswerEvaluationPayload["gradeBand"] =
    overallScore >= 85
      ? "Distinction"
      : overallScore >= 70
      ? "Proficient"
      : overallScore >= 50
      ? "Foundational"
      : "Needs Revision";

  return {
    ...baseline,
    overallScore,
    gradeBand,
    overallSummary:
      typeof aiJson.overallSummary === "string" && aiJson.overallSummary.trim().length > 10
        ? sanitizeGroundedText(
            aiJson.overallSummary.trim(),
            authorities,
            baseline.overallSummary,
            `${input.questionOrFacts} ${input.studentAnswer || ""}`
          )
        : baseline.overallSummary,
    nextStepRecommendation:
      typeof aiJson.nextStepRecommendation === "string" && aiJson.nextStepRecommendation.trim().length > 5
        ? aiJson.nextStepRecommendation.trim()
        : baseline.nextStepRecommendation,
    criteria,
    supportingAuthorities: authorities,
    sourceMode: "ai-server",
  };
}
