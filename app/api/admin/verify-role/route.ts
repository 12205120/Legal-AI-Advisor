import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "../../../lib/supabase/admin";
import { isSupabaseAdminConfigured } from "../../../lib/supabase/config";
import { getServerAuthContext } from "../../../lib/auth/server-auth";

/**
 * Server-side professional role verification endpoint.
 * Guarded by either:
 * 1. An authenticated profile with verified role === 'admin', OR
 * 2. Server-only ADMIN_VERIFICATION_SECRET header (`x-admin-secret`).
 */
export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is not configured on the server." },
      { status: 503 }
    );
  }

  const secretHeader = request.headers.get("x-admin-secret");
  const serverSecret = process.env.ADMIN_VERIFICATION_SECRET?.trim();
  const hasValidSecret = Boolean(serverSecret && secretHeader && secretHeader === serverSecret);

  const ctx = await getServerAuthContext();
  const isAdminSession =
    ctx.profile?.role === "admin" && ctx.profile?.verification_status === "verified";

  if (!hasValidSecret && !isAdminSession) {
    return NextResponse.json(
      { error: "Forbidden: Admin privileges or valid verification secret required." },
      { status: 403 }
    );
  }

  try {
    const { request_id, user_id, decision, approved_role, review_notes } = await request.json();

    if (!user_id || !["verified", "rejected"].includes(decision)) {
      return NextResponse.json(
        { error: "user_id and decision ('verified' | 'rejected') are required." },
        { status: 400 }
      );
    }

    if (decision === "verified" && !["advocate", "judge"].includes(approved_role)) {
      return NextResponse.json(
        { error: "approved_role must be 'advocate' or 'judge' when approving." },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json({ error: "Admin client unavailable." }, { status: 503 });
    }

    const profileUpdate =
      decision === "verified"
        ? {
            role: approved_role,
            verification_status: "verified",
            verified_at: new Date().toISOString(),
            verified_by: ctx.user?.id || null,
            verification_notes: review_notes || "Verified by Nyaya AI review.",
          }
        : {
            role: "student",
            verification_status: "rejected",
            verification_notes: review_notes || "Verification request rejected.",
          };

    const { data: updatedProfile, error: profileError } = await admin
      .from("profiles")
      .update(profileUpdate)
      .eq("id", user_id)
      .select("*")
      .single();

    if (profileError) {
      return NextResponse.json({ error: profileError.message }, { status: 400 });
    }

    if (request_id) {
      await admin
        .from("role_verification_requests")
        .update({
          status: decision,
          reviewed_by: ctx.user?.id || null,
          review_notes: review_notes || null,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", request_id);
    }

    return NextResponse.json({
      status: "success",
      profile: updatedProfile,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to process verification.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
