import { NextResponse } from "next/server";
import { checkRateLimit } from "../../../lib/rate_limit";
import {
  validateScenarioRequest,
  validateScenarioResponse,
} from "../../../lib/scenario/schema";
import {
  findVerifiedHistoricalCase,
  toValidatedHistoricalScenario,
  type VerifiedCaseRecord,
} from "../../../lib/scenario/verified_cases";
import { generateServerHypotheticalScenario } from "../../../lib/scenario/hypothetical_engine";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { isSupabaseConfigured } from "../../../lib/supabase/config";
import { getServerAuthContext } from "../../../lib/auth/server-auth";

export async function POST(request: Request) {
  const authCtx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = authCtx.user ? `scenario:user:${authCtx.user.id}` : `scenario:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Rate limit reached. Please wait ${rl.retryAfterSeconds} seconds before generating another scenario.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  try {
    const body = await request.json();
    const parsed = validateScenarioRequest(body);
    if (!parsed.ok) {
      return NextResponse.json(
        { status: "invalid_input", error: parsed.error },
        { status: 400 }
      );
    }

    const input = parsed.data;

    // 1. HISTORICAL CASE-BASED LEARNING (Verified DB only — never LLM-fabricated)
    if (input.scenarioType === "historical") {
      let dbMatch: VerifiedCaseRecord | null = null;
      let note: string | undefined;

      if (isSupabaseConfigured()) {
        const supabase = await createServerSupabaseClient();
        if (supabase) {
          const { data: rows } = await supabase
            .from("verified_legal_cases")
            .select("*")
            .eq("is_verified", true)
            .eq("legal_domain", input.legalDomain);

          if (rows && rows.length > 0) {
            const excluded = new Set(input.excludeIds || []);
            const available = rows.filter((r) => !excluded.has(r.id));
            const picked =
              available.find(
                (r) => r.difficulty === input.difficulty && r.jurisdiction === input.jurisdiction
              ) ||
              available.find((r) => r.difficulty === input.difficulty) ||
              available[0] ||
              rows[0];

            if (picked) {
              dbMatch = {
                id: picked.id,
                caseName: picked.case_name,
                court: picked.court,
                jurisdiction: picked.jurisdiction,
                legalDomain: picked.legal_domain,
                difficulty: picked.difficulty,
                decisionDate: picked.decision_date,
                citations: picked.citations,
                sourceLinks: picked.source_links,
                parties: picked.parties,
                proceduralBackground: picked.procedural_background,
                caseFacts: picked.case_facts,
                legalIssues: picked.legal_issues,
                questions: picked.questions,
                suggestedResearchAreas: picked.suggested_research_areas,
                statutoryFocus: picked.statutory_focus,
              };
            }
          }
        }
      }

      if (!dbMatch) {
        const localResult = findVerifiedHistoricalCase(input);
        dbMatch = localResult.match;
        note = localResult.note;
      }

      if (!dbMatch) {
        return NextResponse.json(
          {
            status: "not_found",
            error: `No verified historical judgment is currently indexed for ${input.legalDomain}. Switch to Original Hypothetical Scenario or select another legal domain.`,
          },
          { status: 404 }
        );
      }

      const scenario = toValidatedHistoricalScenario(dbMatch);
      const validated = validateScenarioResponse(scenario);
      if (!validated.ok) {
        return NextResponse.json(
          { status: "validation_error", error: validated.errors.join("; ") },
          { status: 500 }
        );
      }

      return NextResponse.json({
        status: "success",
        scenario: validated.data,
        note,
        rateLimitRemaining: rl.remaining,
      });
    }

    // 2. ORIGINAL HYPOTHETICAL SCENARIO (Server-side AI + strict schema validation)
    const hypothetical = await generateServerHypotheticalScenario(input);
    const validated = validateScenarioResponse(hypothetical);
    if (!validated.ok) {
      return NextResponse.json(
        {
          status: "validation_error",
          error: "Generated scenario failed schema validation: " + validated.errors.join("; "),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "success",
      scenario: validated.data,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to generate scenario.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
