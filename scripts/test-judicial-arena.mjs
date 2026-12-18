/**
 * Comprehensive verification suite for Nyaya AI Judicial Arena (Phase 1):
 * - Direct Citation Verifier & Safeguard checks (via lightweight TS transpiler)
 * - End-to-end API tests against running Next.js server (BASE_URL=http://127.0.0.1:3024)
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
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

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3024").replace(/\/+$/, "");

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name} -> ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function postJson(route, body) {
  const res = await fetch(`${BASE_URL}${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, headers: res.headers, data };
}

async function main() {
  console.log(`Running Judicial Arena Phase 1 Verification against ${BASE_URL}\n`);

  const { auditArenaTurnCitations } = require(
    path.resolve(process.cwd(), "app/lib/arena/engine.ts")
  );
  const { MAX_ARENA_TURNS } = require(
    path.resolve(process.cwd(), "app/lib/arena/schema.ts")
  );

  // 1. Direct Citation Verifier checks
  await runTest("Citation Verifier flags fabricated citations and unsupported sections", async () => {
    const sampleDossier = {
      id: "test-case",
      title: "Sample Constitutional Dispute",
      sourceKind: "hypothetical",
      isHypothetical: true,
      classificationLabel: "FICTIONAL HYPOTHETICAL DISPUTE",
      jurisdiction: "Supreme Court of India",
      courtType: "Bench",
      legalDomain: "Constitutional Law",
      difficulty: "Intermediate",
      decisionDate: null,
      parties: { prosecutionOrPetitioner: "A", defenceOrRespondent: "B" },
      facts: "Fictional dispute.",
      chronology: [],
      legalIssues: ["Article 21 fairness"],
      availableEvidence: [{ exhibitCode: "E-1", title: "Order", summary: "Order", sourceLabel: "Sim" }],
      applicableProvisions: ["Constitution of India — Article 21"],
      verifiedSourceReferences: [
        {
          title: "Constitution of India",
          citationOrSection: "Article 21",
          sourceUrl: "https://legislative.gov.in/constitution-of-india/",
          sourceType: "Verified Statute",
        },
      ],
      disclaimer: "Educational",
    };

    const flaggedAudit = auditArenaTurnCitations({
      text: "Counsel relies on Fake Petitioner v. Union State (2029) 99 SCC 888 and Section 999B to dismiss the plea.",
      agentRole: "advocate_b",
      dossier: sampleDossier,
      retrievedAuthorities: [],
    });

    assert.equal(flaggedAudit.status, "flagged_unsupported");
    assert.ok(flaggedAudit.flaggedUnsupportedCitations.length >= 1);

    const missingAuthDossier = {
      ...sampleDossier,
      applicableProvisions: [],
      verifiedSourceReferences: [],
    };
    const missingAudit = auditArenaTurnCitations({
      text: "Relying purely on factual chronology without any external statute.",
      agentRole: "advocate_a",
      dossier: missingAuthDossier,
      retrievedAuthorities: [],
    });
    assert.equal(missingAudit.status, "missing_authority");
    assert.ok(missingAudit.missingAuthorityWarning);
  });

  // 2. Metadata & honest Phase 1 vs Phase 2 separation
  await runTest("GET /api/arena/prepare exposes AI vs AI enabled and keeps Phase 2 modes non-functional", async () => {
    const res = await fetch(`${BASE_URL}/api/arena/prepare`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, "ready");
    const aiVsAi = data.modes.find((m) => m.id === "ai_vs_ai");
    const humanVsAi = data.modes.find((m) => m.id === "human_vs_ai");
    const humanVsHuman = data.modes.find((m) => m.id === "human_vs_human");
    assert.equal(aiVsAi.enabled, true);
    assert.equal(humanVsAi.enabled, false);
    assert.equal(humanVsHuman.enabled, false);
    assert.ok(Array.isArray(data.historicalCases) && data.historicalCases.length > 0);
  });

  await runTest("POST /api/arena/prepare blocks unfinished Human vs AI mode cleanly", async () => {
    const res = await postJson("/api/arena/prepare", {
      mode: "human_vs_ai",
      sourceKind: "hypothetical",
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.status, "mode_unavailable");
  });

  // 3. Historical vs Hypothetical vs Uploaded Case Intelligence
  let historicalDossier;
  let historicalSessionCode;
  await runTest("Historical Case retains verified citations and source links (isHypothetical === false)", async () => {
    const meta = await (await fetch(`${BASE_URL}/api/arena/prepare`)).json();
    const firstCaseId = meta.historicalCases[0].id;
    const res = await postJson("/api/arena/prepare", {
      mode: "ai_vs_ai",
      sourceKind: "historical",
      historicalCaseId: firstCaseId,
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.status, "success");
    historicalDossier = res.data.dossier;
    historicalSessionCode = res.data.sessionCode;
    assert.equal(historicalDossier.isHypothetical, false);
    assert.equal(historicalDossier.sourceKind, "historical");
    assert.ok(historicalDossier.chronology.length > 0);
    assert.ok(historicalDossier.verifiedSourceReferences.length > 0);
  });

  await runTest("Hypothetical Case is clearly labelled fictional (isHypothetical === true)", async () => {
    const res = await postJson("/api/arena/prepare", {
      mode: "ai_vs_ai",
      sourceKind: "hypothetical",
      jurisdiction: "High Court (Delhi)",
      legalDomain: "Criminal Procedure (CrPC / BNSS)",
      difficulty: "Intermediate",
      focusTopic: "Anticipatory bail under BNSS Section 482",
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.dossier.isHypothetical, true);
    assert.ok(res.data.dossier.classificationLabel.includes("FICTIONAL"));
  });

  await runTest("Uploaded Case Brief prepares bounded unverified dossier without elevating to precedent", async () => {
    const res = await postJson("/api/arena/prepare", {
      mode: "ai_vs_ai",
      sourceKind: "uploaded_file",
      fileName: "bail-note.txt",
      rawText:
        "Applicant asserts compliance with Section 35 BNSS notice and challenges mechanical custody detention without statutory grounds under Section 480 BNSS.",
      jurisdiction: "District & Sessions Court",
      legalDomain: "Criminal Procedure (CrPC / BNSS)",
      difficulty: "Beginner",
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.dossier.sourceKind, "uploaded_file");
    assert.equal(res.data.dossier.isHypothetical, true);
    assert.ok(res.data.dossier.applicableProvisions.some((p) => /35|480/.test(p)));
  });

  // 4. End-to-End 5-Agent Turn-Based AI vs AI Hearing
  const hearingStages = [
    "case_preparation",
    "opening_a",
    "opening_b",
    "judicial_questioning",
    "rebuttal_a",
    "rebuttal_b",
    "closing_a",
    "closing_b",
  ];
  const transcript = [];

  await runTest("End-to-end 5-agent AI vs AI hearing executes opposing arguments, Bench questions, rebuttals & closing", async () => {
    for (const stage of hearingStages) {
      const res = await postJson("/api/arena/turn", {
        dossier: historicalDossier,
        stage,
        history: transcript,
      });
      assert.equal(res.status, 200, `Stage ${stage} failed with ${res.status}`);
      assert.equal(res.data.status, "success");
      transcript.push(res.data.turn);
    }

    assert.equal(transcript.length, 8);
    const openA = transcript.find((t) => t.stage === "opening_a");
    const openB = transcript.find((t) => t.stage === "opening_b");
    const modQ = transcript.find((t) => t.stage === "judicial_questioning");
    const rebA = transcript.find((t) => t.stage === "rebuttal_a");
    const rebB = transcript.find((t) => t.stage === "rebuttal_b");

    assert.equal(openA.agentRole, "advocate_a");
    assert.equal(openB.agentRole, "advocate_b");
    assert.notEqual(openA.content, openB.content);
    assert.equal(openB.repliedToTurnId, openA.id);
    assert.equal(modQ.agentRole, "moderator");
    assert.equal(rebA.agentRole, "advocate_a");
    assert.equal(rebB.agentRole, "advocate_b");
    assert.ok(rebB.repliedToTurnId);
    assert.ok(openA.citationAudit && openA.citationAudit.status !== "flagged_unsupported");
    assert.ok(openB.citationAudit && openB.citationAudit.status !== "flagged_unsupported");
  });

  await runTest("Infinite loop turn safeguard blocks requests exceeding MAX_ARENA_TURNS", async () => {
    const padded = Array.from({ length: MAX_ARENA_TURNS }, (_, i) => ({
      id: `t-${i}`,
      turnNumber: i + 1,
      timestamp: new Date().toISOString(),
      stage: "opening_a",
      stageLabel: "Opening",
      agentRole: "advocate_a",
      speakerName: "Advocate A",
      content: "Dummy turn",
      repliedToTurnId: null,
      citedProvisions: [],
      citedExhibits: [],
      researcherNotes: [],
      retrievedAuthoritiesUsed: [],
      citationAudit: {
        status: "verified",
        verifiedCitationsFound: [],
        flaggedUnsupportedCitations: [],
        missingAuthorityWarning: null,
        auditNotes: "ok",
      },
      engineMode: "deterministic-grounded",
    }));

    const res = await postJson("/api/arena/turn", {
      dossier: historicalDossier,
      stage: "closing_b",
      history: padded,
    });
    assert.equal(res.status, 400);
    assert.equal(res.data.status, "guard_limit_reached");
  });

  // 5. Mandatory Human Evaluation & Non-Binding Preliminary Analysis
  let prelim;
  await runTest("AI preliminary analysis is explicitly labelled non-binding and produces baseline scores", async () => {
    const res = await postJson("/api/arena/evaluate", {
      action: "preliminary",
      dossier: historicalDossier,
      transcript,
    });
    assert.equal(res.status, 200);
    prelim = res.data.preliminaryAnalysis;
    assert.ok(prelim.nonBindingNotice.includes("NON-BINDING"));
    assert.equal(prelim.citationAuditOverview.totalAdvocateTurns, 6);
  });

  await runTest("Human evaluator validates feedback and saves overridden evaluation report", async () => {
    const badRes = await postJson("/api/arena/evaluate", {
      action: "finalize",
      sessionCode: historicalSessionCode,
      dossier: historicalDossier,
      transcript,
      evaluatorName: "Prof. Sharma",
      evaluatorComments: "short",
    });
    assert.equal(badRes.status, 400);

    const okRes = await postJson("/api/arena/evaluate", {
      action: "finalize",
      sessionCode: historicalSessionCode,
      dossier: historicalDossier,
      transcript,
      preliminaryAnalysis: prelim,
      evaluatorName: "Prof. A. Sharma",
      overrideAiPreliminary: true,
      advocateAScores: {
        legalReasoning: 23,
        argumentConsistencyAndRebuttal: 22,
        evidenceAndFactApplication: 21,
        citationIntegrity: 24,
      },
      advocateBScores: {
        legalReasoning: 20,
        argumentConsistencyAndRebuttal: 21,
        evidenceAndFactApplication: 19,
        citationIntegrity: 23,
      },
      prevailingSide: "Advocate A (Prosecution / Petitioner)",
      evaluatorComments:
        "Advocate A anchored Article 368 and Basic Structure precedent effectively; human override confirms 90 vs 83 educational score.",
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.data.report.advocateATotal, 90);
    assert.equal(okRes.data.report.advocateBTotal, 83);
    assert.equal(okRes.data.report.overrideAiPreliminary, true);
    assert.ok(okRes.data.report.educationalOnlyNotice.includes("HUMAN-EVALUATED"));
  });

  // 6. Unauthorized session access protection
  await runTest("Unauthenticated requests cannot read private sessions or persist to cloud /api/arena/sessions", async () => {
    const getRes = await fetch(`${BASE_URL}/api/arena/sessions`);
    assert.equal(getRes.status, 200);
    const getData = await getRes.json();
    assert.equal(getData.authenticated, false);
    assert.deepEqual(getData.sessions, []);

    const postRes = await postJson("/api/arena/sessions", {
      sessionCode: historicalSessionCode,
      dossier: historicalDossier,
      transcript,
    });
    assert.ok(postRes.status === 401 || postRes.status === 503);
  });

  console.log(`\nJudicial Arena Verification Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Fatal Arena test error:", err);
  process.exit(1);
});
