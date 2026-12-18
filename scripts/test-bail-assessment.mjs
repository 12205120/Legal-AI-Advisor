/**
 * Automated integration tests for Nyaya AI Phase 1C:
 * - Guided Bail Drafting API (/api/bail/draft)
 * - Doctrinal Assessment API (/api/trainer/assessment) across all 21 Indian Acts
 *
 * Run against a live Next.js server:
 *   BASE_URL=http://127.0.0.1:3024 npm run test:bail-assessment
 */

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3024").replace(/\/+$/, "");

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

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

async function postJson(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, headers: res.headers, data };
}

async function main() {
  console.log(`Running Bail & Assessment Phase 1C tests against ${BASE_URL}\n`);

  await runTest("GET /api/bail/draft reports ready state", async () => {
    const res = await fetch(`${BASE_URL}/api/bail/draft`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(data.status === "ready", "Expected status === ready");
  });

  await runTest("POST /api/bail/draft validates missing/short inputs with 400", async () => {
    const res = await postJson("/api/bail/draft", {
      applicantName: "A",
      idNumber: "1",
      caseDescription: "short",
    });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
    assert(res.data.status === "invalid_input", "Expected invalid_input status");
  });

  await runTest("POST /api/bail/draft generates BNSS bail petition with Advocate Review warning", async () => {
    const res = await postJson("/api/bail/draft", {
      applicantName: "Ramesh Kumar",
      idNumber: "CASE-2025-44",
      firNumber: "FIR 102/2025",
      policeStation: "PS Connaught Place",
      charges: "BNS Section 318 (Cheating)",
      caseDescription:
        "Applicant cooperates with investigation and seeks anticipatory protection citing false business dispute implication.",
      selectedGrounds: ["Cooperating with Investigation", "No Criminal Antecedents"],
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.data.status === "success", "Expected success status");
    assert(
      typeof res.data.bailType === "string" && res.data.bailType.includes("BNSS"),
      "Expected BNSS bail classification"
    );
    assert(
      typeof res.data.advocateReviewWarning === "string" &&
        res.data.advocateReviewWarning.includes("ADVOCATE REVIEW REQUIRED"),
      "Expected mandatory Advocate Review warning"
    );
    assert(
      Array.isArray(res.data.verifiedReferences) && res.data.verifiedReferences.length > 0,
      "Expected verified statutory references"
    );
    assert(
      typeof res.data.draftTemplate === "string" && res.data.draftTemplate.includes("Ramesh Kumar"),
      "Expected draft petition to include applicant name"
    );
  });

  await runTest("POST /api/bail/draft recognizes BNSS 479 undertrial custody threshold", async () => {
    const res = await postJson("/api/bail/draft", {
      applicantName: "Suresh Das",
      idNumber: "UT-99",
      charges: "BNSS Section 479 Undertrial Detention",
      caseDescription:
        "First-time offender undertrial seeking release having undergone one-third of maximum prescribed imprisonment.",
      selectedGrounds: ["Prolonged Pre-Trial Detention"],
    });
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    assert(res.data.bailType.includes("479"), `Expected BNSS 479 classification, got ${res.data.bailType}`);
  });

  await runTest("GET /api/trainer/assessment lists all 21 Indian legal acts", async () => {
    const res = await fetch(`${BASE_URL}/api/trainer/assessment`);
    assert(res.status === 200, `Expected 200, got ${res.status}`);
    const data = await res.json();
    assert(data.status === "ready", "Expected status ready");
    assert(Array.isArray(data.laws) && data.laws.length === 21, `Expected 21 laws, got ${data.laws?.length}`);
    assert(
      Array.isArray(data.difficulties) && data.difficulties.length === 3,
      "Expected 3 difficulty tiers"
    );
  });

  await runTest("POST /api/trainer/assessment rejects invalid domain/difficulty with 400", async () => {
    const res = await postJson("/api/trainer/assessment", {
      law: "NonExistentLaw",
      difficulty: "Beginner",
    });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
    assert(res.data.status === "invalid_input", "Expected invalid_input status");
  });

  await runTest("POST /api/trainer/assessment returns verified MCQ across Indian statutes", async () => {
    const domains = ["IPC-BNS", "CrPC-BNSS", "IEA-BSA", "Constitution", "NDPS"];
    for (const law of domains) {
      const res = await postJson("/api/trainer/assessment", {
        law,
        difficulty: "Intermediate",
      });
      assert(res.status === 200, `Expected 200 for ${law}, got ${res.status}`);
      assert(res.data.status === "success", `Expected success for ${law}`);
      assert(Array.isArray(res.data.options) && res.data.options.length === 4, `Expected 4 options for ${law}`);
      assert(
        res.data.options.includes(res.data.correctAnswer),
        `correctAnswer must be in options for ${law}`
      );
      assert(
        Array.isArray(res.data.verifiedReferences) && res.data.verifiedReferences.length > 0,
        `Expected verifiedReferences for ${law}`
      );
    }
  });

  await runTest("POST /api/bail/draft enforces rate limit with 429 Retry-After", async () => {
    let hit429 = false;
    for (let i = 0; i < 25; i++) {
      const res = await postJson("/api/bail/draft", {
        applicantName: "RateLimit Test",
        idNumber: "RL-1",
        caseDescription: "Routine rate limit verification payload for bail drafting endpoint.",
      });
      if (res.status === 429) {
        hit429 = true;
        assert(Boolean(res.headers.get("retry-after")), "Expected Retry-After header on 429");
        break;
      }
    }
    assert(hit429, "Expected 429 rate_limited within 25 requests");
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Fatal test error:", err);
  process.exit(1);
});
