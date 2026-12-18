export interface ServerLlmCallOptions {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}

export interface ServerLlmCallResult {
  text: string | null;
  provider: "groq" | "openai-compatible" | "gemini" | "none";
}

/**
 * Shared server-side LLM gateway for Nyaya AI modules.
 * Refuses execution in browser contexts so API keys never leak client-side.
 */
export async function callServerIntelligenceLlm(
  options: ServerLlmCallOptions
): Promise<ServerLlmCallResult> {
  if (typeof window !== "undefined") {
    throw new Error("Security violation: callServerIntelligenceLlm must only run on the server.");
  }

  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openAiKey = process.env.LLM_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!groqKey && !openAiKey && !geminiKey) {
    return { text: null, provider: "none" };
  }

  const temperature = options.temperature ?? 0.15;
  const timeoutMs = options.timeoutMs ?? 15000;
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(timeoutMs)
      : undefined;

  try {
    if (groqKey || openAiKey) {
      const isGroq = Boolean(groqKey);
      const endpoint = isGroq
        ? "https://api.groq.com/openai/v1/chat/completions"
        : process.env.LLM_BASE_URL?.trim() || "https://api.openai.com/v1/chat/completions";
      const model = isGroq
        ? process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile"
        : process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

      const payload: Record<string, unknown> = {
        model,
        temperature,
        messages: [
          { role: "system", content: options.systemPrompt },
          { role: "user", content: options.userPrompt },
        ],
      };
      if (options.jsonMode) {
        payload.response_format = { type: "json_object" };
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey || openAiKey}`,
        },
        signal,
        body: JSON.stringify(payload),
      });

      if (!res.ok) return { text: null, provider: isGroq ? "groq" : "openai-compatible" };
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content?.trim() || null;
      return { text: content, provider: isGroq ? "groq" : "openai-compatible" };
    }

    if (geminiKey) {
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
      const generationConfig: Record<string, unknown> = { temperature };
      if (options.jsonMode) {
        generationConfig.responseMimeType = "application/json";
      }

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: options.systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: options.userPrompt }] }],
            generationConfig,
          }),
        }
      );

      if (!res.ok) return { text: null, provider: "gemini" };
      const data = await res.json();
      const content = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
      return { text: content, provider: "gemini" };
    }
  } catch {
    return { text: null, provider: "none" };
  }

  return { text: null, provider: "none" };
}
