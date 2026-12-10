"use client";
import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, BookOpen, CheckCircle2, Search, XCircle } from "lucide-react";
import { deepLegalVault, DeepLegalEntry } from "@/app/lib/deepLegalVault";
import { getBackendUrl } from "@/app/lib/legal_service";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

export default function Library() {
  const [query, setQuery] = useState("");
  const [activeEntry, setActiveEntry] = useState<DeepLegalEntry | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);

  const handleSearch = async (searchQuery?: string) => {
    const rawQuery = searchQuery ?? query;
    const q = rawQuery.toLowerCase().trim();
    if (!q) {
      setErrorMsg("Enter a constitutional article, BNS/IPC section, or legal doctrine to search.");
      return;
    }
    if (searchQuery) setQuery(searchQuery);

    setErrorMsg("");
    setIsScanning(true);
    setProgress(15);
    setActiveEntry(null);

    const progressInterval = setInterval(() => {
      setProgress((prev) => (prev >= 90 ? 90 : prev + 10));
    }, 120);

    let match: DeepLegalEntry | null = null;

    try {
      const res = await fetch(`${getBackendUrl()}/library_search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      if (res.ok) {
        const data = await res.json();
        if (!data.error && data.title) {
          const provisions: string[] = Array.isArray(data.keyProvisions) ? data.keyProvisions : [];
          match = {
            title: data.title,
            officialText:
              data.relevantSections || data.overview || "Retrieved from Nyaya AI Legal Knowledge Vault.",
            historicalJourney:
              data.overview || "Retrieved from Indian statutory and judicial archives.",
            judgesRationale:
              data.practicalImplication ||
              "Interpreted in line with constitutional safeguards and BNSS 2023.",
            prosAndCons: [
              ...provisions.slice(0, 2).map((p, idx) => ({
                title: `Key Provision ${idx + 1}`,
                detail: p,
                type: "pro" as const,
              })),
              ...(provisions[2]
                ? [{ title: "Statutory Consideration", detail: provisions[2], type: "con" as const }]
                : []),
            ],
            landmarkCases: Array.isArray(data.landmarkCases)
              ? data.landmarkCases.map((c: { name?: string; ruling?: string }) => ({
                  name: c.name || "Judicial Precedent",
                  citation: Array.isArray(data.sources) ? data.sources.join(", ") : "Knowledge Vault",
                  impact: c.ruling || "",
                }))
              : [],
            futureOutlook: data.recentAmendments || "Cross-referenced against BNS/BNSS/BSA 2023.",
            complexity: "High",
            domain: data.provider === "faiss-retrieval" ? "FAISS Legal Vault" : "Neural RAG Synthesis",
            lastUpdated: "2024-2025",
          };
        }
      }
    } catch (err) {
      console.warn("Backend library search fallback:", err);
    }

    clearInterval(progressInterval);
    setProgress(100);

    if (!match) {
      match = deepLegalVault[q] || null;
      if (!match) {
        const key = Object.keys(deepLegalVault).find((k) => q.includes(k) || k.includes(q));
        if (key) match = deepLegalVault[key];
      }
    }

    if (!match) {
      match = {
        title: `${q.toUpperCase()}: Judicial Analysis`,
        officialText:
          "Query Indian statutory provisions under the Constitution, BNS 2023, BNSS 2023, and BSA 2023.",
        historicalJourney: `The doctrine surrounding ${q} has evolved through Indian Supreme Court jurisprudence and the 2023 criminal law reforms (BNS/BNSS/BSA).`,
        judgesRationale:
          "Indian courts balance statutory enforcement with fundamental procedural fairness under Articles 14, 19, and 21.",
        prosAndCons: [
          {
            title: "Judicial Certainty",
            detail: "Provides an authoritative statutory framework for trial and appellate courts.",
            type: "pro",
          },
          {
            title: "Constitutional Safeguard",
            detail: "Anchors state action to due process and natural justice.",
            type: "pro",
          },
          {
            title: "Evidentiary Burden",
            detail: "Requires strict certification of records under BSA Section 63.",
            type: "con",
          },
        ],
        landmarkCases: [
          {
            name: "Maneka Gandhi v. Union of India",
            citation: "AIR 1978 SC 597",
            impact: "Mandates just, fair, and reasonable procedure under Article 21.",
          },
        ],
        futureOutlook:
          "Increasing integration of BNS/BNSS digital procedure and precedent-grounded statutory research.",
        complexity: "Medium",
        domain: "Indian Jurisprudence",
        lastUpdated: "2024",
      };
    }

    setActiveEntry(match);
    setIsScanning(false);

    import("@/app/lib/history").then((m) => m.addHistory("Library", `Deep Search: ${q}`));

    setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
  };

  return (
    <div className="space-y-8 animate-in">
      {/* Header & Search */}
      <div className="glass-navy rounded-3xl p-6 sm:p-10 space-y-6 text-center">
        <div className="space-y-2 max-w-2xl mx-auto">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#C6A463]">
            Indian Statutory &amp; Constitutional Archive
          </div>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3]">
            Nyaya Legal Library AI
          </h2>
          <p className="text-sm text-[#F7F4EC]/70 leading-relaxed">
            Search Articles of the Constitution, BNS 2023 offences, or Supreme Court doctrines via
            the FAISS Knowledge Vault.
          </p>
        </div>

        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5 p-2 rounded-2xl bg-[#08111F] border border-[#C6A463]/30">
            <label htmlFor="library-search-input" className="sr-only">
              Search Article, Section, or Case Law
            </label>
            <div className="flex-1 flex items-center gap-3 px-3">
              <Search className="w-4 h-4 text-[#C6A463] shrink-0" aria-hidden="true" />
              <input
                id="library-search-input"
                type="text"
                placeholder="Query Article 21, BNS 103, Theft, Bail..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setErrorMsg("");
                }}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                className="w-full bg-transparent py-2.5 text-sm text-[#FAF8F3] placeholder:text-[#F7F4EC]/35 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => handleSearch()}
              disabled={isScanning}
              className="px-6 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>{isScanning ? `Searching ${progress}%` : "Search Archive"}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {["Article 29", "Article 21", "BNS 103", "RTI Act", "Privacy Law"].map((chip) => (
              <button
                type="button"
                key={chip}
                onClick={() => handleSearch(chip)}
                className="px-3.5 py-1.5 rounded-full bg-[#0D192B] border border-[#C6A463]/20 hover:border-[#C6A463]/60 text-xs text-[#F7F4EC]/75 hover:text-[#DFC792] transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </div>

      {errorMsg && <ErrorState title="Query Required" message={errorMsg} />}

      {isScanning && (
        <LoadingState
          title="Searching Judicial Knowledge Vault"
          subtitle={`Cross-referencing indexed statutes and precedents (${progress}%)...`}
        />
      )}

      {!isScanning && !activeEntry && !errorMsg && (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" aria-hidden="true" />}
          title="Explore Indian Statutes &amp; Precedents"
          description="Select one of the quick topics above or enter any statutory provision to view its legal overview, key clauses, and judicial rationale."
        />
      )}

      {/* Results */}
      <AnimatePresence>
        {activeEntry && !isScanning && (
          <motion.div
            ref={resultRef}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            <div className="lg:col-span-8 space-y-6">
              <section className="glass-navy rounded-3xl p-6 sm:p-8 space-y-4">
                <h3 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#FAF8F3]">
                  {activeEntry.title}
                </h3>
                <div className="p-5 bg-[#08111F] border-l-4 border-[#C6A463] rounded-r-2xl">
                  <p className="text-sm sm:text-base text-[#F7F4EC]/85 leading-relaxed italic">
                    &ldquo;{activeEntry.officialText}&rdquo;
                  </p>
                </div>
              </section>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section className="glass-navy rounded-2xl p-6 space-y-2.5">
                  <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                    Statutory Overview
                  </h4>
                  <p className="text-sm text-[#F7F4EC]/80 leading-relaxed">
                    {activeEntry.historicalJourney}
                  </p>
                </section>
                <section className="glass-navy rounded-2xl p-6 space-y-2.5">
                  <h4 className="text-xs font-mono uppercase tracking-widest text-[#DFC792]">
                    Judicial Rationale
                  </h4>
                  <p className="text-sm text-[#F7F4EC]/80 leading-relaxed">
                    {activeEntry.judgesRationale}
                  </p>
                </section>
              </div>

              <section className="glass-navy rounded-2xl p-6 sm:p-7 space-y-5">
                <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                  Provisions &amp; Considerations
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-4">
                    {activeEntry.prosAndCons
                      .filter((x) => x.type === "pro")
                      .map((item, i) => (
                        <div key={i} className="flex gap-3">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            <div className="text-sm font-semibold text-[#FAF8F3]">{item.title}</div>
                            <p className="text-xs text-[#F7F4EC]/70 leading-relaxed mt-0.5">
                              {item.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                  </div>
                  <div className="space-y-4">
                    {activeEntry.prosAndCons
                      .filter((x) => x.type === "con")
                      .map((item, i) => (
                        <div key={i} className="flex gap-3">
                          <XCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            <div className="text-sm font-semibold text-[#FAF8F3]">{item.title}</div>
                            <p className="text-xs text-[#F7F4EC]/70 leading-relaxed mt-0.5">
                              {item.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </section>
            </div>

            <aside className="lg:col-span-4 space-y-6">
              <div className="glass-navy rounded-2xl p-6 space-y-3">
                <div className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                  Archive Metadata
                </div>
                <div className="flex justify-between text-xs border-b border-white/10 pb-2">
                  <span className="text-[#F7F4EC]/55">Source Engine</span>
                  <span className="text-[#FAF8F3] font-medium">{activeEntry.domain}</span>
                </div>
                <div className="flex justify-between text-xs border-b border-white/10 pb-2">
                  <span className="text-[#F7F4EC]/55">Complexity</span>
                  <span className="text-[#DFC792] font-semibold">{activeEntry.complexity}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#F7F4EC]/55">Reference Window</span>
                  <span className="text-[#FAF8F3] font-medium">{activeEntry.lastUpdated}</span>
                </div>
              </div>

              <div className="glass-navy rounded-2xl p-6 space-y-3">
                <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                  Cited Authorities
                </h4>
                <div className="space-y-3">
                  {activeEntry.landmarkCases.map((c, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-xl bg-[#08111F] border border-[#C6A463]/20 space-y-1"
                    >
                      <div className="text-xs font-semibold text-[#DFC792]">{c.name}</div>
                      <div className="text-[10px] font-mono text-[#F7F4EC]/50">{c.citation}</div>
                      <p className="text-xs text-[#F7F4EC]/75 leading-relaxed italic">
                        &ldquo;{c.impact}&rdquo;
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#0D192B] border-l-2 border-[#C6A463]">
                <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463] mb-1.5">
                  Statutory Developments
                </h4>
                <p className="text-xs text-[#F7F4EC]/75 leading-relaxed">
                  {activeEntry.futureOutlook}
                </p>
              </div>
            </aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
