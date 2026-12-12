import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { createServerSupabaseClient } from "../../../lib/supabase/server";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET() {
  const ctx = await getServerAuthContext();
  if (!ctx.configured || !ctx.user || !ctx.profile) {
    return NextResponse.json({
      configured: ctx.configured,
      authenticated: false,
      sessions: [],
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({
      configured: ctx.configured,
      authenticated: true,
      sessions: [],
    });
  }

  const { data } = await supabase
    .from("courtroom_sessions")
    .select(
      "id, session_code, law_domain, host_role, opponent_mode, judge_mode, status, transcript, bench_analysis, created_at, updated_at"
    )
    .order("updated_at", { ascending: false })
    .limit(15);

  return NextResponse.json({
    configured: true,
    authenticated: true,
    sessions: data || [],
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  if (!ctx.configured) {
    return NextResponse.json(
      { error: "Supabase backend is not configured on this host." },
      { status: 503 }
    );
  }
  if (!ctx.user || !ctx.profile) {
    return NextResponse.json(
      { error: "Authentication required to save courtroom session history." },
      { status: 401 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase client unavailable." }, { status: 503 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const sessionCode = typeof body.sessionCode === "string" ? body.sessionCode.trim() : "";
    const lawDomain = typeof body.lawDomain === "string" ? body.lawDomain.trim() : "";

    if (!sessionCode || !lawDomain) {
      return NextResponse.json(
        { error: "sessionCode and lawDomain are required." },
        { status: 400 }
      );
    }

    const statusRaw = body.status;
    const status =
      statusRaw === "setup" || statusRaw === "active" || statusRaw === "completed"
        ? statusRaw
        : "active";

    const rawScenarioId = typeof body.scenarioId === "string" ? body.scenarioId : "";
    const safeScenarioUuid = UUID_REGEX.test(rawScenarioId) ? rawScenarioId : null;

    const record = {
      session_code: sessionCode.slice(0, 64),
      host_user_id: ctx.user.id,
      scenario_id: safeScenarioUuid,
      law_domain: lawDomain.slice(0, 120),
      host_role: typeof body.hostRole === "string" ? body.hostRole.slice(0, 64) : "Prosecution / Petitioner",
      opponent_mode: typeof body.opponentMode === "string" ? body.opponentMode.slice(0, 40) : "AI Opponent",
      judge_mode: typeof body.judgeMode === "string" ? body.judgeMode.slice(0, 40) : "AI Judge",
      status,
      transcript: Array.isArray(body.transcript) ? body.transcript.slice(-50) : [],
      bench_analysis:
        body.benchAnalysis && typeof body.benchAnalysis === "object" ? body.benchAnalysis : null,
    };

    const { data: existing } = await supabase
      .from("courtroom_sessions")
      .select("id")
      .eq("session_code", record.session_code)
      .eq("host_user_id", ctx.user.id)
      .maybeSingle();

    const { data, error } = existing?.id
      ? await supabase
          .from("courtroom_sessions")
          .update(record)
          .eq("id", existing.id)
          .select("id, session_code, status, updated_at")
          .single()
      : await supabase
          .from("courtroom_sessions")
          .insert(record)
          .select("id, session_code, status, updated_at")
          .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ status: "success", session: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save courtroom session.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
