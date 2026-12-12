"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  History,
  Info,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { MapperApiResponse } from "@/app/lib/mapper/engine";
import {
  NEW_LEGISLATIONS,
  OLD_LEGISLATIONS,
  UNAVAILABLE_MAPPING_MESSAGE,
  VALID_PAIRS,
  type MappingClassification,
  type NewLegislationCode,
  type OldLegislationCode,
  type VerifiedStatuteMapping,
} from "@/app/lib/mapper/verified_mappings";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

interface LocalMapperHistoryEntry {
  id: string;
  oldCode: OldLegislationCode;
  newCode: NewLegislationCode;
  sectionQuery: string;
  found: boolean;
  classification: MappingClassification | null;
  oldSection: string | null;
  newSection: string | null;
  timestamp: string;
}

const LOCAL_MAPPER_HISTORY_KEY = "nyaya_mapper_search_history";

const PRESET_QUERIES: {
  label: string;
  oldCode: OldLegislationCode;
  newCode: NewLegislationCode;
  sectionQuery: string;
}[] = [
  { label: "IPC 302 → BNS 103", oldCode: "IPC", newCode: "BNS", sectionQuery: "302" },
  { label: "IPC 420 → BNS 318(4)", oldCode: "IPC", newCode: "BNS", sectionQuery: "420" },
  { label: "IPC 498A → BNS 85 & 86", oldCode: "IPC", newCode: "BNS", sectionQuery: "498A" },
  { label: "IPC 377 (Omitted)", oldCode: "IPC", newCode: "BNS", sectionQuery: "377" },
  { label: "CrPC 438 → BNSS 482", oldCode: "CrPC", newCode: "BNSS", sectionQuery: "438" },
  { label: "CrPC 482 → BNSS 528", oldCode: "CrPC", newCode: "BNSS", sectionQuery: "482" },
  { label: "CrPC 41/41A → BNSS 35", oldCode: "CrPC", newCode: "BNSS", sectionQuery: "41" },
  { label: "IEA 65B → BSA 63", oldCode: "IEA", newCode: "BSA", sectionQuery: "65B" },
  { label: "IEA 25–27 → BSA 23", oldCode: "IEA", newCode: "BSA", sectionQuery: "25" },
];

function classificationBadgeClasses(c: MappingClassification): string {
  switch (c) {
    case "Exact equivalent":
      return "bg-emerald-950/50 border-emerald-400/45 text-emerald-200";
    case "Partial equivalent":
      return "bg-sky-950/50 border-sky-400/45 text-sky-200";
    case "Modified provision":
      return "bg-amber-950/50 border-amber-400/45 text-amber-200";
    case "No direct equivalent":
      return "bg-rose-950/50 border-rose-400/45 text-rose-200";
    case "Requires legal verification":
      return "bg-purple-950/50 border-purple-400/45 text-purple-200";
  }
}

export default function Mapper() {
  const [oldCode, setOldCode] = useState<OldLegislationCode>("IPC");
  const [newCode, setNewCode] = useState<NewLegislationCode>("BNS");
  const [sectionQuery, setSectionQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [response, setResponse] = useState<MapperApiResponse | null>(null);

  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<LocalMapperHistoryEntry[]>([]);
  const [cloudHistoryCount, setCloudHistoryCount] = useState(0);

  const loadHistory = useCallback(async () => {
    try {
      const raw = localStorage.getItem(LOCAL_MAPPER_HISTORY_KEY);
      if (raw) setHistory(JSON.parse(raw));
    } catch {
      // Ignore malformed storage
    }

    try {
      const res = await fetch("/api/mapper", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && Array.isArray(data.cloudHistory)) {
          setCloudHistoryCount(data.cloudHistory.length);
        }
      }
    } catch {
      // Ignore offline check
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleOldChange = (nextOld: OldLegislationCode) => {
    setOldCode(nextOld);
    setNewCode(VALID_PAIRS[nextOld]);
    setErrorMsg("");
  };

  const handleSearch = async (override?: {
    oldCode: OldLegislationCode;
    newCode: NewLegislationCode;
    sectionQuery: string;
  }) => {
    const reqOld = override?.oldCode ?? oldCode;
    const reqNew = override?.newCode ?? newCode;
    const reqQuery = (override?.sectionQuery ?? sectionQuery).trim();

    if (override) {
      setOldCode(reqOld);
      setNewCode(reqNew);
      setSectionQuery(reqQuery);
    }

    if (!reqQuery) {
      setErrorMsg("Enter a section number (e.g., 302, 438, 65B) or offence/topic keyword.");
      return;
    }

    setErrorMsg("");
    setLoading(true);
    setResponse(null);

    try {
      const res = await fetch("/api/mapper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oldCode: reqOld,
          newCode: reqNew,
          sectionQuery: reqQuery,
          saveHistory: true,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Unable to validate legal mapping query.");
        return;
      }

      const apiResult = data.result as MapperApiResponse;
      setResponse(apiResult);

      const entry: LocalMapperHistoryEntry = {
        id: `map-hist-${Date.now()}`,
        oldCode: reqOld,
        newCode: reqNew,
        sectionQuery: reqQuery,
        found: apiResult.found,
        classification: apiResult.mapping?.classification || null,
        oldSection: apiResult.mapping?.oldSection || null,
        newSection: apiResult.mapping?.newSection || null,
        timestamp: new Date().toISOString(),
      };

      try {
        const nextHist = [entry, ...history].slice(0, 20);
        setHistory(nextHist);
        localStorage.setItem(LOCAL_MAPPER_HISTORY_KEY, JSON.stringify(nextHist));
      } catch {
        // Ignore quota errors
      }

      if (data.savedToCloud) {
        loadHistory();
      }

      import("@/app/lib/history").then((m) => {
        m.addHistory(
          "Legal Mapper",
          apiResult.found && apiResult.mapping
            ? `${reqOld} ${apiResult.mapping.oldSection} → ${reqNew} ${
                apiResult.mapping.newSection || "Omitted"
              } (${apiResult.mapping.classification})`
            : `${reqOld} ${reqQuery}: Unverified / Not found`
        );
      });
    } catch {
      setErrorMsg("Network error contacting Legal Transition Mapper. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  const activeMapping: VerifiedStatuteMapping | null = response?.mapping ?? null;

  return (
    <div className="space-y-6 animate-in">
      {/* Header */}
      <div className="border-b border-[#C6A463]/20 pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#C6A463] mb-1.5">
            Zero-Hallucination Statutory Cross-Reference · Effective 1 July 2024
          </div>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3]">
            Indian Criminal Law Transition Mapper
          </h1>
          <p className="text-sm text-[#F7F4EC]/70 mt-1.5 max-w-2xl">
            Verified statutory transitions across IPC → BNS, CrPC → BNSS, and IEA → BSA with
            equivalence classifications, savings clauses, and official legislative citations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowHistory((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#C6A463]/30 bg-[#08111F] hover:border-[#C6A463] text-xs font-medium text-[#DFC792]"
        >
          <History className="w-3.5 h-3.5" aria-hidden="true" />
          Search History ({Math.max(history.length, cloudHistoryCount)})
        </button>
      </div>

      {/* Controls Card */}
      <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="mapper-old-act"
              className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
            >
              Old Legislation (Repealed)
            </label>
            <select
              id="mapper-old-act"
              value={oldCode}
              onChange={(e) => handleOldChange(e.target.value as OldLegislationCode)}
              className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
            >
              {OLD_LEGISLATIONS.map((act) => (
                <option key={act.id} value={act.id}>
                  {act.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mapper-new-act"
              className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
            >
              New Legislation (In Force)
            </label>
            <select
              id="mapper-new-act"
              value={newCode}
              onChange={(e) => {
                setNewCode(e.target.value as NewLegislationCode);
                setErrorMsg("");
              }}
              className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
            >
              {NEW_LEGISLATIONS.map((act) => (
                <option key={act.id} value={act.id}>
                  {act.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mapper-query-input"
              className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
            >
              Section Number or Offence
            </label>
            <div className="flex gap-2">
              <input
                id="mapper-query-input"
                type="text"
                value={sectionQuery}
                onChange={(e) => {
                  setSectionQuery(e.target.value);
                  setErrorMsg("");
                }}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder="e.g., 302, 438, 65B"
                className="flex-1 min-w-0 p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm font-mono text-[#FAF8F3] focus:outline-none focus:border-[#C6A463] placeholder:text-[#F7F4EC]/35"
              />
              <button
                type="button"
                onClick={() => handleSearch()}
                disabled={loading}
                className="px-5 py-3.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shrink-0"
              >
                <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                {loading ? "Checking..." : "Verify"}
              </button>
            </div>
          </div>
        </div>

        {/* Presets */}
        <div className="space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#F7F4EC]/55">
            Verified Transition Examples
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESET_QUERIES.map((p) => (
              <button
                type="button"
                key={p.label}
                onClick={() => handleSearch(p)}
                className="px-3 py-1.5 rounded-lg bg-[#08111F] border border-[#C6A463]/20 hover:border-[#C6A463]/60 text-[11px] font-mono text-[#DFC792] transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search History Drawer */}
        <AnimatePresence>
          {showHistory && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-[#C6A463]/20 pt-4 space-y-2.5"
            >
              <div className="text-xs font-mono uppercase tracking-wider text-[#DFC792]">
                Recent Mapper Lookups
              </div>
              {history.length === 0 ? (
                <p className="text-xs text-[#F7F4EC]/55">No searches recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto pr-1">
                  {history.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() =>
                        handleSearch({
                          oldCode: item.oldCode,
                          newCode: item.newCode,
                          sectionQuery: item.sectionQuery,
                        })
                      }
                      className="p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/20 hover:border-[#C6A463] text-left"
                    >
                      <div className="text-[10px] font-mono text-[#C6A463]">
                        {item.oldCode} → {item.newCode}
                      </div>
                      <div className="text-xs font-semibold text-[#FAF8F3] mt-0.5 truncate">
                        {item.oldSection || item.sectionQuery} → {item.newSection || "Not Verified"}
                      </div>
                      <div className="text-[10px] text-[#F7F4EC]/60 mt-0.5">
                        {item.classification || "Unverified"}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {errorMsg && <ErrorState title="Mapping Validation" message={errorMsg} />}

        {loading && (
          <LoadingState
            title="Verifying Authoritative Statutory Record"
            subtitle={`Cross-checking ${oldCode} against ${newCode} correspondence tables...`}
          />
        )}

        {!loading && !response && !errorMsg && (
          <EmptyState
            icon={<Scale className="w-5 h-5" aria-hidden="true" />}
            title="Select Statute Pair & Section"
            description="Lookup exact, partial, modified, or repealed provisions across IPC→BNS, CrPC→BNSS, and IEA→BSA without fabricated equivalences."
          />
        )}

        {/* Unverified / Missing Evidence State */}
        {!loading && response && !response.found && (
          <div className="rounded-2xl p-6 bg-amber-950/25 border border-amber-400/45 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                {response.verificationPending
                  ? "Requires Legal Verification (Pending Review)"
                  : "No Verified Mapping Available"}
              </div>
              <span className="px-2.5 py-0.5 rounded-full border border-purple-400/40 bg-purple-950/50 text-purple-200 text-[10px] font-mono uppercase">
                Requires legal verification
              </span>
            </div>
            <p className="text-sm sm:text-base text-[#FAF8F3] font-medium leading-relaxed">
              {response.message || UNAVAILABLE_MAPPING_MESSAGE}
            </p>
            <p className="text-xs text-[#F7F4EC]/70">
              Nyaya AI strictly prohibits inventing section numbers or guessing cross-act equivalences
              when an authoritative statutory record is unavailable. Verify directly on{" "}
              <a
                href="https://www.indiacode.nic.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#DFC792] underline inline-flex items-center gap-1"
              >
                India Code
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
              .
            </p>
          </div>
        )}

        {/* Verified Mapping Result */}
        {!loading && response && response.found && activeMapping && (
          <div className="space-y-5 pt-2">
            {/* Classification Banner */}
            <div className="p-5 rounded-2xl bg-[#08111F] border border-[#C6A463]/35 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Verified Authoritative Mapping
                </div>
                <h2 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#FAF8F3]">
                  {activeMapping.oldTitle}
                </h2>
              </div>

              <span
                className={`px-3.5 py-1.5 rounded-full border text-xs font-mono font-semibold uppercase tracking-wider ${classificationBadgeClasses(
                  activeMapping.classification
                )}`}
              >
                {activeMapping.classification}
              </span>
            </div>

            {response.discrepancyFlagged && response.discrepancyNote && (
              <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-400/45 text-xs text-rose-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                <span>{response.discrepancyNote}</span>
              </div>
            )}

            {/* Side-by-Side Old vs New Provision Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 relative">
              <div className="p-6 rounded-2xl bg-[#08111F]/80 border border-white/15 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-[#F7F4EC]/55">
                  <span>Old Provision · {activeMapping.oldCode}</span>
                  <span>Enacted {activeMapping.oldLegislationDate}</span>
                </div>
                <div className="text-2xl sm:text-3xl font-mono font-bold text-[#F7F4EC]/85">
                  {activeMapping.oldSection}
                </div>
                <div className="text-xs font-semibold text-[#DFC792]">{activeMapping.oldTitle}</div>
                <p className="text-xs sm:text-sm text-[#F7F4EC]/75 leading-relaxed">
                  {activeMapping.oldSummary}
                </p>
              </div>

              <div className="hidden md:flex absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#08111F] border border-[#C6A463]/60 items-center justify-center text-[#C6A463] z-10">
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </div>

              <div className="p-6 rounded-2xl bg-[#13233B]/75 border border-[#C6A463]/45 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-[#DFC792]">
                  <span>New Provision · {activeMapping.newCode}</span>
                  <span>In Force {activeMapping.newLegislationDate}</span>
                </div>
                <div className="text-2xl sm:text-3xl font-mono font-bold text-[#FAF8F3]">
                  {activeMapping.newSection || "No Direct Section (Omitted)"}
                </div>
                <div className="text-xs font-semibold text-[#DFC792]">
                  {activeMapping.newTitle || "Omitted in 2023 Code"}
                </div>
                <p className="text-xs sm:text-sm text-[#F7F4EC]/85 leading-relaxed">
                  {activeMapping.newSummary}
                </p>
              </div>
            </div>

            {/* Plain-Language Legal Change Explanation */}
            <div className="p-6 rounded-2xl bg-[#08111F] border border-[#C6A463]/20 space-y-2">
              <h3 className="text-xs font-mono uppercase tracking-widest text-[#C6A463] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Material Statutory Changes (Plain Language)
              </h3>
              <p className="text-sm text-[#F7F4EC]/85 leading-relaxed">
                {activeMapping.plainLanguageChanges}
              </p>
              {response.aiPlainExplanation && (
                <div className="mt-3 pt-3 border-t border-[#C6A463]/15 text-xs text-[#DFC792]/90 flex items-start gap-2">
                  <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C6A463]" aria-hidden="true" />
                  <span>
                    <strong>AI Study Note (Strictly Grounded):</strong> {response.aiPlainExplanation}
                  </span>
                </div>
              )}
            </div>

            {/* Repeal, Savings & Transitional Notice */}
            <div className="p-5 rounded-2xl bg-sky-950/20 border border-sky-400/30 space-y-1.5">
              <h3 className="text-xs font-mono uppercase tracking-widest text-sky-300 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" aria-hidden="true" />
                Repeal, Savings &amp; Transitional Rule
              </h3>
              <p className="text-xs sm:text-sm text-[#F7F4EC]/80 leading-relaxed">
                {activeMapping.transitionalAndSavingsNote}
              </p>
            </div>

            {/* Authoritative Source Reference */}
            <div className="p-5 rounded-2xl bg-[#08111F] border border-[#C6A463]/25 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  Authoritative Legal Source
                </div>
                <div className="text-xs text-[#FAF8F3] font-medium">{activeMapping.sourceName}</div>
                <div className="text-[11px] font-mono text-[#F7F4EC]/65">
                  {activeMapping.sourceSectionRef}
                </div>
              </div>

              <a
                href={activeMapping.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C6A463]/15 border border-[#C6A463]/40 hover:border-[#C6A463] text-xs font-mono text-[#DFC792]"
              >
                Official Source Link
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
