import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { isSupabaseConfigured } from "../../../lib/supabase/config";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        status: "unconfigured",
        error: "Supabase is not configured yet. Password recovery requires a live Supabase project.",
      },
      { status: 503 }
    );
  }

  try {
    const { email } = await request.json();
    if (!email || !String(email).includes("@")) {
      return NextResponse.json(
        { status: "error", error: "Please provide a valid email address." },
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
    const { error } = await supabase.auth.resetPasswordForEmail(
      String(email).trim().toLowerCase(),
      {
        redirectTo: `${origin}/auth/callback?next=/auth/reset-password`,
      }
    );

    if (error) {
      return NextResponse.json({ status: "error", error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      status: "success",
      message: "If an account exists for that email, a password recovery link has been sent.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Password recovery request failed.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
