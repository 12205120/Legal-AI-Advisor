import { NextResponse } from "next/server";
import {
  finalizeHumanEvaluation,
  generatePreliminaryAnalysis,
} from "../../../lib/arena/engine";
import type {
  ArenaCaseDossier,
  ArenaHumanEvaluationReport,
  ArenaHumanScorecard,
  ArenaTranscriptTurn,
} from "../../../lib/arena/schema";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";
import { createServerSupabaseClient } from "../../../lib/supabase/server";

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user
    ? `arena-evaluate:user:${ctx.user.id}`
    : `arena-evaluate:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Arena evaluation rate limit exceeded. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action.trim() : "preliminary";
    const dossier = body.dossier as ArenaCaseDossier | undefined;
    const transcript = Array.isArray(body.transcript)
      ? (body.transcript as ArenaTranscriptTurn[])
      : [];

    if (!dossier || typeof dossier.title !== "string") {
      return NextResponse.json(
        { status: "invalid_input", error: "Valid ArenaCaseDossier is required." },
        { status: 400 }
      );
    }

    if (action === "preliminary") {
      const preliminaryAnalysis = await generatePreliminaryAnalysis({
        dossier,
        transcript,
      });
      return NextResponse.json({
        status: "success",
        preliminaryAnalysis,
        rateLimitRemaining: rl.remaining,
      });
    }

    if (action === "finalize") {
      const sessionCode =
        typeof body.sessionCode === "string" && body.sessionCode.trim().startsWith("ARENA-")
          ? body.sessionCode.trim().slice(0, 64)
          : `ARENA-${Date.now()}`;
      const evaluatorName =
        typeof body.evaluatorName === "string" ? body.evaluatorName : "";
      const evaluatorComments =
        typeof body.evaluatorComments === "string" ? body.evaluatorComments : "";
      const overrideAiPreliminary = Boolean(body.overrideAiPreliminary);
      const prevailingSideRaw = body.prevailingSide;
      const prevailingSide: ArenaHumanEvaluationReport["prevailingSide"] =
        prevailingSideRaw === "Advocate A (Prosecution / Petitioner)" ||
        prevailingSideRaw === "Advocate B (Defence / Respondent)" ||
        prevailingSideRaw === "Balanced / Divided"
          ? prevailingSideRaw
          : "Balanced / Divided";

      const report = finalizeHumanEvaluation({
        sessionCode,
        evaluatorName,
        overrideAiPreliminary,
        advocateAScores: (body.advocateAScores || {}) as Partial<ArenaHumanScorecard>,
        advocateBScores: (body.advocateBScores || {}) as Partial<ArenaHumanScorecard>,
        prevailingSide,
        evaluatorComments,
        transcript,
      });

      let savedToCloud = false;
      if (ctx.configured && ctx.user && ctx.profile) {
        const supabase = await createServerSupabaseClient();
        if (supabase) {
          const { data: existing } = await supabase
            .from("courtroom_sessions")
            .select("id, host_user_id")
            .eq("session_code", sessionCode)
            .maybeSingle();

          if (existing && existing.host_user_id !== ctx.user.id) {
            return NextResponse.json(
              { status: "forbidden", error: "Forbidden: session belongs to another user." },
              { status: 403 }
            );
          }

          const record = {
            session_code: sessionCode,
            host_user_id: ctx.user.id,
            law_domain: String(dossier.legalDomain).slice(0, 120),
            host_role: "Human Evaluator",
            opponent_mode: "AI vs AI",
            judge_mode: "Human Judge",
            status: "completed",
            transcript: transcript.slice(-20),
            is_public_spectator: false,
            bench_analysis: {
              arenaSession: true,
              mode: "ai_vs_ai",
              caseBrief: dossier,
              preliminaryAnalysis: body.preliminaryAnalysis || null,
              humanEvaluation: report,
            },
          };

          const { error } = existing?.id
            ? await supabase.from("courtroom_sessions").update(record).eq("id", existing.id)
            : await supabase.from("courtroom_sessions").insert(record);
          savedToCloud = !error;
        }
      }

      return NextResponse.json({
        status: "success",
        report,
        savedToCloud,
        rateLimitRemaining: rl.remaining,
      });
    }

    return NextResponse.json(
      { status: "invalid_input", error: "action must be 'preliminary' or 'finalize'." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "invalid_input",
        error: err instanceof Error ? err.message : "Failed to evaluate Judicial Arena session.",
      },
      { status: 400 }
    );
  }
}
