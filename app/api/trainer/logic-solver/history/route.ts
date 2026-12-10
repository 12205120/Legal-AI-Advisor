import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../../lib/rate_limit";
import { createServerSupabaseClient } from "../../../../lib/supabase/server";

export async function GET() {
  const ctx = await getServerAuthContext();

  if (!ctx.configured) {
    return NextResponse.json({
      configured: false,
      authenticated: false,
      conversations: [],
      evaluations: [],
      message: "Supabase is not configured. Using browser-local Logic Solver history.",
    });
  }

  if (!ctx.user || !ctx.profile) {
    return NextResponse.json({
      configured: true,
      authenticated: false,
      conversations: [],
      evaluations: [],
      message: "Sign in under Profile to save Logic Solver conversations and feedback across sessions.",
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase client unavailable." }, { status: 503 });
  }

  const [convRes, evalRes] = await Promise.all([
    supabase
      .from("conversations")
      .select("*")
      .eq("user_id", ctx.user.id)
      .eq("module", "logic_solver")
      .order("updated_at", { ascending: false })
      .limit(25),
    supabase
      .from("student_answers")
      .select("*")
      .eq("user_id", ctx.user.id)
      .ilike("selected_option", "logic_solver%")
      .order("answered_at", { ascending: false })
      .limit(25),
  ]);

  return NextResponse.json({
    configured: true,
    authenticated: true,
    conversations: convRes.data || [],
    evaluations: evalRes.data || [],
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();

  if (!ctx.configured) {
    return NextResponse.json(
      {
        status: "unconfigured",
        error: "Supabase is not configured. Connect Supabase to persist learning history to the cloud.",
      },
      { status: 503 }
    );
  }

  if (!ctx.user || !ctx.profile) {
    return NextResponse.json(
      {
        status: "unauthorized",
        error: "Please sign in under the Profile tab to persist Logic Solver history.",
      },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(`logic-solver-history:${ctx.user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many save requests. Please retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase unavailable." }, { status: 503 });
    }

    if (body.action === "save_conversation") {
      const title =
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim().slice(0, 180)
          : "Logic Solver Session";
      const messages = Array.isArray(body.messages) ? body.messages.slice(-50) : [];
      const scenarioRef =
        typeof body.scenarioRef === "string" && body.scenarioRef.trim()
          ? body.scenarioRef.trim().slice(0, 120)
          : null;
      const solverMode = body.solverMode === "scenario" ? "scenario" : "independent";
      const highestHintLevel =
        typeof body.highestHintLevel === "number"
          ? Math.max(0, Math.min(3, Math.round(body.highestHintLevel)))
          : 0;
      const lastFeedback =
        body.lastFeedback && typeof body.lastFeedback === "object" ? body.lastFeedback : null;

      if (typeof body.conversationId === "string" && body.conversationId.trim()) {
        const { data, error } = await supabase
          .from("conversations")
          .update({
            title,
            messages,
            scenario_ref: scenarioRef,
            solver_mode: solverMode,
            highest_hint_level: highestHintLevel,
            last_feedback: lastFeedback,
          })
          .eq("id", body.conversationId.trim())
          .eq("user_id", ctx.user.id)
          .eq("module", "logic_solver")
          .select("*")
          .single();

        if (!error && data) {
          return NextResponse.json({
            status: "success",
            conversation: data,
            message: "Logic Solver conversation updated securely.",
          });
        }
      }

      const { data, error } = await supabase
        .from("conversations")
        .insert({
          user_id: ctx.user.id,
          module: "logic_solver",
          title,
          messages,
          scenario_ref: scenarioRef,
          solver_mode: solverMode,
          highest_hint_level: highestHintLevel,
          last_feedback: lastFeedback,
        })
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      return NextResponse.json({
        status: "success",
        conversation: data,
        message: "Logic Solver conversation saved securely.",
      });
    }

    if (body.action === "save_evaluation") {
      const answerText = typeof body.answerText === "string" ? body.answerText.trim() : "";
      if (answerText.length < 25 || answerText.length > 6000) {
        return NextResponse.json(
          { error: "Answer text must be between 25 and 6,000 characters." },
          { status: 400 }
        );
      }

      const legalDomain =
        typeof body.legalDomain === "string" && body.legalDomain.trim()
          ? body.legalDomain.trim()
          : "Constitutional Law";
      const difficulty =
        typeof body.difficulty === "string" && body.difficulty.trim()
          ? body.difficulty.trim()
          : "Intermediate";
      const solverMode = body.solverMode === "scenario" ? "scenario" : "independent";
      const overallScore =
        typeof body.overallScore === "number"
          ? Math.max(0, Math.min(100, Math.round(body.overallScore)))
          : 0;

      const { data, error } = await supabase
        .from("student_answers")
        .insert({
          user_id: ctx.user.id,
          law_domain: legalDomain,
          difficulty,
          selected_option: `logic_solver:${solverMode}`,
          is_correct: overallScore >= 60,
          scenario_title:
            typeof body.title === "string" ? body.title.trim().slice(0, 200) : "Independent Query",
          written_response: answerText,
          reasoning_notes:
            typeof body.scenarioRef === "string" && body.scenarioRef.trim()
              ? `Scenario ID: ${body.scenarioRef.trim()}`
              : "Independent Logic Solver submission",
          solver_mode: solverMode,
          overall_score: overallScore,
          evaluation_feedback:
            body.evaluation && typeof body.evaluation === "object" ? body.evaluation : null,
        })
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      return NextResponse.json({
        status: "success",
        savedEvaluation: data,
        message: "Evaluated submission saved to your learning history.",
      });
    }

    return NextResponse.json({ error: "Unsupported Logic Solver history action." }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save Logic Solver history.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
