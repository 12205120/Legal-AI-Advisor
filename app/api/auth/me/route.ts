import { NextResponse } from "next/server";
import {
  getServerAuthContext,
  hasVerifiedProfessionalPrivilege,
  requireAuthenticatedUser,
} from "../../../lib/auth/server-auth";
import { createServerSupabaseClient } from "../../../lib/supabase/server";

export async function GET() {
  const ctx = await getServerAuthContext();

  if (ctx.connectionState === "configuration_missing") {
    return NextResponse.json({
      configured: false,
      connected: false,
      connectionState: "configuration_missing",
      authenticated: false,
      user: null,
      profile: null,
      verifiedProfessional: false,
      message: ctx.error || "Supabase environment variables are not configured.",
    });
  }

  if (ctx.connectionState === "connection_error") {
    return NextResponse.json({
      configured: true,
      connected: false,
      connectionState: "connection_error",
      authenticated: false,
      user: null,
      profile: null,
      verifiedProfessional: false,
      message:
        ctx.error ||
        "Supabase credentials exist, but the live database or auth service could not be reached.",
    });
  }

  if (!ctx.user || !ctx.profile) {
    return NextResponse.json({
      configured: true,
      connected: true,
      connectionState: "authentication_required",
      authenticated: false,
      user: null,
      profile: null,
      verifiedProfessional: false,
      message: "Supabase connected. Sign in or create an account to continue.",
    });
  }

  return NextResponse.json({
    configured: true,
    connected: true,
    connectionState: "connected",
    authenticated: true,
    user: { id: ctx.user.id, email: ctx.user.email },
    profile: ctx.profile,
    verifiedProfessional: hasVerifiedProfessionalPrivilege(ctx.profile),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const cleanOptional = (val: unknown, maxLen: number): string | null | undefined => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = String(val).trim();
      return trimmed.length > 0 ? trimmed.slice(0, maxLen) : null;
    };

    const firstName =
      typeof body.first_name === "string" ? body.first_name.trim().slice(0, 80) : undefined;
    const lastName =
      typeof body.last_name === "string" ? body.last_name.trim().slice(0, 80) : undefined;
    const collegeName = cleanOptional(body.college_name, 160);
    const registrationNo = cleanOptional(body.registration_no, 80);

    if (firstName !== undefined && firstName.length === 0) {
      return NextResponse.json(
        { status: "error", error: "First name cannot be blank." },
        { status: 400 }
      );
    }

    const updates: Record<string, string | null> = {};
    if (firstName !== undefined) updates.first_name = firstName;
    if (lastName !== undefined) updates.last_name = lastName;
    if (collegeName !== undefined) updates.college_name = collegeName;
    if (registrationNo !== undefined) updates.registration_no = registrationNo;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { status: "error", error: "No editable profile fields provided." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { status: "error", error: "Supabase client unavailable." },
        { status: 503 }
      );
    }

    const { data: updatedProfile, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", auth.user.id)
      .select("*")
      .single();

    if (error || !updatedProfile) {
      return NextResponse.json(
        { status: "error", error: error?.message || "Failed to update profile." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      status: "success",
      profile: updatedProfile,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Profile update failed.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
