import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { evaluateCourtHearing } from "../../../lib/court/engine";
import {
  COURT_COUNTRIES,
  COURT_TYPES,
  type AdvocacyRole,
  type CourtCountry,
  type CourtEvaluationRequest,
  type CourtScenarioBrief,
  type CourtTranscriptEntry,
} from "../../../lib/court/schema";
import { DIFFICULTY_LEVELS, type DifficultyLevel } from "../../../lib/scenario/schema";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user ? `court-eval:user:${ctx.user.id}` : `court-eval:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Evaluation rate limit exceeded. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const scenario = body.scenario as CourtScenarioBrief | undefined;
    const transcript = Array.isArray(body.transcript)
      ? (body.transcript as CourtTranscriptEntry[])
      : [];
    const userRole = body.userRole as AdvocacyRole;

    if (!scenario || typeof scenario.title !== "string" || typeof scenario.caseFacts !== "string") {
      return NextResponse.json(
        { status: "invalid_input", error: "Valid scenario brief is required for evaluation." },
        { status: 400 }
      );
    }
    if (userRole !== "Prosecution / Petitioner" && userRole !== "Defence / Respondent") {
      return NextResponse.json(
        { status: "invalid_input", error: "Valid user role is required for evaluation." },
        { status: 400 }
      );
    }
    if (transcript.length === 0) {
      return NextResponse.json(
        { status: "invalid_input", error: "Submit at least one argument before requesting evaluation." },
        { status: 400 }
      );
    }

    const evalReq: CourtEvaluationRequest = {
      country: (COURT_COUNTRIES.includes(body.country as CourtCountry)
        ? body.country
        : "India") as CourtCountry,
      courtType: typeof body.courtType === "string" ? body.courtType : COURT_TYPES[1],
      legalDomain: typeof body.legalDomain === "string" ? body.legalDomain : scenario.legalDomain,
      difficulty: (DIFFICULTY_LEVELS.includes(body.difficulty as DifficultyLevel)
        ? body.difficulty
        : scenario.difficulty || "Intermediate") as DifficultyLevel,
      userRole,
      opponentMode: body.opponentMode === "Human Opponent" ? "Human Opponent" : "AI Opponent",
      judgeMode: body.judgeMode === "Human Judge" ? "Human Judge" : "AI Judge",
      scenario,
      transcript,
      humanJudgeNotes: typeof body.humanJudgeNotes === "string" ? body.humanJudgeNotes : undefined,
    };

    const evaluation = await evaluateCourtHearing(evalReq);

    // Optional Supabase persistence into courtroom_sessions when signed in
    let savedToCloud = false;
    const sessionCode = typeof body.sessionCode === "string" ? body.sessionCode.trim() : "";
    if (sessionCode && ctx.configured && ctx.user && ctx.profile) {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const safeScenarioUuid =
          typeof scenario.id === "string" && UUID_REGEX.test(scenario.id) ? scenario.id : null;
        const payload = {
          session_code: sessionCode.slice(0, 64),
          host_user_id: ctx.user.id,
          scenario_id: safeScenarioUuid,
          law_domain: evalReq.legalDomain.slice(0, 120),
          host_role: evalReq.userRole,
          opponent_mode: evalReq.opponentMode,
          judge_mode: evalReq.judgeMode,
          status: "completed" as const,
          transcript: transcript.slice(-50),
          bench_analysis: {
            ...evaluation,
            scenarioTitle: scenario.title,
            country: evalReq.country,
            courtType: evalReq.courtType,
            difficulty: evalReq.difficulty,
          },
        };

        const { data: existing } = await supabase
          .from("courtroom_sessions")
          .select("id")
          .eq("session_code", payload.session_code)
          .eq("host_user_id", ctx.user.id)
          .maybeSingle();

        if (existing?.id) {
          const { error: updErr } = await supabase
            .from("courtroom_sessions")
            .update(payload)
            .eq("id", existing.id);
          if (!updErr) savedToCloud = true;
        } else {
          const { error: insErr } = await supabase.from("courtroom_sessions").insert(payload);
          if (!insErr) savedToCloud = true;
        }
      }
    }

    return NextResponse.json({
      status: "success",
      evaluation,
      savedToCloud,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Evaluation failed.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
