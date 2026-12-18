import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { generateGuidedBailDraft } from "../../../lib/bail/engine";
import { checkRateLimit } from "../../../lib/rate_limit";
import { createServerSupabaseClient } from "../../../lib/supabase/server";

export async function GET() {
  const ctx = await getServerAuthContext();
  let cloudDrafts: unknown[] = [];

  if (ctx.configured && ctx.user && ctx.profile) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data } = await supabase
        .from("legal_documents")
        .select("id, title, applicant_name, bail_type, fir_number, created_at, updated_at")
        .eq("user_id", ctx.user.id)
        .eq("doc_type", "bail_application")
        .order("updated_at", { ascending: false })
        .limit(15);
      cloudDrafts = data || [];
    }
  }

  return NextResponse.json({
    status: "ready",
    configured: ctx.configured,
    authenticated: Boolean(ctx.user && ctx.profile),
    cloudDrafts,
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user ? `bail-draft:user:${ctx.user.id}` : `bail-draft:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Bail drafting rate limit exceeded. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const applicantName = typeof body.applicantName === "string" ? body.applicantName.trim() : "";
    const idNumber = typeof body.idNumber === "string" ? body.idNumber.trim() : "";
    const caseDescription =
      typeof body.caseDescription === "string" ? body.caseDescription.trim() : "";

    if (applicantName.length < 2 || idNumber.length < 2 || caseDescription.length < 15) {
      return NextResponse.json(
        {
          status: "invalid_input",
          error:
            "Applicant name, ID reference, and case description (at least 15 characters) are required.",
        },
        { status: 400 }
      );
    }

    const result = await generateGuidedBailDraft({
      applicantName: applicantName.slice(0, 120),
      idNumber: idNumber.slice(0, 80),
      firNumber: typeof body.firNumber === "string" ? body.firNumber.trim().slice(0, 80) : undefined,
      policeStation:
        typeof body.policeStation === "string" ? body.policeStation.trim().slice(0, 120) : undefined,
      charges: typeof body.charges === "string" ? body.charges.trim().slice(0, 200) : undefined,
      caseDescription: caseDescription.slice(0, 4000),
      selectedGrounds: Array.isArray(body.selectedGrounds)
        ? body.selectedGrounds.filter((g): g is string => typeof g === "string").slice(0, 10)
        : [],
      incidentDate:
        typeof body.incidentDate === "string" ? body.incidentDate.trim().slice(0, 20) : undefined,
    });

    let savedToCloud = false;
    if (body.saveToCloud === true && ctx.configured && ctx.user && ctx.profile) {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const { error } = await supabase.from("legal_documents").insert({
          user_id: ctx.user.id,
          doc_type: "bail_application",
          title: `Bail Draft — ${applicantName.slice(0, 80)} (${result.bailType})`,
          applicant_name: applicantName.slice(0, 120),
          id_reference: idNumber.slice(0, 80),
          fir_number: typeof body.firNumber === "string" ? body.firNumber.trim().slice(0, 80) : null,
          police_station:
            typeof body.policeStation === "string"
              ? body.policeStation.trim().slice(0, 120)
              : null,
          charges: typeof body.charges === "string" ? body.charges.trim().slice(0, 200) : null,
          bail_type: result.bailType,
          rationale: result.reason,
          content: result.draftTemplate,
          metadata: {
            verifiedReferences: result.verifiedReferences,
            temporalNotes: result.temporalNotes,
          },
        });
        if (!error) savedToCloud = true;
      }
    }

    return NextResponse.json({
      status: "success",
      ...result,
      savedToCloud,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to generate bail draft.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
