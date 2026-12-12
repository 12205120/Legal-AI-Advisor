import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../lib/auth/server-auth";
import { checkRateLimit } from "../../lib/rate_limit";
import { createServerSupabaseClient } from "../../lib/supabase/server";
import { resolveLegalMapping } from "../../lib/mapper/engine";
import {
  MAPPING_CLASSIFICATIONS,
  NEW_LEGISLATIONS,
  OLD_LEGISLATIONS,
  UNAVAILABLE_MAPPING_MESSAGE,
  VALID_PAIRS,
  VERIFIED_LEGAL_MAPPINGS,
  type NewLegislationCode,
  type OldLegislationCode,
} from "../../lib/mapper/verified_mappings";

const OLD_CODES = new Set<OldLegislationCode>(OLD_LEGISLATIONS.map((x) => x.id));
const NEW_CODES = new Set<NewLegislationCode>(NEW_LEGISLATIONS.map((x) => x.id));

export async function GET() {
  const ctx = await getServerAuthContext();
  let cloudHistory: unknown[] = [];

  if (ctx.configured && ctx.user && ctx.profile) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data } = await supabase
        .from("conversations")
        .select("id, title, messages, created_at, updated_at")
        .eq("user_id", ctx.user.id)
        .eq("module", "mapper")
        .order("updated_at", { ascending: false })
        .limit(20);
      cloudHistory = data || [];
    }
  }

  return NextResponse.json({
    status: "ready",
    oldLegislations: OLD_LEGISLATIONS,
    newLegislations: NEW_LEGISLATIONS,
    classifications: MAPPING_CLASSIFICATIONS,
    unavailableMessage: UNAVAILABLE_MAPPING_MESSAGE,
    verifiedIndex: VERIFIED_LEGAL_MAPPINGS.map((m) => ({
      id: m.id,
      oldCode: m.oldCode,
      newCode: m.newCode,
      oldSection: m.oldSection,
      newSection: m.newSection,
      oldTitle: m.oldTitle,
      classification: m.classification,
    })),
    configured: ctx.configured,
    authenticated: Boolean(ctx.user && ctx.profile),
    cloudHistory,
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user ? `mapper:user:${ctx.user.id}` : `mapper:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Mapper rate limit reached. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const oldCode = String(body.oldCode || "").trim() as OldLegislationCode;
    const newCode = String(body.newCode || "").trim() as NewLegislationCode;
    const sectionQuery = typeof body.sectionQuery === "string" ? body.sectionQuery.trim() : "";

    if (!OLD_CODES.has(oldCode)) {
      return NextResponse.json(
        { status: "invalid_input", error: "Select a valid old statute (IPC, CrPC, or IEA)." },
        { status: 400 }
      );
    }
    if (!NEW_CODES.has(newCode)) {
      return NextResponse.json(
        { status: "invalid_input", error: "Select a valid new statute (BNS, BNSS, or BSA)." },
        { status: 400 }
      );
    }
    if (VALID_PAIRS[oldCode] !== newCode) {
      return NextResponse.json(
        {
          status: "invalid_input",
          error: `${oldCode} maps only to ${VALID_PAIRS[oldCode]}, not ${newCode}.`,
        },
        { status: 400 }
      );
    }
    if (!sectionQuery || sectionQuery.length > 120) {
      return NextResponse.json(
        {
          status: "invalid_input",
          error: "Enter a section number or offence/provision keyword (1–120 characters).",
        },
        { status: 400 }
      );
    }

    const result = await resolveLegalMapping({ oldCode, newCode, sectionQuery });

    // Optional authenticated search history logging into Supabase `conversations`
    let savedToCloud = false;
    if (body.saveHistory === true && ctx.configured && ctx.user && ctx.profile) {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const title = `${oldCode} ${sectionQuery} → ${newCode} (${
          result.found && result.mapping ? result.mapping.classification : "Unverified"
        })`;
        const { error: insertErr } = await supabase.from("conversations").insert({
          user_id: ctx.user.id,
          module: "mapper",
          title: title.slice(0, 180),
          messages: [
            {
              oldCode,
              newCode,
              sectionQuery,
              found: result.found,
              classification: result.mapping?.classification || null,
              oldSection: result.mapping?.oldSection || null,
              newSection: result.mapping?.newSection || null,
              sourceSectionRef: result.mapping?.sourceSectionRef || null,
              timestamp: new Date().toISOString(),
            },
          ],
        });
        if (!insertErr) savedToCloud = true;
      }
    }

    return NextResponse.json({
      status: "success",
      result,
      savedToCloud,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Mapper request failed.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
