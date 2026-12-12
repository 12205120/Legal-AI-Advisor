import {
  lookupVerifiedMapping,
  type NewLegislationCode,
  type OldLegislationCode,
  UNAVAILABLE_MAPPING_MESSAGE,
  type VerifiedStatuteMapping,
} from "./verified_mappings";

export interface MapperApiResponse {
  status: "verified_match" | "unverified_or_missing";
  found: boolean;
  verificationPending: boolean;
  message: string;
  mapping: VerifiedStatuteMapping | null;
  relatedMatches: VerifiedStatuteMapping[];
  aiPlainExplanation: string | null;
  discrepancyFlagged: boolean;
  discrepancyNote: string | null;
  sourceMode: "verified-authoritative-table" | "verified-with-ai-explanation";
}

function detectAiSectionConflict(aiText: string, mapping: VerifiedStatuteMapping): boolean {
  const expectedNums = new Set<string>([
    ...(mapping.oldSection.toLowerCase().match(/\d+[a-z]?/g) || []),
    ...((mapping.newSection || "").toLowerCase().match(/\d+[a-z]?/g) || []),
    "358",
    "531",
    "170",
    "2023",
    "2024",
    "1860",
    "1973",
    "1974",
    "1872",
  ]);

  // Flag if AI asserts a conflicting "Section <num>" outside the verified mapping
  const mentionedSections = aiText.match(/\bSection\s+(\d+[A-Za-z]?)\b/gi) || [];
  for (const mention of mentionedSections) {
    const num = mention.replace(/^Section\s+/i, "").toLowerCase();
    if (!expectedNums.has(num)) {
      return true;
    }
  }
  return false;
}

async function generateGroundedExplanation(mapping: VerifiedStatuteMapping): Promise<string | null> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openAiKey = process.env.LLM_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!groqKey && !openAiKey && !geminiKey) return null;

  const prompt = [
    "Summarize ONLY the verified Indian legal transition record below in 2-3 clear sentences for a law student.",
    "STRICT RULE: Do NOT mention any section numbers other than those explicitly listed in the Verified Record.",
    `Verified Record:`,
    `- Old Act & Section: ${mapping.oldCode} ${mapping.oldSection} (${mapping.oldTitle})`,
    `- New Act & Section: ${mapping.newCode} ${mapping.newSection || "None (Omitted)"} (${mapping.newTitle || ""})`,
    `- Classification: ${mapping.classification}`,
    `- Verified Material Change: ${mapping.plainLanguageChanges}`,
    `- Source: ${mapping.sourceSectionRef}`,
  ].join("\n");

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
          temperature: 0.1,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.choices?.[0]?.message?.content?.trim() || null;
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
            generationConfig: { temperature: 0.1 },
          }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }
  } catch {
    return null;
  }

  return null;
}

export async function resolveLegalMapping(params: {
  oldCode: OldLegislationCode;
  newCode: NewLegislationCode;
  sectionQuery: string;
}): Promise<MapperApiResponse> {
  const lookup = lookupVerifiedMapping(params);

  // Critical non-fabrication rule: never replace missing/unverified records with an AI guess
  if (!lookup.found || !lookup.mapping) {
    return {
      status: "unverified_or_missing",
      found: false,
      verificationPending: lookup.verificationPending,
      message: lookup.errorMessage || UNAVAILABLE_MAPPING_MESSAGE,
      mapping: null,
      relatedMatches: [],
      aiPlainExplanation: null,
      discrepancyFlagged: false,
      discrepancyNote: null,
      sourceMode: "verified-authoritative-table",
    };
  }

  const verified = lookup.mapping;
  const aiText = await generateGroundedExplanation(verified);
  if (aiText) {
    const conflict = detectAiSectionConflict(aiText, verified);
    return {
      status: "verified_match",
      found: true,
      verificationPending: false,
      message: `Verified ${verified.classification} mapping found (${verified.sourceSectionRef}).`,
      mapping: verified,
      relatedMatches: lookup.relatedMatches,
      aiPlainExplanation: conflict ? null : aiText,
      discrepancyFlagged: conflict,
      discrepancyNote: conflict
        ? "AI explanation referenced an unverified section outside the authoritative mapping record and was suppressed. Showing only verified statutory text."
        : null,
      sourceMode: conflict ? "verified-authoritative-table" : "verified-with-ai-explanation",
    };
  }

  return {
    status: "verified_match",
    found: true,
    verificationPending: false,
    message: `Verified ${verified.classification} mapping found (${verified.sourceSectionRef}).`,
    mapping: verified,
    relatedMatches: lookup.relatedMatches,
    aiPlainExplanation: null,
    discrepancyFlagged: false,
    discrepancyNote: null,
    sourceMode: "verified-authoritative-table",
  };
}
