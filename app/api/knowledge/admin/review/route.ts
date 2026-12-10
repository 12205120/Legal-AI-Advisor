import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../../lib/auth/server-auth";
import {
  listKnowledgeDocumentsForReview,
  reviewIngestedDocument,
} from "../../../../lib/knowledge_engine/ingest";
import type { KnowledgeVerificationStatus } from "../../../../lib/knowledge_engine/types";

async function authorizeAdminReview(request: Request): Promise<{
  authorized: boolean;
  reviewerId: string | null;
}> {
  const secretHeader = request.headers.get("x-admin-secret");
  const serverSecret = process.env.ADMIN_VERIFICATION_SECRET?.trim();
  const hasValidSecret = Boolean(serverSecret && secretHeader && secretHeader === serverSecret);

  const ctx = await getServerAuthContext();
  const isAdminSession =
    ctx.profile?.role === "admin" && ctx.profile?.verification_status === "verified";

  if (hasValidSecret || isAdminSession) {
    return { authorized: true, reviewerId: ctx.user?.id ?? null };
  }
  return { authorized: false, reviewerId: null };
}

export async function GET(request: Request) {
  const auth = await authorizeAdminReview(request);
  if (!auth.authorized) {
    return NextResponse.json(
      {
        status: "forbidden",
        error: "Admin privileges or valid x-admin-secret header required to review knowledge uploads.",
      },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawStatus = searchParams.get("status") as KnowledgeVerificationStatus | null;
  const statusFilter =
    rawStatus && ["pending_review", "verified", "rejected"].includes(rawStatus)
      ? rawStatus
      : undefined;

  const documents = await listKnowledgeDocumentsForReview(statusFilter);
  return NextResponse.json({
    status: "success",
    documents: documents.map((d) => ({
      id: d.id,
      title: d.title,
      issuingAuthority: d.issuingAuthority,
      documentDate: d.documentDate,
      jurisdiction: d.jurisdiction,
      legalDomain: d.legalDomain,
      legislationStatus: d.legislationStatus,
      citation: d.citation,
      sourceUrl: d.sourceUrl,
      version: d.version,
      sourceFormat: d.sourceFormat,
      verificationStatus: d.verificationStatus,
      reviewNotes: d.reviewNotes,
      createdAt: d.createdAt,
      reviewedAt: d.reviewedAt,
      chunkCount: d.chunks.length,
    })),
  });
}

export async function POST(request: Request) {
  const auth = await authorizeAdminReview(request);
  if (!auth.authorized) {
    return NextResponse.json(
      {
        status: "forbidden",
        error: "Admin privileges or valid x-admin-secret header required to verify or reject documents.",
      },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const documentId = typeof body.documentId === "string" ? body.documentId.trim() : "";
    const decision = body.decision;
    const reviewNotes = typeof body.reviewNotes === "string" ? body.reviewNotes.trim() : undefined;

    if (!documentId || (decision !== "verified" && decision !== "rejected")) {
      return NextResponse.json(
        {
          status: "invalid_input",
          error: "documentId and decision ('verified' | 'rejected') are required.",
        },
        { status: 400 }
      );
    }

    const updated = await reviewIngestedDocument({
      documentId,
      decision,
      reviewNotes,
      reviewerId: auth.reviewerId,
    });

    if (!updated) {
      return NextResponse.json(
        { status: "not_found", error: "Uploaded knowledge document not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      status: "success",
      message:
        decision === "verified"
          ? "Document approved and published to the verified Legal Knowledge Engine."
          : "Document marked as rejected and excluded from verified legal retrieval.",
      document: {
        id: updated.id,
        title: updated.title,
        verificationStatus: updated.verificationStatus,
        reviewNotes: updated.reviewNotes,
        reviewedAt: updated.reviewedAt,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to review document.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
