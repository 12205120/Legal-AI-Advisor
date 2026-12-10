import { searchKnowledgeEngine, type HybridSearchOptions } from "./retriever";
import type { KnowledgeSearchAnswerResponse, RetrievedAuthorityMatch } from "./types";

const MIN_RELIABLE_SCORE = 0.2;

function formatSourceTag(m: RetrievedAuthorityMatch): string {
  const loc = [m.sectionNumber, m.paragraphNumber].filter(Boolean).join(", ");
  const datePart = m.documentDate ? `, ${m.documentDate}` : "";
  const citePart = m.citation ? ` [${m.citation}]` : "";
  return `${m.title}${loc ? ` (${loc})` : ""}${citePart} — ${m.issuingAuthority}${datePart}`;
}

async function synthesizeGroundedSummary(
  query: string,
  matches: RetrievedAuthorityMatch[]
): Promise<string | null> {
  const groqKey = process.env.GROQ_API_KEY;
  const openAiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!groqKey && !openAiKey && !geminiKey) return null;

  const contextLines = matches
    .map(
      (m, i) =>
        `[Source ${i + 1}] Title: ${m.title} | Status: ${m.legislationStatus} | Section/Para: ${
          m.sectionNumber || m.paragraphNumber || "N/A"
        } | Authority: ${m.issuingAuthority} | Date: ${m.documentDate} | Citation: ${
          m.citation || "N/A"
        } | URL: ${m.sourceUrl}\nExcerpt: ${m.excerpt}`
    )
    .join("\n\n");

  const prompt = [
    "Answer the legal research query strictly using ONLY the verified Sources provided below.",
    "STRICT RULES:",
    "1. Cite exact source numbers [Source 1], titles, sections/paragraphs, and dates from the context.",
    "2. Explicitly distinguish CURRENT legislation (e.g. Constitution, BNS, BNSS, BSA 2023) from HISTORICAL/REPEALED legislation (e.g. IPC 1860, CrPC 1973, IEA 1872) whenever both appear.",
    "3. NEVER invent any statute, section number, judgment, date, citation, or URL not present verbatim in the context.",
    "4. Keep the answer concise, accurate, and scholarly.",
    `Query: ${query}`,
    `Verified Sources:\n${contextLines}`,
  ].join("\n\n");

  try {
    if (groqKey || openAiKey) {
      const isGroq = Boolean(groqKey);
      const endpoint = isGroq
        ? "https://api.groq.com/openai/v1/chat/completions"
        : process.env.LLM_BASE_URL || "https://api.openai.com/v1/chat/completions";
      const model = isGroq
        ? process.env.GROQ_MODEL || "llama-3.3-70b-versatile"
        : process.env.OPENAI_MODEL || "gpt-4o-mini";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey || openAiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      return text || null;
    }

    if (geminiKey) {
      const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.15 },
          }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return text || null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function answerLegalQueryWithCitations(
  options: HybridSearchOptions
): Promise<KnowledgeSearchAnswerResponse> {
  const { matches, retrievalMode } = await searchKnowledgeEngine(options);
  const reliableMatches = matches.filter((m) => m.combinedScore >= MIN_RELIABLE_SCORE);

  // Strict non-fabrication guard when no reliable verified match is retrieved
  if (reliableMatches.length === 0) {
    const notice =
      "No reliable verified authority was found in the Nyaya AI Legal Knowledge Engine for this query. To prevent fabricated citations, no statutes, section numbers, or judgments were synthesized. Try refining your terms or submit an official source through Document Ingestion for admin verification.";

    return {
      query: options.query,
      authorityFound: false,
      answer: notice,
      noAuthorityNotice: notice,
      currentLegislationCitations: [],
      historicalLegislationCitations: [],
      judicialPrecedentCitations: [],
      allMatches: [],
      retrievalMode,
      sourceMode: "verified-extraction",
    };
  }

  const currentLegislationCitations = reliableMatches.filter(
    (m) => m.legislationStatus === "current_legislation"
  );
  const historicalLegislationCitations = reliableMatches.filter(
    (m) => m.legislationStatus === "historical_legislation"
  );
  const judicialPrecedentCitations = reliableMatches.filter(
    (m) => m.legislationStatus === "judicial_precedent"
  );

  const aiSummary = await synthesizeGroundedSummary(options.query, reliableMatches);
  if (aiSummary) {
    return {
      query: options.query,
      authorityFound: true,
      answer: aiSummary,
      noAuthorityNotice: null,
      currentLegislationCitations,
      historicalLegislationCitations,
      judicialPrecedentCitations,
      allMatches: reliableMatches,
      retrievalMode,
      sourceMode: "ai-server",
    };
  }

  // Deterministic, zero-hallucination citation answer built strictly from retrieved records
  const sections: string[] = [];
  if (currentLegislationCitations.length > 0) {
    const bullets = currentLegislationCitations.map(
      (m) => `• [CURRENT LEGISLATION] ${formatSourceTag(m)}: ${m.excerpt}`
    );
    sections.push(`Current Applicable Indian Legislation:\n${bullets.join("\n")}`);
  }
  if (judicialPrecedentCitations.length > 0) {
    const bullets = judicialPrecedentCitations.map(
      (m) => `• [VERIFIED PRECEDENT] ${formatSourceTag(m)}: ${m.excerpt}`
    );
    sections.push(`Verified Judicial Precedents:\n${bullets.join("\n")}`);
  }
  if (historicalLegislationCitations.length > 0) {
    const bullets = historicalLegislationCitations.map(
      (m) =>
        `• [HISTORICAL / REPEALED] ${formatSourceTag(m)}${
          m.supersededBy ? ` (Superseded by: ${m.supersededBy})` : ""
        }: ${m.excerpt}`
    );
    sections.push(
      `Historical / Superseded Provisions (Retained for Transition & Precedent Context):\n${bullets.join("\n")}`
    );
  }

  return {
    query: options.query,
    authorityFound: true,
    answer: sections.join("\n\n"),
    noAuthorityNotice: null,
    currentLegislationCitations,
    historicalLegislationCitations,
    judicialPrecedentCitations,
    allMatches: reliableMatches,
    retrievalMode,
    sourceMode: "verified-extraction",
  };
}
