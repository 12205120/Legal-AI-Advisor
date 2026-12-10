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
  console.log(`Testing Nyaya AI Logic Solver against ${BASE_URL}...`);

  // 1. Scenario-Linked Mode (Shreya Singhal scenarioId) -> Level 1 Conceptual Hint (Anti-Spoiler)
  const lvl1 = await postJson(
    "/api/trainer/logic-solver",
    {
      action: "hint",
      mode: "scenario",
      hintLevel: 1,
      scenarioId: "hist-shreya-singhal-2015",
      questionOrFacts:
        "Section 66A IT Act criminalized sending grossly offensive or menacing messages online. Petitioners challenged Section 66A and Section 79(3)(b) under Article 19(1)(a) & 19(2).",
    },
    { "x-forwarded-for": "198.51.100.201" }
  );
  assert.equal(lvl1.status, 200, `Level 1 failed: ${JSON.stringify(lvl1.json)}`);
  assert.equal(lvl1.json.status, "success");
  const r1 = lvl1.json.result;
  assert.equal(r1.hintLevel, 1);
  assert.equal(r1.modelAnalysis, null, "Level 1 must never reveal modelAnalysis");
  assert.equal(r1.statutoryPointers.length, 0, "Level 1 must not reveal statutoryPointers");
  assert.ok(r1.epistemicBreakdown.establishedRules.length > 0);
  assert.ok(r1.epistemicBreakdown.disputedInterpretations.length > 0);
  assert.ok(r1.epistemicBreakdown.hypotheticalReasoning.length > 0);
  assert.ok(r1.supportingAuthorities.some((a) => a.caseName?.includes("Shreya Singhal")));
  console.log("PASS [1/8]: Scenario-linked Level 1 Conceptual Hint (anti-spoiler verified)");

  // 2. Level 2 Statutory & Legal Reasoning Guidance (still hides modelAnalysis)
  const lvl2 = await postJson(
    "/api/trainer/logic-solver",
    {
      action: "hint",
      mode: "scenario",
      hintLevel: 2,
      scenarioId: "hist-shreya-singhal-2015",
      questionOrFacts:
        "Section 66A IT Act criminalized sending grossly offensive or menacing messages online. Petitioners challenged Section 66A and Section 79(3)(b) under Article 19(1)(a) & 19(2).",
    },
    { "x-forwarded-for": "198.51.100.202" }
  );
  assert.equal(lvl2.status, 200);
  const r2 = lvl2.json.result;
  assert.equal(r2.hintLevel, 2);
  assert.ok(r2.statutoryPointers.length > 0, "Level 2 must supply statutoryPointers");
  assert.equal(r2.modelAnalysis, null, "Level 2 must still withhold final modelAnalysis");
  const shreyaAuth = r2.supportingAuthorities.find((a) => a.caseName?.includes("Shreya Singhal"));
  assert.ok(shreyaAuth, "Must retrieve Shreya Singhal authority");
  assert.equal(shreyaAuth.court, "Supreme Court of India");
  assert.equal(shreyaAuth.decisionDate, "2015-03-24");
  assert.ok(shreyaAuth.sourceUrl?.startsWith("https://"));
  console.log("PASS [2/8]: Level 2 Statutory & Reasoning Guidance + Verified Citations");

  // 3. Level 3 Detailed Explanation & Model Analysis
  const lvl3 = await postJson(
    "/api/trainer/logic-solver",
    {
      action: "hint",
      mode: "scenario",
      hintLevel: 3,
      scenarioId: "hist-shreya-singhal-2015",
      questionOrFacts:
        "Section 66A IT Act criminalized sending grossly offensive or menacing messages online. Petitioners challenged Section 66A and Section 79(3)(b) under Article 19(1)(a) & 19(2).",
    },
    { "x-forwarded-for": "198.51.100.203" }
  );
  assert.equal(lvl3.status, 200);
  const r3 = lvl3.json.result;
  assert.equal(r3.hintLevel, 3);
  assert.ok(r3.modelAnalysis, "Level 3 must unlock full modelAnalysis");
  assert.ok(r3.modelAnalysis.issueFraming.length > 10);
  assert.ok(r3.modelAnalysis.applicableLawAndPrecedent.length > 10);
  assert.ok(r3.modelAnalysis.applicationToFacts.length > 10);
  assert.ok(r3.modelAnalysis.tentativeConclusion.length > 10);
  console.log("PASS [3/8]: Level 3 Full Explanation & IRAC Model Analysis unlocked");

  // 4. Independent Legal Question Mode
  const indep = await postJson(
    "/api/trainer/logic-solver",
    {
      action: "hint",
      mode: "independent",
      hintLevel: 2,
      legalDomain: "Criminal Procedure (CrPC / BNSS)",
      jurisdiction: "High Court (Delhi)",
      questionOrFacts:
        "Can police arrest an accused without notice under Section 35 BNSS for an offence punishable with up to 3 years imprisonment, and are WhatsApp chats admissible without Section 63 BSA certification?",
    },
    { "x-forwarded-for": "198.51.100.204" }
  );
  assert.equal(indep.status, 200);
  assert.equal(indep.json.result.mode, "independent");
  assert.ok(
    indep.json.result.supportingAuthorities.some(
      (a) => a.section?.includes("35") || a.caseName?.includes("Arnesh Kumar")
    ),
    "Expected BNSS Section 35 or Arnesh Kumar in verified supporting authorities"
  );
  assert.ok(indep.json.result.epistemicBreakdown.hypotheticalReasoning.length > 0);
  console.log("PASS [4/8]: Independent Legal Question mode retrieves BNSS/Arnesh Kumar & BSA authorities");

  // 5. Submit Student Answer & Structured 5-Criterion Evaluation
  const evalRes = await postJson(
    "/api/trainer/logic-solver",
    {
      action: "evaluate_answer",
      mode: "scenario",
      scenarioId: "hist-shreya-singhal-2015",
      questionOrFacts:
        "Challenge to Section 66A IT Act for vagueness and overbreadth under Article 19(1)(a) & Article 19(2), and intermediary knowledge under Section 79(3)(b).",
      studentAnswer:
        "The primary issue is whether Section 66A of the IT Act, 2000 imposes a reasonable restriction under Article 19(2) on free speech under Article 19(1)(a). In Shreya Singhal v. Union of India (2015), the Supreme Court distinguished discussion and advocacy from incitement. Because terms like grossly offensive were unconstitutionally vague, Section 66A caused a chilling effect. Conversely, the State argued deterrence against online abuse, but the provision failed proportionality. Intermediary safe harbour under Section 79(3)(b) requires actual knowledge via a court order or government notification.",
    },
    { "x-forwarded-for": "198.51.100.205" }
  );
  assert.equal(evalRes.status, 200, `Evaluation failed: ${JSON.stringify(evalRes.json)}`);
  const ev = evalRes.json.result;
  assert.equal(ev.action, "evaluate_answer");
  assert.ok(ev.overallScore >= 0 && ev.overallScore <= 100);
  assert.ok(ev.criteria.issueIdentification.criterion === "Issue Identification");
  assert.ok(ev.criteria.legalAuthority.criterion === "Legal Authority");
  assert.ok(ev.criteria.applicationOfFacts.criterion === "Application of Facts");
  assert.ok(ev.criteria.argumentQuality.criterion === "Argument Quality");
  assert.ok(ev.criteria.missingConsiderations.criterion === "Missing Considerations");
  assert.ok(ev.supportingAuthorities.length > 0);
  console.log(`PASS [5/8]: Structured 5-criterion evaluation returned (${ev.overallScore}/100, ${ev.gradeBand})`);

  // 6. Input Validation (invalid hint level / missing scenario context)
  const badInput = await postJson(
    "/api/trainer/logic-solver",
    {
      action: "hint",
      mode: "scenario",
      hintLevel: 9,
      questionOrFacts: "Test missing scenarioId and invalid hint level.",
    },
    { "x-forwarded-for": "198.51.100.206" }
  );
  assert.equal(badInput.status, 400);
  assert.equal(badInput.json.status, "invalid_input");
  console.log("PASS [6/8]: Invalid input rejected cleanly with HTTP 400");

  // 7. Logic Solver History GET & POST guards
  const histGet = await fetch(`${BASE_URL}/api/trainer/logic-solver/history`);
  assert.equal(histGet.status, 200);
  const histGetJson = await histGet.json();
  assert.ok(Array.isArray(histGetJson.conversations));
  assert.ok(Array.isArray(histGetJson.evaluations));

  const histPost = await postJson("/api/trainer/logic-solver/history", {
    action: "save_conversation",
    title: "Test Session",
    messages: [],
  });
  assert.ok(
    histPost.status === 503 || histPost.status === 401,
    `Expected 503 or 401 when unauthenticated/unconfigured, got ${histPost.status}`
  );
  console.log(`PASS [7/8]: History persistence endpoints verified (POST guard HTTP ${histPost.status})`);

  // 8. Rate limiting (25/min -> 26th returns 429)
  const rlHeader = { "x-forwarded-for": "198.51.100.250" };
  for (let i = 1; i <= 25; i += 1) {
    const r = await postJson(
      "/api/trainer/logic-solver",
      {
        action: "hint",
        mode: "independent",
        hintLevel: 1,
        legalDomain: "Constitutional Law",
        questionOrFacts: "What does Article 21 protect after Maneka Gandhi?",
      },
      rlHeader
    );
    assert.equal(r.status, 200, `Request ${i}/25 failed with ${r.status}`);
  }
  const throttled = await postJson(
    "/api/trainer/logic-solver",
    {
      action: "hint",
      mode: "independent",
      hintLevel: 1,
      legalDomain: "Constitutional Law",
      questionOrFacts: "What does Article 21 protect after Maneka Gandhi?",
    },
    rlHeader
  );
  assert.equal(throttled.status, 429);
  assert.equal(throttled.json.status, "rate_limited");
  assert.ok(throttled.headers.get("retry-after"));
  console.log("PASS [8/8]: Server-side rate limiting verified (HTTP 429)");

  console.log("\nAll 8 Logic Solver integration checks passed.");
}

run().catch((err) => {
  console.error("Logic Solver test suite failed:", err);
  process.exit(1);
});
