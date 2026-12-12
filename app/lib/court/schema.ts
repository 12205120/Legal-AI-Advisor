import {
  DIFFICULTY_LEVELS,
  LEGAL_DOMAINS,
  type DifficultyLevel,
  type LegalDomain,
  type ValidatedScenario,
} from "../scenario/schema";
import { VERIFIED_INDIAN_CASES, type VerifiedCaseRecord } from "../scenario/verified_cases";

export const EDUCATIONAL_SIMULATION_DISCLAIMER =
  "SIMULATED EDUCATIONAL COURTROOM — For academic advocacy and legal reasoning practice only. This is not an official court proceeding and does not constitute legal advice.";

export const COURT_COUNTRIES = [
  "India",
  "International / Comparative",
] as const;

export type CourtCountry = (typeof COURT_COUNTRIES)[number];

export const COURT_TYPES = [
  "Supreme Court of India (Constitutional / Appellate Bench)",
  "High Court (Writ / Criminal Appellate Bench)",
  "Sessions / District Court (Trial Bench)",
  "Magistrate / Bail Court",
  "Comparative Academic Moot Bench",
] as const;

export type CourtType = (typeof COURT_TYPES)[number];

export const COURT_DOMAINS = LEGAL_DOMAINS;
export const COURT_DIFFICULTIES = DIFFICULTY_LEVELS;

export type AdvocacyRole = "Prosecution / Petitioner" | "Defence / Respondent";
export type WorkspaceInterfaceTab = AdvocacyRole | "Judge Bench";
export type OpponentMode = "AI Opponent" | "Human Opponent";
export type JudgeMode = "AI Judge" | "Human Judge";

export type HearingStageId =
  | "opening"
  | "examination"
  | "rebuttal"
  | "closing"
  | "judgment";

export interface HearingStageDefinition {
  id: HearingStageId;
  order: number;
  label: string;
  guidance: string;
}

export const HEARING_STAGES: HearingStageDefinition[] = [
  {
    id: "opening",
    order: 1,
    label: "Opening Submissions",
    guidance: "State preliminary jurisdiction, relief sought, and core statutory framework.",
  },
  {
    id: "examination",
    order: 2,
    label: "Issues & Evidence",
    guidance: "Apply material facts and attach Exhibits E-1–E-3 to statutory elements.",
  },
  {
    id: "rebuttal",
    order: 3,
    label: "Rebuttal & Bench Q&A",
    guidance: "Respond directly to opposing counsel's objections and judicial questions.",
  },
  {
    id: "closing",
    order: 4,
    label: "Final Arguments",
    guidance: "Summarize legal conclusions, precedents, and specific prayer before the Bench.",
  },
  {
    id: "judgment",
    order: 5,
    label: "Evaluation & Order",
    guidance: "Obtain 4-pillar judicial scoring, feedback, and educational assessment.",
  },
];

export interface CourtEvidenceItem {
  exhibitCode: string;
  title: string;
  summary: string;
  sourceLabel: string;
}

export interface CourtScenarioBrief {
  id: string;
  title: string;
  isHypothetical: boolean;
  country: CourtCountry;
  courtType: string;
  legalDomain: LegalDomain;
  difficulty: DifficultyLevel;
  decisionDate: string | null;
  parties: {
    prosecutionOrPetitioner: string;
    defenceOrRespondent: string;
  };
  proceduralBackground: string;
  caseFacts: string;
  legalIssues: string[];
  applicableStatutes: string[];
  verifiedCitations: string[];
  sourceLinks: { label: string; url: string }[];
  evidenceItems: CourtEvidenceItem[];
}

export interface CourtTranscriptEntry {
  id: string;
  timestamp: string;
  stage: HearingStageId;
  speakerRole: AdvocacyRole | "Judge Bench" | "System";
  speakerName: string;
  text: string;
  citedStatutes?: string[];
  citedExhibits?: string[];
  isSimulated?: boolean;
}

export interface CourtTurnRequest {
  country: CourtCountry;
  courtType: string;
  legalDomain: string;
  difficulty: DifficultyLevel;
  userRole: AdvocacyRole;
  actingRole: WorkspaceInterfaceTab;
  opponentMode: OpponentMode;
  judgeMode: JudgeMode;
  stage: HearingStageId;
  submission: string;
  citedStatutes: string[];
  citedExhibits: string[];
  scenario: CourtScenarioBrief;
  transcript: CourtTranscriptEntry[];
}

export interface CourtTurnResponse {
  status: "success";
  actingSpeakerLabel: string;
  opponentReply: {
    speakerRole: AdvocacyRole;
    speakerName: string;
    text: string;
    citedStatutes: string[];
  } | null;
  judgeObservation: {
    speakerName: string;
    questionOrDirective: string;
  } | null;
  recommendedNextStage: HearingStageId;
  citationVerificationNotice: string | null;
  engineMode: "server-ai" | "deterministic-simulation";
}

export interface CourtEvaluationRequest {
  country: CourtCountry;
  courtType: string;
  legalDomain: string;
  difficulty: DifficultyLevel;
  userRole: AdvocacyRole;
  opponentMode: OpponentMode;
  judgeMode: JudgeMode;
  scenario: CourtScenarioBrief;
  transcript: CourtTranscriptEntry[];
  humanJudgeNotes?: string;
}

export interface CourtEvaluationResult {
  overallScore: number;
  gradeBand: "Exemplary" | "Proficient" | "Developing" | "Needs Strengthening";
  legalReasoningScore: number;
  argumentQualityScore: number;
  evidenceUsageScore: number;
  legalCitationAccuracyScore: number;
  judgeFeedback: string;
  strengths: string[];
  weaknesses: string[];
  missedConsiderations: string[];
  finalEducationalAssessment: string;
  verifiedAuthoritiesReferenced: string[];
  unverifiedCitationsFlagged: string[];
  isEducationalSimulation: true;
  disclaimer: string;
  engineMode: "server-ai" | "deterministic-simulation" | "human-judge-recorded";
}

function mapVerifiedCaseToBrief(rec: VerifiedCaseRecord): CourtScenarioBrief {
  const courtType = rec.court.includes("Supreme Court")
    ? "Supreme Court of India (Constitutional / Appellate Bench)"
    : "High Court (Writ / Criminal Appellate Bench)";

  return {
    id: rec.id,
    title: rec.caseName,
    isHypothetical: false,
    country: "India",
    courtType,
    legalDomain: rec.legalDomain,
    difficulty: rec.difficulty,
    decisionDate: rec.decisionDate,
    parties: {
      prosecutionOrPetitioner: rec.parties.petitionerOrProsecution,
      defenceOrRespondent: rec.parties.respondentOrAccused,
    },
    proceduralBackground: rec.proceduralBackground,
    caseFacts: rec.caseFacts,
    legalIssues: rec.legalIssues,
    applicableStatutes: rec.statutoryFocus,
    verifiedCitations: rec.citations,
    sourceLinks: rec.sourceLinks,
    evidenceItems: [
      {
        exhibitCode: "E-1",
        title: "Case Record & Petition / FIR Summary",
        summary: rec.caseFacts,
        sourceLabel: `${rec.caseName} (${rec.decisionDate})`,
      },
      {
        exhibitCode: "E-2",
        title: "Procedural History & Impugned Order",
        summary: rec.proceduralBackground,
        sourceLabel: rec.court,
      },
      {
        exhibitCode: "E-3",
        title: "Statutory Framework & Issues Memorandum",
        summary: `Applicable provisions: ${rec.statutoryFocus.join("; ")}. Primary question: ${rec.legalIssues[0] || "Statutory validity & burden."}`,
        sourceLabel: rec.citations[0] || "Official Judicial Record",
      },
    ],
  };
}

export function getCuratedCourtScenarios(): CourtScenarioBrief[] {
  return VERIFIED_INDIAN_CASES.map(mapVerifiedCaseToBrief);
}

export function fromValidatedScenarioToCourtBrief(
  scenario: ValidatedScenario,
  country: CourtCountry = "India",
  courtType: CourtType = "High Court (Writ / Criminal Appellate Bench)"
): CourtScenarioBrief {
  const isHist = scenario.scenarioType === "historical";
  return {
    id: scenario.id,
    title: scenario.title,
    isHypothetical: !isHist,
    country,
    courtType: scenario.court || courtType,
    legalDomain: scenario.legalDomain,
    difficulty: scenario.difficulty,
    decisionDate: scenario.decisionDate,
    parties: {
      prosecutionOrPetitioner: scenario.parties.petitionerOrProsecution,
      defenceOrRespondent: scenario.parties.respondentOrAccused,
    },
    proceduralBackground: scenario.proceduralBackground,
    caseFacts: scenario.caseFacts,
    legalIssues: scenario.legalIssues,
    applicableStatutes: scenario.suggestedResearchAreas.slice(0, 5),
    verifiedCitations: scenario.citations,
    sourceLinks: scenario.sourceLinks,
    evidenceItems: [
      {
        exhibitCode: "E-1",
        title: "Factual Narrative & Pleadings",
        summary: scenario.caseFacts,
        sourceLabel: isHist ? scenario.title : "Hypothetical Case File (Educational)",
      },
      {
        exhibitCode: "E-2",
        title: "Procedural Posture",
        summary: scenario.proceduralBackground,
        sourceLabel: scenario.jurisdiction,
      },
      {
        exhibitCode: "E-3",
        title: "Key Issues & Statutory Points",
        summary: scenario.legalIssues.join(" | "),
        sourceLabel: scenario.suggestedResearchAreas.join("; "),
      },
    ],
  };
}

export function getOppositeRole(role: AdvocacyRole): AdvocacyRole {
  return role === "Prosecution / Petitioner"
    ? "Defence / Respondent"
    : "Prosecution / Petitioner";
}

export function validateCourtTurnInput(raw: unknown): {
  ok: true;
  value: CourtTurnRequest;
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid courtroom payload." };
  }
  const b = raw as Record<string, unknown>;
  const submission = typeof b.submission === "string" ? b.submission.trim() : "";
  if (submission.length < 10 || submission.length > 4000) {
    return {
      ok: false,
      error: "Submission must be between 10 and 4000 characters.",
    };
  }
  const userRole = b.userRole as AdvocacyRole;
  const actingRole = b.actingRole as WorkspaceInterfaceTab;
  if (userRole !== "Prosecution / Petitioner" && userRole !== "Defence / Respondent") {
    return { ok: false, error: "Select Prosecution / Petitioner or Defence / Respondent." };
  }
  if (
    actingRole !== "Prosecution / Petitioner" &&
    actingRole !== "Defence / Respondent" &&
    actingRole !== "Judge Bench"
  ) {
    return { ok: false, error: "Invalid acting bench role." };
  }
  const stage = b.stage as HearingStageId;
  if (!HEARING_STAGES.some((s) => s.id === stage)) {
    return { ok: false, error: "Invalid hearing stage." };
  }
  const scenario = b.scenario as CourtScenarioBrief | undefined;
  if (!scenario || typeof scenario.title !== "string" || typeof scenario.caseFacts !== "string") {
    return { ok: false, error: "Valid scenario brief is required." };
  }

  return {
    ok: true,
    value: {
      country: (COURT_COUNTRIES.includes(b.country as CourtCountry)
        ? b.country
        : "India") as CourtCountry,
      courtType: typeof b.courtType === "string" ? b.courtType : COURT_TYPES[1],
      legalDomain: typeof b.legalDomain === "string" ? b.legalDomain : "Constitutional Law",
      difficulty: (DIFFICULTY_LEVELS.includes(b.difficulty as DifficultyLevel)
        ? b.difficulty
        : "Intermediate") as DifficultyLevel,
      userRole,
      actingRole,
      opponentMode: b.opponentMode === "Human Opponent" ? "Human Opponent" : "AI Opponent",
      judgeMode: b.judgeMode === "Human Judge" ? "Human Judge" : "AI Judge",
      stage,
      submission,
      citedStatutes: Array.isArray(b.citedStatutes)
        ? b.citedStatutes.filter((x): x is string => typeof x === "string").slice(0, 12)
        : [],
      citedExhibits: Array.isArray(b.citedExhibits)
        ? b.citedExhibits.filter((x): x is string => typeof x === "string").slice(0, 8)
        : [],
      scenario,
      transcript: Array.isArray(b.transcript)
        ? (b.transcript as CourtTranscriptEntry[]).slice(-30)
        : [],
    },
  };
}
