import {
  DIFFICULTY_LEVELS,
  JURISDICTIONS,
  LEGAL_DOMAINS,
  type DifficultyLevel,
  type Jurisdiction,
  type LegalDomain,
} from "../scenario/schema";

export const ARENA_DISCLAIMER =
  "EDUCATIONAL & LEGAL RESEARCH SIMULATION ONLY — Judicial Arena is an academic advocacy environment. AI agents cannot represent litigants in real courts, and AI preliminary analyses are strictly non-binding until reviewed and scored by a human evaluator.";

export const MAX_ARENA_TURNS = 9;
export const MAX_RESPONSE_CHARS = 1800;

export const ARENA_MODES = [
  {
    id: "ai_vs_ai",
    label: "AI vs AI Bench",
    phase: "Phase 1 — Active",
    enabled: true,
    description:
      "Controlled 5-agent adversarial simulation: Advocate A vs Advocate B moderated by Court Moderator, grounded by Legal Researcher & audited by Citation Verifier.",
  },
  {
    id: "human_vs_ai",
    label: "Human vs AI",
    phase: "Phase 2 — Upcoming",
    enabled: false,
    description:
      "Phase 2 enhancement: argue directly against Advocate B (AI) using the unified Judicial Arena session state machine.",
  },
  {
    id: "human_vs_human",
    label: "Human vs Human",
    phase: "Phase 2 — Upcoming",
    enabled: false,
    description:
      "Phase 2 enhancement: authenticated peers join through RLS-protected session invitations with human evaluator oversight.",
  },
] as const;

export type ArenaModeId = (typeof ARENA_MODES)[number]["id"];
export type ArenaCaseSourceKind = "historical" | "hypothetical" | "uploaded_file";

export type ArenaAgentRoleId =
  | "advocate_a"
  | "advocate_b"
  | "moderator"
  | "researcher"
  | "citation_verifier";

export const ARENA_AGENT_ROLES: {
  id: ArenaAgentRoleId;
  name: string;
  subtitle: string;
  responsibility: string;
}[] = [
  {
    id: "advocate_a",
    name: "Advocate A",
    subtitle: "Prosecution / Petitioner",
    responsibility:
      "Builds affirmative statutory claims, anchors arguments in chronology & exhibits, answers Bench questions, and delivers rebuttal and closing.",
  },
  {
    id: "advocate_b",
    name: "Advocate B",
    subtitle: "Defence / Respondent",
    responsibility:
      "Responds directly to Advocate A's submissions, challenges evidentiary nexus & burden of proof, answers Bench questions, and delivers closing defence.",
  },
  {
    id: "moderator",
    name: "Court Moderator",
    subtitle: "Bench & Stage Controller",
    responsibility:
      "Enforces turn order, limits, and hearing stage progression, and poses targeted judicial questions to both advocates.",
  },
  {
    id: "researcher",
    name: "Legal Researcher",
    subtitle: "Authority Retriever",
    responsibility:
      "Queries Nyaya AI's verified Knowledge Engine and historical archive so advocate turns cite traceable statutory text and precedents.",
  },
  {
    id: "citation_verifier",
    name: "Citation Verifier",
    subtitle: "Zero-Hallucination Auditor",
    responsibility:
      "Independently checks every advocate turn against retrieved authorities and case dossier provisions, flagging unsupported citations or missing authority.",
  },
];

export type ArenaStageId =
  | "case_preparation"
  | "opening_a"
  | "opening_b"
  | "judicial_questioning"
  | "rebuttal_a"
  | "rebuttal_b"
  | "closing_a"
  | "closing_b"
  | "preliminary_analysis"
  | "human_evaluation";

export interface ArenaStageDefinition {
  id: ArenaStageId;
  order: number;
  label: string;
  actor: ArenaAgentRoleId | "human_evaluator";
  description: string;
}

export const ARENA_STAGES: ArenaStageDefinition[] = [
  {
    id: "case_preparation",
    order: 1,
    label: "Case Preparation",
    actor: "researcher",
    description: "Legal Researcher retrieves verified authorities and Court Moderator frames core issues.",
  },
  {
    id: "opening_a",
    order: 2,
    label: "Opening — Advocate A",
    actor: "advocate_a",
    description: "Prosecution/Petitioner presents threshold jurisdiction, chronology, and statutory claims.",
  },
  {
    id: "opening_b",
    order: 3,
    label: "Opening — Advocate B",
    actor: "advocate_b",
    description: "Defence/Respondent answers Advocate A directly and raises preliminary objections.",
  },
  {
    id: "judicial_questioning",
    order: 4,
    label: "Judicial Questioning",
    actor: "moderator",
    description: "Court Moderator puts pointed doctrinal and evidentiary questions to both sides.",
  },
  {
    id: "rebuttal_a",
    order: 5,
    label: "Rebuttal — Advocate A",
    actor: "advocate_a",
    description: "Advocate A answers Bench questions and counters Defence objections.",
  },
  {
    id: "rebuttal_b",
    order: 6,
    label: "Rebuttal — Advocate B",
    actor: "advocate_b",
    description: "Advocate B addresses Bench queries and challenges Advocate A's rebuttal.",
  },
  {
    id: "closing_a",
    order: 7,
    label: "Closing — Advocate A",
    actor: "advocate_a",
    description: "Advocate A synthesizes evidence, verified provisions, and final prayer.",
  },
  {
    id: "closing_b",
    order: 8,
    label: "Closing — Advocate B",
    actor: "advocate_b",
    description: "Advocate B summarizes dispositive defences and prays for dismissal/relief.",
  },
  {
    id: "preliminary_analysis",
    order: 9,
    label: "AI Preliminary Analysis",
    actor: "moderator",
    description: "Non-binding AI summary & citation audit handed over for mandatory human review.",
  },
  {
    id: "human_evaluation",
    order: 10,
    label: "Human Evaluation",
    actor: "human_evaluator",
    description: "Mandatory human evaluator review, rubric scoring, AI override control, and report.",
  },
];

export interface ArenaChronologyItem {
  dateOrStage: string;
  event: string;
}

export interface ArenaEvidenceItem {
  exhibitCode: string;
  title: string;
  summary: string;
  sourceLabel: string;
}

export interface ArenaVerifiedReference {
  title: string;
  citationOrSection: string;
  sourceUrl: string;
  sourceType: "Verified Statute" | "Verified Judgment" | "Official Portal" | "Uploaded Brief";
}

export interface ArenaCaseDossier {
  id: string;
  title: string;
  sourceKind: ArenaCaseSourceKind;
  isHypothetical: boolean;
  classificationLabel: string;
  jurisdiction: string;
  courtType: string;
  legalDomain: LegalDomain | string;
  difficulty: DifficultyLevel;
  decisionDate: string | null;
  parties: {
    prosecutionOrPetitioner: string;
    defenceOrRespondent: string;
  };
  facts: string;
  chronology: ArenaChronologyItem[];
  legalIssues: string[];
  availableEvidence: ArenaEvidenceItem[];
  applicableProvisions: string[];
  verifiedSourceReferences: ArenaVerifiedReference[];
  disclaimer: string;
}

export interface ArenaCitationAudit {
  status: "verified" | "flagged_unsupported" | "missing_authority" | "moderator_procedural";
  verifiedCitationsFound: string[];
  flaggedUnsupportedCitations: string[];
  missingAuthorityWarning: string | null;
  auditNotes: string;
}

export interface ArenaTranscriptTurn {
  id: string;
  turnNumber: number;
  timestamp: string;
  stage: ArenaStageId;
  stageLabel: string;
  agentRole: ArenaAgentRoleId;
  speakerName: string;
  content: string;
  repliedToTurnId: string | null;
  citedProvisions: string[];
  citedExhibits: string[];
  researcherNotes: string[];
  retrievedAuthoritiesUsed: ArenaVerifiedReference[];
  citationAudit: ArenaCitationAudit;
  engineMode: "server-ai" | "deterministic-grounded";
}

export interface ArenaPreliminaryAnalysis {
  generatedAt: string;
  nonBindingNotice: string;
  keyLegalClashes: string[];
  advocateASummary: string;
  advocateBSummary: string;
  citationAuditOverview: {
    totalAdvocateTurns: number;
    verifiedTurns: number;
    flaggedTurns: number;
    flaggedItems: string[];
  };
  suggestedRubric: {
    advocateA: {
      legalReasoning: number;
      argumentConsistencyAndRebuttal: number;
      evidenceAndFactApplication: number;
      citationIntegrity: number;
    };
    advocateB: {
      legalReasoning: number;
      argumentConsistencyAndRebuttal: number;
      evidenceAndFactApplication: number;
      citationIntegrity: number;
    };
  };
  suggestedPrevailingSide: "Advocate A (Prosecution / Petitioner)" | "Advocate B (Defence / Respondent)" | "Balanced / Divided";
}

export interface ArenaHumanScorecard {
  legalReasoning: number; // 0-25
  argumentConsistencyAndRebuttal: number; // 0-25
  evidenceAndFactApplication: number; // 0-25
  citationIntegrity: number; // 0-25
}

export interface ArenaHumanEvaluationReport {
  sessionCode: string;
  evaluatedAt: string;
  evaluatorName: string;
  overrideAiPreliminary: boolean;
  advocateAScores: ArenaHumanScorecard;
  advocateBScores: ArenaHumanScorecard;
  advocateATotal: number;
  advocateBTotal: number;
  prevailingSide: "Advocate A (Prosecution / Petitioner)" | "Advocate B (Defence / Respondent)" | "Balanced / Divided";
  evaluatorComments: string;
  citationIntegrityVerdict: string;
  educationalOnlyNotice: string;
}

export { JURISDICTIONS, LEGAL_DOMAINS, DIFFICULTY_LEVELS };
export type { Jurisdiction, LegalDomain, DifficultyLevel };
