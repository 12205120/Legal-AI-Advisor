import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../../lib/supabase/server";
import { getServerAuthContext } from "../../../../lib/auth/server-auth";
import { validateScenarioResponse } from "../../../../lib/scenario/schema";
import { checkRateLimit } from "../../../../lib/rate_limit";

export async function GET() {
  const ctx = await getServerAuthContext();

  if (!ctx.configured) {
    return NextResponse.json({
      configured: false,
      authenticated: false,
      scenarios: [],
      answers: [],
      message: "Supabase is not configured. Using browser-local history only.",
    });
  }

  if (!ctx.user || !ctx.profile) {
    return NextResponse.json({
      configured: true,
      authenticated: false,
      scenarios: [],
      answers: [],
      message: "Sign in via Profile to persist scenarios and answers to your Supabase account.",
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase unavailable." }, { status: 503 });
  }

  const [scenRes, ansRes] = await Promise.all([
    supabase
      .from("scenarios")
      .select("*")
      .eq("created_by", ctx.user.id)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("student_answers")
      .select("*")
      .eq("user_id", ctx.user.id)
      .order("answered_at", { ascending: false })
      .limit(25),
  ]);

  return NextResponse.json({
    configured: true,
    authenticated: true,
    scenarios: scenRes.data || [],
    answers: ansRes.data || [],
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();

  if (!ctx.configured) {
    return NextResponse.json(
      {
        status: "unconfigured",
        error: "Supabase is not configured. Connect Supabase to persist history to the cloud.",
      },
      { status: 503 }
    );
  }

  if (!ctx.user || !ctx.profile) {
    return NextResponse.json(
      {
        status: "unauthorized",
        error: "Please sign in under the Profile tab to save scenarios and answers to your account.",
      },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(`scenario-history:${ctx.user.id}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const { action, scenario, answerText } = body;

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase unavailable." }, { status: 503 });
    }

    if (action === "save_scenario") {
      const check = validateScenarioResponse(scenario);
      if (!check.ok) {
        return NextResponse.json(
          { error: "Invalid scenario payload: " + check.errors.join("; ") },
          { status: 400 }
        );
      }

      const s = check.data;
      const { data, error } = await supabase
        .from("scenarios")
        .insert({
          created_by: ctx.user.id,
          law_domain: s.legalDomain,
          case_title: s.title,
          court_name: s.court,
          accused_name: s.parties.respondentOrAccused,
          victim_name: s.parties.petitionerOrProsecution,
          statutory_sections: s.statutoryFocus.join("; "),
          summary: s.caseFacts,
          procedural_background: s.proceduralBackground,
          scenario_type: s.scenarioType,
          jurisdiction: s.jurisdiction,
          difficulty: s.difficulty,
          legal_issues: s.legalIssues,
          questions: s.questions,
          suggested_research_areas: s.suggestedResearchAreas,
          citations: s.citations,
          source_links: s.sourceLinks,
          is_hypothetical: s.isHypothetical,
          is_public: false,
          is_sample: false,
        })
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      return NextResponse.json({
        status: "success",
        message: "Scenario saved to your Supabase student history.",
        savedScenario: data,
      });
    }

    if (action === "submit_answer") {
      const check = validateScenarioResponse(scenario);
      if (!check.ok) {
        return NextResponse.json(
          { error: "Invalid scenario payload: " + check.errors.join("; ") },
          { status: 400 }
        );
      }
      const trimmedAnswer = typeof answerText === "string" ? answerText.trim() : "";
      if (trimmedAnswer.length < 20 || trimmedAnswer.length > 5000) {
        return NextResponse.json(
          {
            error:
              "Please write a legal analysis between 20 and 5,000 characters before submitting.",
          },
          { status: 400 }
        );
      }

      const s = check.data;
      const { data, error } = await supabase
        .from("student_answers")
        .insert({
          user_id: ctx.user.id,
          law_domain: s.legalDomain,
          difficulty: s.difficulty,
          selected_option: s.scenarioType,
          is_correct: true,
          scenario_title: s.title,
          written_response: trimmedAnswer,
          reasoning_notes: `Submitted for ${s.jurisdiction} (${s.scenarioType})`,
        })
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      return NextResponse.json({
        status: "success",
        message: "Your written legal answer has been saved to your student history.",
        savedAnswer: data,
      });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to persist history.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
