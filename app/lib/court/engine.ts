import {
  EDUCATIONAL_SIMULATION_DISCLAIMER,
  getOppositeRole,
  HEARING_STAGES,
  type CourtEvaluationRequest,
  type CourtEvaluationResult,
  type CourtScenarioBrief,
  type CourtTurnRequest,
  type CourtTurnResponse,
  type HearingStageId,
} from "./schema";

function extractUnknownCaseCitations(text: string, scenario: CourtScenarioBrief): string[] {
  const knownLower = new Set(
    [
      ...scenario.verifiedCitations,
      ...scenario.applicableStatutes,
      scenario.title,
    ].map((x) => x.toLowerCase())
  );

  // Detect standard Indian reporter patterns e.g., (2024) 5 SCC 123 or AIR 2019 SC 401
  const reporterMatches =
    text.match(/(?:\(\d{4}\)\s+\d+\s+SCC\s+\d+|AIR\s+\d{4}\s+(?:SC|HC|[A-Z][a-z]+)\s+\d+|\d{4}\s+SCC\s+OnLine\s+\w+\s+\d+)/g) ||
    [];

  const unknown: string[] = [];
  for (const cite of reporterMatches) {
    const low = cite.toLowerCase();
    const isVerified = Array.from(knownLower).some((k) => k.includes(low) || low.includes(k));
    if (!isVerified) {
      unknown.push(cite);
    }
  }
  return Array.from(new Set(unknown));
}

function getNextStage(current: HearingStageId): HearingStageId {
  const idx = HEARING_STAGES.findIndex((s) => s.id === current);
  if (idx >= 0 && idx < HEARING_STAGES.length - 1) {
    return HEARING_STAGES[idx + 1].id;
  }
  return "judgment";
}

async function callServerLlm(prompt: string): Promise<string | null> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openAiKey = process.env.LLM_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!groqKey && !openAiKey && !geminiKey) return null;

  try {
    if (groqKey || openAiKey) {
      const isGroq = Boolean(groqKey);
      const endpoint = isGroq
        ? "https://api.groq.com/openai/v1/chat/completions"
        : process.env.LLM_BASE_URL || "https://api.openai.com/v1/chat/completions";
      const model = isGroq
        ? process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
        : process.env.OPENAI_MODEL || "gpt-4o-mini";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey || openAiKey}`,
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.choices?.[0]?.message?.content?.trim() || null;
    }

    if (geminiKey) {
      const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2 },
          }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}

function buildDeterministicOpponentTurn(req: CourtTurnRequest): {
  text: string;
  citedStatutes: string[];
} {
  const oppRole = getOppositeRole(req.userRole);
  const statutes = req.scenario.applicableStatutes.slice(0, 2);
  const primaryIssue = req.scenario.legalIssues[0] || "the threshold statutory standard";
  const secondaryIssue = req.scenario.legalIssues[1] || "evidentiary proportionality and due process";
  const exhibitFocus = req.citedExhibits[0] || req.scenario.evidenceItems[0]?.exhibitCode || "E-1";

  const isOppDefence = oppRole === "Defence / Respondent";

  if (req.stage === "opening") {
    return {
      text: isOppDefence
        ? `May it please the Bench. Appearing for ${req.scenario.parties.defenceOrRespondent}, we submit that Counsel for the Petitioner/Prosecution has not established a prima facie infringement under ${statutes.join(" and ") || req.legalDomain}. With respect to Exhibit ${exhibitFocus}, the threshold burden concerning "${primaryIssue}" rests strictly on the moving party.`
        : `May it please the Bench. For ${req.scenario.parties.prosecutionOrPetitioner}, we respectfully maintain that the impugned action squarely implicates ${statutes.join(" and ") || req.legalDomain}. Exhibit ${exhibitFocus} demonstrates an actionable violation on the primary question of "${primaryIssue}".`,
      citedStatutes: statutes,
    };
  }

  if (req.stage === "examination") {
    return {
      text: isOppDefence
        ? `Your Lordship/Honour, turning to Exhibit ${exhibitFocus} relied upon by my learned friend, the evidentiary nexus required under ${statutes[0] || "applicable statutory safeguards"} is incomplete. Counsel's reading overlooks "${secondaryIssue}", and procedural compliance must be proved strictly rather than presumed.`
        : `Your Honour, reading Exhibit ${exhibitFocus} alongside ${statutes[0] || req.legalDomain}, the record satisfies both factual nexus and statutory materiality. The Defence submission fails to displace the core issue of "${primaryIssue}".`,
      citedStatutes: statutes,
    };
  }

  if (req.stage === "rebuttal") {
    return {
      text: isOppDefence
        ? `In brief rebuttal, Counsel's reliance on "${req.submission.slice(0, 95).replace(/\s+/g, " ")}" conflates policy desirability with binding statutory text under ${statutes.join(", ") || req.legalDomain}. Unless the strict test for "${secondaryIssue}" is met, the plea cannot succeed.`
        : `Your Honour, in rebuttal, the Defence objection sidesteps the plain consequence of Exhibit ${exhibitFocus}. Even under a narrow construction of ${statutes.join(", ") || req.legalDomain}, "${primaryIssue}" warrants judicial scrutiny.`,
      citedStatutes: statutes,
    };
  }

  return {
    text: isOppDefence
      ? `In closing, on behalf of ${req.scenario.parties.defenceOrRespondent}, we pray that the Court uphold statutory fidelity under ${statutes.join(" & ") || req.legalDomain} and reject relief not substantiated by verified exhibits in the case record.`
      : `In closing, ${req.scenario.parties.prosecutionOrPetitioner} respectfully prays that this Bench hold the threshold under ${statutes.join(" & ") || req.legalDomain} satisfied and grant appropriate relief consistent with the record.`,
    citedStatutes: statutes,
  };
}

function buildDeterministicJudgeObservation(req: CourtTurnRequest): string {
  const issue =
    req.stage === "opening"
      ? req.scenario.legalIssues[0]
      : req.scenario.legalIssues[1] || req.scenario.legalIssues[0];
  const stat = req.scenario.applicableStatutes[0] || req.legalDomain;

  switch (req.stage) {
    case "opening":
      return `Bench Question: Counsel, anchor your next submission specifically to ${stat} and clarify which factual exhibit (E-1 to E-3) establishes standing and threshold maintainability on "${issue || "the core issue"}".`;
    case "examination":
      return `Bench Observation: Note Exhibit ${req.citedExhibits[0] || "E-2"}. Both sides should address the exact standard of proof and admissibility requirements governing "${issue || "this dispute"}".`;
    case "rebuttal":
      return `Bench Question: Assume the opposing construction of ${stat} applies — how does your factual record overcome the limiting test articulated in "${issue || "the record"}"?`;
    case "closing":
      return `Bench Directive: Both counsel have concluded oral submissions. Proceed to Stage 5 (Evaluation & Order) to receive the Bench Assessment and 4-pillar score.`;
    default:
      return `Proceed with the structured educational evaluation of the hearing record.`;
  }
}

export async function generateCourtTurn(req: CourtTurnRequest): Promise<CourtTurnResponse> {
  const unknownCitations = extractUnknownCaseCitations(req.submission, req.scenario);
  const citationNotice =
    unknownCitations.length > 0
      ? `Citation verification notice: External reporter citation(s) ${unknownCitations.join(", ")} are not part of the verified case record attached to this session and require independent verification.`
      : null;

  const oppRole = getOppositeRole(req.userRole);
  const needsAiOpponent = req.opponentMode === "AI Opponent" && req.actingRole !== "Judge Bench";
  const needsAiJudge = req.judgeMode === "AI Judge";

  if (!needsAiOpponent && !needsAiJudge) {
    return {
      status: "success",
      actingSpeakerLabel: req.actingRole,
      opponentReply: null,
      judgeObservation: null,
      recommendedNextStage: req.stage,
      citationVerificationNotice: citationNotice,
      engineMode: "deterministic-simulation",
    };
  }

  const prompt = [
    "You are powering an educational mock courtroom for Indian/comparative law students.",
    "STRICT ZERO-HALLUCINATION RULE: Cite ONLY statutes and cases explicitly provided in the Case File below. NEVER invent SCC/AIR/judgment citations or unverified sections.",
    `Court: ${req.courtType} (${req.country}), Domain: ${req.legalDomain}, Difficulty: ${req.difficulty}`,
    `Stage: ${req.stage}`,
    `Case Title: ${req.scenario.title} (${req.scenario.isHypothetical ? "Hypothetical" : "Verified Historical Case"})`,
    `Facts: ${req.scenario.caseFacts}`,
    `Applicable Statutes: ${req.scenario.applicableStatutes.join("; ")}`,
    `Verified Citations Allowed: ${req.scenario.verifiedCitations.join("; ") || "None"}`,
    `Latest Submission by ${req.actingRole}: "${req.submission}"`,
    `Exhibits cited: ${req.citedExhibits.join(", ") || "None"}; Statutes cited: ${req.citedStatutes.join(", ") || "None"}`,
    "Return JSON only with keys:",
    `{ "opponentReply": ${needsAiOpponent ? '"2-4 sentence sharp legal counter-argument as ' + oppRole + '"' : "null"}, "judgeQuestion": ${needsAiJudge ? '"1-2 sentence focused judicial question or bench directive"' : "null"} }`,
  ].join("\n");

  const aiRaw = await callServerLlm(prompt);
  if (aiRaw) {
    try {
      const jsonMatch = aiRaw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as {
          opponentReply?: string | null;
          judgeQuestion?: string | null;
        };
        const oppText = typeof parsed.opponentReply === "string" ? parsed.opponentReply.trim() : "";
        const judgeText = typeof parsed.judgeQuestion === "string" ? parsed.judgeQuestion.trim() : "";

        // Guard against fabricated reporter citations inside LLM response
        const oppHallucinated = oppText ? extractUnknownCaseCitations(oppText, req.scenario) : [];
        const judgeHallucinated = judgeText ? extractUnknownCaseCitations(judgeText, req.scenario) : [];

        if (
          (!needsAiOpponent || (oppText.length > 20 && oppHallucinated.length === 0)) &&
          (!needsAiJudge || (judgeText.length > 15 && judgeHallucinated.length === 0))
        ) {
          return {
            status: "success",
            actingSpeakerLabel: req.actingRole,
            opponentReply: needsAiOpponent
              ? {
                  speakerRole: oppRole,
                  speakerName: `AI Advocate Sara (${oppRole})`,
                  text: oppText,
                  citedStatutes: req.scenario.applicableStatutes.slice(0, 2),
                }
              : null,
            judgeObservation: needsAiJudge
              ? {
                  speakerName: "Hon'ble AI Bench",
                  questionOrDirective: judgeText,
                }
              : null,
            recommendedNextStage: getNextStage(req.stage),
            citationVerificationNotice: citationNotice,
            engineMode: "server-ai",
          };
        }
      }
    } catch {
      // Fall back cleanly to deterministic educational simulation
    }
  }

  const deterministicOpp = needsAiOpponent ? buildDeterministicOpponentTurn(req) : null;
  const deterministicJudge = needsAiJudge ? buildDeterministicJudgeObservation(req) : null;

  return {
    status: "success",
    actingSpeakerLabel: req.actingRole,
    opponentReply: deterministicOpp
      ? {
          speakerRole: oppRole,
          speakerName: `AI Advocate Sara (${oppRole})`,
          text: deterministicOpp.text,
          citedStatutes: deterministicOpp.citedStatutes,
        }
      : null,
    judgeObservation: deterministicJudge
      ? {
          speakerName: "Hon'ble AI Bench",
          questionOrDirective: deterministicJudge,
        }
      : null,
    recommendedNextStage: getNextStage(req.stage),
    citationVerificationNotice: citationNotice,
    engineMode: "deterministic-simulation",
  };
}

function clampScore(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function computeGradeBand(score: number): CourtEvaluationResult["gradeBand"] {
  if (score >= 85) return "Exemplary";
  if (score >= 70) return "Proficient";
  if (score >= 50) return "Developing";
  return "Needs Strengthening";
}

export async function evaluateCourtHearing(
  req: CourtEvaluationRequest
): Promise<CourtEvaluationResult> {
  const userEntries = req.transcript.filter((t) => t.speakerRole === req.userRole);
  const allUserText = userEntries.map((e) => e.text).join(" ");
  const citedExhibitsSet = new Set<string>();
  const citedStatutesSet = new Set<string>();

  for (const e of userEntries) {
    (e.citedExhibits || []).forEach((x) => citedExhibitsSet.add(x));
    (e.citedStatutes || []).forEach((s) => citedStatutesSet.add(s));
  }
  const inlineExhibits = allUserText.match(/\bE-[1-3]\b/gi) || [];
  inlineExhibits.forEach((x) => citedExhibitsSet.add(x.toUpperCase()));

  const unverifiedFlagged = extractUnknownCaseCitations(allUserText, req.scenario);

  // Heuristic evidence-grounded scoring rubric
  const turnCount = userEntries.length;
  const wordCount = allUserText.trim().split(/\s+/).filter(Boolean).length;
  const mentionsStatutes =
    citedStatutesSet.size +
    req.scenario.applicableStatutes.filter((s) => {
      const nums = s.match(/\d+[A-Za-z]?/g) || [];
      return nums.some((num) => new RegExp(`\\b${num}\\b`, "i").test(allUserText));
    }).length;
  const addressesIssues = req.scenario.legalIssues.filter((issue) => {
    const kws = issue
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 5)
      .slice(0, 4);
    return kws.some((k) => allUserText.toLowerCase().includes(k));
  }).length;

  const legalReasoningScore = clampScore(
    42 + Math.min(28, addressesIssues * 14) + Math.min(20, turnCount * 7) + (wordCount >= 80 ? 8 : 2)
  );
  const argumentQualityScore = clampScore(
    44 + Math.min(25, Math.floor(wordCount / 8)) + Math.min(20, turnCount * 7)
  );
  const evidenceUsageScore = clampScore(
    35 + Math.min(45, citedExhibitsSet.size * 18) + (wordCount >= 60 ? 12 : 0)
  );
  const legalCitationAccuracyScore = clampScore(
    45 + Math.min(40, mentionsStatutes * 14) - unverifiedFlagged.length * 15
  );

  const deterministicOverall = clampScore(
    (legalReasoningScore + argumentQualityScore + evidenceUsageScore + legalCitationAccuracyScore) / 4
  );

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const missedConsiderations: string[] = [];

  if (turnCount >= 2) strengths.push(`Sustained advocacy across ${turnCount} structured submissions.`);
  if (citedExhibitsSet.size > 0) {
    strengths.push(`Anchored arguments to record exhibits (${Array.from(citedExhibitsSet).join(", ")}).`);
  } else {
    weaknesses.push("Did not explicitly reference Case File exhibits (E-1, E-2, E-3).");
  }

  if (mentionsStatutes > 0) {
    strengths.push("Applied relevant statutory provisions from the applicable framework.");
  } else {
    weaknesses.push(`Explicit statutory anchors (${req.scenario.applicableStatutes[0] || req.legalDomain}) were missing.`);
  }

  if (addressesIssues === 0) {
    missedConsiderations.push(`Address core framed issue: "${req.scenario.legalIssues[0] || req.legalDomain}".`);
  }
  if (unverifiedFlagged.length > 0) {
    weaknesses.push(
      `Flagged unverified external citations requiring verification: ${unverifiedFlagged.join(", ")}.`
    );
  }
  if (turnCount < 3) {
    missedConsiderations.push("Complete opening, evidentiary examination, rebuttal, and closing stages before evaluation.");
  }
  if (req.scenario.isHypothetical) {
    missedConsiderations.push("Remember all factual events in this hypothetical scenario are simulated for academic study.");
  }

  const baseJudgeFeedback =
    req.judgeMode === "Human Judge" && req.humanJudgeNotes?.trim()
      ? `Human Presiding Judge Remarks: ${req.humanJudgeNotes.trim()}`
      : `Educational Bench Assessment (${req.userRole}): Submissions addressed ${req.scenario.title} under ${req.legalDomain}. Focus next on tying every factual exhibit directly to statutory elements and opposing rebuttal points.`;

  // Optional LLM refinement when API keys are available (with citation guardrails)
  if (req.judgeMode !== "Human Judge") {
    const prompt = [
      "Evaluate this educational mock courtroom transcript strictly against the provided verified case file.",
      "Do NOT invent any case citations or statutes not listed below.",
      `Case: ${req.scenario.title} | Domain: ${req.legalDomain} | Role evaluated: ${req.userRole}`,
      `Statutes: ${req.scenario.applicableStatutes.join("; ")}`,
      `Issues: ${req.scenario.legalIssues.join(" | ")}`,
      `User Submissions:\n${allUserText || "(No substantive submissions recorded)"}`,
      'Return JSON only: { "judgeFeedback": string, "strengths": string[], "weaknesses": string[], "missedConsiderations": string[], "finalEducationalAssessment": string }',
    ].join("\n");

    const aiRaw = await callServerLlm(prompt);
    if (aiRaw) {
      try {
        const jsonMatch = aiRaw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as {
            judgeFeedback?: string;
            strengths?: string[];
            weaknesses?: string[];
            missedConsiderations?: string[];
            finalEducationalAssessment?: string;
          };
          const combined = `${parsed.judgeFeedback || ""} ${parsed.finalEducationalAssessment || ""}`;
          if (
            parsed.judgeFeedback &&
            parsed.finalEducationalAssessment &&
            extractUnknownCaseCitations(combined, req.scenario).length === 0
          ) {
            return {
              overallScore: deterministicOverall,
              gradeBand: computeGradeBand(deterministicOverall),
              legalReasoningScore,
              argumentQualityScore,
              evidenceUsageScore,
              legalCitationAccuracyScore,
              judgeFeedback: parsed.judgeFeedback,
              strengths: Array.isArray(parsed.strengths) && parsed.strengths.length ? parsed.strengths.slice(0, 4) : strengths,
              weaknesses: Array.isArray(parsed.weaknesses) && parsed.weaknesses.length ? parsed.weaknesses.slice(0, 4) : weaknesses,
              missedConsiderations:
                Array.isArray(parsed.missedConsiderations) && parsed.missedConsiderations.length
                  ? parsed.missedConsiderations.slice(0, 4)
                  : missedConsiderations,
              finalEducationalAssessment: parsed.finalEducationalAssessment,
              verifiedAuthoritiesReferenced: [
                ...req.scenario.applicableStatutes,
                ...req.scenario.verifiedCitations,
              ],
              unverifiedCitationsFlagged: unverifiedFlagged,
              isEducationalSimulation: true,
              disclaimer: EDUCATIONAL_SIMULATION_DISCLAIMER,
              engineMode: "server-ai",
            };
          }
        }
      } catch {
        // Fallback to deterministic assessment cleanly
      }
    }
  }

  return {
    overallScore: deterministicOverall,
    gradeBand: computeGradeBand(deterministicOverall),
    legalReasoningScore,
    argumentQualityScore,
    evidenceUsageScore,
    legalCitationAccuracyScore,
    judgeFeedback: baseJudgeFeedback,
    strengths: strengths.length ? strengths : ["Submitted structured courtroom pleadings in sequence."],
    weaknesses: weaknesses.length ? weaknesses : ["Expand rebuttal depth and statutory precision."],
    missedConsiderations: missedConsiderations.length
      ? missedConsiderations
      : ["Cross-reference opposing statutory safeguards under BNSS / BSA where applicable."],
    finalEducationalAssessment: `Educational Assessment Summary: Earned ${deterministicOverall}/100 (${computeGradeBand(deterministicOverall)}) as ${req.userRole} in "${req.scenario.title}". Review strengths, attach primary Exhibits (E-1–E-3), and verify all statutory citations before real-world advocacy.`,
    verifiedAuthoritiesReferenced: [
      ...req.scenario.applicableStatutes,
      ...req.scenario.verifiedCitations,
    ],
    unverifiedCitationsFlagged: unverifiedFlagged,
    isEducationalSimulation: true,
    disclaimer: EDUCATIONAL_SIMULATION_DISCLAIMER,
    engineMode:
      req.judgeMode === "Human Judge" ? "human-judge-recorded" : "deterministic-simulation",
  };
}
