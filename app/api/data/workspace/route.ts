import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../lib/supabase/server";
import { requireAuthenticatedUser } from "../../../lib/auth/server-auth";
import { DEMO_SAMPLE_RECORDS } from "../../../lib/demo_data";

const ALLOWED_TABLES = [
  "universities",
  "scenarios",
  "assessments",
  "student_answers",
  "legal_documents",
  "conversations",
  "courtroom_sessions",
] as const;

type WorkspaceTable = (typeof ALLOWED_TABLES)[number];

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const table = searchParams.get("table") as WorkspaceTable | null;
  const demo = searchParams.get("demo") === "true";

  if (demo) {
    return NextResponse.json({
      status: "demo",
      isSampleData: true,
      message: "Sample records returned for Demo Mode (not persisted to Supabase).",
      data: DEMO_SAMPLE_RECORDS,
    });
  }

  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase unavailable." }, { status: 503 });
  }

  if (table && !ALLOWED_TABLES.includes(table)) {
    return NextResponse.json({ error: "Invalid table requested." }, { status: 400 });
  }

  if (table) {
    const { data, error } = await supabase.from(table).select("*").limit(50);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ status: "success", table, data: data || [] });
  }

  const [docsRes, answersRes, convRes, sessionsRes] = await Promise.all([
    supabase.from("legal_documents").select("id, title, doc_type, bail_type, created_at").limit(20),
    supabase.from("student_answers").select("id, law_domain, difficulty, is_correct, answered_at").limit(20),
    supabase.from("conversations").select("id, module, title, updated_at").limit(20),
    supabase.from("courtroom_sessions").select("id, session_code, law_domain, status, created_at").limit(20),
  ]);

  return NextResponse.json({
    status: "success",
    profile: auth.profile,
    legal_documents: docsRes.data || [],
    student_answers: answersRes.data || [],
    conversations: convRes.data || [],
    courtroom_sessions: sessionsRes.data || [],
  });
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { table, record } = body as { table: WorkspaceTable; record: Record<string, unknown> };

    if (!table || !ALLOWED_TABLES.includes(table) || table === "universities") {
      return NextResponse.json(
        { error: "Invalid or read-only table specified." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase unavailable." }, { status: 503 });
    }

    const payload: Record<string, unknown> = { ...record };
    if (table === "scenarios" || table === "assessments") {
      payload.created_by = auth.user.id;
    } else if (table === "courtroom_sessions") {
      payload.host_user_id = auth.user.id;
    } else {
      payload.user_id = auth.user.id;
    }

    const { data, error } = await supabase.from(table).insert(payload).select("*").single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ status: "success", data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save workspace record.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
