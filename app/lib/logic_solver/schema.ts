import type { DifficultyLevel, Jurisdiction, LegalDomain, ScenarioType, ValidatedScenario } from "../scenario/schema";

export const SOLVER_MODES = ["scenario", "independent"] as const;
export const HINT_LEVELS = [1, 2, 3] as const;

export type SolverMode = (typeof SOLVER_MODES)[number];
export type HintLevel = (typeof HINT_LEVELS)[number];

export interface LogicSolverScenarioContext {
  id: string;
  title: string;
  caseName?: string;
  scenarioType: ScenarioType;
  isHypothetical: boolean;
  jurisdiction: Jurisdiction | string;
  legalDomain: LegalDomain | string;
  difficulty: DifficultyLevel | string;
  proceduralBackground?: string;
  caseFacts: string;
  legalIssues: string[];
  questions: string[];
  statutoryFocus: string[];
  citations: string[];
  sourceLinks: { label: string; url: string }[];
}

export interface VerifiedLegalAuthority {
  id: string;
  authorityType: "statute" | "case";
  title: string;
  statute: string | null;
  section: string | null;
  caseName: string | null;
  citation: string | null;
  court: string | null;
  decisionDate: string | null;
  sourceUrl: string | null;
  summary: string;
  legalDomain: string;
}

export interface EpistemicBreakdown {
  establishedRules: string[];
  disputedInterpretations: string[];
  hypotheticalReasoning: string[];
}

export interface HintResponsePayload {
  action: "hint";
  mode: SolverMode;
  hintLevel: HintLevel;
  hintTitle: string;
  guidanceSummary: string;
  promptsToConsider: string[];
  /** Strictly empty at Level 1; statutory/case signposts only at Level 2+; full analysis only at Level 3 */
  statutoryPointers: string[];
  epistemicBreakdown: EpistemicBreakdown;
  /** Model IRAC explanation is strictly null for Level 1 & Level 2 so full answers are never leaked early */
  modelAnalysis: {
    issueFraming: string;
    applicableLawAndPrecedent: string;
    applicationToFacts: string;
    tentativeConclusion: string;
  } | null;
  supportingAuthorities: VerifiedLegalAuthority[];
  nextLevelAvailable: HintLevel | null;
  antiSpoilerNotice: string;
  sourceMode: "ai-server" | "verified-engine";
}

export interface FeedbackCriterion {
  criterion:
    | "Issue Identification"
    | "Legal Authority"
    | "Application of Facts"
    | "Argument Quality"
    | "Missing Considerations";
  score: number;
  maxScore: number;
  rating: "Strong" | "Developing" | "Needs Work";
  feedback: string;
  highlights: string[];
}

export interface AnswerEvaluationPayload {
  action: "evaluate_answer";
  mode: SolverMode;
  overallScore: number;
  maxScore: 100;
  gradeBand: "Distinction" | "Proficient" | "Foundational" | "Needs Revision";
  overallSummary: string;
  criteria: {
    issueIdentification: FeedbackCriterion;
    legalAuthority: FeedbackCriterion;
    applicationOfFacts: FeedbackCriterion;
    argumentQuality: FeedbackCriterion;
    missingConsiderations: FeedbackCriterion;
  };
  epistemicBreakdown: EpistemicBreakdown;
  supportingAuthorities: VerifiedLegalAuthority[];
  nextStepRecommendation: string;
  sourceMode: "ai-server" | "verified-engine";
}

export interface SolverConversationMessage {
  id: string;
  role: "student" | "solver" | "feedback";
  timestamp: string;
  kind: "question" | "hint_1" | "hint_2" | "hint_3" | "answer_submission" | "evaluation";
  content: string;
  hintPayload?: HintResponsePayload;
  evaluationPayload?: AnswerEvaluationPayload;
}

export interface LogicSolverRequestInput {
  action: "hint" | "evaluate_answer";
  mode: SolverMode;
  hintLevel?: HintLevel;
  scenarioId?: string;
  scenarioContext?: LogicSolverScenarioContext;
  questionOrFacts: string;
  legalDomain?: string;
  jurisdiction?: string;
  studentAnswer?: string;
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

export function toScenarioContext(s: ValidatedScenario): LogicSolverScenarioContext {
  return {
    id: s.id,
    title: s.title,
    caseName: s.caseName,
    scenarioType: s.scenarioType,
    isHypothetical: s.isHypothetical,
    jurisdiction: s.jurisdiction,
    legalDomain: s.legalDomain,
    difficulty: s.difficulty,
    proceduralBackground: s.proceduralBackground,
    caseFacts: s.caseFacts,
    legalIssues: s.legalIssues,
    questions: s.questions,
    statutoryFocus: s.statutoryFocus,
    citations: s.citations,
    sourceLinks: s.sourceLinks,
  };
}

export function validateLogicSolverRequest(
  raw: unknown
): { ok: true; data: LogicSolverRequestInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Request body must be a valid JSON object." };
  }

  const obj = raw as Record<string, unknown>;
  const action = obj.action;
  if (action !== "hint" && action !== "evaluate_answer") {
    return { ok: false, error: "Action must be 'hint' or 'evaluate_answer'." };
  }

  const mode = obj.mode as SolverMode;
  if (!SOLVER_MODES.includes(mode)) {
    return { ok: false, error: "Mode must be 'scenario' or 'independent'." };
  }

  const questionOrFacts = typeof obj.questionOrFacts === "string" ? obj.questionOrFacts.trim() : "";
  if (questionOrFacts.length < 10 || questionOrFacts.length > 8000) {
    return {
      ok: false,
      error: "Case facts or legal question must be between 10 and 8,000 characters.",
    };
  }

  let hintLevel: HintLevel | undefined;
  if (action === "hint") {
    const rawLevel = Number(obj.hintLevel ?? 1);
    if (!HINT_LEVELS.includes(rawLevel as HintLevel)) {
      return { ok: false, error: "hintLevel must be 1, 2, or 3." };
    }
    hintLevel = rawLevel as HintLevel;
  }

  let studentAnswer: string | undefined;
  if (action === "evaluate_answer") {
    const ans = typeof obj.studentAnswer === "string" ? obj.studentAnswer.trim() : "";
    if (ans.length < 25 || ans.length > 6000) {
      return {
        ok: false,
        error: "Your submitted answer must be between 25 and 6,000 characters for structured feedback.",
      };
    }
    studentAnswer = ans;
  }

  let scenarioId = typeof obj.scenarioId === "string" ? obj.scenarioId.trim() : undefined;
  let scenarioContext: LogicSolverScenarioContext | undefined;

  if (obj.scenarioContext && typeof obj.scenarioContext === "object") {
    const sc = obj.scenarioContext as Record<string, unknown>;
    if (isNonEmptyString(sc.id) && isNonEmptyString(sc.title) && isNonEmptyString(sc.caseFacts)) {
      scenarioContext = {
        id: sc.id.trim(),
        title: sc.title.trim(),
        caseName: isNonEmptyString(sc.caseName) ? sc.caseName.trim() : undefined,
        scenarioType: sc.scenarioType === "historical" ? "historical" : "hypothetical",
        isHypothetical: typeof sc.isHypothetical === "boolean" ? sc.isHypothetical : true,
        jurisdiction: isNonEmptyString(sc.jurisdiction) ? sc.jurisdiction.trim() : "Supreme Court of India",
        legalDomain: isNonEmptyString(sc.legalDomain) ? sc.legalDomain.trim() : "Constitutional Law",
        difficulty: isNonEmptyString(sc.difficulty) ? sc.difficulty.trim() : "Intermediate",
        proceduralBackground: isNonEmptyString(sc.proceduralBackground)
          ? sc.proceduralBackground.trim()
          : undefined,
        caseFacts: sc.caseFacts.trim(),
        legalIssues: Array.isArray(sc.legalIssues)
          ? sc.legalIssues.filter((x): x is string => isNonEmptyString(x))
          : [],
        questions: Array.isArray(sc.questions)
          ? sc.questions.filter((x): x is string => isNonEmptyString(x))
          : [],
        statutoryFocus: Array.isArray(sc.statutoryFocus)
          ? sc.statutoryFocus.filter((x): x is string => isNonEmptyString(x))
          : [],
        citations: Array.isArray(sc.citations)
          ? sc.citations.filter((x): x is string => isNonEmptyString(x))
          : [],
        sourceLinks: Array.isArray(sc.sourceLinks)
          ? sc.sourceLinks.filter(
              (x): x is { label: string; url: string } =>
                Boolean(x) &&
                typeof x === "object" &&
                isNonEmptyString((x as { label?: unknown }).label) &&
                isNonEmptyString((x as { url?: unknown }).url)
            )
          : [],
      };
      if (!scenarioId) scenarioId = scenarioContext.id;
    }
  }

  if (mode === "scenario" && !scenarioId && !scenarioContext) {
    return {
      ok: false,
      error: "Scenario-linked mode requires transferring a scenario or providing a scenarioId.",
    };
  }

  return {
    ok: true,
    data: {
      action,
      mode,
      hintLevel,
      scenarioId,
      scenarioContext,
      questionOrFacts,
      legalDomain:
        typeof obj.legalDomain === "string" && obj.legalDomain.trim()
          ? obj.legalDomain.trim()
          : scenarioContext?.legalDomain,
      jurisdiction:
        typeof obj.jurisdiction === "string" && obj.jurisdiction.trim()
          ? obj.jurisdiction.trim()
          : scenarioContext?.jurisdiction,
      studentAnswer,
    },
  };
}

export function validateHintResponse(payload: HintResponsePayload): boolean {
  if (!HINT_LEVELS.includes(payload.hintLevel)) return false;
  if (!isNonEmptyString(payload.hintTitle) || !isNonEmptyString(payload.guidanceSummary)) return false;
  if (payload.hintLevel < 3 && payload.modelAnalysis !== null) return false;
  if (payload.hintLevel === 3 && payload.modelAnalysis === null) return false;
  return true;
}
