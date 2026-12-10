import assert from "node:assert/strict";
import { jsPDF } from "jspdf";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3012";
const ADMIN_SECRET = process.env.ADMIN_VERIFICATION_SECRET || "";

async function postJson(path, body, headers = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json };
}

function buildRealLegalPdfBuffer() {
  const doc = new jsPDF();
  doc.text("Digital Personal Data Protection Act, 2023 (Act No. 22 of 2023)", 15, 20);
  doc.text("Section 4 Grounds for processing personal data", 15, 35);
  doc.text(
    "A person may process personal data only for a lawful purpose after obtaining consent or for legitimate uses.",
    15,
    45
  );
  doc.text("Section 6 Consent notice and withdrawal safeguards", 15, 65);
  doc.text(
    "[1] Every request for consent shall be accompanied by an itemized notice specifying the data and purpose.",
    15,
    75
  );
  return Buffer.from(doc.output("arraybuffer"));
}

async function run() {
  console.log(`Testing Nyaya AI Legal Knowledge Engine against ${BASE_URL}...`);
  assert.ok(ADMIN_SECRET.length >= 8, "ADMIN_VERIFICATION_SECRET env var must be set for admin review test");

  // 1. Curated verified dataset metadata check
  const metaRes = await fetch(`${BASE_URL}/api/knowledge/search`);
  assert.equal(metaRes.status, 200);
  const meta = await metaRes.json();
  assert.ok(meta.curatedDocumentCount >= 14, "Expected Constitution, BNS, BNSS, BSA, historical codes & judgments");
  console.log(`PASS [1/8]: Curated catalog loaded (${meta.curatedDocumentCount} verified starter records)`);

  // 2. Verified retrieval combining Current Legislation + Verified Judicial Precedent
  const search1 = await postJson(
    "/api/knowledge/search",
    {
      query: "arrest without warrant notice BNSS Section 35 Arnesh Kumar",
      includeHistorical: true,
    },
    { "x-forwarded-for": "198.51.100.151" }
  );
  assert.equal(search1.status, 200);
  const res1 = search1.json.result;
  assert.equal(res1.authorityFound, true);
  assert.ok(
    res1.currentLegislationCitations.some((m) => m.title.includes("Bharatiya Nagarik Suraksha Sanhita")),
    "Must retrieve BNSS 2023 under currentLegislationCitations"
  );
  assert.ok(
    res1.judicialPrecedentCitations.some(
      (m) =>
        m.title.includes("Arnesh Kumar") &&
        m.documentDate === "2014-07-02" &&
        m.sourceUrl.includes("indiankanoon.org/doc/787495")
    ),
    "Must cite verified Arnesh Kumar precedent with date and source URL"
  );
  console.log("PASS [2/8]: Hybrid retrieval returned BNSS § 35 (current) + Arnesh Kumar (verified precedent)");

  // 3. Explicit distinction between Current Legislation and Historical/Repealed Legislation
  const search2 = await postJson(
    "/api/knowledge/search",
    {
      query: "murder punishment BNS Section 103 vs IPC Section 302",
      includeHistorical: true,
    },
    { "x-forwarded-for": "198.51.100.152" }
  );
  assert.equal(search2.status, 200);
  const res2 = search2.json.result;
  assert.equal(res2.authorityFound, true);
  assert.ok(res2.currentLegislationCitations.length > 0, "Expected current BNS citation");
  assert.ok(
    res2.historicalLegislationCitations.some(
      (m) => m.title.includes("Indian Penal Code") && m.supersededBy?.includes("Bharatiya Nyaya Sanhita")
    ),
    "Expected IPC 1860 classified explicitly under historicalLegislationCitations with supersededBy"
  );
  console.log("PASS [3/8]: Current (BNS 103) vs Historical (IPC 302) distinction enforced");

  // 4. Explicit "No Reliable Authority Found" guard (Zero hallucination)
  const searchNone = await postJson(
    "/api/knowledge/search",
    {
      query: "Martian orbital mineral extraction customs tariff code 998Z",
      includeHistorical: true,
    },
    { "x-forwarded-for": "198.51.100.153" }
  );
  assert.equal(searchNone.status, 200);
  assert.equal(searchNone.json.result.authorityFound, false);
  assert.equal(searchNone.json.result.allMatches.length, 0);
  assert.match(searchNone.json.result.answer, /No reliable verified authority was found/i);
  console.log("PASS [4/8]: Unmatched query returned explicit 'No reliable verified authority' response");

  // 5. HTML Document Ingestion Pipeline (must default strictly to pending_review)
  const sampleHtml = `
    <html><body>
      <script>alert("ignore")</script>
      <h1>The Arbitration and Conciliation Act, 1996</h1>
      <section>
        <h2>Section 11. Appointment of arbitrators</h2>
        <p>Where parties fail to agree on an arbitrator within thirty days, the Supreme Court or High Court may make an appointment.</p>
      </section>
      <p>[1] Expeditious disposal of Section 11 petitions is essential for commercial certainty.</p>
    </body></html>
  `;
  const htmlIngest = await postJson("/api/knowledge/ingest", {
    title: "Arbitration and Conciliation Act, 1996",
    issuingAuthority: "Parliament of India (Act No. 26 of 1996)",
    documentDate: "1996-08-16",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Contract & Commercial Law",
    legislationStatus: "current_legislation",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "Act-26-1996",
    sourceFormat: "html",
    rawHtml: sampleHtml,
    verificationStatus: "verified", // Attempted privilege escalation must be ignored!
  });
  assert.equal(htmlIngest.status, 200, `HTML ingest failed: ${JSON.stringify(htmlIngest.json)}`);
  assert.equal(
    htmlIngest.json.document.verificationStatus,
    "pending_review",
    "Uploaded HTML must NEVER become verified automatically"
  );
  assert.ok(
    htmlIngest.json.document.chunksPreview.some((c) => c.sectionNumber === "Section 11"),
    "HTML pipeline must preserve Section 11 metadata"
  );
  const htmlDocId = htmlIngest.json.document.id;
  console.log("PASS [5/8]: HTML ingested with preserved Section 11 and forced 'pending_review' status");

  // 6. Real Binary PDF Ingestion Pipeline (multipart/form-data + jspdf binary)
  const pdfBuffer = buildRealLegalPdfBuffer();
  const form = new FormData();
  form.append("title", "Digital Personal Data Protection Act, 2023");
  form.append("issuingAuthority", "Parliament of India (Act No. 22 of 2023)");
  form.append("documentDate", "2023-08-11");
  form.append("jurisdiction", "India — Central Legislation");
  form.append("legalDomain", "Cyber & IT Law");
  form.append("legislationStatus", "current_legislation");
  form.append("sourceUrl", "https://www.indiacode.nic.in/");
  form.append("version", "Act-22-2023");
  form.append("file", new Blob([pdfBuffer], { type: "application/pdf" }), "dpdp_2023.pdf");

  const pdfRes = await fetch(`${BASE_URL}/api/knowledge/ingest`, {
    method: "POST",
    body: form,
  });
  const pdfJson = await pdfRes.json();
  assert.equal(pdfRes.status, 200, `PDF ingest failed: ${JSON.stringify(pdfJson)}`);
  assert.equal(pdfJson.document.sourceFormat, "pdf");
  assert.equal(pdfJson.document.verificationStatus, "pending_review");
  assert.ok(
    pdfJson.document.chunksPreview.some(
      (c) => c.sectionNumber === "Section 4" || c.sectionNumber === "Section 6"
    ),
    `Expected preserved Section numbers from PDF, got: ${JSON.stringify(pdfJson.document.chunksPreview)}`
  );
  const pdfDocId = pdfJson.document.id;

  // Verify unapproved DPDP PDF is NOT searchable before admin approval
  const preSearch = await postJson(
    "/api/knowledge/search",
    { query: "Digital Personal Data Protection itemized consent notice Section 6" },
    { "x-forwarded-for": "198.51.100.154" }
  );
  assert.equal(
    preSearch.json.result.allMatches.some((m) => m.documentId === pdfDocId),
    false,
    "Unverified pending_review PDF MUST NOT appear in search results"
  );
  console.log("PASS [6/8]: Real PDF extracted & preserved Section 4/6, blocked from search until Admin review");

  // 7. Admin Review Guard (403 without secret) & Verification Workflow
  const unauthReview = await postJson("/api/knowledge/admin/review", {
    documentId: pdfDocId,
    decision: "verified",
  });
  assert.equal(unauthReview.status, 403, "Admin review without credentials must return HTTP 403");

  const approvePdf = await postJson(
    "/api/knowledge/admin/review",
    {
      documentId: pdfDocId,
      decision: "verified",
      reviewNotes: "Checked against official Gazette Act No. 22 of 2023.",
    },
    { "x-admin-secret": ADMIN_SECRET }
  );
  assert.equal(approvePdf.status, 200);
  assert.equal(approvePdf.json.document.verificationStatus, "verified");

  const rejectHtml = await postJson(
    "/api/knowledge/admin/review",
    {
      documentId: htmlDocId,
      decision: "rejected",
      reviewNotes: "Incomplete test excerpt; upload full Bare Act.",
    },
    { "x-admin-secret": ADMIN_SECRET }
  );
  assert.equal(rejectHtml.status, 200);
  assert.equal(rejectHtml.json.document.verificationStatus, "rejected");

  // Verify approved PDF NOW retrieves via hybrid search, while rejected HTML remains excluded
  const postSearch = await postJson(
    "/api/knowledge/search",
    { query: "Digital Personal Data Protection itemized consent notice Section 6" },
    { "x-forwarded-for": "198.51.100.155" }
  );
  assert.equal(postSearch.status, 200);
  assert.ok(
    postSearch.json.result.allMatches.some((m) => m.documentId === pdfDocId),
    "Admin-verified PDF must now appear in verified search results"
  );

  const rejectedSearch = await postJson(
    "/api/knowledge/search",
    { query: "Arbitration and Conciliation Act Section 11 appointment arbitrators" },
    { "x-forwarded-for": "198.51.100.156" }
  );
  assert.equal(
    rejectedSearch.json.result.allMatches.some((m) => m.documentId === htmlDocId),
    false,
    "Admin-rejected HTML document must stay excluded from search"
  );
  console.log("PASS [7/8]: Admin review enforced (403 unauth, verified doc published, rejected doc excluded)");

  // 8. Input Validation on Ingestion (reject bad URL / missing binary / corrupt PDF)
  const badIngest = await postJson("/api/knowledge/ingest", {
    title: "Broken Doc",
    issuingAuthority: "Unknown",
    documentDate: "2024-01-01",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Constitutional Law",
    legislationStatus: "current_legislation",
    sourceUrl: "not-a-url",
    version: "1.0",
    sourceFormat: "text",
    rawText: "Short",
  });
  assert.equal(badIngest.status, 400);
  console.log("PASS [8/8]: Invalid ingestion payload rejected cleanly with HTTP 400");

  console.log("\nAll 8 Nyaya AI Legal Knowledge Engine integration checks passed.");
}

run().catch((err) => {
  console.error("Knowledge Engine verification failed:", err);
  process.exit(1);
});
