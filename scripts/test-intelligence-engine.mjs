import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);

// Register lightweight in-memory TS transpiler so scripts/test-intelligence-engine.mjs
// can test app/lib/intelligence/*.ts directly without extra build dependencies.
require.extensions[".ts"] = function compileTs(module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      resolveJsonModule: true,
    },
    fileName: filename,
  });
  return module._compile(outputText, filename);
};

async function run() {
  console.log("Testing Nyaya AI Phase 1A Shared Intelligence Engine...");

  const { resolveJurisdictionProfile, REGISTERED_JURISDICTIONS } = require(
    path.resolve(process.cwd(), "app/lib/intelligence/jurisdictions.ts")
  );
  const { evaluateTemporalApplicability } = require(
    path.resolve(process.cwd(), "app/lib/intelligence/temporal.ts")
  );
  const { verifyGroundedExplanation } = require(
    path.resolve(process.cwd(), "app/lib/intelligence/verifier.ts")
  );
  const { callServerIntelligenceLlm } = require(
    path.resolve(process.cwd(), "app/lib/intelligence/llm_gateway.ts")
  );
  const {
    analyzeFactsIssuesEvidence,
    runNyayaIntelligence,
    INSUFFICIENT_EVIDENCE_NOTICE,
    LEGAL_INFORMATION_DISCLAIMER,
  } = require(path.resolve(process.cwd(), "app/lib/intelligence/pipeline.ts"));
  const { CURATED_KNOWLEDGE_DOCUMENTS } = require(
    path.resolve(process.cwd(), "app/lib/knowledge_engine/curated_dataset.ts")
  );
  const { ingestLegalDocument, resetLocalKnowledgeStoreForTests } = require(
    path.resolve(process.cwd(), "app/lib/knowledge_engine/ingest.ts")
  );

  // 1. Jurisdiction Registry & Unregistered Jurisdiction Fallback Notice
  assert.ok(REGISTERED_JURISDICTIONS.length >= 6);
  const scRes = resolveJurisdictionProfile("Supreme Court of India");
  assert.equal(scRes.recognized, true);
  assert.equal(scRes.profile.code, "IN-SC");
  assert.equal(scRes.fallbackNotice, null);

  const intlRes = resolveJurisdictionProfile("International / Comparative");
  assert.equal(intlRes.recognized, true);
  assert.equal(intlRes.profile.code, "INTL-COMPARATIVE");

  const unknownJur = resolveJurisdictionProfile("Mars Municipal Tribunal");
  assert.equal(unknownJur.recognized, false);
  assert.equal(unknownJur.profile.code, "IN-CENTRAL");
  assert.ok(unknownJur.fallbackNotice?.includes("not yet registered"));
  console.log("PASS [1/7]: Jurisdiction registry resolution and unregistered fallback verified");

  // 2. Fact, Issue & Evidence Extractor
  const frame = analyzeFactsIssuesEvidence({
    query: "Whether electronic CCTV footage under Exhibit E-1 is admissible without BSA Section 63 certificate?",
    jurisdiction: "IN-SC",
    factsOrEvidence: ["Applicant seeks bail under BNSS Section 480"],
  });
  assert.equal(frame.jurisdictionProfile.code, "IN-SC");
  assert.ok(frame.extractedIssues.length > 0);
  assert.ok(frame.extractedEvidenceSignals.length >= 2);
  assert.ok(frame.statuteNumbersMentioned.some((s) => /63|480/.test(s)));
  console.log("PASS [2/7]: Issue, fact, and evidence signal extraction verified");

  // 3. Temporal & Amendment Transition Engine (Pre vs Post July 1, 2024 + Conflict Flagging)
  const indiaProfile = resolveJurisdictionProfile("IN-CENTRAL").profile;
  const bnssDoc = CURATED_KNOWLEDGE_DOCUMENTS.find((d) => d.id.includes("bnss"));
  const crpcDoc = CURATED_KNOWLEDGE_DOCUMENTS.find(
    (d) => d.legislationStatus === "historical_legislation"
  );
  assert.ok(bnssDoc && crpcDoc, "Expected both current and historical docs in curated dataset");

  const sampleAuthorities = [
    {
      chunkId: bnssDoc.chunks[0].id,
      documentId: bnssDoc.id,
      title: bnssDoc.title,
      issuingAuthority: bnssDoc.issuingAuthority,
      documentDate: bnssDoc.documentDate,
      jurisdiction: bnssDoc.jurisdiction,
      legalDomain: bnssDoc.legalDomain,
      legislationStatus: bnssDoc.legislationStatus,
      citation: bnssDoc.citation,
      supersededBy: bnssDoc.supersededBy,
      supersedes: bnssDoc.supersedes,
      sourceUrl: bnssDoc.sourceUrl,
      version: bnssDoc.version,
      sectionNumber: bnssDoc.chunks[0].sectionNumber,
      paragraphNumber: bnssDoc.chunks[0].paragraphNumber,
      heading: bnssDoc.chunks[0].heading,
      excerpt: bnssDoc.chunks[0].content,
      keywordScore: 0.9,
      semanticScore: 0.5,
      combinedScore: 0.76,
      retrievalMethod: "local_hybrid",
    },
    {
      chunkId: crpcDoc.chunks[0].id,
      documentId: crpcDoc.id,
      title: crpcDoc.title,
      issuingAuthority: crpcDoc.issuingAuthority,
      documentDate: crpcDoc.documentDate,
      jurisdiction: crpcDoc.jurisdiction,
      legalDomain: crpcDoc.legalDomain,
      legislationStatus: crpcDoc.legislationStatus,
      citation: crpcDoc.citation,
      supersededBy: crpcDoc.supersededBy,
      supersedes: crpcDoc.supersedes,
      sourceUrl: crpcDoc.sourceUrl,
      version: crpcDoc.version,
      sectionNumber: crpcDoc.chunks[0].sectionNumber,
      paragraphNumber: crpcDoc.chunks[0].paragraphNumber,
      heading: crpcDoc.chunks[0].heading,
      excerpt: crpcDoc.chunks[0].content,
      keywordScore: 0.85,
      semanticScore: 0.45,
      combinedScore: 0.71,
      retrievalMethod: "local_hybrid",
    },
  ];

  const postCutoff = evaluateTemporalApplicability({
    matches: sampleAuthorities,
    jurisdictionProfile: indiaProfile,
    explicitDate: "2025-02-10",
  });
  assert.equal(postCutoff.hasOutdatedSources, true);
  assert.equal(postCutoff.hasConflictingAuthorities, true);
  assert.ok(
    postCutoff.authorityAssessments.some((a) => a.applicabilityStatus === "superseded_post_cutoff")
  );

  const preCutoff = evaluateTemporalApplicability({
    matches: sampleAuthorities,
    jurisdictionProfile: indiaProfile,
    explicitDate: "2024-05-15",
  });
  assert.ok(
    preCutoff.authorityAssessments.some((a) => a.applicabilityStatus === "applicable_under_savings")
  );
  console.log("PASS [3/7]: Temporal effective-date & savings/conflict evaluation verified");

  // 4. Post-LLM Citation & Section Verifier (Blocks Fabrications, Allows Grounded Text)
  const badCite = verifyGroundedExplanation({
    explanationText: "As held in Fake Case (2099) 99 SCC 999 under Section 999, arrest is void.",
    retrievedAuthorities: [sampleAuthorities[0]],
    jurisdictionProfile: indiaProfile,
  });
  assert.equal(badCite.passed, false);
  assert.equal(badCite.verifiedExplanation, null);
  assert.ok(badCite.ungroundedCitations.includes("(2099) 99 SCC 999"));
  assert.ok(badCite.ungroundedSections.includes("999"));

  const validSecToken = (sampleAuthorities[0].sectionNumber?.match(/\d+[a-z]?/i) || ["35"])[0];
  const goodCite = verifyGroundedExplanation({
    explanationText: `Under ${sampleAuthorities[0].title} Section ${validSecToken}, recorded safeguards govern arrest procedure.`,
    retrievedAuthorities: [sampleAuthorities[0]],
    jurisdictionProfile: indiaProfile,
  });
  assert.equal(goodCite.passed, true);
  assert.ok(goodCite.verifiedExplanation?.includes(`Section ${validSecToken}`));
  console.log("PASS [4/7]: Citation verifier rejects ungrounded citations/sections cleanly");

  // 5. Server-side LLM Gateway Security Guard (blocks browser context)
  global.window = {};
  await assert.rejects(
    () =>
      callServerIntelligenceLlm({
        systemPrompt: "sys",
        userPrompt: "usr",
      }),
    /Security violation/
  );
  delete global.window;
  console.log("PASS [5/7]: LLM Gateway enforces server-side-only execution");

  // 6. Full Pipeline: Verified Grounded Query vs Insufficient-Evidence Hard Stop
  const verifiedRun = await runNyayaIntelligence({
    query: "arrest without warrant notice BNSS Section 35 Arnesh Kumar",
    module: "trainer",
    referenceDate: "2025-01-15",
    enableAiExplanation: false,
  });
  assert.equal(verifiedRun.authorityFound, true);
  assert.equal(verifiedRun.insufficientEvidence, false);
  assert.ok(verifiedRun.retrieval.totalRetrieved >= 1);
  assert.equal(verifiedRun.explanation.sourceMode, "verified-extraction-only");
  assert.equal(verifiedRun.legalInformationNotice, LEGAL_INFORMATION_DISCLAIMER);

  const missingRun = await runNyayaIntelligence({
    query: "zxqvbnm nonexistent antarctic asteroid maritime tax code 99999",
    module: "bail",
    enableAiExplanation: true,
  });
  assert.equal(missingRun.authorityFound, false);
  assert.equal(missingRun.insufficientEvidence, true);
  assert.equal(missingRun.insufficientEvidenceNotice, INSUFFICIENT_EVIDENCE_NOTICE);
  assert.equal(missingRun.retrieval.authorities.length, 0);
  assert.equal(missingRun.explanation.sourceMode, "insufficient-evidence");
  console.log("PASS [6/7]: Shared pipeline separates retrieval from explanation & enforces insufficient-evidence guard");

  // 7. Unverified Document Isolation Check (pending_review upload never surfaced)
  const ingestRes = await ingestLegalDocument({
    title: "Secret Unverified Draft Regulation XYZ987",
    issuingAuthority: "Draft Committee",
    documentDate: "2025-01-01",
    jurisdiction: "India — Central Legislation",
    legalDomain: "Cyber & IT Law",
    legislationStatus: "current_legislation",
    sourceUrl: "https://www.indiacode.nic.in/",
    version: "Draft-1",
    sourceFormat: "text",
    rawText: "Section 777 XYZ987 special unverified confidential cyber provision.",
  });
  assert.ok(ingestRes.document, "Expected document record from ingestLegalDocument");
  assert.equal(ingestRes.storageTarget, "local_staging");
  assert.equal(ingestRes.document.verificationStatus, "pending_review");

  const unverifiedLeakCheck = await runNyayaIntelligence({
    query: "Secret Unverified Draft Regulation XYZ987 Section 777",
    module: "library",
    enableAiExplanation: false,
  });
  assert.equal(
    unverifiedLeakCheck.retrieval.authorities.some(
      (a) => a.documentId === ingestRes.document.id
    ),
    false,
    "pending_review document MUST NEVER leak through runNyayaIntelligence"
  );
  resetLocalKnowledgeStoreForTests();
  console.log("PASS [7/7]: Unverified pending_review documents strictly excluded by Shared Engine");

  console.log("\nALL 7 PHASE 1A INTELLIGENCE ENGINE TESTS PASSED.");
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
