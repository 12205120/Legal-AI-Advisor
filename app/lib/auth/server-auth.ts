import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "../supabase/server";
import { getSupabasePublicConfig } from "../supabase/config";

export type AppRole = "student" | "legal_trainee" | "advocate" | "judge" | "admin";
export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";
export type SupabaseConnectionState =
  | "configuration_missing"
  | "connection_error"
  | "authentication_required"
  | "connected";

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
  connected: boolean;
  connectionState: SupabaseConnectionState;
  user: User | null;
  profile: UserProfile | null;
  error: string | null;
}> {
  const pubCfg = getSupabasePublicConfig();
  if (!pubCfg.configured) {
    return {
      configured: false,
      connected: false,
      connectionState: "configuration_missing",
      user: null,
      profile: null,
      error: pubCfg.configError || "Supabase environment variables are not configured.",
    };
  }

  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return {
        configured: true,
        connected: false,
        connectionState: "connection_error",
        user: null,
        profile: null,
        error: "Supabase client could not be initialized.",
      };
    }

    // Verify live reachability of the Supabase database & key (safe public read under RLS)
    const { error: pingError } = await supabase
      .from("universities")
      .select("id", { head: true, count: "exact" })
      .limit(1);

    if (pingError) {
      return {
        configured: true,
        connected: false,
        connectionState: "connection_error",
        user: null,
        profile: null,
        error: `Supabase database unreachable: ${pingError.message}`,
      };
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        configured: true,
        connected: true,
        connectionState: "authentication_required",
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

    if (profileError || !profile) {
      return {
        configured: true,
        connected: true,
        connectionState: "connection_error",
        user,
        profile: null,
        error: profileError?.message || "Authenticated user profile row could not be loaded.",
      };
    }

    return {
      configured: true,
      connected: true,
      connectionState: "connected",
      user,
      profile: profile as UserProfile,
      error: null,
    };
  } catch (err: unknown) {
    return {
      configured: true,
      connected: false,
      connectionState: "connection_error",
      user: null,
      profile: null,
      error: err instanceof Error ? err.message : "Failed to connect to Supabase.",
    };
  }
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

  if (!ctx.connected) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          status: "connection_error",
          error:
            ctx.error ||
            "Supabase credentials are configured, but the live database connection could not be verified.",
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
