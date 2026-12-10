export interface LegalMapping {
  ipcSection: string;
  bnsSection: string;
  crimeName: string;
  punishment: string;
  difference: string;
}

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

export const getBackendUrl = (): string => {
  const configured = process.env.NEXT_PUBLIC_BACKEND_URL?.trim();
  if (configured && configured !== "undefined") {
    return configured.replace(/\/$/, "");
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://127.0.0.1:8000";
    }
  }
  return "http://127.0.0.1:8000";
};

export const getBackendWsUrl = (): string => {
  return getBackendUrl().replace(/^http/, "ws");
};

export const LegalService = {
  /**
   * Map an IPC section or crime name to its BNS equivalent
   */
  async mapLaw(query: string): Promise<LegalMapping | null> {
    try {
      const res = await fetch(`${getBackendUrl()}/map_law`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      console.error("Legal Mapping Error:", e);
      return null;
    }
  },

  /**
   * Get BNSS-compliant bail suggestion and draft
   */
  async suggestBail(applicantName: string, idNumber: string, caseDescription: string): Promise<BailSuggestion | null> {
    try {
      const res = await fetch(`${getBackendUrl()}/suggest_bail`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          applicant_name: applicantName,
          id_number: idNumber,
          case_description: caseDescription
        }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      console.error("Bail Suggestion Error:", e);
      return null;
    }
  },

  /**
   * Analyze dual lawyer arguments (Prosecution vs Defense)
   */
  async analyzeArguments(prosecution: string, defense: string, scenario: string): Promise<ArgumentAnalysis | null> {
    try {
      const res = await fetch(`${getBackendUrl()}/analyze_arguments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prosecution, defense, scenario }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      console.error("Argument Analysis Error:", e);
      return null;
    }
  }
};
