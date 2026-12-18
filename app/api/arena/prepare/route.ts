import { NextResponse } from "next/server";
import {
  buildHistoricalArenaDossier,
  buildHypotheticalArenaDossier,
  buildUploadedArenaDossier,
  listArenaHistoricalCases,
} from "../../../lib/arena/case_builder";
import {
  ARENA_AGENT_ROLES,
  ARENA_MODES,
  ARENA_STAGES,
  DIFFICULTY_LEVELS,
  JURISDICTIONS,
  LEGAL_DOMAINS,
  type DifficultyLevel,
  type Jurisdiction,
  type LegalDomain,
} from "../../../lib/arena/schema";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";

export async function GET() {
  return NextResponse.json({
    status: "ready",
    modes: ARENA_MODES,
    agents: ARENA_AGENT_ROLES,
    stages: ARENA_STAGES,
    jurisdictions: JURISDICTIONS,
    legalDomains: LEGAL_DOMAINS,
    difficulties: DIFFICULTY_LEVELS,
    historicalCases: listArenaHistoricalCases(),
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user ? `arena-prepare:user:${ctx.user.id}` : `arena-prepare:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Arena case preparation rate limit exceeded. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const modeId = typeof body.mode === "string" ? body.mode.trim() : "ai_vs_ai";
    if (modeId !== "ai_vs_ai") {
      return NextResponse.json(
        {
          status: "mode_unavailable",
          error:
            "Only AI vs AI Bench is active in Phase 1. Human vs AI and Human vs Human are Phase 2 enhancements.",
        },
        { status: 400 }
      );
    }

    const sourceKind = typeof body.sourceKind === "string" ? body.sourceKind.trim() : "";
    const sessionCode = `ARENA-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;

    if (sourceKind === "historical") {
      const caseId = typeof body.historicalCaseId === "string" ? body.historicalCaseId.trim() : "";
      if (!caseId) {
        return NextResponse.json(
          { status: "invalid_input", error: "Please select a verified historical case ID." },
          { status: 400 }
        );
      }
      const dossier = await buildHistoricalArenaDossier(caseId);
      return NextResponse.json({
        status: "success",
        sessionCode,
        dossier,
        rateLimitRemaining: rl.remaining,
      });
    }

    const jurisdictionRaw =
      typeof body.jurisdiction === "string" ? body.jurisdiction.trim() : JURISDICTIONS[0];
    const domainRaw =
      typeof body.legalDomain === "string" ? body.legalDomain.trim() : LEGAL_DOMAINS[0];
    const difficultyRaw =
      typeof body.difficulty === "string" ? body.difficulty.trim() : "Intermediate";

    const jurisdiction = (JURISDICTIONS as readonly string[]).includes(jurisdictionRaw)
      ? (jurisdictionRaw as Jurisdiction)
      : JURISDICTIONS[0];
    const legalDomain = (LEGAL_DOMAINS as readonly string[]).includes(domainRaw)
      ? (domainRaw as LegalDomain)
      : LEGAL_DOMAINS[0];
    const difficulty = (DIFFICULTY_LEVELS as readonly string[]).includes(difficultyRaw)
      ? (difficultyRaw as DifficultyLevel)
      : "Intermediate";

    if (sourceKind === "hypothetical") {
      const focusTopic =
        typeof body.focusTopic === "string" ? body.focusTopic.trim().slice(0, 200) : undefined;
      const dossier = await buildHypotheticalArenaDossier({
        jurisdiction,
        legalDomain,
        difficulty,
        focusTopic,
      });
      return NextResponse.json({
        status: "success",
        sessionCode,
        dossier,
        rateLimitRemaining: rl.remaining,
      });
    }

    if (sourceKind === "uploaded_file") {
      const fileName =
        typeof body.fileName === "string" ? body.fileName.trim() : "uploaded-case-brief.txt";
      const rawText = typeof body.rawText === "string" ? body.rawText : undefined;
      const pdfBase64 = typeof body.pdfBase64 === "string" ? body.pdfBase64 : undefined;
      const dossier = await buildUploadedArenaDossier({
        fileName,
        rawText,
        pdfBase64,
        jurisdiction,
        legalDomain,
        difficulty,
      });
      return NextResponse.json({
        status: "success",
        sessionCode,
        dossier,
        rateLimitRemaining: rl.remaining,
      });
    }

    return NextResponse.json(
      {
        status: "invalid_input",
        error: "sourceKind must be 'historical', 'hypothetical', or 'uploaded_file'.",
      },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        error: err instanceof Error ? err.message : "Failed to prepare Judicial Arena dossier.",
      },
      { status: 400 }
    );
  }
}
