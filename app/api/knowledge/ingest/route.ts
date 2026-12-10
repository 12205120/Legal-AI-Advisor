import { NextResponse } from "next/server";
import { getServerAuthContext } from "../../../lib/auth/server-auth";
import { checkRateLimit } from "../../../lib/rate_limit";
import { ingestLegalDocument, validateIngestInput } from "../../../lib/knowledge_engine/ingest";

export async function POST(request: Request) {
  const ctx = await getServerAuthContext();

  // When Supabase auth is active, require signed-in session before ingesting to cloud DB
  if (ctx.configured && (!ctx.user || !ctx.profile)) {
    return NextResponse.json(
      {
        status: "unauthorized",
        error: "Please sign in under the Profile tab before ingesting documents for review.",
      },
      { status: 401 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for") || "local";
  const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
  const rateKey = ctx.user ? `knowledge-ingest:user:${ctx.user.id}` : `knowledge-ingest:ip:${clientIp}`;

  const rl = checkRateLimit(rateKey, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "rate_limited",
        error: `Ingestion rate limit exceeded. Wait ${rl.retryAfterSeconds} seconds.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let rawFields: Record<string, unknown> = {};
    let pdfBuffer: Buffer | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const getStr = (k: string) => {
        const val = form.get(k);
        return typeof val === "string" ? val : undefined;
      };

      const uploadedFile = form.get("file");
      let detectedFormat = getStr("sourceFormat") || "text";
      let rawHtml = getStr("rawHtml");
      let rawText = getStr("rawText");

      if (uploadedFile && typeof uploadedFile === "object" && "arrayBuffer" in uploadedFile) {
        const fileObj = uploadedFile as File;
        const arrayBuf = await fileObj.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        const lowerName = (fileObj.name || "").toLowerCase();

        if (lowerName.endsWith(".pdf") || fileObj.type === "application/pdf") {
          detectedFormat = "pdf";
          pdfBuffer = buf;
        } else if (
          lowerName.endsWith(".html") ||
          lowerName.endsWith(".htm") ||
          fileObj.type === "text/html"
        ) {
          detectedFormat = "html";
          rawHtml = buf.toString("utf8");
        } else {
          detectedFormat = "text";
          rawText = buf.toString("utf8");
        }
      }

      rawFields = {
        title: getStr("title"),
        issuingAuthority: getStr("issuingAuthority"),
        documentDate: getStr("documentDate"),
        jurisdiction: getStr("jurisdiction"),
        legalDomain: getStr("legalDomain"),
        legislationStatus: getStr("legislationStatus"),
        citation: getStr("citation"),
        supersededBy: getStr("supersededBy"),
        supersedes: getStr("supersedes"),
        sourceUrl: getStr("sourceUrl"),
        version: getStr("version") || "v1.0",
        sourceFormat: detectedFormat,
        rawHtml,
        rawText,
      };
    } else {
      const json = (await request.json()) as Record<string, unknown>;
      rawFields = json;
      if (json.sourceFormat === "pdf" && typeof json.pdfBase64 === "string") {
        pdfBuffer = Buffer.from(json.pdfBase64, "base64");
      }
    }

    const validation = validateIngestInput(rawFields);
    if (!validation.ok) {
      return NextResponse.json(
        { status: "invalid_input", error: validation.error },
        { status: 400 }
      );
    }

    const { document, storageTarget } = await ingestLegalDocument({
      ...validation.value,
      pdfBuffer,
      uploadedBy: ctx.user?.id ?? null,
    });

    return NextResponse.json({
      status: "success",
      storageTarget,
      message:
        "Document extracted and queued with verificationStatus='pending_review'. Admin review is required before it becomes searchable.",
      document: {
        id: document.id,
        title: document.title,
        issuingAuthority: document.issuingAuthority,
        documentDate: document.documentDate,
        jurisdiction: document.jurisdiction,
        legalDomain: document.legalDomain,
        legislationStatus: document.legislationStatus,
        sourceUrl: document.sourceUrl,
        version: document.version,
        sourceFormat: document.sourceFormat,
        verificationStatus: document.verificationStatus,
        chunkCount: document.chunks.length,
        chunksPreview: document.chunks.slice(0, 6).map((c) => ({
          chunkIndex: c.chunkIndex,
          sectionNumber: c.sectionNumber,
          paragraphNumber: c.paragraphNumber,
          heading: c.heading,
          content: c.content.slice(0, 240),
        })),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Document ingestion failed.";
    return NextResponse.json({ status: "error", error: message }, { status: 400 });
  }
}
