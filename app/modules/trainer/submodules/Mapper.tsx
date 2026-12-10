"use client";
import { useState } from "react";
import { ArrowLeftRight, ArrowRight, Scale } from "lucide-react";
import { getBackendUrl } from "@/app/lib/legal_service";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

interface MappingData {
  ipcSection: string;
  bnsSection: string;
  crimeName: string;
  punishment: string;
  difference: string;
  error?: string;
}

const IPC_BNS_FALLBACK: Record<string, MappingData> = {
  "302": {
    ipcSection: "IPC 302",
    bnsSection: "BNS 103",
    crimeName: "Murder",
    punishment: "Death or imprisonment for life, and fine.",
    difference:
      "Section 103 BNS replaces IPC 302 and adds specific mob lynching aggravated liability under 103(2).",
  },
  "307": {
    ipcSection: "IPC 307",
    bnsSection: "BNS 109",
    crimeName: "Attempt to Murder",
    punishment: "Imprisonment up to 10 years and fine; life imprisonment if hurt is caused.",
    difference:
      "BNS 109 retains the substantive structure of IPC 307 with modernized statutory terminology.",
  },
  "376": {
    ipcSection: "IPC 376",
    bnsSection: "BNS 64",
    crimeName: "Rape",
    punishment: "Rigorous imprisonment not less than 10 years up to life, and fine.",
    difference:
      "BNS consolidates sexual offences in Chapter V (Sections 63–70) with stricter timelines under BNSS.",
  },
  "379": {
    ipcSection: "IPC 379",
    bnsSection: "BNS 303",
    crimeName: "Theft",
    punishment:
      "Imprisonment up to 3 years, or fine, or both (community service for first-time small value theft).",
    difference:
      "BNS 303 introduces community service as a punishment for first-time petty theft under ₹5,000 if property is returned.",
  },
  "420": {
    ipcSection: "IPC 420",
    bnsSection: "BNS 318(4)",
    crimeName: "Cheating and Dishonestly Inducing Delivery of Property",
    punishment: "Imprisonment up to 7 years and fine.",
    difference: "BNS Section 318 unifies IPC Sections 415–420 into one streamlined cheating provision.",
  },
  "498a": {
    ipcSection: "IPC 498A",
    bnsSection: "BNS 85",
    crimeName: "Cruelty by Husband or Relatives",
    punishment: "Imprisonment up to 3 years and fine.",
    difference:
      "BNS 85/86 preserves the offence of domestic cruelty while separately codifying the definition of cruelty in Section 86.",
  },
  "120b": {
    ipcSection: "IPC 120B",
    bnsSection: "BNS 61",
    crimeName: "Criminal Conspiracy",
    punishment:
      "Same as abetment of the offence conspired, or up to 6 months/fine for minor conspiracies.",
    difference: "BNS 61 consolidates conspiracy definitions and punishments under a single section.",
  },
};

export default function Mapper() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [mappingResult, setMappingResult] = useState<MappingData | null>(null);
  const [validationError, setValidationError] = useState("");

  const handleMapLaw = async () => {
    if (!query.trim()) {
      setValidationError("Enter an IPC section number (e.g., 302, 420) or offence name.");
      return;
    }

    setValidationError("");
    setLoading(true);
    setMappingResult(null);

    try {
      const res = await fetch(`${getBackendUrl()}/map_law`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      if (!res.ok) throw new Error("Backend API Failed");
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setMappingResult(data);
    } catch (error) {
      console.warn("Backend mapping error:", error instanceof Error ? error.message : "Unknown error");
      const lower = query.toLowerCase();
      const matched = Object.entries(IPC_BNS_FALLBACK).find(
        ([sec, item]) =>
          lower.includes(sec) ||
          lower.includes(item.crimeName.toLowerCase()) ||
          lower.includes(item.bnsSection.toLowerCase())
      );
      if (matched) {
        setMappingResult(matched[1]);
      } else {
        const codeMatch = query.match(/\d+[A-Za-z]?/)?.[0];
        setMappingResult({
          ipcSection: codeMatch ? `IPC ${codeMatch}` : `IPC Query (${query})`,
          bnsSection: "BNS 2023 Schedule",
          crimeName: query,
          punishment: "Refer to corresponding BNS 2023 chapter punishment schedule.",
          difference:
            "Bharatiya Nyaya Sanhita (BNS), 2023 reorganizes IPC 1860 sections, introduces community service for minor offences, and updates electronic and organized-crime provisions.",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-in">
      <div className="border-b border-[#C6A463]/20 pb-5">
        <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#C6A463] mb-1.5">
          Statutory Cross-Reference · IPC 1860 to BNS 2023
        </div>
        <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3]">
          IPC to BNS Neural Mapper
        </h1>
        <p className="text-sm text-[#F7F4EC]/70 mt-1.5 max-w-2xl">
          Translate legacy Indian Penal Code sections into their Bharatiya Nyaya Sanhita 2023
          equivalents and inspect legislative modifications.
        </p>
      </div>

      <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="mapper-query-input" className="sr-only">
              Enter IPC section or crime name
            </label>
            <input
              id="mapper-query-input"
              type="text"
              placeholder="Enter IPC section or crime (e.g., 'IPC 302', '420', or 'Theft')"
              className="w-full p-4 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm font-mono text-[#FAF8F3] focus:outline-none focus:border-[#C6A463] placeholder:text-[#F7F4EC]/35"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setValidationError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && handleMapLaw()}
            />
          </div>

          <button
            type="button"
            onClick={handleMapLaw}
            disabled={loading}
            className="px-7 py-4 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2 shrink-0"
          >
            <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? "Mapping..." : "Map Statute"}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {["IPC 302", "IPC 379", "IPC 420", "IPC 498A", "IPC 120B"].map((sample) => (
            <button
              type="button"
              key={sample}
              onClick={() => setQuery(sample)}
              className="px-3 py-1 rounded-full bg-[#08111F] border border-[#C6A463]/20 hover:border-[#C6A463]/60 text-[11px] font-mono text-[#F7F4EC]/75 hover:text-[#DFC792] transition-colors"
            >
              {sample}
            </button>
          ))}
        </div>

        {validationError && <ErrorState title="Query Required" message={validationError} />}

        {loading && (
          <LoadingState
            title="Resolving IPC → BNS Mapping"
            subtitle="Cross-referencing BNS 2023 statutory schedule and FAISS records..."
          />
        )}

        {!loading && !mappingResult && !validationError && (
          <EmptyState
            icon={<Scale className="w-5 h-5" aria-hidden="true" />}
            title="Enter a Legacy IPC Section or Offence"
            description="Compare legacy Indian Penal Code clauses against their modern Bharatiya Nyaya Sanhita 2023 counterparts."
          />
        )}

        {mappingResult && !loading && (
          <div className="space-y-5 pt-2">
            {mappingResult.error ? (
              <ErrorState message={mappingResult.error} onRetry={handleMapLaw} />
            ) : (
              <>
                <div className="p-6 rounded-2xl bg-[#08111F] border border-[#C6A463]/30 space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-widest text-[#C6A463]">
                    Identified Offence
                  </div>
                  <h2 className="font-serif-display text-3xl font-bold text-[#FAF8F3]">
                    {mappingResult.crimeName}
                  </h2>
                  <p className="text-sm text-[#F7F4EC]/75">{mappingResult.punishment}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 relative">
                  <div className="p-6 rounded-2xl bg-[#08111F]/70 border border-white/10 space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-[#F7F4EC]/50">
                      Legacy Code · IPC 1860
                    </div>
                    <div className="text-3xl font-mono font-bold text-[#F7F4EC]/75">
                      {mappingResult.ipcSection}
                    </div>
                  </div>

                  <div className="hidden md:flex absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#08111F] border border-[#C6A463]/50 items-center justify-center text-[#C6A463] z-10">
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </div>

                  <div className="p-6 rounded-2xl bg-[#13233B]/70 border border-[#C6A463]/45 space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-[#DFC792]">
                      Active Code · BNS 2023
                    </div>
                    <div className="text-3xl font-mono font-bold text-[#FAF8F3]">
                      {mappingResult.bnsSection}
                    </div>
                  </div>
                </div>

                <div className="p-6 rounded-2xl bg-[#08111F] border border-[#C6A463]/20 space-y-2">
                  <h3 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                    Statutory Modification Analysis
                  </h3>
                  <p className="text-sm text-[#F7F4EC]/80 leading-relaxed">
                    {mappingResult.difference}
                  </p>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
