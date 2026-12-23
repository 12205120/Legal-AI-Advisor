"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  ExternalLink,
  FileCode2,
  FileText,
  FileUp,
  History,
  Info,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  KNOWLEDGE_DOMAINS,
  KNOWLEDGE_JURISDICTIONS,
  type KnowledgeSearchAnswerResponse,
  type KnowledgeVerificationStatus,
  type LegislationStatus,
  type RetrievedAuthorityMatch,
} from "@/app/lib/knowledge_engine/types";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

type LibrarySubTab = "search" | "ingest" | "admin";

interface ReviewDocSummary {
  id: string;
  title: string;
  issuingAuthority: string;
  documentDate: string;
  jurisdiction: string;
  legalDomain: string;
  legislationStatus: LegislationStatus;
  citation: string | null;
  sourceUrl: string;
  version: string;
  sourceFormat: string;
  verificationStatus: KnowledgeVerificationStatus;
  reviewNotes: string | null;
  chunkCount: number;
}

interface IngestResultSummary {
  id: string;
  title: string;
  verificationStatus: KnowledgeVerificationStatus;
  chunkCount: number;
  chunksPreview: {
    chunkIndex: number;
    sectionNumber: string | null;
    paragraphNumber: string | null;
    heading: string | null;
    content: string;
  }[];
}

interface SearchHistoryEntry {
  id: string;
  query: string;
  jurisdiction: string;
  domain: string;
  includeHistorical: boolean;
  authorityFound: boolean;
  sourceCount: number;
  timestamp: string;
}

const HISTORY_STORAGE_KEY = "nyaya_library_history_v1";
const MAX_HISTORY_ITEMS = 20;

const LEGAL_INFO_DISCLAIMER =
  "General legal information for educational and research purposes only. Nyaya AI does not provide legal advice and is not a substitute for a qualified lawyer.";

function readStoredHistory(): SearchHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

function writeStoredHistory(items: SearchHistoryEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

const PRESET_QUERIES = [
  { label: "Arrest Safeguards (BNSS § 35 & Arnesh Kumar)", q: "arrest without warrant notice BNSS Section 35 Arnesh Kumar" },
  { label: "Murder (BNS § 103 vs IPC § 302)", q: "murder punishment BNS Section 103 IPC Section 302" },
  { label: "Electronic Evidence (BSA § 63 vs IEA § 65B)", q: "electronic records certificate BSA Section 63 IEA 65B Anvar" },
  { label: "Online Speech (IT Act § 66A & Shreya Singhal)", q: "Shreya Singhal Section 66A Article 19 free speech" },
  { label: "Right to Privacy (Article 21 & Puttaswamy)", q: "Article 21 personal liberty privacy Puttaswamy Maneka Gandhi" },
];

function AuthorityCard({ match }: { match: RetrievedAuthorityMatch }) {
  const statusBadge =
    match.legislationStatus === "current_legislation"
      ? {
          label: "Current Legislation",
          cls: "bg-emerald-950/50 border-emerald-400/40 text-emerald-200",
        }
      : match.legislationStatus === "historical_legislation"
      ? {
          label: "Historical / Repealed Legislation",
          cls: "bg-amber-950/50 border-amber-400/40 text-amber-200",
        }
      : {
          label: "Verified Judicial Precedent",
          cls: "bg-sky-950/50 border-sky-400/40 text-sky-200",
        };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-[#070D1B]/90 border border-[#38BDF8]/20 hover:border-[#38BDF8]/35 transition-colors space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-mono uppercase ${statusBadge.cls}`}>
          {statusBadge.label}
        </span>
        <span className="text-[11px] font-mono text-[#7DD3FC]">
          Relevance {Math.round(match.combinedScore * 100)}% ({match.retrievalMethod === "pgvector_hybrid" ? "pgvector + FTS" : "Hybrid Vector+FTS"})
        </span>
      </div>

      <div>
        <h4 className="font-serif-display text-base sm:text-lg font-semibold text-[#F1F5F9]">
          {match.title}
        </h4>
        <div className="text-xs text-[#94A3B8] mt-0.5">
          {match.issuingAuthority} · {match.documentDate} · {match.jurisdiction}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[#7DD3FC]">
        {match.sectionNumber && (
          <span className="px-2 py-0.5 rounded bg-[#3B82F6]/15 border border-[#38BDF8]/25">
            {match.sectionNumber}
          </span>
        )}
        {match.paragraphNumber && (
          <span className="px-2 py-0.5 rounded bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#C4B5FD]">
            {match.paragraphNumber}
          </span>
        )}
        {match.citation && (
          <span className="px-2 py-0.5 rounded bg-[#F1F5F9]/5 border border-[#F1F5F9]/15 text-[#CBD5E1]">
            {match.citation}
          </span>
        )}
        <span className="px-2 py-0.5 rounded bg-[#F1F5F9]/5 text-[#94A3B8]">
          {match.version}
        </span>
      </div>

      {match.supersededBy && (
        <div className="text-xs text-amber-200/90 bg-amber-950/30 border border-amber-400/25 rounded-xl px-3 py-2">
          <strong>Historical Note:</strong> Superseded by {match.supersededBy}.
        </div>
      )}

      {match.heading && (
        <div className="text-xs font-semibold text-[#7DD3FC]">{match.heading}</div>
      )}
      <p className="text-xs sm:text-sm text-[#E2E8F0] leading-relaxed">{match.excerpt}</p>

      <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
        <a
          href={match.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-[#38BDF8] hover:text-[#7DD3FC] hover:underline break-all"
        >
          Verified Source URL
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </a>
        <span className="text-[11px] font-mono text-[#64748B]">{match.legalDomain}</span>
      </div>
    </div>
  );
}

export default function Library() {
  const [subTab, setSubTab] = useState<LibrarySubTab>("search");

  // Search State
  const [query, setQuery] = useState("");
  const [jurisdictionFilter, setJurisdictionFilter] = useState("All");
  const [domainFilter, setDomainFilter] = useState("All");
  const [includeHistorical, setIncludeHistorical] = useState(true);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchResult, setSearchResult] = useState<KnowledgeSearchAnswerResponse | null>(null);
  const [curatedCount, setCuratedCount] = useState<number>(17);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([]);
  const [copiedAnswer, setCopiedAnswer] = useState(false);

  // Ingest State
  const [ingTitle, setIngTitle] = useState("");
  const [ingAuthority, setIngAuthority] = useState("");
  const [ingDate, setIngDate] = useState("");
  const [ingJurisdiction, setIngJurisdiction] = useState(KNOWLEDGE_JURISDICTIONS[0].label);
  const [ingDomain, setIngDomain] = useState(KNOWLEDGE_DOMAINS[0].label);
  const [ingStatus, setIngStatus] = useState<LegislationStatus>("current_legislation");
  const [ingCitation, setIngCitation] = useState("");
  const [ingSourceUrl, setIngSourceUrl] = useState("https://www.indiacode.nic.in/");
  const [ingVersion, setIngVersion] = useState("v1.0");
  const [ingFormat, setIngFormat] = useState<"html" | "text" | "pdf">("html");
  const [ingRawContent, setIngRawContent] = useState("");
  const [ingFile, setIngFile] = useState<File | null>(null);
  const [ingLoading, setIngLoading] = useState(false);
  const [ingError, setIngError] = useState("");
  const [ingSuccess, setIngSuccess] = useState<IngestResultSummary | null>(null);

  // Admin Review State
  const [adminSecret, setAdminSecret] = useState("");
  const [reviewDocs, setReviewDocs] = useState<ReviewDocSummary[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewNotice, setReviewNotice] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    setSearchHistory(readStoredHistory());
    fetch("/api/knowledge/search")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.curatedDocumentCount === "number") {
          setCuratedCount(d.curatedDocumentCount);
        }
      })
      .catch(() => {});
  }, []);

  const recordHistory = (entry: Omit<SearchHistoryEntry, "id" | "timestamp">) => {
    const nextItem: SearchHistoryEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setSearchHistory((prev) => {
      const deduped = prev.filter((item) => item.query.toLowerCase() !== entry.query.toLowerCase());
      const updated = [nextItem, ...deduped].slice(0, MAX_HISTORY_ITEMS);
      writeStoredHistory(updated);
      return updated;
    });
  };

  const removeHistoryItem = (id: string) => {
    setSearchHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      writeStoredHistory(updated);
      return updated;
    });
  };

  const clearHistory = () => {
    setSearchHistory([]);
    writeStoredHistory([]);
  };

  const handleCopyAnswer = async () => {
    if (!searchResult) return;
    const citationsBlock = searchResult.allMatches
      .map((m, i) => `[${i + 1}] ${m.title}${m.sectionNumber ? ` (${m.sectionNumber})` : ""} — ${m.sourceUrl}`)
      .join("\n");
    const payload = `${searchResult.answer}\n\nSources:\n${citationsBlock}\n\nDisclaimer: ${LEGAL_INFO_DISCLAIMER}`;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedAnswer(true);
      setTimeout(() => setCopiedAnswer(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (overrideQuery) setQuery(overrideQuery);
    if (q.length < 2) {
      setSearchError("Enter at least 2 characters — for example, a section number (BNSS 35, Article 21) or a legal topic.");
      return;
    }

    setSearchError("");
    setCopiedAnswer(false);
    setSearchLoading(true);
    try {
      const res = await fetch("/api/knowledge/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          jurisdiction: jurisdictionFilter,
          legalDomain: domainFilter,
          includeHistorical,
          limit: 6,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        setSearchError(data.error || "Unable to search Legal Knowledge Engine.");
        setSearchResult(null);
      } else {
        const result = data.result as KnowledgeSearchAnswerResponse;
        setSearchResult(result);
        recordHistory({
          query: q,
          jurisdiction: jurisdictionFilter,
          domain: domainFilter,
          includeHistorical,
          authorityFound: result.authorityFound,
          sourceCount: result.allMatches.length,
        });
      }
    } catch {
      setSearchError("Network error querying Legal Knowledge Engine. Please check your connection and retry.");
    } finally {
      setSearchLoading(false);
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIngError("");
    setIngSuccess(null);
    setIngLoading(true);

    try {
      let res: Response;
      if (ingFile) {
        const form = new FormData();
        form.append("title", ingTitle);
        form.append("issuingAuthority", ingAuthority);
        form.append("documentDate", ingDate);
        form.append("jurisdiction", ingJurisdiction);
        form.append("legalDomain", ingDomain);
        form.append("legislationStatus", ingStatus);
        if (ingCitation.trim()) form.append("citation", ingCitation.trim());
        form.append("sourceUrl", ingSourceUrl);
        form.append("version", ingVersion);
        form.append("file", ingFile);
        res = await fetch("/api/knowledge/ingest", { method: "POST", body: form });
      } else {
        res = await fetch("/api/knowledge/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: ingTitle,
            issuingAuthority: ingAuthority,
            documentDate: ingDate,
            jurisdiction: ingJurisdiction,
            legalDomain: ingDomain,
            legislationStatus: ingStatus,
            citation: ingCitation.trim() || undefined,
            sourceUrl: ingSourceUrl,
            version: ingVersion,
            sourceFormat: ingFormat === "pdf" ? "text" : ingFormat,
            rawHtml: ingFormat === "html" ? ingRawContent : undefined,
            rawText: ingFormat !== "html" ? ingRawContent : undefined,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        setIngError(data.error || "Document ingestion failed.");
      } else {
        setIngSuccess(data.document as IngestResultSummary);
      }
    } catch {
      setIngError("Network error while ingesting document.");
    } finally {
      setIngLoading(false);
    }
  };

  const loadReviewQueue = useCallback(async () => {
    setReviewLoading(true);
    setReviewError("");
    setReviewNotice("");
    try {
      const headers: Record<string, string> = {};
      if (adminSecret.trim()) headers["x-admin-secret"] = adminSecret.trim();

      const res = await fetch("/api/knowledge/admin/review", { headers, cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || "Admin verification required to inspect review queue.");
        setReviewDocs([]);
      } else {
        setReviewDocs(Array.isArray(data.documents) ? data.documents : []);
      }
    } catch {
      setReviewError("Unable to reach admin review endpoint.");
    } finally {
      setReviewLoading(false);
    }
  }, [adminSecret]);

  const handleReviewDecision = async (documentId: string, decision: "verified" | "rejected") => {
    setReviewError("");
    setReviewNotice("");
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (adminSecret.trim()) headers["x-admin-secret"] = adminSecret.trim();

      const res = await fetch("/api/knowledge/admin/review", {
        method: "POST",
        headers,
        body: JSON.stringify({
          documentId,
          decision,
          reviewNotes: reviewNotes[documentId] || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewError(data.error || "Failed to update verification status.");
      } else {
        setReviewNotice(data.message || `Document marked as ${decision}.`);
        loadReviewQueue();
      }
    } catch {
      setReviewError("Network error updating document review status.");
    }
  };

  return (
    <div className="space-y-6 animate-in">
      {/* Legal Information Disclaimer Banner */}
      <div
        role="note"
        className="rounded-2xl p-4 bg-[#0B1528]/90 border border-[#8B5CF6]/30 text-xs sm:text-[13px] text-[#CBD5E1] flex items-start gap-3"
      >
        <Info className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong className="text-[#F1F5F9]">Legal Information Notice:</strong>{" "}
          {LEGAL_INFO_DISCLAIMER}
        </p>
      </div>

      {/* Header & Knowledge Engine Sub-Navigation */}
      <div className="glass-navy rounded-3xl p-5 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#38BDF8]/15 pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#38BDF8]">
              Official &amp; Verified Sources · Constitution · BNS · BNSS · BSA · SC Judgments
            </div>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#F1F5F9] mt-0.5">
              Nyaya AI Legal Knowledge Engine
            </h2>
          </div>

          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#070D1B] border border-[#38BDF8]/30 text-xs font-mono text-[#7DD3FC]">
            <Database className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
            {curatedCount} Verified Starter Records
          </span>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2.5" role="tablist" aria-label="Knowledge Engine Views">
          {[
            { id: "search" as const, label: "Search & Grounded Citations", icon: Search },
            { id: "ingest" as const, label: "Ingest PDF / HTML", icon: FileUp },
            { id: "admin" as const, label: "Admin Verification Queue", icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={active}
                key={tab.id}
                onClick={() => {
                  setSubTab(tab.id);
                  if (tab.id === "admin") loadReviewQueue();
                }}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                  active
                    ? "bg-gradient-to-r from-[#3B82F6] to-[#22D3EE] border-[#38BDF8] text-[#070D1B]"
                    : "bg-[#070D1B] border-[#38BDF8]/25 text-[#CBD5E1] hover:border-[#38BDF8]"
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: HYBRID SEARCH & GROUNDED Q&A */}
      {subTab === "search" && (
        <div className="space-y-6">
          <div className="glass-navy rounded-3xl p-5 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <label htmlFor="knowledge-search-input" className="sr-only">
                  Search Indian Statutes and Judgments
                </label>
                <Search
                  className="w-4 h-4 text-[#38BDF8] absolute left-4 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="knowledge-search-input"
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSearchError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      handleSearch();
                    }
                  }}
                  placeholder="Query e.g. BNSS Section 35 arrest, BSA Section 63 certificate, BNS Section 103 vs IPC 302, Article 21..."
                  className="w-full bg-[#070D1B] border border-[#38BDF8]/30 rounded-xl pl-11 pr-4 py-3.5 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#38BDF8]"
                />
              </div>

              <button
                type="button"
                onClick={() => handleSearch()}
                disabled={searchLoading}
                className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#3B82F6] to-[#22D3EE] hover:opacity-95 disabled:opacity-50 text-[#070D1B] text-xs font-bold uppercase tracking-wider shrink-0 transition-opacity"
              >
                {searchLoading ? "Retrieving..." : "Search Verified Corpus"}
              </button>
            </div>

            {/* Filters */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div className="space-y-1">
                <label
                  htmlFor="kb-jurisdiction"
                  className="block text-[11px] font-mono uppercase tracking-wider text-[#38BDF8]"
                >
                  Jurisdiction Filter
                </label>
                <select
                  id="kb-jurisdiction"
                  value={jurisdictionFilter}
                  onChange={(e) => setJurisdictionFilter(e.target.value)}
                  className="w-full bg-[#070D1B] border border-[#38BDF8]/25 rounded-xl px-3.5 py-2.5 text-xs text-[#F1F5F9]"
                >
                  <option value="All">All Indian Jurisdictions</option>
                  {KNOWLEDGE_JURISDICTIONS.map((j) => (
                    <option key={j.code} value={j.label}>
                      {j.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="kb-domain"
                  className="block text-[11px] font-mono uppercase tracking-wider text-[#38BDF8]"
                >
                  Legal Domain
                </label>
                <select
                  id="kb-domain"
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value)}
                  className="w-full bg-[#070D1B] border border-[#38BDF8]/25 rounded-xl px-3.5 py-2.5 text-xs text-[#F1F5F9]"
                >
                  <option value="All">All Legal Domains</option>
                  {KNOWLEDGE_DOMAINS.map((d) => (
                    <option key={d.id} value={d.label}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#070D1B] border border-[#38BDF8]/20 cursor-pointer text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={includeHistorical}
                  onChange={(e) => setIncludeHistorical(e.target.checked)}
                  className="accent-[#38BDF8]"
                />
                <span>Include Historical Codes (IPC / CrPC / IEA)</span>
              </label>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-2">
              {PRESET_QUERIES.map((p) => (
                <button
                  type="button"
                  key={p.label}
                  onClick={() => handleSearch(p.q)}
                  className="px-3 py-1.5 rounded-lg bg-[#070D1B] border border-[#38BDF8]/20 hover:border-[#38BDF8] text-[11px] text-[#7DD3FC] transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Persistent Query History */}
            {searchHistory.length > 0 && (
              <div className="pt-3 border-t border-[#38BDF8]/15 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                    <Clock className="w-3.5 h-3.5 text-[#8B5CF6]" aria-hidden="true" />
                    Recent Queries ({searchHistory.length})
                  </span>
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#94A3B8] hover:text-rose-300 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {searchHistory.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#070D1B]/80 border border-[#8B5CF6]/25 text-[11px] text-[#CBD5E1]"
                    >
                      <button
                        type="button"
                        onClick={() => handleSearch(item.query)}
                        className="hover:text-[#7DD3FC] truncate max-w-[200px] sm:max-w-[260px]"
                        title={`${item.query} (${item.sourceCount} source(s) · ${item.timestamp})`}
                      >
                        {item.query}
                      </button>
                      <span className="text-[10px] font-mono text-[#64748B]">
                        {item.authorityFound ? item.sourceCount : "0"}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeHistoryItem(item.id)}
                        aria-label={`Remove "${item.query}" from history`}
                        className="text-[#64748B] hover:text-rose-300 ml-0.5"
                      >
                        <XCircle className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {searchError && (
              <ErrorState
                title="Search Validation"
                message={searchError}
                onRetry={query.trim().length >= 2 ? () => handleSearch() : undefined}
              />
            )}
          </div>

          {searchLoading && (
            <LoadingState
              title="Running Hybrid Keyword + Semantic Retrieval"
              subtitle="Querying PostgreSQL FTS / pgvector and verified statutory records..."
            />
          )}

          {!searchLoading && !searchResult && !searchError && (
            <EmptyState
              icon={<BookOpen className="w-5 h-5" aria-hidden="true" />}
              title="Verify Law Before Reasoning"
              description="Search the Constitution of India, BNS 2023, BNSS 2023, BSA 2023, historical repealed codes, and Supreme Court precedents with strict non-fabrication guarantees."
            />
          )}

          <AnimatePresence mode="wait">
            {!searchLoading && searchResult && (
              <motion.div
                key={searchResult.query}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                {!searchResult.authorityFound ? (
                  <div className="rounded-3xl p-6 sm:p-8 bg-amber-950/25 border border-amber-400/45 space-y-3">
                    <div className="flex items-center gap-2 text-amber-300 font-mono text-xs uppercase tracking-wider">
                      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                      No Reliable Verified Authority Found
                    </div>
                    <p className="text-sm text-[#F1F5F9] leading-relaxed">
                      {searchResult.noAuthorityNotice}
                    </p>
                    <p className="text-xs text-amber-200/80 leading-relaxed">
                      Tip: Try including a specific Act or section (e.g., <em>BNSS Section 35</em>,{" "}
                      <em>BSA Section 63</em>, <em>Article 21</em>) or clearing the Jurisdiction /
                      Domain filters above.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Grounded Cited Synthesis */}
                    <div className="glass-navy rounded-3xl p-5 sm:p-8 space-y-4 border border-[#38BDF8]/30">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#38BDF8]/15 pb-3">
                        <div className="text-xs font-mono uppercase tracking-widest text-[#38BDF8] flex items-center gap-2">
                          <Scale className="w-4 h-4" aria-hidden="true" />
                          Verified Citation Summary
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-[11px] font-mono text-[#7DD3FC]">
                            {searchResult.retrievalMode === "postgresql_pgvector"
                              ? "PostgreSQL + pgvector Retrieval"
                              : "Hybrid Verified Index"}{" "}
                            · {searchResult.allMatches.length} Source(s) ·{" "}
                            {searchResult.sourceMode === "ai-server" ? "Grounded AI" : "Verified Excerpts"}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyAnswer}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#070D1B] border border-[#38BDF8]/25 hover:border-[#38BDF8] text-[11px] font-mono text-[#7DD3FC] transition-colors"
                          >
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            {copiedAnswer ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </div>

                      <div className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-line">
                        {searchResult.answer}
                      </div>
                    </div>

                    {/* Categorized Retrieved Authorities */}
                    <div className="space-y-4">
                      {searchResult.currentLegislationCitations.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-xs font-mono uppercase tracking-widest text-emerald-300 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            Current Applicable Legislation ({searchResult.currentLegislationCitations.length})
                          </h3>
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {searchResult.currentLegislationCitations.map((m) => (
                              <AuthorityCard key={m.chunkId} match={m} />
                            ))}
                          </div>
                        </div>
                      )}

                      {searchResult.judicialPrecedentCitations.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-xs font-mono uppercase tracking-widest text-sky-300 flex items-center gap-2">
                            <FileText className="w-4 h-4" aria-hidden="true" />
                            Verified Judicial Precedents ({searchResult.judicialPrecedentCitations.length})
                          </h3>
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {searchResult.judicialPrecedentCitations.map((m) => (
                              <AuthorityCard key={m.chunkId} match={m} />
                            ))}
                          </div>
                        </div>
                      )}

                      {searchResult.historicalLegislationCitations.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-xs font-mono uppercase tracking-widest text-amber-300 flex items-center gap-2">
                            <History className="w-4 h-4" aria-hidden="true" />
                            Historical / Repealed Legislation ({searchResult.historicalLegislationCitations.length})
                          </h3>
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {searchResult.historicalLegislationCitations.map((m) => (
                              <AuthorityCard key={m.chunkId} match={m} />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* VIEW 2: DOCUMENT INGESTION PIPELINE */}
      {subTab === "ingest" && (
        <form onSubmit={handleIngest} className="glass-navy rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="p-4 rounded-2xl bg-amber-950/25 border border-amber-400/35 text-xs text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
            <div>
              <strong>Verification Policy:</strong> Every ingested PDF or HTML legal document enters
              with <code className="font-mono">verification_status = pending_review</code>. Nothing
              is treated as verified authority until explicitly approved by an administrator.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="ing-title" className="block text-xs font-mono uppercase text-[#C6A463]">
                Document Title *
              </label>
              <input
                id="ing-title"
                required
                value={ingTitle}
                onChange={(e) => setIngTitle(e.target.value)}
                placeholder="e.g. Digital Personal Data Protection Act, 2023"
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ing-auth" className="block text-xs font-mono uppercase text-[#C6A463]">
                Court or Issuing Authority *
              </label>
              <input
                id="ing-auth"
                required
                value={ingAuthority}
                onChange={(e) => setIngAuthority(e.target.value)}
                placeholder="e.g. Parliament of India / Supreme Court of India"
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ing-date" className="block text-xs font-mono uppercase text-[#C6A463]">
                Enactment / Decision Date *
              </label>
              <input
                id="ing-date"
                required
                value={ingDate}
                onChange={(e) => setIngDate(e.target.value)}
                placeholder="YYYY-MM-DD (e.g. 2023-08-11)"
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ing-url" className="block text-xs font-mono uppercase text-[#C6A463]">
                Official Source URL *
              </label>
              <input
                id="ing-url"
                type="url"
                required
                value={ingSourceUrl}
                onChange={(e) => setIngSourceUrl(e.target.value)}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ing-jur" className="block text-xs font-mono uppercase text-[#C6A463]">
                Jurisdiction *
              </label>
              <select
                id="ing-jur"
                value={ingJurisdiction}
                onChange={(e) => setIngJurisdiction(e.target.value)}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
              >
                {KNOWLEDGE_JURISDICTIONS.map((j) => (
                  <option key={j.code} value={j.label}>
                    {j.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ing-dom" className="block text-xs font-mono uppercase text-[#C6A463]">
                Legal Domain *
              </label>
              <select
                id="ing-dom"
                value={ingDomain}
                onChange={(e) => setIngDomain(e.target.value)}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
              >
                {KNOWLEDGE_DOMAINS.map((d) => (
                  <option key={d.id} value={d.label}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ing-status" className="block text-xs font-mono uppercase text-[#C6A463]">
                Legislation Status *
              </label>
              <select
                id="ing-status"
                value={ingStatus}
                onChange={(e) => setIngStatus(e.target.value as LegislationStatus)}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
              >
                <option value="current_legislation">Current Legislation</option>
                <option value="historical_legislation">Historical / Repealed Legislation</option>
                <option value="judicial_precedent">Judicial Precedent</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="ing-ver" className="block text-xs font-mono uppercase text-[#C6A463]">
                  Version
                </label>
                <input
                  id="ing-ver"
                  value={ingVersion}
                  onChange={(e) => setIngVersion(e.target.value)}
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ing-cite" className="block text-xs font-mono uppercase text-[#C6A463]">
                  Citation (Optional)
                </label>
                <input
                  id="ing-cite"
                  value={ingCitation}
                  onChange={(e) => setIngCitation(e.target.value)}
                  placeholder="Act No. / SCC"
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3]"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-[#C6A463]/15 pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="ing-file" className="block text-xs font-mono uppercase text-[#C6A463]">
                  Upload Official PDF or HTML File
                </label>
                <input
                  id="ing-file"
                  type="file"
                  accept=".pdf,.html,.htm,.txt,application/pdf,text/html"
                  onChange={(e) => setIngFile(e.target.files?.[0] || null)}
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2 text-xs text-[#F7F4EC]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ing-format" className="block text-xs font-mono uppercase text-[#C6A463]">
                  Or Paste Raw Format
                </label>
                <select
                  id="ing-format"
                  value={ingFormat}
                  onChange={(e) => setIngFormat(e.target.value as "html" | "text")}
                  disabled={Boolean(ingFile)}
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-xs text-[#FAF8F3]"
                >
                  <option value="html">Official HTML Markup</option>
                  <option value="text">Structured Bare Act / Judgment Text</option>
                </select>
              </div>
            </div>

            {!ingFile && (
              <div className="space-y-1.5">
                <label htmlFor="ing-raw" className="block text-xs font-mono uppercase text-[#C6A463]">
                  HTML or Structured Legal Text Content
                </label>
                <textarea
                  id="ing-raw"
                  rows={5}
                  value={ingRawContent}
                  onChange={(e) => setIngRawContent(e.target.value)}
                  placeholder="<section><h2>Section 4. Grounds for processing...</h2><p>...</p></section>"
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-2xl p-4 text-xs font-mono text-[#FAF8F3]"
                />
              </div>
            )}
          </div>

          {ingError && <ErrorState title="Ingestion Error" message={ingError} />}

          {ingSuccess && (
            <div className="rounded-2xl p-5 bg-[#08111F] border border-emerald-400/35 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-emerald-300 flex items-center gap-1.5">
                  <FileCode2 className="w-4 h-4" aria-hidden="true" />
                  Ingested &amp; Chunked ({ingSuccess.chunkCount} structural chunks)
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-950/60 border border-amber-400/40 text-amber-200">
                  Status: {ingSuccess.verificationStatus}
                </span>
              </div>
              <div className="text-xs text-[#F7F4EC]/75">
                Document ID: <code className="text-[#DFC792]">{ingSuccess.id}</code> — queued for Admin
                Review before public search activation.
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {ingSuccess.chunksPreview.map((ch) => (
                  <div
                    key={ch.chunkIndex}
                    className="p-2.5 rounded-xl bg-[#0D192B] border border-[#C6A463]/15 text-xs"
                  >
                    <span className="font-mono text-[#C6A463]">
                      [{ch.sectionNumber || ch.paragraphNumber || `Chunk ${ch.chunkIndex}`}]
                    </span>{" "}
                    <span className="text-[#F7F4EC]/85">{ch.content}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={ingLoading}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider"
            >
              <FileUp className="w-4 h-4" aria-hidden="true" />
              {ingLoading ? "Extracting & Indexing..." : "Extract & Submit for Review"}
            </button>
          </div>
        </form>
      )}

      {/* VIEW 3: ADMIN VERIFICATION QUEUE */}
      {subTab === "admin" && (
        <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#C6A463]/15 pb-4">
            <div className="space-y-1 flex-1 max-w-md">
              <label
                htmlFor="admin-secret-input"
                className="block text-[11px] font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Admin Verification Key (or Signed-In Verified Admin Session)
              </label>
              <input
                id="admin-secret-input"
                type="password"
                value={adminSecret}
                onChange={(e) => setAdminSecret(e.target.value)}
                placeholder="Optional if signed in as verified Admin role"
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-xs text-[#FAF8F3]"
              />
            </div>

            <button
              type="button"
              onClick={loadReviewQueue}
              disabled={reviewLoading}
              className="px-5 py-2.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider shrink-0"
            >
              {reviewLoading ? "Loading Queue..." : "Refresh Review Queue"}
            </button>
          </div>

          {reviewError && <ErrorState title="Admin Access Control" message={reviewError} />}
          {reviewNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-400/35 text-xs text-emerald-200">
              {reviewNotice}
            </div>
          )}

          {!reviewLoading && !reviewError && reviewDocs.length === 0 && (
            <EmptyState
              icon={<ShieldCheck className="w-5 h-5" aria-hidden="true" />}
              title="No Ingested Documents Pending"
              description="Upload a PDF or HTML statute/judgment in the Ingest tab to review its metadata and chunks here."
            />
          )}

          {reviewDocs.length > 0 && (
            <div className="space-y-4">
              {reviewDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="p-5 rounded-2xl bg-[#08111F] border border-[#C6A463]/25 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono text-[#C6A463]">{doc.id}</span>
                      <h4 className="font-serif-display text-lg font-bold text-[#FAF8F3]">
                        {doc.title}
                      </h4>
                      <div className="text-xs text-[#F7F4EC]/70">
                        {doc.issuingAuthority} · {doc.documentDate} · {doc.jurisdiction} ·{" "}
                        {doc.sourceFormat.toUpperCase()} ({doc.chunkCount} chunks)
                      </div>
                    </div>

                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-mono uppercase border ${
                        doc.verificationStatus === "verified"
                          ? "bg-emerald-950/50 border-emerald-400/40 text-emerald-200"
                          : doc.verificationStatus === "rejected"
                          ? "bg-red-950/50 border-red-400/40 text-red-200"
                          : "bg-amber-950/50 border-amber-400/40 text-amber-200"
                      }`}
                    >
                      {doc.verificationStatus}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                    <input
                      type="text"
                      value={reviewNotes[doc.id] || ""}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [doc.id]: e.target.value }))
                      }
                      placeholder="Reviewer notes (e.g., Verified against India Code / SCI PDF)..."
                      className="flex-1 bg-[#0D192B] border border-[#C6A463]/20 rounded-xl px-3.5 py-2 text-xs text-[#FAF8F3]"
                    />

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewDecision(doc.id, "verified")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 text-xs font-bold text-white"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewDecision(doc.id, "rejected")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600/70 hover:bg-red-500 text-xs font-bold text-white"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
