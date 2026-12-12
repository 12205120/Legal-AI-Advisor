export interface BailSuggestion {
  bailType: string;
  reason: string;
  draftTemplate: string;
  error?: string;
}

export interface ArgumentAnalysis {
  prosecutionStrength: string;
  defenseStrength: string;
  contradictions: string[];
  legalPrecedents: string[];
  benchOpinion: string;
}

const LOCAL_DEFAULT_BACKEND_URL = "http://127.0.0.1:8000";

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1" ||
    normalized === "[::1]" ||
    normalized === "0.0.0.0"
  );
}

function isLoopbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return isLoopbackHost(parsed.hostname);
  } catch {
    return /localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0/i.test(rawUrl);
  }
}

function createRequestSignal(timeoutMs = 8000): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
}

/**
 * Resolves the optional external FastAPI legal service base URL.
 * - Uses `NEXT_PUBLIC_BACKEND_URL` when explicitly configured (ignoring loopback values on deployed origins).
 * - Falls back to `http://127.0.0.1:8000` ONLY during local development (`localhost` / `127.0.0.1` or `NODE_ENV === "development"`).
 * - Returns `""` on Vercel / non-local production builds when no hosted external backend is configured,
 *   preventing client browsers from attempting loopback requests to end-user machines.
 */
export const getBackendUrl = (): string => {
  const configured = process.env.NEXT_PUBLIC_BACKEND_URL?.trim();
  const isBrowser = typeof window !== "undefined";
  const isLocalClient = isBrowser && isLoopbackHost(window.location.hostname);

  if (configured && configured !== "undefined") {
    const normalized = configured.replace(/\/+$/, "");
    // Guard against accidentally deploying a local loopback URL into production Vercel env
    if (isLoopbackUrl(normalized) && ((!isBrowser && process.env.NODE_ENV !== "development") || (isBrowser && !isLocalClient))) {
      return "";
    }
    return normalized;
  }

  if (isLocalClient) {
    return LOCAL_DEFAULT_BACKEND_URL;
  }

  if (!isBrowser && process.env.NODE_ENV === "development") {
    return LOCAL_DEFAULT_BACKEND_URL;
  }

  return "";
};

export const isExternalBackendConfigured = (): boolean => {
  return getBackendUrl().length > 0;
};

export const getBackendWsUrl = (): string => {
  const baseUrl = getBackendUrl();
  if (!baseUrl) return "";
  return baseUrl.replace(/^http/, "ws");
};

export const LegalService = {
  /**
   * Get BNSS-compliant bail suggestion and draft from optional external service
   */
  async suggestBail(applicantName: string, idNumber: string, caseDescription: string): Promise<BailSuggestion | null> {
    const baseUrl = getBackendUrl();
    if (!baseUrl) return null;
    try {
      const res = await fetch(`${baseUrl}/suggest_bail`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicant_name: applicantName,
          id_number: idNumber,
          case_description: caseDescription,
        }),
        signal: createRequestSignal(),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  /**
   * Analyze dual lawyer arguments (Prosecution vs Defense) via optional external service
   */
  async analyzeArguments(prosecution: string, defense: string, scenario: string): Promise<ArgumentAnalysis | null> {
    const baseUrl = getBackendUrl();
    if (!baseUrl) return null;
    try {
      const res = await fetch(`${baseUrl}/analyze_arguments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prosecution, defense, scenario }),
        signal: createRequestSignal(),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },
};
