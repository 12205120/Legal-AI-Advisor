import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";
import { generateCourtTurn } from "../../../lib/court/engine";
import {
  COURT_COUNTRIES,
  COURT_DIFFICULTIES,
  COURT_DOMAINS,
  COURT_TYPES,
  EDUCATIONAL_SIMULATION_DISCLAIMER,
  getCuratedCourtScenarios,
  HEARING_STAGES,
  validateCourtTurnInput,
} from "../../../lib/court/schema";

export async function GET() {
  const ctx = await getServerAuthContext();
  return NextResponse.json({
    status: "ready",
    disclaimer: EDUCATIONAL_SIMULATION_DISCLAIMER,
    countries: COURT_COUNTRIES,
    courtTypes: COURT_TYPES,
    legalDomains: COURT_DOMAINS,
    difficulties: COURT_DIFFICULTIES,
    stages: HEARING_STAGES,
    curatedScenarios: getCuratedCourtScenarios(),
    configured: ctx.configured,
    authenticated: Boolean(ctx.user && ctx.profile),
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user ? `court-turn:user:${ctx.user.id}` : `court-turn:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Courtroom turn limit reached. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const raw = await request.json();
    const parsed = validateCourtTurnInput(raw);
    if (!parsed.ok) {
      return NextResponse.json(
        { status: "invalid_input", error: parsed.error },
        { status: 400 }
      );
    }

    const result = await generateCourtTurn(parsed.value);
    return NextResponse.json({
      ...result,
      disclaimer: EDUCATIONAL_SIMULATION_DISCLAIMER,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Courtroom turn processing failed.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
