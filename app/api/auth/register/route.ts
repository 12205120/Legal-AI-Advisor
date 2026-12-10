import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { createAdminSupabaseClient } from "../../../lib/supabase/admin";
import { isSupabaseConfigured } from "../../../lib/supabase/config";

const ALLOWED_SIGNUP_ROLES = ["student", "legal_trainee", "advocate", "judge"] as const;
type SignupRole = (typeof ALLOWED_SIGNUP_ROLES)[number];

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        status: "unconfigured",
        error:
          "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to register live accounts, or switch to Demo Mode.",
      },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const {
      email,
      password,
      first_name,
      last_name,
      role,
      college,
      registration_no,
      govt_id,
      judicial_id,
    } = body;

    if (!email || !password || String(password).length < 8) {
      return NextResponse.json(
        {
          status: "error",
          error: "A valid email and a password of at least 8 characters are required.",
        },
        { status: 400 }
      );
    }

    const requestedRole: SignupRole = ALLOWED_SIGNUP_ROLES.includes(role)
      ? role
      : "student";

    // Professional roles MUST supply a credential ID and remain pending until verified
    if (requestedRole === "advocate" && !String(govt_id || "").trim()) {
      return NextResponse.json(
        { status: "error", error: "Bar Council Enrollment ID is required to apply as an Advocate." },
        { status: 400 }
      );
    }
    if (requestedRole === "judge" && !String(judicial_id || "").trim()) {
      return NextResponse.json(
        { status: "error", error: "Judicial Officer ID is required to apply as a Judge." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { status: "error", error: "Supabase client could not be initialized." },
        { status: 500 }
      );
    }

    const origin = new URL(request.url).origin;

    const { data, error } = await supabase.auth.signUp({
      email: String(email).trim().toLowerCase(),
      password: String(password),
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=/`,
        data: {
          first_name: String(first_name || "").trim(),
          last_name: String(last_name || "").trim(),
          requested_role: requestedRole,
          college_name: college ? String(college).trim() : null,
          registration_no: registration_no ? String(registration_no).trim() : null,
          bar_council_id: govt_id ? String(govt_id).trim() : null,
          judicial_id: judicial_id ? String(judicial_id).trim() : null,
        },
      },
    });

    if (error) {
      return NextResponse.json(
        { status: "error", error: error.message },
        { status: error.status || 400 }
      );
    }

    // Queue separate verification request for advocate/judge without granting professional privileges yet
    if (data.user && (requestedRole === "advocate" || requestedRole === "judge")) {
      const admin = createAdminSupabaseClient();
      const dbClient = admin || supabase;
      await dbClient.from("role_verification_requests").insert({
        user_id: data.user.id,
        requested_role: requestedRole,
        credential_id:
          requestedRole === "advocate"
            ? String(govt_id).trim()
            : String(judicial_id).trim(),
        issuing_authority:
          requestedRole === "advocate" ? "Bar Council of India / State Bar" : "High Court / Judicial Registry",
        supporting_notes: "Submitted during registration; awaiting manual verification.",
        status: "pending",
      });
    }

    const requiresEmailConfirmation = !data.session;
    const assignedRole = requestedRole === "legal_trainee" ? "legal_trainee" : "student";

    return NextResponse.json({
      status: "success",
      requiresEmailConfirmation,
      assignedRole,
      requestedRole,
      verificationStatus:
        requestedRole === "advocate" || requestedRole === "judge" ? "pending" : "unverified",
      message: requiresEmailConfirmation
        ? "Account created. Please check your email to confirm your address before signing in."
        : "Account created and signed in.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Registration failed.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
