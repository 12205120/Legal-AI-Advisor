import type { RetrievedAuthorityMatch } from "../knowledge_engine/types";
import type { JurisdictionProfile } from "./jurisdictions";

export interface TemporalAuthorityAssessment {
  documentId: string;
  title: string;
  legislationStatus: RetrievedAuthorityMatch["legislationStatus"];
  documentDate: string;
  applicabilityStatus:
    | "currently_applicable"
    | "superseded_post_cutoff"
    | "applicable_under_savings"
    | "transitional_review_required"
    | "precedent_note";
  warning: string | null;
}

export interface TemporalEvaluationReport {
  referenceDate: string | null;
  referenceDateSource: "explicit" | "extracted" | "unspecified";
  hasOutdatedSources: boolean;
  hasConflictingAuthorities: boolean;
  applicableDateSummary: string;
  warnings: string[];
  authorityAssessments: TemporalAuthorityAssessment[];
}

function isValidIsoDate(raw?: string | null): raw is string {
  if (!raw) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
}

export function extractReferenceIsoDate(text: string): string | null {
  const isoMatch = text.match(/\b(19\d{2}|20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) return isoMatch[0];

  const yearMatch = text.match(/\b(?:in|dated|since|before|after)\s+(20(?:2[0-9]|1\d))\b/i);
  if (yearMatch) {
    const yr = Number(yearMatch[1]);
    if (yr >= 2025) return `${yr}-01-01`;
    if (yr <= 2023) return `${yr}-06-01`;
  }
  return null;
}

export function evaluateTemporalApplicability(params: {
  matches: RetrievedAuthorityMatch[];
  jurisdictionProfile: JurisdictionProfile;
  explicitDate?: string | null;
  queryText?: string;
}): TemporalEvaluationReport {
  let referenceDate: string | null = null;
  let referenceDateSource: TemporalEvaluationReport["referenceDateSource"] = "unspecified";

  if (isValidIsoDate(params.explicitDate)) {
    referenceDate = params.explicitDate.trim();
    referenceDateSource = "explicit";
  } else if (params.queryText) {
    const inferred = extractReferenceIsoDate(params.queryText);
    if (inferred) {
      referenceDate = inferred;
      referenceDateSource = "extracted";
    }
  }

  const warnings: string[] = [];
  const assessments: TemporalAuthorityAssessment[] = [];
  let hasOutdatedSources = false;

  const cutoffs = params.jurisdictionProfile.transitionCutoffs;
  const primaryCutoff = cutoffs[0]?.cutoffDate || null;

  for (const m of params.matches) {
    if (m.legislationStatus === "historical_legislation") {
      hasOutdatedSources = true;

      if (referenceDate && primaryCutoff) {
        if (referenceDate >= primaryCutoff) {
          const msg = `"${m.title}" is repealed/historical for matters arising on or after ${primaryCutoff}${
            m.supersededBy ? ` (superseded by ${m.supersededBy})` : ""
          }.`;
          warnings.push(msg);
          assessments.push({
            documentId: m.documentId,
            title: m.title,
            legislationStatus: m.legislationStatus,
            documentDate: m.documentDate,
            applicabilityStatus: "superseded_post_cutoff",
            warning: msg,
          });
          continue;
        }

        const msg = `"${m.title}" was repealed w.e.f. ${primaryCutoff}${
          m.supersededBy ? ` (${m.supersededBy})` : ""
        }, but remains applicable to acts/proceedings predating ${primaryCutoff} (${referenceDate}) under statutory savings clauses.`;
        warnings.push(msg);
        assessments.push({
          documentId: m.documentId,
          title: m.title,
          legislationStatus: m.legislationStatus,
          documentDate: m.documentDate,
          applicabilityStatus: "applicable_under_savings",
          warning: msg,
        });
        continue;
      }

      const msg = `"${m.title}" is historical/repealed legislation${
        m.supersededBy ? ` (superseded by ${m.supersededBy})` : ""
      }. Supply an incident/filing date to verify whether pre-transition savings apply.`;
      warnings.push(msg);
      assessments.push({
        documentId: m.documentId,
        title: m.title,
        legislationStatus: m.legislationStatus,
        documentDate: m.documentDate,
        applicabilityStatus: "transitional_review_required",
        warning: msg,
      });
      continue;
    }

    if (m.legislationStatus === "judicial_precedent") {
      const preTransition =
        primaryCutoff && m.documentDate && m.documentDate < primaryCutoff;
      const msg = preTransition
        ? `"${m.title}" (${m.documentDate}) was decided before the ${primaryCutoff} statutory transition; confirm equivalent re-enacted provisions under BNS/BNSS/BSA 2023.`
        : null;
      if (msg) warnings.push(msg);
      assessments.push({
        documentId: m.documentId,
        title: m.title,
        legislationStatus: m.legislationStatus,
        documentDate: m.documentDate,
        applicabilityStatus: "precedent_note",
        warning: msg,
      });
      continue;
    }

    assessments.push({
      documentId: m.documentId,
      title: m.title,
      legislationStatus: m.legislationStatus,
      documentDate: m.documentDate,
      applicabilityStatus: "currently_applicable",
      warning: null,
    });
  }

  const hasCurrent = params.matches.some((m) => m.legislationStatus === "current_legislation");
  const hasHistorical = params.matches.some((m) => m.legislationStatus === "historical_legislation");
  const hasConflictingAuthorities = hasCurrent && hasHistorical;

  if (hasConflictingAuthorities) {
    warnings.push(
      "Both current legislation and repealed/historical legislation appear in the retrieved set. Separate active statutory obligations from historical/savings provisions."
    );
  }

  const uniqueWarnings = Array.from(new Set(warnings));
  const applicableDateSummary = referenceDate
    ? `Evaluated for ${params.jurisdictionProfile.label} relative to date ${referenceDate} (${referenceDateSource}).`
    : `No specific incident/filing date provided; evaluated against active ${params.jurisdictionProfile.label} effective-date transitions.`;

  return {
    referenceDate,
    referenceDateSource,
    hasOutdatedSources,
    hasConflictingAuthorities,
    applicableDateSummary,
    warnings: uniqueWarnings,
    authorityAssessments: assessments,
  };
}
