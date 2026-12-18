import constitutionData from "../../data/legal/constitution.json";
import bnsData from "../../data/legal/bns_2023.json";
import { searchKnowledgeEngine } from "../knowledge_engine/retriever";
import { createServerSupabaseClient } from "../supabase/server";
import { isSupabaseConfigured } from "../supabase/config";
import { VERIFIED_INDIAN_CASES, type VerifiedCaseRecord } from "../scenario/verified_cases";
import type { LogicSolverScenarioContext, VerifiedLegalAuthority } from "./schema";

interface StatuteEntry {
  id: string;
  title: string;
  statute: string;
  section: string;
  decisionDate: string;
  sourceUrl: string;
  summary: string;
  legalDomain: string;
  keywords: string[];
}

const VERIFIED_STATUTE_ENTRIES: StatuteEntry[] = [
  ...constitutionData.map((item) => ({
    id: `stat-const-${item.ArtNo}`,
    title: `Constitution of India — ${item.ArtNo === "0" ? "Preamble" : `Article ${item.ArtNo}`}: ${item.Name}`,
    statute: "Constitution of India",
    section: item.ArtNo === "0" ? "Preamble" : `Article ${item.ArtNo}`,
    decisionDate: "1950-01-26 (Commencement)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary: item.ArtDesc,
    legalDomain: "Constitutional Law",
    keywords: [
      "constitution",
      "article",
      item.ArtNo.toLowerCase(),
      item.Name.toLowerCase(),
      ...item.ArtDesc.toLowerCase().split(/\W+/).filter((w) => w.length > 4).slice(0, 10),
    ],
  })),
  ...bnsData.map((item) => ({
    id: `stat-bns-${item.SecNo}`,
    title: `Bharatiya Nyaya Sanhita, 2023 — Section ${item.SecNo}: ${item.Name}`,
    statute: "Bharatiya Nyaya Sanhita, 2023 (BNS)",
    section: `Section ${item.SecNo}`,
    decisionDate: "2024-07-01 (In Force)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary: item.SecDesc,
    legalDomain: "Criminal Law (IPC / BNS)",
    keywords: [
      "bns",
      "ipc",
      "criminal",
      item.SecNo.toLowerCase(),
      item.Name.toLowerCase(),
      ...item.SecDesc.toLowerCase().split(/\W+/).filter((w) => w.length > 4).slice(0, 10),
    ],
  })),
  {
    id: "stat-const-368",
    title: "Constitution of India — Article 368: Power of Parliament to amend the Constitution",
    statute: "Constitution of India",
    section: "Article 368",
    decisionDate: "1950-01-26 (Commencement)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary:
      "Prescribes the constituent power and special majority procedure for constitutional amendments; held subject to the Basic Structure doctrine in Kesavananda Bharati (1973).",
    legalDomain: "Constitutional Law",
    keywords: ["amendment", "basic structure", "article 368", "constituent", "parliament"],
  },
  {
    id: "stat-bnss-35",
    title: "Bharatiya Nagarik Suraksha Sanhita, 2023 — Section 35: When police may arrest without warrant",
    statute: "Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS)",
    section: "Section 35 (Replaces CrPC § 41 / § 41A)",
    decisionDate: "2024-07-01 (In Force)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary:
      "Requires recorded reasons and necessity conditions before arrest without warrant for offences punishable up to 7 years, and issuance of a notice of appearance where arrest is unnecessary.",
    legalDomain: "Criminal Procedure (CrPC / BNSS)",
    keywords: ["arrest", "warrant", "notice", "41", "41a", "bnss", "crpc", "magistrate", "remand", "dowry", "498a"],
  },
  {
    id: "stat-bnss-480-482",
    title: "Bharatiya Nagarik Suraksha Sanhita, 2023 — Sections 480 & 482: Bail & Anticipatory Bail",
    statute: "Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS)",
    section: "Sections 480 & 482 (Replace CrPC §§ 437, 438)",
    decisionDate: "2024-07-01 (In Force)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary:
      "Governs regular bail in non-bailable offences and direction for grant of bail to a person apprehending arrest (anticipatory bail), weighed against flight risk, tampering, and investigation needs.",
    legalDomain: "Criminal Procedure (CrPC / BNSS)",
    keywords: ["bail", "anticipatory", "437", "438", "480", "482", "detention", "custody", "fir"],
  },
  {
    id: "stat-bsa-63",
    title: "Bharatiya Sakshya Adhiniyam, 2023 — Section 63: Admissibility of electronic records",
    statute: "Bharatiya Sakshya Adhiniyam, 2023 (BSA)",
    section: "Section 63 (Replaces IEA § 65B)",
    decisionDate: "2024-07-01 (In Force)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary:
      "Establishes conditions and mandatory certification requirements (including hash value/device details) for admissibility of electronic or digital records as evidence.",
    legalDomain: "Evidence Law (IEA / BSA)",
    keywords: ["electronic", "evidence", "certificate", "65b", "63", "bsa", "iea", "digital", "cctv", "cd", "whatsapp", "log"],
  },
  {
    id: "stat-contract-10-11",
    title: "Indian Contract Act, 1872 — Sections 10 & 11: Competent parties & free consent",
    statute: "Indian Contract Act, 1872",
    section: "Sections 10, 11 & 65",
    decisionDate: "1872-09-01 (In Force)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary:
      "Agreements are enforceable contracts when made by free consent of competent parties (majority age and sound mind) for lawful consideration and lawful object.",
    legalDomain: "Contract & Commercial Law",
    keywords: ["contract", "minor", "void", "consent", "breach", "damages", "consideration", "arbitration", "73"],
  },
  {
    id: "stat-it-79-69a",
    title: "Information Technology Act, 2000 — Sections 69A & 79: Blocking & Intermediary Safe Harbour",
    statute: "Information Technology Act, 2000",
    section: "Sections 69A & 79",
    decisionDate: "2000-10-17 (In Force)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary:
      "Authorizes reasoned blocking directions in the interest of sovereignty, security, or public order (§ 69A) and grants conditional safe-harbour exemption to intermediaries (§ 79).",
    legalDomain: "Cyber & IT Law",
    keywords: ["cyber", "intermediary", "66a", "69a", "79", "takedown", "social media", "online", "speech", "it act"],
  },
  {
    id: "stat-posh-2013",
    title: "POSH Act, 2013 & Constitutional Protections — Workplace Dignity & Family/Personal Law",
    statute: "Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013",
    section: "Sections 4, 9 & 11 (Codifying Vishaka Guidelines)",
    decisionDate: "2013-12-09 (In Force)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary:
      "Mandates Internal Complaints Committees and redressal procedures for workplace sexual harassment, codifying Supreme Court guidelines in Vishaka v. State of Rajasthan (1997).",
    legalDomain: "Family & Personal Law",
    keywords: ["workplace", "harassment", "vishaka", "posh", "family", "icc", "women", "maintenance", "custody"],
  },
  {
    id: "stat-epa-1986",
    title: "Environment (Protection) Act, 1986 — Hazardous Substances & Absolute Liability Safeguards",
    statute: "Environment (Protection) Act, 1986",
    section: "Sections 3, 5 & 15",
    decisionDate: "1986-11-19 (In Force)",
    sourceUrl: "https://www.indiacode.nic.in/",
    summary:
      "Empowers the Central Government to regulate hazardous industries and enforce environmental safeguards; enforced alongside constitutional Polluter Pays and Absolute Liability principles.",
    legalDomain: "Environmental Law",
    keywords: ["environment", "pollution", "hazardous", "leak", "oleum", "absolute liability", "ngt", "tribunal"],
  },
];

function caseToAuthority(c: VerifiedCaseRecord): VerifiedLegalAuthority {
  return {
    id: c.id,
    authorityType: "case",
    title: c.caseName,
    statute: c.statutoryFocus.join("; ") || null,
    section: null,
    caseName: c.caseName,
    citation: c.citations.join(" / ") || null,
    court: c.court,
    decisionDate: c.decisionDate,
    sourceUrl: c.sourceLinks[0]?.url ?? null,
    summary: `${c.proceduralBackground} ${c.legalIssues[0] || ""}`.trim(),
    legalDomain: c.legalDomain,
  };
}

function scoreMatch(text: string, queryTerms: string[], domainHint?: string, candidateDomain?: string): number {
  const lower = text.toLowerCase();
  let score = 0;
  for (const term of queryTerms) {
    if (term.length >= 3 && lower.includes(term)) {
      score += 2;
    }
  }
  if (domainHint && candidateDomain) {
    const d1 = domainHint.toLowerCase();
    const d2 = candidateDomain.toLowerCase();
    if (d1 === d2 || d2.includes(d1) || d1.includes(d2)) {
      score += 5;
    }
  }
  return score;
}

export async function retrieveVerifiedAuthorities(params: {
  queryText: string;
  legalDomain?: string;
  scenarioContext?: LogicSolverScenarioContext;
  limit?: number;
}): Promise<VerifiedLegalAuthority[]> {
  const limit = params.limit ?? 5;
  const combinedQuery = [
    params.queryText,
    params.legalDomain || "",
    params.scenarioContext?.title || "",
    params.scenarioContext?.statutoryFocus.join(" ") || "",
    params.scenarioContext?.legalIssues.join(" ") || "",
    params.scenarioContext?.caseName || "",
  ]
    .join(" ")
    .toLowerCase();

  const queryTerms = Array.from(
    new Set(combinedQuery.split(/[^a-z0-9]+/).filter((t) => t.length >= 3))
  );

  let dbCases: VerifiedCaseRecord[] = [];
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      if (supabase) {
        const { data } = await supabase
          .from("verified_legal_cases")
          .select("*")
          .eq("is_verified", true)
          .limit(30);
        if (data && data.length > 0) {
          dbCases = data.map((row) => ({
            id: row.id,
            caseName: row.case_name,
            court: row.court,
            jurisdiction: row.jurisdiction,
            legalDomain: row.legal_domain,
            difficulty: row.difficulty,
            decisionDate: row.decision_date,
            citations: Array.isArray(row.citations) ? row.citations : [],
            sourceLinks: Array.isArray(row.source_links) ? row.source_links : [],
            parties: row.parties || {
              petitionerOrProsecution: "Petitioner",
              respondentOrAccused: "Respondent",
              otherParties: [],
            },
            proceduralBackground: row.procedural_background || "",
            caseFacts: row.case_facts || "",
            legalIssues: Array.isArray(row.legal_issues) ? row.legal_issues : [],
            questions: Array.isArray(row.questions) ? row.questions : [],
            suggestedResearchAreas: Array.isArray(row.suggested_research_areas)
              ? row.suggested_research_areas
              : [],
            statutoryFocus: Array.isArray(row.statutory_focus) ? row.statutory_focus : [],
          }));
        }
      }
    } catch {
      // Fallback safely to curated VERIFIED_INDIAN_CASES if DB read fails
    }
  }

  const mergedCasesMap = new Map<string, VerifiedCaseRecord>();
  for (const c of VERIFIED_INDIAN_CASES) mergedCasesMap.set(c.id, c);
  for (const c of dbCases) mergedCasesMap.set(c.id, c);
  const allCases = Array.from(mergedCasesMap.values());

  const scoredCases = allCases
    .map((c) => {
      const text = [
        c.caseName,
        c.court,
        c.legalDomain,
        c.proceduralBackground,
        c.caseFacts,
        c.legalIssues.join(" "),
        c.statutoryFocus.join(" "),
      ].join(" ");
      let score = scoreMatch(text, queryTerms, params.legalDomain || params.scenarioContext?.legalDomain, c.legalDomain);
      if (
        params.scenarioContext &&
        !params.scenarioContext.isHypothetical &&
        (c.id === params.scenarioContext.id ||
          c.caseName.toLowerCase() === (params.scenarioContext.caseName || params.scenarioContext.title).toLowerCase())
      ) {
        score += 25;
      }
      return { item: caseToAuthority(c), score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const scoredStatutes = VERIFIED_STATUTE_ENTRIES.map((s) => {
    const text = `${s.title} ${s.statute} ${s.section} ${s.summary} ${s.keywords.join(" ")}`;
    const score = scoreMatch(
      text,
      queryTerms,
      params.legalDomain || params.scenarioContext?.legalDomain,
      s.legalDomain
    );
    const auth: VerifiedLegalAuthority = {
      id: s.id,
      authorityType: "statute",
      title: s.title,
      statute: s.statute,
      section: s.section,
      caseName: null,
      citation: null,
      court: "Enacted Statute / Constitution of India",
      decisionDate: s.decisionDate,
      sourceUrl: s.sourceUrl,
      summary: s.summary,
      legalDomain: s.legalDomain,
    };
    return { item: auth, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  // Interleave verified statutes and cases so both statutory text and precedent appear concisely
  const selected: VerifiedLegalAuthority[] = [];
  const seenIds = new Set<string>();
  const maxCases = Math.max(2, Math.floor(limit / 2));
  const maxStats = limit - maxCases;

  for (const c of scoredCases.slice(0, maxCases)) {
    if (!seenIds.has(c.item.id)) {
      selected.push(c.item);
      seenIds.add(c.item.id);
    }
  }
  for (const st of scoredStatutes.slice(0, maxStats)) {
    if (!seenIds.has(st.item.id)) {
      selected.push(st.item);
      seenIds.add(st.item.id);
    }
  }

  // Fallback if query is very broad: include Constitution Article 21 + BNS Section 1 / general constitutional baseline
  if (selected.length === 0) {
    const art21 = VERIFIED_STATUTE_ENTRIES.find((s) => s.id === "stat-const-21");
    const maneka = allCases.find((c) => c.id === "hist-maneka-gandhi-1978");
    if (art21) {
      selected.push({
        id: art21.id,
        authorityType: "statute",
        title: art21.title,
        statute: art21.statute,
        section: art21.section,
        caseName: null,
        citation: null,
        court: "Enacted Statute / Constitution of India",
        decisionDate: art21.decisionDate,
        sourceUrl: art21.sourceUrl,
        summary: art21.summary,
        legalDomain: art21.legalDomain,
      });
    }
    if (maneka) selected.push(caseToAuthority(maneka));
  }

  // Supplement with verified Legal Knowledge Engine documents (pgvector + verified uploads)
  try {
    const { matches } = await searchKnowledgeEngine({
      query: combinedQuery.slice(0, 300),
      legalDomain: params.legalDomain,
      includeHistorical: true,
      limit: Math.max(2, limit),
    });
    for (const m of matches) {
      if (selected.length >= limit) break;
      if (m.combinedScore < 0.2) continue;
      if (seenIds.has(m.documentId) || seenIds.has(m.chunkId)) continue;
      const alreadyByTitle = selected.some(
        (existing) => existing.title.toLowerCase() === m.title.toLowerCase()
      );
      if (alreadyByTitle) continue;
      selected.push({
        id: m.chunkId,
        authorityType: m.legislationStatus === "judicial_precedent" ? "case" : "statute",
        title: m.title,
        statute: m.legislationStatus === "judicial_precedent" ? null : m.title,
        section: m.sectionNumber || m.paragraphNumber || null,
        caseName: m.legislationStatus === "judicial_precedent" ? m.title : null,
        citation: m.citation,
        court: m.issuingAuthority,
        decisionDate: m.documentDate,
        sourceUrl: m.sourceUrl,
        summary: m.excerpt,
        legalDomain: m.legalDomain,
      });
      seenIds.add(m.chunkId);
    }
  } catch {
    // Keep curated/DB authorities intact if Knowledge Engine retrieval fails
  }

  return selected.slice(0, limit);
}
