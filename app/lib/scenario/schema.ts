export const JURISDICTIONS = [
  "Supreme Court of India",
  "High Court (Maharashtra / Bombay)",
  "High Court (Delhi)",
  "District & Sessions Court",
  "Commercial / NCLT Forum",
  "Consumer Dispute Forum",
] as const;

export const LEGAL_DOMAINS = [
  "Constitutional Law",
  "Criminal Law (IPC / BNS)",
  "Criminal Procedure (CrPC / BNSS)",
  "Evidence Law (IEA / BSA)",
  "Contract & Commercial Law",
  "Cyber & IT Law",
  "Family & Personal Law",
  "Environmental Law",
] as const;

export const DIFFICULTY_LEVELS = ["Beginner", "Intermediate", "Advanced"] as const;
export const SCENARIO_TYPES = ["hypothetical", "historical"] as const;

export type Jurisdiction = (typeof JURISDICTIONS)[number];
export type LegalDomain = (typeof LEGAL_DOMAINS)[number];
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];
export type ScenarioType = (typeof SCENARIO_TYPES)[number];

export interface ScenarioRequestInput {
  jurisdiction: Jurisdiction;
  legalDomain: LegalDomain;
  difficulty: DifficultyLevel;
  scenarioType: ScenarioType;
  focusTopic?: string;
  excludeIds?: string[];
}

export interface SourceLink {
  label: string;
  url: string;
}

export interface ScenarioParties {
  petitionerOrProsecution: string;
  respondentOrAccused: string;
  otherParties: string[];
}

export interface ValidatedScenario {
  id: string;
  scenarioType: ScenarioType;
  isHypothetical: boolean;
  disclaimerLabel: string;
  jurisdiction: Jurisdiction;
  legalDomain: LegalDomain;
  difficulty: DifficultyLevel;
  title: string;
  caseName: string;
  court: string;
  decisionDate: string;
  citations: string[];
  sourceLinks: SourceLink[];
  parties: ScenarioParties;
  proceduralBackground: string;
  caseFacts: string;
  legalIssues: string[];
  questions: string[];
  suggestedResearchAreas: string[];
  statutoryFocus: string[];
  sourceMode: "ai-server" | "deterministic-hypothetical" | "verified-database";
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

function isStringArray(val: unknown, minLen = 1): val is string[] {
  return (
    Array.isArray(val) &&
    val.length >= minLen &&
    val.every((item) => typeof item === "string" && item.trim().length > 0)
  );
}

export function validateScenarioRequest(
  raw: unknown
): { ok: true; data: ScenarioRequestInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const obj = raw as Record<string, unknown>;
  const jurisdiction = obj.jurisdiction as Jurisdiction;
  const legalDomain = obj.legalDomain as LegalDomain;
  const difficulty = obj.difficulty as DifficultyLevel;
  const scenarioType = obj.scenarioType as ScenarioType;
  const focusTopic = typeof obj.focusTopic === "string" ? obj.focusTopic.trim() : "";
  const excludeIds = Array.isArray(obj.excludeIds)
    ? obj.excludeIds.filter((x): x is string => typeof x === "string").slice(0, 20)
    : [];

  if (!JURISDICTIONS.includes(jurisdiction)) {
    return { ok: false, error: "Invalid jurisdiction selected." };
  }
  if (!LEGAL_DOMAINS.includes(legalDomain)) {
    return { ok: false, error: "Invalid legal domain selected." };
  }
  if (!DIFFICULTY_LEVELS.includes(difficulty)) {
    return { ok: false, error: "Difficulty level must be Beginner, Intermediate, or Advanced." };
  }
  if (!SCENARIO_TYPES.includes(scenarioType)) {
    return { ok: false, error: "Scenario type must be 'hypothetical' or 'historical'." };
  }
  if (focusTopic.length > 200) {
    return { ok: false, error: "Focus topic must be 200 characters or fewer." };
  }

  return {
    ok: true,
    data: {
      jurisdiction,
      legalDomain,
      difficulty,
      scenarioType,
      focusTopic: focusTopic || undefined,
      excludeIds,
    },
  };
}

export function validateScenarioResponse(
  raw: unknown
): { ok: true; data: ValidatedScenario } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["Scenario payload must be an object."] };
  }

  const s = raw as Record<string, unknown>;

  if (!isNonEmptyString(s.id)) errors.push("Missing id");
  if (!SCENARIO_TYPES.includes(s.scenarioType as ScenarioType)) {
    errors.push("Invalid scenarioType");
  }
  if (typeof s.isHypothetical !== "boolean") {
    errors.push("isHypothetical must be boolean");
  }
  if (!isNonEmptyString(s.disclaimerLabel)) errors.push("Missing disclaimerLabel");
  if (!JURISDICTIONS.includes(s.jurisdiction as Jurisdiction)) errors.push("Invalid jurisdiction");
  if (!LEGAL_DOMAINS.includes(s.legalDomain as LegalDomain)) errors.push("Invalid legalDomain");
  if (!DIFFICULTY_LEVELS.includes(s.difficulty as DifficultyLevel)) errors.push("Invalid difficulty");
  if (!isNonEmptyString(s.title)) errors.push("Missing title");
  if (!isNonEmptyString(s.caseName)) errors.push("Missing caseName");
  if (!isNonEmptyString(s.court)) errors.push("Missing court");
  if (!isNonEmptyString(s.decisionDate)) errors.push("Missing decisionDate");
  if (!isNonEmptyString(s.proceduralBackground)) errors.push("Missing proceduralBackground");
  if (!isNonEmptyString(s.caseFacts)) errors.push("Missing caseFacts");

  const parties = s.parties as Record<string, unknown> | undefined;
  if (
    !parties ||
    !isNonEmptyString(parties.petitionerOrProsecution) ||
    !isNonEmptyString(parties.respondentOrAccused) ||
    !Array.isArray(parties.otherParties)
  ) {
    errors.push("Invalid parties structure");
  }

  if (!isStringArray(s.legalIssues, 2)) errors.push("legalIssues must contain at least 2 items");
  if (!isStringArray(s.questions, 2)) errors.push("questions must contain at least 2 items");
  if (!isStringArray(s.suggestedResearchAreas, 2)) {
    errors.push("suggestedResearchAreas must contain at least 2 items");
  }
  if (!isStringArray(s.statutoryFocus, 1)) {
    errors.push("statutoryFocus must contain at least 1 item");
  }

  if (!Array.isArray(s.citations)) errors.push("citations must be an array");
  if (!Array.isArray(s.sourceLinks)) errors.push("sourceLinks must be an array");

  // Strict non-fabrication invariants
  if (s.scenarioType === "hypothetical") {
    if (s.isHypothetical !== true) {
      errors.push("Hypothetical scenario must have isHypothetical === true");
    }
    if (Array.isArray(s.citations) && s.citations.length > 0) {
      errors.push("Hypothetical scenarios must not fabricate judgment citations");
    }
    if (Array.isArray(s.sourceLinks) && s.sourceLinks.length > 0) {
      errors.push("Hypothetical scenarios must not fabricate judgment sourceLinks");
    }
  } else if (s.scenarioType === "historical") {
    if (s.isHypothetical !== false) {
      errors.push("Historical scenario must have isHypothetical === false");
    }
    if (!isStringArray(s.citations, 1)) {
      errors.push("Historical scenario must include at least 1 verified citation");
    }
    const validLinks =
      Array.isArray(s.sourceLinks) &&
      s.sourceLinks.length >= 1 &&
      s.sourceLinks.every(
        (l) =>
          l &&
          typeof l === "object" &&
          isNonEmptyString((l as SourceLink).label) &&
          isNonEmptyString((l as SourceLink).url) &&
          /^https:\/\//.test((l as SourceLink).url)
      );
    if (!validLinks) {
      errors.push("Historical scenario must include at least 1 verified https source link");
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, data: raw as ValidatedScenario };
}
