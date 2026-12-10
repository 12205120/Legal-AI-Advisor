import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";
import {
  KNOWLEDGE_DOMAINS,
  KNOWLEDGE_JURISDICTIONS,
} from "../../../lib/knowledge_engine/types";
import { answerLegalQueryWithCitations } from "../../../lib/knowledge_engine/qa";
import { CURATED_KNOWLEDGE_DOCUMENTS } from "../../../lib/knowledge_engine/curated_dataset";

export async function GET() {
  return NextResponse.json({
    status: "ready",
    jurisdictions: KNOWLEDGE_JURISDICTIONS,
    domains: KNOWLEDGE_DOMAINS,
    curatedDocumentCount: CURATED_KNOWLEDGE_DOCUMENTS.length,
    curatedDocuments: CURATED_KNOWLEDGE_DOCUMENTS.map((d) => ({
      id: d.id,
      title: d.title,
      issuingAuthority: d.issuingAuthority,
      documentDate: d.documentDate,
      jurisdiction: d.jurisdiction,
      legalDomain: d.legalDomain,
      legislationStatus: d.legislationStatus,
      citation: d.citation,
      supersededBy: d.supersededBy,
      sourceUrl: d.sourceUrl,
      version: d.version,
      verificationStatus: d.verificationStatus,
      chunkCount: d.chunks.length,
    })),
  });
}

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();
  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user ? `knowledge-search:user:${ctx.user.id}` : `knowledge-search:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Search rate limit reached. Please wait ${rl.retryAfterSeconds} seconds.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  try {
    const body = await request.json();
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (query.length < 2 || query.length > 500) {
      return NextResponse.json(
        { status: "invalid_input", error: "Search query must be between 2 and 500 characters." },
        { status: 400 }
      );
    }

    const result = await answerLegalQueryWithCitations({
      query,
      jurisdiction: typeof body.jurisdiction === "string" ? body.jurisdiction.trim() : undefined,
      legalDomain: typeof body.legalDomain === "string" ? body.legalDomain.trim() : undefined,
      includeHistorical:
        typeof body.includeHistorical === "boolean" ? body.includeHistorical : true,
      limit: typeof body.limit === "number" ? body.limit : 6,
    });

    return NextResponse.json({
      status: "success",
      result,
      rateLimitRemaining: rl.remaining,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to search Legal Knowledge Engine.";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
