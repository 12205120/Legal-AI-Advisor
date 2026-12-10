import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { requireAuthenticatedUser } from "../../../lib/auth/server-auth";

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase unavailable." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("role_verification_requests")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ status: "success", requests: data || [] });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { requested_role, credential_id, issuing_authority, supporting_notes } = body;

    if (requested_role !== "advocate" && requested_role !== "judge") {
      return NextResponse.json(
        { error: "Verification requests are only required for Advocate or Judge roles." },
        { status: 400 }
      );
    }

    if (!String(credential_id || "").trim() || !String(issuing_authority || "").trim()) {
      return NextResponse.json(
        { error: "Credential ID and issuing authority are required." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase unavailable." }, { status: 503 });
    }

    const { data, error } = await supabase
      .from("role_verification_requests")
      .insert({
        user_id: auth.user.id,
        requested_role,
        credential_id: String(credential_id).trim(),
        issuing_authority: String(issuing_authority).trim(),
        supporting_notes: supporting_notes ? String(supporting_notes).trim() : null,
        status: "pending",
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      status: "success",
      message:
        "Credential verification submitted. Professional privileges remain disabled until reviewed.",
      request: data,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Verification request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
