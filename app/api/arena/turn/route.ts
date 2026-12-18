import { NextResponse } from "next/server";
import { executeArenaTurn } from "../../../lib/arena/engine";
import {
  ARENA_STAGES,
  MAX_ARENA_TURNS,
  type ArenaCaseDossier,
  type ArenaStageId,
  type ArenaTranscriptTurn,
} from "../../../lib/arena/schema";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";

const VALID_STAGE_IDS = new Set<string>(
  ARENA_STAGES.filter(
    (s) => s.id !== "preliminary_analysis" && s.id !== "human_evaluation"
  ).map((s) => s.id)
);

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user ? `arena-turn:user:${ctx.user.id}` : `arena-turn:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Arena hearing rate limit exceeded. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const stageRaw = typeof body.stage === "string" ? body.stage.trim() : "";
    const dossier = body.dossier as ArenaCaseDossier | undefined;
    const history = Array.isArray(body.history)
      ? (body.history as ArenaTranscriptTurn[])
      : [];

    if (!dossier || typeof dossier.title !== "string" || !Array.isArray(dossier.legalIssues)) {
      return NextResponse.json(
        { status: "invalid_input", error: "Valid ArenaCaseDossier is required." },
        { status: 400 }
      );
    }

    if (!VALID_STAGE_IDS.has(stageRaw)) {
      return NextResponse.json(
        {
          status: "invalid_stage",
          error: `Stage '${stageRaw}' is not a turn-based agent advocacy stage.`,
        },
        { status: 400 }
      );
    }

    if (history.length >= MAX_ARENA_TURNS) {
      return NextResponse.json(
        {
          status: "guard_limit_reached",
          error: `Maximum turn safeguard (${MAX_ARENA_TURNS} turns) reached. Proceed to Evaluation.`,
        },
        { status: 400 }
      );
    }

    const result = await executeArenaTurn({
      dossier,
      stage: stageRaw as ArenaStageId,
      history,
    });

    return NextResponse.json({
      status: "success",
      ...result,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        error: err instanceof Error ? err.message : "Failed to execute Judicial Arena turn.",
      },
      { status: 500 }
    );
  }
}
