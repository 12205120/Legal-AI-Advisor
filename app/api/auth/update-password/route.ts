import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { isSupabaseConfigured } from "../../../lib/supabase/config";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { status: "unconfigured", error: "Supabase is not configured yet." },
      { status: 503 }
    );
  }

  try {
    const { password } = await request.json();
    if (!password || String(password).length < 8) {
      return NextResponse.json(
        { status: "error", error: "New password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { status: "error", error: "Supabase client unavailable." },
        { status: 500 }
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { status: "error", error: "Recovery session expired. Please request a new reset link." },
        { status: 401 }
      );
    }

    const { error } = await supabase.auth.updateUser({ password: String(password) });
    if (error) {
      return NextResponse.json({ status: "error", error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      status: "success",
      message: "Password updated successfully. You may now continue to your workspace.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update password.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
