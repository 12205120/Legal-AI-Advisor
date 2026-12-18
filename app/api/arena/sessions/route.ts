import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { createServerSupabaseClient } from "../../../lib/supabase/server";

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
      "id, session_code, host_user_id, law_domain, host_role, opponent_mode, judge_mode, status, transcript, bench_analysis, created_at, updated_at"
    )
    .like("session_code", "ARENA-%")
    .eq("host_user_id", ctx.user.id)
    .order("updated_at", { ascending: false })
    .limit(20);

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
      { error: "Authentication required to persist private Judicial Arena sessions." },
      { status: 401 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase client unavailable." }, { status: 503 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const rawCode = typeof body.sessionCode === "string" ? body.sessionCode.trim() : "";
    const sessionCode = rawCode.startsWith("ARENA-") ? rawCode.slice(0, 64) : "";
    const dossier = body.dossier as Record<string, unknown> | undefined;

    if (!sessionCode || !dossier || typeof dossier.legalDomain !== "string") {
      return NextResponse.json(
        { error: "Valid ARENA-prefixed sessionCode and dossier are required." },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from("courtroom_sessions")
      .select("id, host_user_id")
      .eq("session_code", sessionCode)
      .maybeSingle();

    if (existing && existing.host_user_id !== ctx.user.id) {
      return NextResponse.json(
        { error: "Forbidden: unauthorized access to another user's session." },
        { status: 403 }
      );
    }

    const status =
      body.status === "setup" || body.status === "active" || body.status === "completed"
        ? body.status
        : "active";

    const record = {
      session_code: sessionCode,
      host_user_id: ctx.user.id,
      law_domain: String(dossier.legalDomain).slice(0, 120),
      host_role: "Human Evaluator",
      opponent_mode: "AI vs AI",
      judge_mode: "Human Judge",
      status,
      is_public_spectator: false,
      transcript: Array.isArray(body.transcript) ? body.transcript.slice(-20) : [],
      bench_analysis: {
        arenaSession: true,
        mode: "ai_vs_ai",
        caseBrief: dossier,
        preliminaryAnalysis: body.preliminaryAnalysis || null,
        humanEvaluation: body.humanEvaluation || null,
      },
    };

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
  } catch {
    return NextResponse.json({ error: "Invalid Judicial Arena session payload." }, { status: 400 });
  }
}
