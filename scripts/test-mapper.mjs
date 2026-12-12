import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3012";
const UNAVAILABLE_MSG =
  "Unable to verify this legal mapping from the available authoritative sources.";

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

function loadTsModule(relPath) {
  const absPath = path.resolve(process.cwd(), relPath);
  const source = fs.readFileSync(absPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const req = createRequire(absPath);
  const fn = new Function("exports", "require", "module", outputText);
  fn(mod.exports, req, mod);
  return mod.exports;
}

async function run() {
  console.log(`Testing Nyaya AI Zero-Hallucination Mapper against ${BASE_URL}...`);

  // 1. Metadata & Verified Index endpoint
  const meta = await getJson("/api/mapper");
  assert.equal(meta.status, 200, `GET /api/mapper failed: ${JSON.stringify(meta.json)}`);
  assert.equal(meta.json.status, "ready");
  assert.equal(meta.json.oldLegislations.length, 3);
  assert.equal(meta.json.newLegislations.length, 3);
  assert.equal(meta.json.classifications.length, 5);
  assert.ok(
    Array.isArray(meta.json.verifiedIndex) && meta.json.verifiedIndex.length >= 21,
    "Expected at least 21 verified mappings in verifiedIndex"
  );
  console.log("PASS [1/8]: GET /api/mapper returns legislations, classifications, and verified index");

  // 2. IPC -> BNS: Exact, Partial, Modified, No direct equivalent
  const ipc420 = await postJson(
    "/api/mapper",
    { oldCode: "IPC", newCode: "BNS", sectionQuery: "420" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(ipc420.status, 200);
  assert.equal(ipc420.json.result.found, true);
  assert.equal(ipc420.json.result.mapping.classification, "Exact equivalent");
  assert.equal(ipc420.json.result.mapping.newSection, "Section 318(4)");
  assert.equal(ipc420.json.result.mapping.oldLegislationDate, "1860-10-06");
  assert.equal(ipc420.json.result.mapping.newLegislationDate, "2024-07-01");
  assert.ok(ipc420.json.result.mapping.transitionalAndSavingsNote.includes("358"));

  const ipc302 = await postJson(
    "/api/mapper",
    { oldCode: "IPC", newCode: "BNS", sectionQuery: "Section 302" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(ipc302.status, 200);
  assert.equal(ipc302.json.result.mapping.classification, "Modified provision");
  assert.equal(ipc302.json.result.mapping.newSection, "Section 103");

  const ipc124a = await postJson(
    "/api/mapper",
    { oldCode: "IPC", newCode: "BNS", sectionQuery: "124A" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(ipc124a.status, 200);
  assert.equal(ipc124a.json.result.mapping.classification, "Partial equivalent");
  assert.ok(ipc124a.json.result.mapping.newSection.includes("152"));

  const ipc377 = await postJson(
    "/api/mapper",
    { oldCode: "IPC", newCode: "BNS", sectionQuery: "377" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(ipc377.status, 200);
  assert.equal(ipc377.json.result.mapping.classification, "No direct equivalent");
  assert.equal(ipc377.json.result.mapping.newSection, null);
  console.log("PASS [2/8]: IPC -> BNS exact, modified, partial, and no-equivalent classifications verified");

  // 3. CrPC -> BNSS & IEA -> BSA transitions + savings provisions
  const crpc438 = await postJson(
    "/api/mapper",
    { oldCode: "CrPC", newCode: "BNSS", sectionQuery: "438" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(crpc438.status, 200);
  assert.equal(crpc438.json.result.mapping.newSection, "Section 482");
  assert.equal(crpc438.json.result.mapping.classification, "Modified provision");
  assert.ok(crpc438.json.result.mapping.transitionalAndSavingsNote.includes("531"));

  const crpc482 = await postJson(
    "/api/mapper",
    { oldCode: "CrPC", newCode: "BNSS", sectionQuery: "482" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(crpc482.status, 200);
  assert.equal(crpc482.json.result.mapping.newSection, "Section 528");
  assert.equal(crpc482.json.result.mapping.classification, "Exact equivalent");

  const iea65b = await postJson(
    "/api/mapper",
    { oldCode: "IEA", newCode: "BSA", sectionQuery: "65B" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(iea65b.status, 200);
  assert.equal(iea65b.json.result.mapping.newSection, "Section 63");
  assert.ok(iea65b.json.result.mapping.transitionalAndSavingsNote.includes("170"));
  assert.ok(iea65b.json.result.mapping.sourceUrl.startsWith("https://"));

  const iea25 = await postJson(
    "/api/mapper",
    { oldCode: "IEA", newCode: "BSA", sectionQuery: "25" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(iea25.status, 200);
  assert.equal(iea25.json.result.mapping.newSection, "Section 23");
  assert.equal(iea25.json.result.mapping.classification, "Partial equivalent");
  console.log("PASS [3/8]: CrPC -> BNSS and IEA -> BSA mappings + savings clauses verified");

  // 4. Invalid / unindexed section fallback (zero-hallucination requirement)
  const missing = await postJson(
    "/api/mapper",
    { oldCode: "IPC", newCode: "BNS", sectionQuery: "999" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(missing.status, 200);
  assert.equal(missing.json.result.found, false);
  assert.equal(missing.json.result.status, "unverified_or_missing");
  assert.equal(missing.json.result.mapping, null);
  assert.equal(missing.json.result.message, UNAVAILABLE_MSG);
  console.log("PASS [4/8]: Unindexed section returns exact zero-hallucination fallback message");

  // 5. Invalid pair & empty input validation -> HTTP 400
  const mismatched = await postJson(
    "/api/mapper",
    { oldCode: "IPC", newCode: "BNSS", sectionQuery: "302" },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(mismatched.status, 400);
  assert.equal(mismatched.json.status, "invalid_input");

  const emptyQuery = await postJson(
    "/api/mapper",
    { oldCode: "IPC", newCode: "BNS", sectionQuery: "   " },
    { "x-forwarded-for": "198.51.100.111" }
  );
  assert.equal(emptyQuery.status, 400);
  console.log("PASS [5/8]: Mismatched statutory pair and blank search rejected with HTTP 400");

  // 6. Unverified-source & missing-metadata rejection check (unit test on verified_mappings.ts)
  const mappingsMod = loadTsModule("app/lib/mapper/verified_mappings.ts");
  const sampleBase = mappingsMod.VERIFIED_LEGAL_MAPPINGS[0];
  const customPool = [
    { ...sampleBase, id: "unverified-pending", oldSection: "Section 888", verificationStatus: "pending_review", keywords: ["888"] },
    { ...sampleBase, id: "missing-url", oldSection: "Section 889", sourceUrl: "", keywords: ["889"] },
    { ...sampleBase, id: "missing-ref", oldSection: "Section 890", sourceSectionRef: "   ", keywords: ["890"] },
  ];

  for (const sec of ["888", "889", "890"]) {
    const res = mappingsMod.lookupVerifiedMapping({
      oldCode: "IPC",
      newCode: "BNS",
      sectionQuery: sec,
      customPool,
    });
    assert.equal(res.found, false, `Expected unverified/incomplete section ${sec} to be rejected`);
    assert.equal(res.verificationPending, true);
    assert.equal(res.mapping, null);
    assert.equal(res.errorMessage, UNAVAILABLE_MSG);
  }
  console.log("PASS [6/8]: Unverified records and records missing source URL/ref are strictly rejected");

  // 7. Mobile responsiveness & UI state checks in Mapper.tsx
  const mapperSource = fs.readFileSync(
    path.resolve(process.cwd(), "app/modules/trainer/submodules/Mapper.tsx"),
    "utf8"
  );
  assert.ok(mapperSource.includes("grid-cols-1 md:grid-cols-3"), "Expected mobile single-column selector grid");
  assert.ok(mapperSource.includes("grid-cols-1 md:grid-cols-2"), "Expected mobile single-column comparison grid");
  assert.ok(mapperSource.includes("min-w-0"), "Expected overflow-safe grid child constraints");
  assert.ok(mapperSource.includes("LoadingState") && mapperSource.includes("ErrorState") && mapperSource.includes("EmptyState"));
  console.log("PASS [7/8]: Mobile responsive grids and loading/empty/error states verified in Mapper.tsx");

  // 8. Rate-limit enforcement check (isolated IP -> 41st request must return 429)
  const rlIp = `198.51.100.${Math.floor(Math.random() * 150) + 100}`;
  let got429 = false;
  for (let i = 0; i < 42; i++) {
    const r = await postJson(
      "/api/mapper",
      { oldCode: "IPC", newCode: "BNS", sectionQuery: "302" },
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
  assert.ok(got429, "Expected HTTP 429 after exceeding 40 requests/minute");
  console.log("PASS [8/8]: Rate limiter enforced (HTTP 429 + Retry-After header)");

  console.log("\nALL 8 MAPPER TESTS PASSED.");
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
