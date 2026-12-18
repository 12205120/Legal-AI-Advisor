import {
  KNOWLEDGE_JURISDICTIONS,
  type JurisdictionDefinition,
} from "../knowledge_engine/types";

export interface TemporalTransitionCutoff {
  cutoffDate: string; // YYYY-MM-DD
  description: string;
  replacedDomains: string[];
}

export interface JurisdictionProfile extends JurisdictionDefinition {
  citationPatterns: RegExp[];
  sectionReferencePattern: RegExp;
  transitionCutoffs: TemporalTransitionCutoff[];
  isDefault: boolean;
}

const INDIA_TRANSITION_CUTOFFS: TemporalTransitionCutoff[] = [
  {
    cutoffDate: "2024-07-01",
    description:
      "India criminal law transition effective 1 July 2024: BNS 2023 replaced IPC 1860 (savings under BNS § 358); BNSS 2023 replaced CrPC 1973 (savings under BNSS § 531); BSA 2023 replaced IEA 1872 (savings under BSA § 170).",
    replacedDomains: [
      "Criminal Law",
      "Criminal Procedure",
      "Evidence Law",
    ],
  },
];

const INDIA_CITATION_PATTERNS: RegExp[] = [
  /\(\d{4}\)\s+\d+\s+SCC\s+\d+/gi,
  /AIR\s+\d{4}\s+(?:SC|HC|[A-Z][a-z]+)\s+\d+/gi,
  /\d{4}\s+SCC\s+OnLine\s+\w+\s+\d+/gi,
  /\(\d{4}\)\s+\d+\s+SCR\s+\d+/gi,
];

const INDIA_SECTION_PATTERN = /\b(?:Section|Sec\.?|Article|Art\.?|Order|Rule)\s+(\d+[A-Za-z]?)\b/gi;

const INTERNATIONAL_COMPARATIVE_PATTERNS: RegExp[] = [
  ...INDIA_CITATION_PATTERNS,
  /\[\d{4}\]\s+(?:UKSC|EWCA|EWHC)\s+\d+/gi,
  /\d+\s+U\.S\.C\.\s+§*\s*\d+/gi,
  /\d+\s+U\.S\.\s+\d+/gi,
];

const EXTRA_JURISDICTIONS: JurisdictionProfile[] = [
  {
    code: "INTL-COMPARATIVE",
    label: "International / Comparative Reference",
    country: "International",
    hierarchyLevel: "supreme",
    citationPatterns: INTERNATIONAL_COMPARATIVE_PATTERNS,
    sectionReferencePattern: /\b(?:Section|Sec\.?|Article|Art\.?|Clause|Rule|Reg\.?)\s+(\d+[A-Za-z]?)\b/gi,
    transitionCutoffs: [],
    isDefault: false,
  },
];

export const REGISTERED_JURISDICTIONS: JurisdictionProfile[] = [
  ...KNOWLEDGE_JURISDICTIONS.map((j) => ({
    ...j,
    citationPatterns: INDIA_CITATION_PATTERNS,
    sectionReferencePattern: INDIA_SECTION_PATTERN,
    transitionCutoffs: INDIA_TRANSITION_CUTOFFS,
    isDefault: j.code === "IN-CENTRAL",
  })),
  ...EXTRA_JURISDICTIONS,
];

export function resolveJurisdictionProfile(rawJurisdiction?: string | null): {
  profile: JurisdictionProfile;
  recognized: boolean;
  fallbackNotice: string | null;
} {
  const defaultProfile =
    REGISTERED_JURISDICTIONS.find((j) => j.isDefault) || REGISTERED_JURISDICTIONS[0];

  if (!rawJurisdiction || !rawJurisdiction.trim() || rawJurisdiction.trim().toLowerCase() === "all") {
    return {
      profile: defaultProfile,
      recognized: true,
      fallbackNotice: null,
    };
  }

  const normalized = rawJurisdiction.trim().toLowerCase();
  const matched = REGISTERED_JURISDICTIONS.find(
    (j) =>
      j.code.toLowerCase() === normalized ||
      j.label.toLowerCase() === normalized ||
      j.country.toLowerCase() === normalized ||
      j.label.toLowerCase().includes(normalized) ||
      (normalized.includes("supreme court") && j.code === "IN-SC") ||
      (normalized.includes("delhi") && j.code === "IN-HC-DL") ||
      (normalized.includes("bombay") && j.code === "IN-HC-MH") ||
      (normalized.includes("international") && j.code === "INTL-COMPARATIVE") ||
      (normalized.includes("comparative") && j.code === "INTL-COMPARATIVE")
  );

  if (matched) {
    return { profile: matched, recognized: true, fallbackNotice: null };
  }

  return {
    profile: defaultProfile,
    recognized: false,
    fallbackNotice: `Jurisdiction "${rawJurisdiction.trim()}" is not yet registered in the verified Nyaya Jurisdiction Registry. Defaulted retrieval context to ${defaultProfile.label}; verify foreign or local rules independently.`,
  };
}
