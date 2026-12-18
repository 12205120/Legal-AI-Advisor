"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileText,
  FileUp,
  Gavel,
  History,
  Lock,
  Play,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Users,
} from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/StateDisplay";
import {
  ARENA_AGENT_ROLES,
  ARENA_DISCLAIMER,
  ARENA_MODES,
  ARENA_STAGES,
  DIFFICULTY_LEVELS,
  JURISDICTIONS,
  LEGAL_DOMAINS,
  MAX_ARENA_TURNS,
  type ArenaCaseDossier,
  type ArenaCaseSourceKind,
  type ArenaHumanEvaluationReport,
  type ArenaHumanScorecard,
  type ArenaPreliminaryAnalysis,
  type ArenaStageId,
  type ArenaTranscriptTurn,
  type DifficultyLevel,
  type Jurisdiction,
  type LegalDomain,
} from "../../lib/arena/schema";

interface HistoricalCaseOption {
  id: string;
  caseName: string;
  court: string;
  jurisdiction: string;
  legalDomain: string;
  difficulty: string;
  decisionDate: string;
  citations: string[];
}

interface StoredArenaSession {
  sessionCode: string;
  updatedAt: string;
  sourceLabel: "cloud" | "local";
  dossier: ArenaCaseDossier;
  transcript: ArenaTranscriptTurn[];
  preliminaryAnalysis: ArenaPreliminaryAnalysis | null;
  humanEvaluation: ArenaHumanEvaluationReport | null;
}

const LOCAL_ARCHIVE_KEY = "nyaya_arena_sessions_v1";

const EMPTY_SCORECARD: ArenaHumanScorecard = {
  legalReasoning: 18,
  argumentConsistencyAndRebuttal: 18,
  evidenceAndFactApplication: 18,
  citationIntegrity: 18,
};

const HEARING_EXECUTION_ORDER: ArenaStageId[] = [
  "case_preparation",
  "opening_a",
  "opening_b",
  "judicial_questioning",
  "rebuttal_a",
  "rebuttal_b",
  "closing_a",
  "closing_b",
];

function sumScorecard(s: ArenaHumanScorecard): number {
  return (
    s.legalReasoning +
    s.argumentConsistencyAndRebuttal +
    s.evidenceAndFactApplication +
    s.citationIntegrity
  );
}

function loadLocalSessions(): StoredArenaSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalSession(entry: StoredArenaSession) {
  if (typeof window === "undefined") return;
  try {
    const existing = loadLocalSessions().filter(
      (s) => s.sessionCode !== entry.sessionCode
    );
    window.localStorage.setItem(
      LOCAL_ARCHIVE_KEY,
      JSON.stringify([entry, ...existing].slice(0, 12))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export default function JudicialArenaModule() {
  const [subTab, setSubTab] = useState<"setup" | "bench" | "evaluator" | "history">("setup");

  // Metadata & historical cases loaded from /api/arena/prepare
  const [historicalCases, setHistoricalCases] = useState<HistoricalCaseOption[]>([]);
  const [sourceKind, setSourceKind] = useState<ArenaCaseSourceKind>("historical");
  const [selectedHistoricalId, setSelectedHistoricalId] = useState<string>("");
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction>(JURISDICTIONS[0]);
  const [legalDomain, setLegalDomain] = useState<LegalDomain>(LEGAL_DOMAINS[0]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("Intermediate");
  const [focusTopic, setFocusTopic] = useState<string>("");

  // Safe uploaded case file state
  const [uploadFileName, setUploadFileName] = useState<string>("");
  const [uploadRawText, setUploadRawText] = useState<string>("");
  const [uploadPdfBase64, setUploadPdfBase64] = useState<string>("");

  // Active session state
  const [sessionCode, setSessionCode] = useState<string>("");
  const [dossier, setDossier] = useState<ArenaCaseDossier | null>(null);
  const [currentStage, setCurrentStage] = useState<ArenaStageId>("case_preparation");
  const [transcript, setTranscript] = useState<ArenaTranscriptTurn[]>([]);
  const [preliminaryAnalysis, setPreliminaryAnalysis] =
    useState<ArenaPreliminaryAnalysis | null>(null);
  const [finalReport, setFinalReport] = useState<ArenaHumanEvaluationReport | null>(null);

  // Human Evaluator form state
  const [evaluatorName, setEvaluatorName] = useState<string>("Academic Bench Evaluator");
  const [overrideAi, setOverrideAi] = useState<boolean>(false);
  const [advAScores, setAdvAScores] = useState<ArenaHumanScorecard>(EMPTY_SCORECARD);
  const [advBScores, setAdvBScores] = useState<ArenaHumanScorecard>(EMPTY_SCORECARD);
  const [prevailingSide, setPrevailingSide] =
    useState<ArenaHumanEvaluationReport["prevailingSide"]>("Balanced / Divided");
  const [evaluatorComments, setEvaluatorComments] = useState<string>("");
  const [cloudSaveStatus, setCloudSaveStatus] = useState<string>("");

  // History
  const [historyList, setHistoryList] = useState<StoredArenaSession[]>([]);
  const [cloudAuthenticated, setCloudAuthenticated] = useState<boolean>(false);

  // UI flags
  const [preparing, setPreparing] = useState<boolean>(false);
  const [runningTurn, setRunningTurn] = useState<boolean>(false);
  const [autoRunning, setAutoRunning] = useState<boolean>(false);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const stopAutoRef = useRef<boolean>(false);

  const refreshSessions = async () => {
    const locals = loadLocalSessions();
    try {
      const res = await fetch("/api/arena/sessions");
      const data = await res.json();
      setCloudAuthenticated(Boolean(data?.authenticated));
      const cloudRows: StoredArenaSession[] = Array.isArray(data?.sessions)
        ? data.sessions
            .filter((row: Record<string, unknown>) => {
              const ba = row.bench_analysis as Record<string, unknown> | null;
              return ba && ba.caseBrief;
            })
            .map((row: Record<string, unknown>) => {
              const ba = row.bench_analysis as Record<string, unknown>;
              return {
                sessionCode: String(row.session_code || ""),
                updatedAt: String(row.updated_at || new Date().toISOString()),
                sourceLabel: "cloud" as const,
                dossier: ba.caseBrief as ArenaCaseDossier,
                transcript: Array.isArray(row.transcript)
                  ? (row.transcript as ArenaTranscriptTurn[])
                  : [],
                preliminaryAnalysis:
                  (ba.preliminaryAnalysis as ArenaPreliminaryAnalysis | null) || null,
                humanEvaluation:
                  (ba.humanEvaluation as ArenaHumanEvaluationReport | null) || null,
              };
            })
        : [];

      const seen = new Set(cloudRows.map((c) => c.sessionCode));
      const merged = [...cloudRows, ...locals.filter((l) => !seen.has(l.sessionCode))];
      setHistoryList(merged);
    } catch {
      setHistoryList(locals);
    }
  };

  useEffect(() => {
    fetch("/api/arena/prepare")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.historicalCases) && data.historicalCases.length > 0) {
          setHistoricalCases(data.historicalCases);
          setSelectedHistoricalId(data.historicalCases[0].id);
        }
      })
      .catch(() => {});
    refreshSessions();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    setUploadPdfBase64("");
    setUploadRawText("");
    setUploadFileName(file.name);

    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg("Uploaded file exceeds the 2 MB safety cap.");
      return;
    }

    const lower = file.name.toLowerCase();
    if (lower.endsWith(".pdf")) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setUploadPdfBase64(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          setUploadRawText(reader.result.slice(0, 18000));
        }
      };
      reader.readAsText(file);
    }
  };

  const handlePrepareCase = async () => {
    setErrorMsg("");
    setPreparing(true);
    stopAutoRef.current = true;
    setAutoRunning(false);
    setFinalReport(null);
    setPreliminaryAnalysis(null);
    setTranscript([]);
    setCloudSaveStatus("");

    try {
      const payload =
        sourceKind === "historical"
          ? { mode: "ai_vs_ai", sourceKind: "historical", historicalCaseId: selectedHistoricalId }
          : sourceKind === "hypothetical"
          ? {
              mode: "ai_vs_ai",
              sourceKind: "hypothetical",
              jurisdiction,
              legalDomain,
              difficulty,
              focusTopic: focusTopic.trim() || undefined,
            }
          : {
              mode: "ai_vs_ai",
              sourceKind: "uploaded_file",
              fileName: uploadFileName || "pasted-case-brief.txt",
              rawText: uploadRawText || undefined,
              pdfBase64: uploadPdfBase64 || undefined,
              jurisdiction,
              legalDomain,
              difficulty,
            };

      const res = await fetch("/api/arena/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data?.status !== "success") {
        setErrorMsg(data?.error || "Unable to prepare Judicial Arena case dossier.");
        return;
      }

      setSessionCode(data.sessionCode);
      setDossier(data.dossier);
      setCurrentStage("case_preparation");
      setTranscript([]);
      saveLocalSession({
        sessionCode: data.sessionCode,
        updatedAt: new Date().toISOString(),
        sourceLabel: "local",
        dossier: data.dossier,
        transcript: [],
        preliminaryAnalysis: null,
        humanEvaluation: null,
      });
      refreshSessions();
    } catch {
      setErrorMsg("Network error preparing Judicial Arena case dossier.");
    } finally {
      setPreparing(false);
    }
  };

  const executeSingleTurn = async (
    targetDossier: ArenaCaseDossier,
    targetStage: ArenaStageId,
    currentHistory: ArenaTranscriptTurn[]
  ): Promise<{ turn: ArenaTranscriptTurn; nextStage: ArenaStageId } | null> => {
    const res = await fetch("/api/arena/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dossier: targetDossier,
        stage: targetStage,
        history: currentHistory,
      }),
    });
    const data = await res.json();
    if (!res.ok || data?.status !== "success") {
      setErrorMsg(data?.error || "Failed to execute hearing stage.");
      return null;
    }
    return { turn: data.turn, nextStage: data.nextStage };
  };

  const handleRunNextStage = async () => {
    if (!dossier) return;
    if (
      currentStage === "preliminary_analysis" ||
      currentStage === "human_evaluation"
    ) {
      await handlePreparePreliminaryEvaluation();
      return;
    }
    setErrorMsg("");
    setRunningTurn(true);
    try {
      const outcome = await executeSingleTurn(dossier, currentStage, transcript);
      if (outcome) {
        const nextHistory = [...transcript, outcome.turn];
        setTranscript(nextHistory);
        setCurrentStage(outcome.nextStage);
        saveLocalSession({
          sessionCode,
          updatedAt: new Date().toISOString(),
          sourceLabel: "local",
          dossier,
          transcript: nextHistory,
          preliminaryAnalysis,
          humanEvaluation: finalReport,
        });
      }
    } finally {
      setRunningTurn(false);
    }
  };

  const handleRunFullHearing = async () => {
    if (!dossier) return;
    setErrorMsg("");
    stopAutoRef.current = false;
    setAutoRunning(true);

    let rollingTranscript = [...transcript];
    let stageCursor = currentStage;

    try {
      while (
        !stopAutoRef.current &&
        HEARING_EXECUTION_ORDER.includes(stageCursor) &&
        rollingTranscript.length < MAX_ARENA_TURNS
      ) {
        setRunningTurn(true);
        const outcome = await executeSingleTurn(dossier, stageCursor, rollingTranscript);
        setRunningTurn(false);
        if (!outcome) break;

        rollingTranscript = [...rollingTranscript, outcome.turn];
        stageCursor = outcome.nextStage;
        setTranscript(rollingTranscript);
        setCurrentStage(stageCursor);
      }

      saveLocalSession({
        sessionCode,
        updatedAt: new Date().toISOString(),
        sourceLabel: "local",
        dossier,
        transcript: rollingTranscript,
        preliminaryAnalysis,
        humanEvaluation: finalReport,
      });

      if (!stopAutoRef.current && stageCursor === "preliminary_analysis") {
        await handlePreparePreliminaryEvaluation(rollingTranscript, dossier);
      }
    } finally {
      setRunningTurn(false);
      setAutoRunning(false);
    }
  };

  const handlePreparePreliminaryEvaluation = async (
    overrideTranscript?: ArenaTranscriptTurn[],
    overrideDossier?: ArenaCaseDossier
  ) => {
    const activeDossier = overrideDossier || dossier;
    const activeTranscript = overrideTranscript || transcript;
    if (!activeDossier) return;

    setEvaluating(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/arena/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "preliminary",
          dossier: activeDossier,
          transcript: activeTranscript,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.status !== "success") {
        setErrorMsg(data?.error || "Failed to generate preliminary evaluation analysis.");
        return;
      }

      const prelim = data.preliminaryAnalysis as ArenaPreliminaryAnalysis;
      setPreliminaryAnalysis(prelim);
      setAdvAScores({ ...prelim.suggestedRubric.advocateA });
      setAdvBScores({ ...prelim.suggestedRubric.advocateB });
      setPrevailingSide(prelim.suggestedPrevailingSide);
      setCurrentStage("human_evaluation");
      setSubTab("evaluator");
    } catch {
      setErrorMsg("Unable to generate AI preliminary analysis.");
    } finally {
      setEvaluating(false);
    }
  };

  const handleFinalizeHumanEvaluation = async () => {
    if (!dossier) return;
    setErrorMsg("");
    setEvaluating(true);
    setCloudSaveStatus("");

    try {
      const res = await fetch("/api/arena/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "finalize",
          sessionCode,
          dossier,
          transcript,
          preliminaryAnalysis,
          evaluatorName,
          overrideAiPreliminary: overrideAi,
          advocateAScores: advAScores,
          advocateBScores: advBScores,
          prevailingSide,
          evaluatorComments,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.status !== "success") {
        setErrorMsg(data?.error || "Unable to finalize human evaluation.");
        return;
      }

      const report = data.report as ArenaHumanEvaluationReport;
      setFinalReport(report);
      saveLocalSession({
        sessionCode,
        updatedAt: new Date().toISOString(),
        sourceLabel: data.savedToCloud ? "cloud" : "local",
        dossier,
        transcript,
        preliminaryAnalysis,
        humanEvaluation: report,
      });

      setCloudSaveStatus(
        data.savedToCloud
          ? "Saved to your private Supabase Arena Archive (RLS protected)."
          : "Saved to local browser preview archive. Sign in under Profile to sync privately to Supabase cloud."
      );
      refreshSessions();
    } catch {
      setErrorMsg("Network error saving human evaluation report.");
    } finally {
      setEvaluating(false);
    }
  };

  const handleLoadStoredSession = (s: StoredArenaSession) => {
    stopAutoRef.current = true;
    setAutoRunning(false);
    setErrorMsg("");
    setSessionCode(s.sessionCode);
    setDossier(s.dossier);
    setTranscript(s.transcript || []);
    setPreliminaryAnalysis(s.preliminaryAnalysis || null);
    setFinalReport(s.humanEvaluation || null);

    if (s.humanEvaluation) {
      setAdvAScores(s.humanEvaluation.advocateAScores);
      setAdvBScores(s.humanEvaluation.advocateBScores);
      setPrevailingSide(s.humanEvaluation.prevailingSide);
      setEvaluatorName(s.humanEvaluation.evaluatorName);
      setEvaluatorComments(s.humanEvaluation.evaluatorComments);
      setOverrideAi(s.humanEvaluation.overrideAiPreliminary);
      setCurrentStage("human_evaluation");
      setSubTab("evaluator");
    } else if (s.transcript && s.transcript.length > 0) {
      setCurrentStage(
        s.transcript.length >= HEARING_EXECUTION_ORDER.length
          ? "preliminary_analysis"
          : HEARING_EXECUTION_ORDER[s.transcript.length] || "opening_a"
      );
      setSubTab("bench");
    } else {
      setCurrentStage("case_preparation");
      setSubTab("setup");
    }
  };

  const activeSpeakerTurn = transcript[transcript.length - 1] || null;
  const completedHearingTurns = HEARING_EXECUTION_ORDER.includes(currentStage);

  return (
    <div className="space-y-6">
      {/* Header & Mandatory Legal Disclaimer */}
      <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#C6A463]/20 pb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-[#C6A463]">
              <Gavel className="w-3.5 h-3.5" aria-hidden="true" />
              Nyaya AI · Autonomous Multi-Agent Legal Intelligence
            </div>
            <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3] mt-1">
              Judicial Arena
            </h1>
            <p className="text-sm text-[#F7F4EC]/75 max-w-2xl mt-1.5 leading-relaxed">
              Structured 5-agent adversarial courtroom simulation uniting verified legal retrieval,
              citation auditing, opposing AI advocacy, and mandatory human evaluator grading.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "setup", label: "New Arena Session", icon: Scale },
              { id: "bench", label: "5-Agent Bench", icon: Users },
              { id: "evaluator", label: "Human Evaluator", icon: ClipboardCheck },
              { id: "history", label: `History & Reports (${historyList.length})`, icon: History },
            ].map((item) => {
              const Icon = item.icon;
              const isSelected = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id as typeof subTab)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors ${
                    isSelected
                      ? "bg-[#C6A463] text-[#08111F] border-[#C6A463]"
                      : "bg-[#08111F] text-[#F7F4EC]/80 border-[#C6A463]/25 hover:border-[#C6A463]/60"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-400/30 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs text-amber-100/90 leading-relaxed">{ARENA_DISCLAIMER}</p>
        </div>

        {errorMsg && <ErrorState message={errorMsg} onRetry={() => setErrorMsg("")} />}
      </div>

      {/* TAB 1: NEW ARENA SESSION & CASE INTELLIGENCE */}
      {subTab === "setup" && (
        <div className="space-y-6">
          {/* Courtroom Mode Selector (Strict honesty on Phase 1 vs Phase 2) */}
          <div className="glass-navy rounded-3xl p-6 space-y-4">
            <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
              Step 1 · Select Arena Mode
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {ARENA_MODES.map((mode) => (
                <div
                  key={mode.id}
                  aria-disabled={!mode.enabled}
                  className={`p-5 rounded-2xl border flex flex-col justify-between gap-3 ${
                    mode.enabled
                      ? "bg-[#08111F] border-[#C6A463] shadow-lg shadow-[#C6A463]/10"
                      : "bg-[#08111F]/45 border-[#C6A463]/15 opacity-70"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif-display text-lg font-bold text-[#FAF8F3]">
                        {mode.label}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider ${
                          mode.enabled
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35"
                            : "bg-slate-800 text-slate-300 border border-slate-600/40 inline-flex items-center gap-1"
                        }`}
                      >
                        {!mode.enabled && <Lock className="w-2.5 h-2.5" aria-hidden="true" />}
                        {mode.phase}
                      </span>
                    </div>
                    <p className="text-xs text-[#F7F4EC]/70 leading-relaxed">{mode.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Case Source Selector */}
          <div className="glass-navy rounded-3xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                  Step 2 · Case Intelligence Source
                </div>
                <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3] mt-0.5">
                  Configure Historical, Hypothetical, or Uploaded Brief
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { id: "historical", label: "Historical Case", icon: BookOpen },
                  { id: "hypothetical", label: "Hypothetical Case", icon: Sparkles },
                  { id: "uploaded_file", label: "Upload Case Brief", icon: FileUp },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = sourceKind === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSourceKind(opt.id as ArenaCaseSourceKind);
                        setErrorMsg("");
                      }}
                      className={`px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors ${
                        active
                          ? "bg-[#C6A463]/20 text-[#FAF8F3] border-[#C6A463]"
                          : "bg-[#08111F] text-[#F7F4EC]/70 border-[#C6A463]/20 hover:border-[#C6A463]/50"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {sourceKind === "historical" && (
              <div className="space-y-3">
                <label
                  htmlFor="arena-historical-select"
                  className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                >
                  Select Verified Historical Indian Case (Original Citations Preserved)
                </label>
                <select
                  id="arena-historical-select"
                  value={selectedHistoricalId}
                  onChange={(e) => setSelectedHistoricalId(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-[#08111F] border border-[#C6A463]/30 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
                >
                  {historicalCases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.caseName} — {c.legalDomain} ({c.decisionDate})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(sourceKind === "hypothetical" || sourceKind === "uploaded_file") && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="arena-jurisdiction-select"
                    className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                  >
                    Jurisdiction / Forum
                  </label>
                  <select
                    id="arena-jurisdiction-select"
                    value={jurisdiction}
                    onChange={(e) => setJurisdiction(e.target.value as Jurisdiction)}
                    className="w-full p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-sm text-[#FAF8F3]"
                  >
                    {JURISDICTIONS.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="arena-domain-select"
                    className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                  >
                    Legal Domain
                  </label>
                  <select
                    id="arena-domain-select"
                    value={legalDomain}
                    onChange={(e) => setLegalDomain(e.target.value as LegalDomain)}
                    className="w-full p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-sm text-[#FAF8F3]"
                  >
                    {LEGAL_DOMAINS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="arena-difficulty-select"
                    className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                  >
                    Complexity Tier
                  </label>
                  <select
                    id="arena-difficulty-select"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-sm text-[#FAF8F3]"
                  >
                    {DIFFICULTY_LEVELS.map((tier) => (
                      <option key={tier} value={tier}>
                        {tier}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {sourceKind === "hypothetical" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="arena-focus-topic"
                  className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                >
                  Optional Legal Issue Focus (Clearly Labelled Fictional)
                </label>
                <input
                  id="arena-focus-topic"
                  type="text"
                  value={focusTopic}
                  onChange={(e) => setFocusTopic(e.target.value)}
                  placeholder="e.g., Digital evidence admissibility under BSA Section 63, or BNSS Section 482 anticipatory bail"
                  className="w-full p-3.5 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-sm text-[#FAF8F3]"
                />
              </div>
            )}

            {sourceKind === "uploaded_file" && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#08111F] border border-dashed border-[#C6A463]/35 space-y-2">
                  <label
                    htmlFor="arena-file-input"
                    className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                  >
                    Upload Private Case Brief (.txt, .md, or digital .pdf, max 2 MB)
                  </label>
                  <input
                    id="arena-file-input"
                    type="file"
                    accept=".txt,.md,.pdf"
                    onChange={handleFileChange}
                    className="block w-full text-xs text-[#F7F4EC]/80 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#C6A463] file:text-[#08111F] file:font-semibold"
                  />
                  {uploadFileName && (
                    <div className="text-xs text-emerald-300 font-mono">
                      Loaded: {uploadFileName} ({uploadPdfBase64 ? "PDF stream" : `${uploadRawText.length} chars`})
                    </div>
                  )}
                </div>

                {!uploadPdfBase64 && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="arena-paste-brief"
                      className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                    >
                      Or Paste Case Facts / Petition Text (Kept Session-Private)
                    </label>
                    <textarea
                      id="arena-paste-brief"
                      rows={4}
                      value={uploadRawText}
                      onChange={(e) => setUploadRawText(e.target.value)}
                      placeholder="Paste factual statement, procedural dates, and statutory provisions at issue (minimum 40 characters)..."
                      className="w-full p-3.5 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-sm text-[#FAF8F3]"
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={preparing}
              onClick={handlePrepareCase}
              className="w-full py-4 px-6 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] font-bold text-xs uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              {preparing ? "Retrieving Verified Law & Preparing Dossier..." : "Prepare Structured Case Dossier"}
            </button>
          </div>

          {preparing && (
            <LoadingState
              title="Legal Researcher Preparing Case Dossier"
              subtitle="Cross-referencing statutes, chronology, evidence exhibits, and verified authorities..."
            />
          )}

          {/* Prepared Case Dossier Card */}
          {dossier && !preparing && (
            <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-6 border border-[#C6A463]/40">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#C6A463]/20 pb-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-[10px] font-mono uppercase tracking-wider border ${
                        dossier.isHypothetical
                          ? "bg-amber-500/15 text-amber-200 border-amber-400/40"
                          : "bg-emerald-500/15 text-emerald-200 border-emerald-400/40"
                      }`}
                    >
                      {dossier.classificationLabel}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#08111F] border border-[#C6A463]/25 text-[10px] font-mono text-[#DFC792]">
                      {dossier.legalDomain} · {dossier.difficulty}
                    </span>
                  </div>
                  <h3 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#FAF8F3]">
                    {dossier.title}
                  </h3>
                  <p className="text-xs text-[#F7F4EC]/70">
                    {dossier.courtType} · {dossier.jurisdiction}
                    {dossier.decisionDate ? ` · Decision Date: ${dossier.decisionDate}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSubTab("bench")}
                  className="px-6 py-3.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
                >
                  Enter 5-Agent Hearing Bench
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#08111F] border border-[#C6A463]/25">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                    Advocate A · Prosecution / Petitioner
                  </div>
                  <div className="text-sm font-semibold text-[#FAF8F3] mt-1">
                    {dossier.parties.prosecutionOrPetitioner}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#08111F] border border-[#C6A463]/25">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-sky-300">
                    Advocate B · Defence / Respondent
                  </div>
                  <div className="text-sm font-semibold text-[#FAF8F3] mt-1">
                    {dossier.parties.defenceOrRespondent}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                  Case Facts
                </div>
                <p className="text-sm text-[#F7F4EC]/85 leading-relaxed bg-[#08111F]/70 p-4 rounded-xl border border-[#C6A463]/15">
                  {dossier.facts}
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                    Chronology
                  </div>
                  <ul className="space-y-2">
                    {dossier.chronology.map((c, idx) => (
                      <li
                        key={idx}
                        className="p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/15 text-xs text-[#F7F4EC]/80"
                      >
                        <span className="font-mono text-[#DFC792] block mb-0.5">{c.dateOrStage}</span>
                        {c.event}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                      Framed Legal Issues
                    </div>
                    <ul className="space-y-2">
                      {dossier.legalIssues.map((issue, idx) => (
                        <li
                          key={idx}
                          className="p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/15 text-xs text-[#F7F4EC]/85"
                        >
                          {idx + 1}. {issue}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                      Available Evidence Exhibits
                    </div>
                    <div className="space-y-2">
                      {dossier.availableEvidence.map((ev) => (
                        <div
                          key={ev.exhibitCode}
                          className="p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/15 text-xs"
                        >
                          <div className="font-mono text-[#DFC792]">
                            {ev.exhibitCode} · {ev.title}
                          </div>
                          <div className="text-[#F7F4EC]/75 mt-0.5">{ev.summary}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#C6A463]/15">
                <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                  Applicable Provisions &amp; Verified Source References
                </div>
                <div className="flex flex-wrap gap-2">
                  {dossier.applicableProvisions.map((p, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 rounded-lg bg-[#08111F] border border-[#C6A463]/25 text-xs text-[#DFC792]"
                    >
                      {p}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {dossier.verifiedSourceReferences.map((ref, idx) => (
                    <a
                      key={idx}
                      href={ref.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B172B] border border-emerald-400/25 hover:border-emerald-400/60 text-xs text-[#FAF8F3] transition-colors"
                    >
                      <span>
                        [{ref.sourceType}] {ref.title} · {ref.citationOrSection}
                      </span>
                      <ExternalLink className="w-3 h-3 text-emerald-300" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 5-AGENT CONTROLLED HEARING BENCH */}
      {subTab === "bench" && (
        <div className="space-y-6">
          {!dossier ? (
            <EmptyState
              icon={<Gavel className="w-5 h-5" aria-hidden="true" />}
              title="No Case Dossier Prepared Yet"
              description="Prepare a verified historical case, fictional hypothetical dispute, or uploaded brief under New Arena Session first."
              actionLabel="Prepare Case Dossier"
              onAction={() => setSubTab("setup")}
            />
          ) : (
            <>
              {/* 5 Specialized Agent Roster + Safeguard Meter */}
              <div className="glass-navy rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                      Session {sessionCode} · {dossier.isHypothetical ? "Fictional Simulation" : "Historical Precedent"}
                    </div>
                    <h2 className="font-serif-display text-xl sm:text-2xl font-bold text-[#FAF8F3]">
                      {dossier.title}
                    </h2>
                  </div>
                  <div className="px-3.5 py-1.5 rounded-xl bg-[#08111F] border border-[#C6A463]/30 text-xs font-mono text-[#DFC792]">
                    Turn Safeguard: {transcript.length} / {MAX_ARENA_TURNS}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {ARENA_AGENT_ROLES.map((agent) => {
                    const isSpeaking =
                      activeSpeakerTurn?.agentRole === agent.id ||
                      (runningTurn &&
                        (ARENA_STAGES.find((s) => s.id === currentStage)?.actor === agent.id ||
                          agent.id === "researcher" ||
                          agent.id === "citation_verifier"));
                    return (
                      <div
                        key={agent.id}
                        className={`p-3 rounded-xl border transition-colors ${
                          isSpeaking
                            ? "bg-[#C6A463]/15 border-[#C6A463]"
                            : "bg-[#08111F]/80 border-[#C6A463]/20"
                        }`}
                      >
                        <div className="text-xs font-bold text-[#FAF8F3]">{agent.name}</div>
                        <div className="text-[10px] font-mono text-[#C6A463]">{agent.subtitle}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Controlled Stage Stepper */}
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#C6A463]/15">
                  {ARENA_STAGES.map((st) => {
                    const done = transcript.some((t) => t.stage === st.id);
                    const isCurrent = currentStage === st.id;
                    return (
                      <span
                        key={st.id}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-mono border ${
                          done
                            ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-200"
                            : isCurrent
                            ? "bg-[#C6A463] text-[#08111F] border-[#C6A463] font-bold"
                            : "bg-[#08111F] border-[#C6A463]/15 text-[#F7F4EC]/55"
                        }`}
                      >
                        {st.order}. {st.label}
                      </span>
                    );
                  })}
                </div>

                {/* Bounded Hearing Controls */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {completedHearingTurns && !autoRunning && (
                    <>
                      <button
                        type="button"
                        disabled={runningTurn}
                        onClick={handleRunNextStage}
                        className="px-5 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        {runningTurn
                          ? "Agent Speaking..."
                          : `Run Stage: ${ARENA_STAGES.find((s) => s.id === currentStage)?.label}`}
                      </button>

                      <button
                        type="button"
                        disabled={runningTurn}
                        onClick={handleRunFullHearing}
                        className="px-5 py-3 rounded-xl bg-[#13233B] hover:bg-[#1C3254] disabled:opacity-50 text-[#FAF8F3] border border-[#C6A463]/40 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
                        Complete Full AI vs AI Hearing
                      </button>
                    </>
                  )}

                  {autoRunning && (
                    <button
                      type="button"
                      onClick={() => {
                        stopAutoRef.current = true;
                      }}
                      className="px-5 py-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                    >
                      <Square className="w-3.5 h-3.5" aria-hidden="true" />
                      Stop Auto-Advance
                    </button>
                  )}

                  {!completedHearingTurns && (
                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={() => handlePreparePreliminaryEvaluation()}
                      className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#08111F] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
                    >
                      <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                      {evaluating ? "Preparing Analysis..." : "Proceed to Mandatory Human Evaluation"}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={autoRunning || runningTurn}
                    onClick={() => {
                      setTranscript([]);
                      setCurrentStage("case_preparation");
                      setPreliminaryAnalysis(null);
                      setFinalReport(null);
                    }}
                    className="ml-auto px-4 py-3 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-[#F7F4EC]/70 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Reset Hearing
                  </button>
                </div>
              </div>

              {/* Transcript & Per-Turn Verification Feed */}
              <div className="space-y-4">
                {transcript.length === 0 ? (
                  <EmptyState
                    icon={<Clock className="w-5 h-5" aria-hidden="true" />}
                    title="Hearing Bench Ready"
                    description="Click 'Run Stage: Case Preparation' or 'Complete Full AI vs AI Hearing' to start the controlled multi-agent simulation."
                  />
                ) : (
                  transcript.map((turn) => {
                    const isA = turn.agentRole === "advocate_a";
                    const isB = turn.agentRole === "advocate_b";
                    const cardTone = isA
                      ? "border-[#C6A463]/45 bg-[#0B172B]/90"
                      : isB
                      ? "border-sky-400/40 bg-[#091525]/95"
                      : "border-emerald-400/35 bg-[#08141E]/95";
                    return (
                      <article
                        key={turn.id}
                        className={`rounded-2xl p-5 border space-y-3 ${cardTone}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#08111F] border border-[#C6A463]/30 text-[10px] font-mono text-[#DFC792]">
                              Turn #{turn.turnNumber} · {turn.stageLabel}
                            </span>
                            <span className="font-serif-display text-base font-bold text-[#FAF8F3]">
                              {turn.speakerName}
                            </span>
                          </div>

                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono inline-flex items-center gap-1 border ${
                              turn.citationAudit.status === "verified"
                                ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                                : turn.citationAudit.status === "flagged_unsupported"
                                ? "bg-rose-500/20 text-rose-200 border-rose-400/45"
                                : turn.citationAudit.status === "missing_authority"
                                ? "bg-amber-500/15 text-amber-200 border-amber-400/40"
                                : "bg-[#08111F] text-[#F7F4EC]/75 border-[#C6A463]/20"
                            }`}
                          >
                            {turn.citationAudit.status === "verified" ? (
                              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                            ) : turn.citationAudit.status === "flagged_unsupported" ? (
                              <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                            ) : null}
                            Citation Audit: {turn.citationAudit.status.replace(/_/g, " ")}
                          </span>
                        </div>

                        <p className="text-sm text-[#F7F4EC]/90 leading-relaxed whitespace-pre-wrap">
                          {turn.content}
                        </p>

                        <div className="pt-2 border-t border-white/10 space-y-1.5 text-[11px] text-[#F7F4EC]/70">
                          <div>
                            <span className="font-mono text-[#C6A463]">Citation Verifier:</span>{" "}
                            {turn.citationAudit.auditNotes}
                          </div>
                          {turn.researcherNotes.length > 0 && (
                            <div>
                              <span className="font-mono text-sky-300">Legal Researcher:</span>{" "}
                              {turn.researcherNotes.join(" ")}
                            </div>
                          )}
                          {turn.retrievedAuthoritiesUsed.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {turn.retrievedAuthoritiesUsed.map((ref, idx) => (
                                <a
                                  key={idx}
                                  href={ref.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#08111F] border border-[#C6A463]/20 text-[10px] text-[#DFC792] hover:border-[#C6A463]"
                                >
                                  <span>
                                    {ref.title} · {ref.citationOrSection}
                                  </span>
                                  <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: MANDATORY HUMAN EVALUATOR WORKBENCH */}
      {subTab === "evaluator" && (
        <div className="space-y-6">
          {!dossier ? (
            <EmptyState
              icon={<ClipboardCheck className="w-5 h-5" aria-hidden="true" />}
              title="No Session Selected for Evaluation"
              description="Prepare a dossier and complete an AI vs AI hearing (or open a saved session from History) to enter Human Evaluation."
            />
          ) : (
            <>
              {/* Non-Binding AI Preliminary Analysis Banner */}
              <div className="glass-navy rounded-3xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                      Mandatory Human Review Workbench
                    </div>
                    <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                      {dossier.title}
                    </h2>
                  </div>
                  {!preliminaryAnalysis && (
                    <button
                      type="button"
                      disabled={evaluating}
                      onClick={() => handlePreparePreliminaryEvaluation()}
                      className="px-4 py-2.5 rounded-xl bg-[#C6A463] text-[#08111F] text-xs font-bold uppercase tracking-wider"
                    >
                      {evaluating ? "Analyzing..." : "Load AI Preliminary Summary"}
                    </button>
                  )}
                </div>

                {preliminaryAnalysis && (
                  <div className="p-4 rounded-2xl bg-[#08111F] border border-[#C6A463]/30 space-y-3">
                    <div className="text-[11px] font-mono text-amber-200 uppercase tracking-wider">
                      {preliminaryAnalysis.nonBindingNotice}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#F7F4EC]/85">
                      <div>
                        <div className="font-mono text-[#C6A463] mb-1">Advocate A Summary</div>
                        {preliminaryAnalysis.advocateASummary}
                      </div>
                      <div>
                        <div className="font-mono text-sky-300 mb-1">Advocate B Summary</div>
                        {preliminaryAnalysis.advocateBSummary}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] font-mono text-[#DFC792] pt-1 border-t border-white/10">
                      <span>
                        Citation Audit: {preliminaryAnalysis.citationAuditOverview.verifiedTurns}/
                        {preliminaryAnalysis.citationAuditOverview.totalAdvocateTurns} verified
                      </span>
                      <span>
                        Flagged Unsupported: {preliminaryAnalysis.citationAuditOverview.flaggedTurns}
                      </span>
                      <span>AI Baseline Leaning: {preliminaryAnalysis.suggestedPrevailingSide}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Human Scoring Rubric & Override Form */}
              <div className="glass-navy rounded-3xl p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C6A463]/20 pb-4">
                  <div>
                    <h3 className="font-serif-display text-xl font-bold text-[#FAF8F3]">
                      Human Evaluator Scoring Rubric (0–25 per Pillar · /100 Total)
                    </h3>
                    <p className="text-xs text-[#F7F4EC]/70 mt-0.5">
                      Adjust any criterion directly or override the AI preliminary recommendation below.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#FAF8F3] cursor-pointer bg-[#08111F] px-3.5 py-2 rounded-xl border border-[#C6A463]/30">
                    <input
                      type="checkbox"
                      checked={overrideAi}
                      onChange={(e) => setOverrideAi(e.target.checked)}
                      className="accent-[#C6A463]"
                    />
                    Override AI Preliminary Analysis
                  </label>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {[
                    {
                      title: "Advocate A (Prosecution / Petitioner)",
                      scores: advAScores,
                      setter: setAdvAScores,
                      accent: "text-[#C6A463]",
                    },
                    {
                      title: "Advocate B (Defence / Respondent)",
                      scores: advBScores,
                      setter: setAdvBScores,
                      accent: "text-sky-300",
                    },
                  ].map((panel) => (
                    <div
                      key={panel.title}
                      className="p-5 rounded-2xl bg-[#08111F] border border-[#C6A463]/25 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className={`font-serif-display text-lg font-bold ${panel.accent}`}>
                          {panel.title}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#FAF8F3]">
                          {sumScorecard(panel.scores)} / 100
                        </span>
                      </div>

                      {(
                        [
                          ["legalReasoning", "Legal Reasoning & Statutory Precision"],
                          ["argumentConsistencyAndRebuttal", "Consistency & Direct Rebuttal"],
                          ["evidenceAndFactApplication", "Evidence & Chronology Application"],
                          ["citationIntegrity", "Verified Citation Integrity"],
                        ] as const
                      ).map(([field, label]) => (
                        <div key={field} className="space-y-1">
                          <div className="flex justify-between text-xs text-[#F7F4EC]/80">
                            <span>{label}</span>
                            <span className="font-mono text-[#DFC792]">
                              {panel.scores[field]} / 25
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={25}
                            value={panel.scores[field]}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value);
                              setOverrideAi(true);
                              panel.setter((prev) => ({ ...prev, [field]: nextVal }));
                            }}
                            className="w-full accent-[#C6A463]"
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="arena-evaluator-name"
                      className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                    >
                      Human Evaluator Name / Faculty ID
                    </label>
                    <input
                      id="arena-evaluator-name"
                      type="text"
                      value={evaluatorName}
                      onChange={(e) => setEvaluatorName(e.target.value)}
                      className="w-full p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-sm text-[#FAF8F3]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="arena-prevailing-select"
                      className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                    >
                      Human Prevailing Side Determination
                    </label>
                    <select
                      id="arena-prevailing-select"
                      value={prevailingSide}
                      onChange={(e) => {
                        setOverrideAi(true);
                        setPrevailingSide(
                          e.target.value as ArenaHumanEvaluationReport["prevailingSide"]
                        );
                      }}
                      className="w-full p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-sm text-[#FAF8F3]"
                    >
                      <option value="Advocate A (Prosecution / Petitioner)">
                        Advocate A (Prosecution / Petitioner)
                      </option>
                      <option value="Advocate B (Defence / Respondent)">
                        Advocate B (Defence / Respondent)
                      </option>
                      <option value="Balanced / Divided">Balanced / Divided</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="arena-evaluator-comments"
                    className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                  >
                    Evaluator Feedback &amp; Educational Assessment (Mandatory)
                  </label>
                  <textarea
                    id="arena-evaluator-comments"
                    rows={4}
                    value={evaluatorComments}
                    onChange={(e) => setEvaluatorComments(e.target.value)}
                    placeholder="Record your independent assessment of legal issue framing, opposing rebuttals, exhibit usage, and statutory fidelity..."
                    className="w-full p-3.5 rounded-xl bg-[#08111F] border border-[#C6A463]/25 text-sm text-[#FAF8F3]"
                  />
                </div>

                <button
                  type="button"
                  disabled={evaluating}
                  onClick={handleFinalizeHumanEvaluation}
                  className="w-full py-4 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#08111F] font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {evaluating ? "Saving Human Evaluation..." : "Finalize & Save Human Evaluation Report"}
                </button>

                {cloudSaveStatus && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-100">
                    {cloudSaveStatus}
                  </div>
                )}

                {finalReport && (
                  <div className="p-6 rounded-2xl bg-[#08111F] border border-emerald-400/45 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="font-serif-display text-xl font-bold text-emerald-300">
                        Final Human Evaluation Report · {finalReport.sessionCode}
                      </div>
                      <span className="text-[11px] font-mono text-[#DFC792]">
                        Evaluator: {finalReport.evaluatorName}{" "}
                        {finalReport.overrideAiPreliminary ? "· (AI Suggestion Overridden)" : ""}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="p-3.5 rounded-xl bg-[#0B172B] border border-[#C6A463]/25">
                        <div className="text-[#C6A463] font-mono uppercase">Advocate A Final</div>
                        <div className="text-2xl font-bold text-[#FAF8F3] mt-1">
                          {finalReport.advocateATotal} / 100
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#0B172B] border border-sky-400/25">
                        <div className="text-sky-300 font-mono uppercase">Advocate B Final</div>
                        <div className="text-2xl font-bold text-[#FAF8F3] mt-1">
                          {finalReport.advocateBTotal} / 100
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#0B172B] border border-emerald-400/25">
                        <div className="text-emerald-300 font-mono uppercase">Prevailing Side</div>
                        <div className="text-sm font-bold text-[#FAF8F3] mt-1.5">
                          {finalReport.prevailingSide}
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-[#F7F4EC]/85 leading-relaxed">
                      {finalReport.evaluatorComments}
                    </p>
                    <p className="text-xs text-[#DFC792]">{finalReport.citationIntegrityVerdict}</p>
                    <p className="text-[11px] text-[#F7F4EC]/55">{finalReport.educationalOnlyNotice}</p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4: SESSION HISTORY & SAVED EVALUATION REPORTS */}
      {subTab === "history" && (
        <div className="glass-navy rounded-3xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C6A463]/20 pb-4">
            <div>
              <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                Arena Sessions &amp; Saved Evaluation Reports
              </h2>
              <p className="text-xs text-[#F7F4EC]/70 mt-0.5">
                {cloudAuthenticated
                  ? "Authenticated session: private records loaded from RLS-protected Supabase tables plus local cache."
                  : "Local preview mode: sign in under Profile to persist sessions privately to Supabase."}
              </p>
            </div>
            <button
              type="button"
              onClick={refreshSessions}
              className="px-4 py-2 rounded-xl bg-[#08111F] border border-[#C6A463]/30 text-xs text-[#DFC792]"
            >
              Refresh Archive
            </button>
          </div>

          {historyList.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" aria-hidden="true" />}
              title="No Saved Arena Sessions Yet"
              description="Prepare a dossier and run a hearing to view transcripts and final human evaluation reports here."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {historyList.map((item) => (
                <div
                  key={item.sessionCode}
                  className="p-5 rounded-2xl bg-[#08111F] border border-[#C6A463]/25 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-mono text-[#C6A463] uppercase">
                        {item.sessionCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                          item.sourceLabel === "cloud"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {item.sourceLabel === "cloud" ? "Supabase Cloud" : "Local Preview"}
                      </span>
                    </div>
                    <h3 className="font-serif-display text-lg font-bold text-[#FAF8F3]">
                      {item.dossier?.title || "Untitled Arena Matter"}
                    </h3>
                    <div className="text-xs text-[#F7F4EC]/70">
                      {item.dossier?.legalDomain} · {item.transcript?.length || 0} turns recorded
                      {item.humanEvaluation
                        ? ` · Score A ${item.humanEvaluation.advocateATotal} vs B ${item.humanEvaluation.advocateBTotal}`
                        : " · Pending Human Evaluation"}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleLoadStoredSession(item)}
                    className="w-full py-2.5 rounded-xl bg-[#13233B] hover:bg-[#C6A463] text-[#FAF8F3] hover:text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors"
                  >
                    Open Session &amp; Transcript
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
