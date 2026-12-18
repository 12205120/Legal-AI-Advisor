import { NextResponse } from "next/server";
import {
  ASSESSMENT_DIFFICULTIES,
  ASSESSMENT_LAWS,
  generateAssessmentQuestion,
} from "../../../lib/assessment/engine";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";

export async function GET() {
  return NextResponse.json({
    status: "ready",
    laws: ASSESSMENT_LAWS.map((l) => ({
      id: l.id,
      label: l.label,
      statuteAnchor: l.statuteAnchor,
      sourceUrl: l.sourceUrl,
    })),
    difficulties: ASSESSMENT_DIFFICULTIES,
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user
    ? `trainer-assessment:user:${ctx.user.id}`
    : `trainer-assessment:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Assessment generation rate limit exceeded. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const law = typeof body.law === "string" ? body.law.trim() : "";
    const difficulty = typeof body.difficulty === "string" ? body.difficulty.trim() : "";

    const validLaw = ASSESSMENT_LAWS.some((l) => l.id === law);
    const validDifficulty = (ASSESSMENT_DIFFICULTIES as readonly string[]).includes(difficulty);

    if (!validLaw || !validDifficulty) {
      return NextResponse.json(
        {
          status: "invalid_input",
          error:
            "Please select a valid Indian legal domain (21 supported acts) and difficulty tier (Beginner, Intermediate, or Advanced).",
        },
        { status: 400 }
      );
    }

    const result = await generateAssessmentQuestion({ law, difficulty });
    return NextResponse.json({
      status: "success",
      ...result,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "error",
        error: err instanceof Error ? err.message : "Failed to generate judicial assessment.",
      },
      { status: 500 }
    );
  }
}
