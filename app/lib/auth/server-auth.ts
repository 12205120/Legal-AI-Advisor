import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "../supabase/server";
import { isSupabaseConfigured } from "../supabase/config";

export type AppRole = "student" | "legal_trainee" | "advocate" | "judge" | "admin";
export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";

export interface UserProfile {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: AppRole;
  requested_role: Exclude<AppRole, "admin">;
  verification_status: VerificationStatus;
  university_id: string | null;
  college_name: string | null;
  registration_no: string | null;
  bar_council_id: string | null;
  judicial_id: string | null;
  verification_notes: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export function hasVerifiedProfessionalPrivilege(profile: UserProfile | null): boolean {
  if (!profile) return false;
  return (
    profile.verification_status === "verified" &&
    (profile.role === "advocate" || profile.role === "judge" || profile.role === "admin")
  );
}

export async function getServerAuthContext(): Promise<{
  configured: boolean;
  user: User | null;
  profile: UserProfile | null;
  error: string | null;
}> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      user: null,
      profile: null,
      error: "Supabase environment variables are not configured.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { configured: false, user: null, profile: null, error: "Supabase client unavailable." };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      configured: true,
      user: null,
      profile: null,
      error: authError?.message || null,
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError) {
    return {
      configured: true,
      user,
      profile: null,
      error: profileError.message,
    };
  }

  return {
    configured: true,
    user,
    profile: profile as UserProfile,
    error: null,
  };
}

export async function requireAuthenticatedUser(): Promise<
  | { ok: true; user: User; profile: UserProfile }
  | { ok: false; response: NextResponse }
> {
  const ctx = await getServerAuthContext();

  if (!ctx.configured) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          status: "unconfigured",
          error:
            "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable live persistence.",
        },
        { status: 503 }
      ),
    };
  }

  if (!ctx.user || !ctx.profile) {
    return {
      ok: false,
      response: NextResponse.json(
        { status: "unauthorized", error: "Authentication required. Please sign in." },
        { status: 401 }
      ),
    };
  }

  return { ok: true, user: ctx.user, profile: ctx.profile };
}

export async function requireRole(
  allowedRoles: AppRole[],
  requireVerifiedProfessional = false
): Promise<
  | { ok: true; user: User; profile: UserProfile }
  | { ok: false; response: NextResponse }
> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth;

  if (!allowedRoles.includes(auth.profile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          status: "forbidden",
          error:
            "Insufficient permissions. Professional Advocate or Judge privileges require credential verification.",
        },
        { status: 403 }
      ),
    };
  }

  if (requireVerifiedProfessional && !hasVerifiedProfessionalPrivilege(auth.profile)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          status: "forbidden",
          error:
            "Account verification is pending. Only verified Advocates, Judges, or Admins may access this action.",
        },
        { status: 403 }
      ),
    };
  }

  return auth;
}
