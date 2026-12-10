import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";
import { isSupabaseConfigured } from "../../../lib/supabase/config";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { VERIFIED_INDIAN_CASES } from "../../../lib/scenario/verified_cases";
import { retrieveVerifiedAuthorities } from "../../../lib/logic_solver/knowledge_base";
import {
  evaluateStudentAnswer,
  generateProgressiveHint,
} from "../../../lib/logic_solver/engine";
import {
  type LogicSolverScenarioContext,
  validateHintResponse,
  validateLogicSolverRequest,
} from "../../../lib/logic_solver/schema";

async function hydrateScenarioContextById(
  scenarioId: string
): Promise<LogicSolverScenarioContext | undefined> {
  // 1. Check curated verified historical dataset first
  const localHist = VERIFIED_INDIAN_CASES.find((c) => c.id === scenarioId);
  if (localHist) {
    return {
      id: localHist.id,
      title: localHist.caseName,
      caseName: localHist.caseName,
      scenarioType: "historical",
      isHypothetical: false,
      jurisdiction: localHist.jurisdiction,
      legalDomain: localHist.legalDomain,
      difficulty: localHist.difficulty,
      proceduralBackground: localHist.proceduralBackground,
      caseFacts: localHist.caseFacts,
      legalIssues: localHist.legalIssues,
      questions: localHist.questions,
      statutoryFocus: localHist.statutoryFocus,
      citations: localHist.citations,
      sourceLinks: localHist.sourceLinks,
    };
  }

  // 2. Check Supabase verified_legal_cases or scenarios if configured
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data: verifiedRow } = await supabase
        .from("verified_legal_cases")
        .select("*")
        .eq("id", scenarioId)
        .eq("is_verified", true)
        .maybeSingle();

      if (verifiedRow) {
        return {
          id: verifiedRow.id,
          title: verifiedRow.case_name,
          caseName: verifiedRow.case_name,
          scenarioType: "historical",
          isHypothetical: false,
          jurisdiction: verifiedRow.jurisdiction,
          legalDomain: verifiedRow.legal_domain,
          difficulty: verifiedRow.difficulty,
          proceduralBackground: verifiedRow.procedural_background,
          caseFacts: verifiedRow.case_facts,
          legalIssues: Array.isArray(verifiedRow.legal_issues) ? verifiedRow.legal_issues : [],
          questions: Array.isArray(verifiedRow.questions) ? verifiedRow.questions : [],
          statutoryFocus: Array.isArray(verifiedRow.statutory_focus)
            ? verifiedRow.statutory_focus
            : [],
          citations: Array.isArray(verifiedRow.citations) ? verifiedRow.citations : [],
          sourceLinks: Array.isArray(verifiedRow.source_links) ? verifiedRow.source_links : [],
        };
      }
    }
  }

  return undefined;
}

export async function POST(request: Request) {
  const authCtx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = authCtx.user ? `logic-solver:user:${authCtx.user.id}` : `logic-solver:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Rate limit reached. Please wait ${rl.retryAfterSeconds} seconds before requesting further analysis.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  try {
    const body = await request.json();
    const parsed = validateLogicSolverRequest(body);
    if (!parsed.ok) {
      return NextResponse.json(
        { status: "invalid_input", error: parsed.error },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.mode === "scenario" && !input.scenarioContext && input.scenarioId) {
      input.scenarioContext = await hydrateScenarioContextById(input.scenarioId);
      if (input.scenarioContext) {
        input.legalDomain = input.legalDomain || input.scenarioContext.legalDomain;
        input.jurisdiction = input.jurisdiction || input.scenarioContext.jurisdiction;
      }
    }

    const authorities = await retrieveVerifiedAuthorities({
      queryText: `${input.questionOrFacts} ${input.studentAnswer || ""}`,
      legalDomain: input.legalDomain || input.scenarioContext?.legalDomain,
      scenarioContext: input.scenarioContext,
      limit: 5,
    });

    if (input.action === "hint") {
      const hintPayload = await generateProgressiveHint(input, authorities);
      if (!validateHintResponse(hintPayload)) {
        return NextResponse.json(
          { status: "validation_error", error: "Hint response failed anti-spoiler invariant check." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        status: "success",
        result: hintPayload,
        rateLimitRemaining: rl.remaining,
      });
    }

    const evaluationPayload = await evaluateStudentAnswer(input, authorities);
    return NextResponse.json({
      status: "success",
      result: evaluationPayload,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Logic Solver failed to process request.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
