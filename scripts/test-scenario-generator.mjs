import assert from "node:assert/strict";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3012";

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

async function run() {
  console.log(`Testing Nyaya AI Scenario Generator against ${BASE_URL}...`);

  // 1. Original Hypothetical Scenario (Constitutional Law, Intermediate)
  const hypo1 = await postJson(
    "/api/trainer/scenario",
    {
      jurisdiction: "Supreme Court of India",
      legalDomain: "Constitutional Law",
      difficulty: "Intermediate",
      scenarioType: "hypothetical",
      focusTopic: "free speech",
    },
    { "x-forwarded-for": "198.51.100.10" }
  );
  assert.equal(hypo1.status, 200, `Expected 200 for hypothetical, got ${hypo1.status}: ${JSON.stringify(hypo1.json)}`);
  assert.equal(hypo1.json.status, "success");
  const s1 = hypo1.json.scenario;
  assert.equal(s1.scenarioType, "hypothetical");
  assert.equal(s1.isHypothetical, true);
  assert.match(s1.disclaimerLabel, /hypothetical/i);
  assert.equal(s1.citations.length, 0, "Hypothetical scenarios must have 0 fabricated citations");
  assert.equal(s1.sourceLinks.length, 0, "Hypothetical scenarios must have 0 fabricated source links");
  assert.ok(s1.parties.petitionerOrProsecution.length > 0);
  assert.ok(s1.parties.respondentOrAccused.length > 0);
  assert.ok(s1.proceduralBackground.length > 10);
  assert.ok(s1.caseFacts.length > 20);
  assert.ok(s1.legalIssues.length >= 2);
  assert.ok(s1.questions.length >= 2);
  assert.ok(s1.suggestedResearchAreas.length >= 2);
  console.log("PASS [1/8]: Original Hypothetical Scenario (Constitutional Law, Intermediate)");

  // 2. Original Hypothetical Scenario (CrPC / BNSS, Advanced)
  const hypo2 = await postJson(
    "/api/trainer/scenario",
    {
      jurisdiction: "High Court (Delhi)",
      legalDomain: "Criminal Procedure (CrPC / BNSS)",
      difficulty: "Advanced",
      scenarioType: "hypothetical",
    },
    { "x-forwarded-for": "198.51.100.11" }
  );
  assert.equal(hypo2.status, 200);
  assert.equal(hypo2.json.scenario.isHypothetical, true);
  assert.equal(hypo2.json.scenario.jurisdiction, "High Court (Delhi)");
  assert.equal(hypo2.json.scenario.difficulty, "Advanced");
  console.log("PASS [2/8]: Original Hypothetical Scenario (CrPC / BNSS, Advanced)");

  // 3. Historical Case-Based Learning (Verified DB only — Shreya Singhal)
  const hist1 = await postJson(
    "/api/trainer/scenario",
    {
      jurisdiction: "Supreme Court of India",
      legalDomain: "Cyber & IT Law",
      difficulty: "Intermediate",
      scenarioType: "historical",
    },
    { "x-forwarded-for": "198.51.100.12" }
  );
  assert.equal(hist1.status, 200);
  const h1 = hist1.json.scenario;
  assert.equal(h1.scenarioType, "historical");
  assert.equal(h1.isHypothetical, false);
  assert.equal(h1.sourceMode, "verified-database");
  assert.equal(h1.caseName, "Shreya Singhal v. Union of India");
  assert.equal(h1.decisionDate, "2015-03-24");
  assert.ok(h1.citations.length > 0, "Historical cases must preserve real citations");
  assert.ok(h1.sourceLinks.length > 0, "Historical cases must preserve verified source links");
  assert.ok(h1.sourceLinks.every((l) => l.url.startsWith("https://")));
  console.log("PASS [3/8]: Historical Case Retrieval (Shreya Singhal verified record)");

  // 4. Historical Regenerate with excludeIds rotation
  const hist2a = await postJson(
    "/api/trainer/scenario",
    {
      jurisdiction: "Supreme Court of India",
      legalDomain: "Constitutional Law",
      difficulty: "Advanced",
      scenarioType: "historical",
    },
    { "x-forwarded-for": "198.51.100.13" }
  );
  assert.equal(hist2a.status, 200);
  const hist2b = await postJson(
    "/api/trainer/scenario",
    {
      jurisdiction: "Supreme Court of India",
      legalDomain: "Constitutional Law",
      difficulty: "Advanced",
      scenarioType: "historical",
      excludeIds: [hist2a.json.scenario.id],
    },
    { "x-forwarded-for": "198.51.100.13" }
  );
  assert.equal(hist2b.status, 200);
  assert.notEqual(
    hist2a.json.scenario.id,
    hist2b.json.scenario.id,
    "Regenerate with excludeIds should return another verified judgment"
  );
  console.log("PASS [4/8]: Historical Regenerate excludes prior case ID");

  // 5. Input Validation (400 on invalid jurisdiction / domain / type)
  const invalid = await postJson(
    "/api/trainer/scenario",
    {
      jurisdiction: "Unknown Martian Court",
      legalDomain: "Constitutional Law",
      difficulty: "Beginner",
      scenarioType: "hypothetical",
    },
    { "x-forwarded-for": "198.51.100.14" }
  );
  assert.equal(invalid.status, 400);
  assert.equal(invalid.json.status, "invalid_input");
  console.log("PASS [5/8]: Invalid input rejected with HTTP 400");

  // 6. Scenario History GET endpoint
  const histGetRes = await fetch(`${BASE_URL}/api/trainer/scenario/history`);
  assert.equal(histGetRes.status, 200);
  const histGetJson = await histGetRes.json();
  assert.equal(typeof histGetJson.configured, "boolean");
  assert.equal(typeof histGetJson.authenticated, "boolean");
  assert.ok(Array.isArray(histGetJson.scenarios));
  assert.ok(Array.isArray(histGetJson.answers));
  console.log("PASS [6/8]: Scenario history GET endpoint returns structured state");

  // 7. Scenario History POST protection when unauthenticated / unconfigured
  const histPostRes = await postJson("/api/trainer/scenario/history", {
    action: "save_scenario",
    scenario: s1,
  });
  assert.ok(
    histPostRes.status === 503 || histPostRes.status === 401,
    `Expected 503 (unconfigured) or 401 (unauthenticated), got ${histPostRes.status}`
  );
  console.log(`PASS [7/8]: Scenario history POST guarded cleanly (HTTP ${histPostRes.status})`);

  // 8. Rate-limiting enforcement (15/minute per IP/user -> 16th returns 429)
  const rlHeader = { "x-forwarded-for": "198.51.100.99" };
  for (let i = 1; i <= 15; i += 1) {
    const r = await postJson(
      "/api/trainer/scenario",
      {
        jurisdiction: "Supreme Court of India",
        legalDomain: "Contract & Commercial Law",
        difficulty: "Beginner",
        scenarioType: "historical",
      },
      rlHeader
    );
    assert.equal(r.status, 200, `Request ${i}/15 unexpectedly failed with ${r.status}`);
  }
  const throttled = await postJson(
    "/api/trainer/scenario",
    {
      jurisdiction: "Supreme Court of India",
      legalDomain: "Contract & Commercial Law",
      difficulty: "Beginner",
      scenarioType: "historical",
    },
    rlHeader
  );
  assert.equal(throttled.status, 429, `Expected 429 on 16th request, got ${throttled.status}`);
  assert.equal(throttled.json.status, "rate_limited");
  assert.ok(throttled.headers.get("retry-after"));
  console.log("PASS [8/8]: Server-side rate limit enforced at HTTP 429");

  console.log("\nAll 8 Scenario Generator verification checks passed.");
}

run().catch((err) => {
  console.error("Scenario Generator verification failed:", err);
  process.exit(1);
});
