import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { isSupabaseConfigured } from "../../../lib/supabase/config";

export async function POST() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ status: "success", message: "Local session cleared." });
  }

  try {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    return NextResponse.json({ status: "success", message: "Signed out successfully." });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Logout failed.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
