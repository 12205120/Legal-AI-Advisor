import assert from "node:assert/strict";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3012";

async function getJson(routePath) {
  const res = await fetch(`${BASE_URL}${routePath}`);
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json };
}

async function postJson(routePath, body, headers = {}) {
  const res = await fetch(`${BASE_URL}${routePath}`, {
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
  console.log(`Testing Nyaya AI Virtual Courtroom Level 2 against ${BASE_URL}...`);

  // 1. Metadata & Curated Scenario Catalog endpoint
  const meta = await getJson("/api/court/turn");
  assert.equal(meta.status, 200, `GET /api/court/turn failed: ${JSON.stringify(meta.json)}`);
  assert.equal(meta.json.status, "ready");
  assert.ok(meta.json.countries.includes("India"));
  assert.ok(meta.json.courtTypes.length >= 4);
  assert.equal(meta.json.stages.length, 5);
  assert.ok(meta.json.curatedScenarios.length >= 10);
  assert.ok(meta.json.disclaimer.includes("SIMULATED EDUCATIONAL COURTROOM"));
  const sampleScenario = meta.json.curatedScenarios.find(
    (s) => s.id === "hist-arnesh-kumar-2014"
  ) || meta.json.curatedScenarios[0];
  console.log("PASS [1/8]: GET /api/court/turn returns setup metadata, 5 stages, and curated scenarios");

  // 2. Advocacy Turn: Prosecution Opening vs AI Opponent & AI Judge
  const turn1 = await postJson(
    "/api/court/turn",
    {
      country: "India",
      courtType: sampleScenario.courtType,
      legalDomain: sampleScenario.legalDomain,
      difficulty: sampleScenario.difficulty,
      userRole: "Prosecution / Petitioner",
      actingRole: "Prosecution / Petitioner",
      opponentMode: "AI Opponent",
      judgeMode: "AI Judge",
      stage: "opening",
      submission:
        "May it please the Bench. Under BNSS Section 35 and Exhibit E-1, the respondent failed to record statutory reasons before arrest, violating procedural safeguards.",
      citedStatutes: [sampleScenario.applicableStatutes[0]],
      citedExhibits: ["E-1"],
      scenario: sampleScenario,
      transcript: [],
    },
    { "x-forwarded-for": "198.51.100.141" }
  );
  assert.equal(turn1.status, 200, `Turn 1 failed: ${JSON.stringify(turn1.json)}`);
  assert.equal(turn1.json.status, "success");
  assert.equal(turn1.json.opponentReply?.speakerRole, "Defence / Respondent");
  assert.ok(turn1.json.opponentReply?.text.length > 20);
  assert.ok(turn1.json.judgeObservation?.questionOrDirective.length > 15);
  assert.equal(turn1.json.recommendedNextStage, "examination");
  console.log("PASS [2/8]: AI Opponent & AI Judge turn generation succeeded");

  // 3. Human Opponent + Human Judge skips AI replies & flags unverified external citation
  const turnHuman = await postJson(
    "/api/court/turn",
    {
      country: "India",
      courtType: sampleScenario.courtType,
      legalDomain: sampleScenario.legalDomain,
      difficulty: sampleScenario.difficulty,
      userRole: "Defence / Respondent",
      actingRole: "Defence / Respondent",
      opponentMode: "Human Opponent",
      judgeMode: "Human Judge",
      stage: "rebuttal",
      submission:
        "Your Honour, relying on Exhibit E-2 and an external unreported dictum (2099) 99 SCC 999, we submit statutory compliance occurred.",
      citedStatutes: [],
      citedExhibits: ["E-2"],
      scenario: sampleScenario,
      transcript: [],
    },
    { "x-forwarded-for": "198.51.100.141" }
  );
  assert.equal(turnHuman.status, 200);
  assert.equal(turnHuman.json.opponentReply, null, "Human Opponent must not inject AI reply");
  assert.equal(turnHuman.json.judgeObservation, null, "Human Judge must not inject AI question");
  assert.ok(
    turnHuman.json.citationVerificationNotice?.includes("(2099) 99 SCC 999"),
    "Must flag unverified external SCC citation"
  );
  console.log("PASS [3/8]: Human mode bypasses AI overrides and flags unverified citations");

  // 4. Input validation -> HTTP 400
  const invalidTurn = await postJson(
    "/api/court/turn",
    {
      userRole: "Prosecution / Petitioner",
      actingRole: "Prosecution / Petitioner",
      stage: "opening",
      submission: "short",
      scenario: sampleScenario,
    },
    { "x-forwarded-for": "198.51.100.141" }
  );
  assert.equal(invalidTurn.status, 400);
  assert.equal(invalidTurn.json.status, "invalid_input");
  console.log("PASS [4/8]: Blank/short courtroom submissions rejected with HTTP 400");

  // 5. Final 4-Pillar Evaluation + Educational Simulation Disclaimer
  const transcriptForEval = [
    {
      id: "u1",
      timestamp: "10:01",
      stage: "opening",
      speakerRole: "Prosecution / Petitioner",
      speakerName: "Prosecution / Petitioner (You)",
      text: "Under CrPC Section 41A and BNSS Section 35 read with Exhibit E-1 and Exhibit E-2, mandatory notice safeguards govern arrest power and bail scrutiny.",
      citedExhibits: ["E-1", "E-2"],
      citedStatutes: sampleScenario.applicableStatutes.slice(0, 2),
    },
    {
      id: "u2",
      timestamp: "10:03",
      stage: "closing",
      speakerRole: "Prosecution / Petitioner",
      speakerName: "Prosecution / Petitioner (You)",
      text: "Applying Arnesh Kumar standards and procedural proportionality from (2099) 99 SCC 999, we seek strict enforcement of statutory notice.",
      citedExhibits: ["E-3"],
      citedStatutes: sampleScenario.applicableStatutes.slice(0, 1),
    },
  ];

  const evalRes = await postJson(
    "/api/court/evaluate",
    {
      sessionCode: "TEST-COURT-001",
      country: "India",
      courtType: sampleScenario.courtType,
      legalDomain: sampleScenario.legalDomain,
      difficulty: sampleScenario.difficulty,
      userRole: "Prosecution / Petitioner",
      opponentMode: "AI Opponent",
      judgeMode: "AI Judge",
      scenario: sampleScenario,
      transcript: transcriptForEval,
    },
    { "x-forwarded-for": "198.51.100.141" }
  );
  assert.equal(evalRes.status, 200, `Evaluation failed: ${JSON.stringify(evalRes.json)}`);
  const ev = evalRes.json.evaluation;
  assert.equal(ev.isEducationalSimulation, true);
  assert.ok(typeof ev.legalReasoningScore === "number");
  assert.ok(typeof ev.argumentQualityScore === "number");
  assert.ok(typeof ev.evidenceUsageScore === "number");
  assert.ok(typeof ev.legalCitationAccuracyScore === "number");
  assert.ok(ev.overallScore >= 0 && ev.overallScore <= 100);
  assert.ok(ev.judgeFeedback.length > 10);
  assert.ok(ev.finalEducationalAssessment.length > 10);
  assert.ok(ev.unverifiedCitationsFlagged.includes("(2099) 99 SCC 999"));
  console.log("PASS [5/8]: 4-pillar judicial evaluation and unverified citation flag verified");

  // 6. Human Judge Evaluation preserves presiding judge notes
  const humanEval = await postJson(
    "/api/court/evaluate",
    {
      country: "India",
      courtType: sampleScenario.courtType,
      legalDomain: sampleScenario.legalDomain,
      difficulty: sampleScenario.difficulty,
      userRole: "Prosecution / Petitioner",
      opponentMode: "Human Opponent",
      judgeMode: "Human Judge",
      scenario: sampleScenario,
      transcript: transcriptForEval.slice(0, 1),
      humanJudgeNotes: "Counsel effectively invoked BNSS Section 35 notice requirements.",
    },
    { "x-forwarded-for": "198.51.100.141" }
  );
  assert.equal(humanEval.status, 200);
  assert.equal(humanEval.json.evaluation.engineMode, "human-judge-recorded");
  assert.ok(
    humanEval.json.evaluation.judgeFeedback.includes("BNSS Section 35 notice requirements")
  );
  console.log("PASS [6/8]: Human Judge feedback preserved cleanly in evaluation");

  // 7. Session persistence GET/POST auth guard
  const sessGet = await getJson("/api/court/sessions");
  assert.equal(sessGet.status, 200);
  const sessPost = await postJson("/api/court/sessions", {
    sessionCode: "TEST-SESS-GUARD",
    lawDomain: "Constitutional Law",
  });
  assert.ok(
    sessPost.status === 401 || sessPost.status === 503,
    `Expected 401/503 when unauthenticated, got ${sessPost.status}`
  );
  console.log(`PASS [7/8]: Session persistence endpoints protected cleanly (HTTP ${sessPost.status})`);

  // 8. Rate-limit enforcement on /api/court/turn (30/min -> 31st returns 429)
  const rlIp = `198.51.100.${Math.floor(Math.random() * 80) + 160}`;
  let got429 = false;
  for (let i = 0; i < 32; i += 1) {
    const r = await postJson(
      "/api/court/turn",
      {
        country: "India",
        courtType: sampleScenario.courtType,
        legalDomain: sampleScenario.legalDomain,
        difficulty: sampleScenario.difficulty,
        userRole: "Prosecution / Petitioner",
        actingRole: "Prosecution / Petitioner",
        opponentMode: "Human Opponent",
        judgeMode: "Human Judge",
        stage: "opening",
        submission: "Testing courtroom turn rate limit enforcement safely.",
        scenario: sampleScenario,
        transcript: [],
      },
      { "x-forwarded-for": rlIp }
    );
    if (r.status === 429) {
      got429 = true;
      assert.equal(r.json.status, "rate_limited");
      assert.ok(Number(r.headers.get("retry-after")) >= 1);
      break;
    }
    assert.equal(r.status, 200);
  }
  assert.ok(got429, "Expected HTTP 429 after 30 courtroom turns/minute");
  console.log("PASS [8/8]: Courtroom turn rate limiter enforced (HTTP 429 + Retry-After)");

  console.log("\nALL 8 VIRTUAL COURTROOM LEVEL 2 TESTS PASSED.");
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
