"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Layers,
  Lock,
  Mic,
  MicOff,
  Save,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Unlock,
} from "lucide-react";
import {
  LEGAL_DOMAINS,
  JURISDICTIONS,
} from "@/app/lib/scenario/schema";
import {
  HINT_LEVELS,
  type AnswerEvaluationPayload,
  type FeedbackCriterion,
  type HintLevel,
  type HintResponsePayload,
  type LogicSolverScenarioContext,
  type SolverConversationMessage,
  type SolverMode,
  type VerifiedLegalAuthority,
} from "@/app/lib/logic_solver/schema";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

interface SpeechRecognitionInstance {
  lang: string;
  start: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
}

interface LocalSolverSession {
  id: string;
  title: string;
  mode: SolverMode;
  scenarioRef?: string;
  questionOrFacts: string;
  highestHintLevel: number;
  messages: SolverConversationMessage[];
  lastFeedback?: AnswerEvaluationPayload | null;
  updatedAt: string;
}

const LOCAL_SOLVER_HISTORY_KEY = "nyaya_logic_solver_sessions";

const HINT_LABELS: Record<HintLevel, { short: string; desc: string }> = {
  1: {
    short: "Level 1 · Conceptual",
    desc: "Issue framing & doctrinal questions (no spoiler)",
  },
  2: {
    short: "Level 2 · Statutory Guidance",
    desc: "Sections, elements & precedents (no final conclusion)",
  },
  3: {
    short: "Level 3 · Model Analysis",
    desc: "Full IRAC explanation & resolution",
  },
};

export default function LogicSolver({
  initialInput = "",
  initialScenario,
  initialDraftAnswer = "",
  onOpenGenerator,
}: {
  initialInput?: string;
  initialScenario?: LogicSolverScenarioContext;
  initialDraftAnswer?: string;
  onOpenGenerator?: () => void;
}) {
  const [mode, setMode] = useState<SolverMode>(initialScenario ? "scenario" : "independent");
  const [linkedScenario, setLinkedScenario] = useState<LogicSolverScenarioContext | null>(
    initialScenario ?? null
  );
  const [manualScenarioId, setManualScenarioId] = useState<string>(initialScenario?.id || "");
  const [questionOrFacts, setQuestionOrFacts] = useState<string>(
    initialScenario?.caseFacts || initialInput || ""
  );
  const [legalDomain, setLegalDomain] = useState<string>(
    initialScenario?.legalDomain || "Constitutional Law"
  );
  const [jurisdiction, setJurisdiction] = useState<string>(
    initialScenario?.jurisdiction || "Supreme Court of India"
  );

  // Progressive Hints state (strict anti-spoiler tracking)
  const [unlockedHintLevel, setUnlockedHintLevel] = useState<number>(0);
  const [hintsByLevel, setHintsByLevel] = useState<Partial<Record<HintLevel, HintResponsePayload>>>({});
  const [activeHintTab, setActiveHintTab] = useState<HintLevel | null>(null);
  const [hintLoading, setHintLoading] = useState(false);

  // Answer Submission & Structured Rubric Feedback
  const [studentAnswer, setStudentAnswer] = useState<string>(initialDraftAnswer);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evaluation, setEvaluation] = useState<AnswerEvaluationPayload | null>(null);

  // Conversation Thread & History
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SolverConversationMessage[]>([]);
  const [savedSessions, setSavedSessions] = useState<LocalSolverSession[]>([]);
  const [cloudCount, setCloudCount] = useState<number>(0);
  const [showHistory, setShowHistory] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");

  // Shared UI states
  const [errorMsg, setErrorMsg] = useState("");
  const [listening, setListening] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const raw = localStorage.getItem(LOCAL_SOLVER_HISTORY_KEY);
      if (raw) {
        setSavedSessions(JSON.parse(raw));
      }
    } catch {
      // Ignore malformed local storage
    }

    try {
      const res = await fetch("/api/trainer/logic-solver/history", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && Array.isArray(data.conversations)) {
          setCloudCount(data.conversations.length);
        }
      }
    } catch {
      // Safe offline fallback
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const appendMessage = (msg: Omit<SolverConversationMessage, "id" | "timestamp">) => {
    const entry: SolverConversationMessage = {
      ...msg,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, entry]);
    return entry;
  };

  const handleRequestHint = async (targetLevel: HintLevel) => {
    const trimmed = questionOrFacts.trim();
    if (trimmed.length < 10) {
      setErrorMsg("Enter at least 10 characters of case facts or legal questions first.");
      return;
    }
    if (mode === "scenario" && !linkedScenario && !manualScenarioId.trim()) {
      setErrorMsg("Transfer a scenario from Scenario Generator or enter a Scenario ID.");
      return;
    }

    // If already fetched in this session, switch immediately without duplicate API hit
    if (hintsByLevel[targetLevel]) {
      setActiveHintTab(targetLevel);
      return;
    }

    setErrorMsg("");
    setHintLoading(true);
    setSaveNotice("");

    try {
      const res = await fetch("/api/trainer/logic-solver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "hint",
          mode,
          hintLevel: targetLevel,
          scenarioId: mode === "scenario" ? linkedScenario?.id || manualScenarioId.trim() : undefined,
          scenarioContext: mode === "scenario" ? linkedScenario ?? undefined : undefined,
          questionOrFacts: trimmed,
          legalDomain,
          jurisdiction,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        setErrorMsg(data.error || "Unable to retrieve progressive hint right now.");
        return;
      }

      const hintPayload = data.result as HintResponsePayload;
      setHintsByLevel((prev) => ({ ...prev, [targetLevel]: hintPayload }));
      setUnlockedHintLevel((prev) => Math.max(prev, targetLevel));
      setActiveHintTab(targetLevel);

      appendMessage({
        role: "solver",
        kind: `hint_${targetLevel}` as "hint_1" | "hint_2" | "hint_3",
        content: `${hintPayload.hintTitle}: ${hintPayload.guidanceSummary}`,
        hintPayload,
      });

      import("@/app/lib/history").then((m) => {
        m.addHistory(
          "Logic Solver",
          `Requested Level ${targetLevel} hint (${mode === "scenario" ? linkedScenario?.id || "Scenario" : "Independent"})`
        );
      });
    } catch {
      setErrorMsg("Network error contacting the Logic Solver engine. Please retry.");
    } finally {
      setHintLoading(false);
    }
  };

  const handleEvaluateAnswer = async () => {
    const trimmedQuestion = questionOrFacts.trim();
    const trimmedAnswer = studentAnswer.trim();

    if (trimmedQuestion.length < 10) {
      setErrorMsg("Case facts or legal question must be at least 10 characters.");
      return;
    }
    if (trimmedAnswer.length < 25) {
      setErrorMsg("Please write at least 25 characters in your legal answer to receive structured rubric feedback.");
      return;
    }

    setErrorMsg("");
    setEvalLoading(true);
    setSaveNotice("");

    try {
      const res = await fetch("/api/trainer/logic-solver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "evaluate_answer",
          mode,
          scenarioId: mode === "scenario" ? linkedScenario?.id || manualScenarioId.trim() : undefined,
          scenarioContext: mode === "scenario" ? linkedScenario ?? undefined : undefined,
          questionOrFacts: trimmedQuestion,
          legalDomain,
          jurisdiction,
          studentAnswer: trimmedAnswer,
        }),
      });

      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        setErrorMsg(data.error || "Unable to evaluate your answer right now.");
        return;
      }

      const evalPayload = data.result as AnswerEvaluationPayload;
      setEvaluation(evalPayload);

      appendMessage({
        role: "student",
        kind: "answer_submission",
        content: trimmedAnswer,
      });
      appendMessage({
        role: "feedback",
        kind: "evaluation",
        content: `Score: ${evalPayload.overallScore}/100 (${evalPayload.gradeBand}) — ${evalPayload.overallSummary}`,
        evaluationPayload: evalPayload,
      });

      import("@/app/lib/history").then((m) => {
        m.addHistory(
          "Logic Solver",
          `Scored ${evalPayload.overallScore}/100 (${evalPayload.gradeBand}) in ${legalDomain}`
        );
      });
    } catch {
      setErrorMsg("Network error while evaluating submission. Please try again.");
    } finally {
      setEvalLoading(false);
    }
  };

  const handleSaveSession = async () => {
    if (messages.length === 0 && !questionOrFacts.trim()) {
      setErrorMsg("Run a hint or evaluation before saving your Logic Solver session.");
      return;
    }

    setSavingHistory(true);
    setSaveNotice("");
    setErrorMsg("");

    const sessionTitle =
      mode === "scenario" && linkedScenario
        ? `${linkedScenario.title} (${linkedScenario.id})`
        : `${legalDomain}: ${questionOrFacts.trim().slice(0, 65)}`;

    const updatedLocal: LocalSolverSession = {
      id: conversationId || `local-solver-${Date.now()}`,
      title: sessionTitle,
      mode,
      scenarioRef: linkedScenario?.id || manualScenarioId.trim() || undefined,
      questionOrFacts: questionOrFacts.trim(),
      highestHintLevel: unlockedHintLevel,
      messages,
      lastFeedback: evaluation,
      updatedAt: new Date().toISOString(),
    };

    try {
      const nextList = [
        updatedLocal,
        ...savedSessions.filter((s) => s.id !== updatedLocal.id),
      ].slice(0, 20);
      setSavedSessions(nextList);
      localStorage.setItem(LOCAL_SOLVER_HISTORY_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore quota errors
    }

    try {
      const convRes = await fetch("/api/trainer/logic-solver/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_conversation",
          conversationId,
          title: sessionTitle,
          messages,
          scenarioRef: linkedScenario?.id || manualScenarioId.trim() || null,
          solverMode: mode,
          highestHintLevel: unlockedHintLevel,
          lastFeedback: evaluation,
        }),
      });
      const convData = await convRes.json();

      if (evaluation && studentAnswer.trim().length >= 25) {
        await fetch("/api/trainer/logic-solver/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save_evaluation",
            title: sessionTitle,
            answerText: studentAnswer.trim(),
            legalDomain,
            difficulty: linkedScenario?.difficulty || "Intermediate",
            solverMode: mode,
            scenarioRef: linkedScenario?.id || manualScenarioId.trim() || null,
            overallScore: evaluation.overallScore,
            evaluation,
          }),
        });
      }

      if (convRes.ok && convData.conversation?.id) {
        setConversationId(convData.conversation.id);
        setSaveNotice("Conversation & learning feedback securely saved to Supabase.");
        loadHistory();
      } else {
        setSaveNotice(
          `Saved in browser history. (${convData.error || "Sign in via Profile with Supabase configured for cloud sync."})`
        );
      }
    } catch {
      setSaveNotice("Saved in browser-local study history.");
    } finally {
      setSavingHistory(false);
    }
  };

  const handleLoadSession = (entry: LocalSolverSession) => {
    setMode(entry.mode);
    if (entry.mode === "independent") {
      setLinkedScenario(null);
    } else if (entry.scenarioRef) {
      setManualScenarioId(entry.scenarioRef);
    }
    setQuestionOrFacts(entry.questionOrFacts);
    setMessages(entry.messages);
    setUnlockedHintLevel(entry.highestHintLevel);
    setEvaluation(entry.lastFeedback ?? null);

    const restoredHints: Partial<Record<HintLevel, HintResponsePayload>> = {};
    for (const m of entry.messages) {
      if (m.hintPayload) {
        restoredHints[m.hintPayload.hintLevel] = m.hintPayload;
      }
    }
    setHintsByLevel(restoredHints);
    const highestAvailable = ([3, 2, 1] as HintLevel[]).find((lvl) => restoredHints[lvl]);
    setActiveHintTab(highestAvailable ?? null);
    setShowHistory(false);
    setErrorMsg("");
  };

  const startListening = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setErrorMsg("Speech recognition is not supported in this browser. Type your facts directly.");
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-IN";
    recognition.start();
    setListening(true);
    setErrorMsg("");

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      setQuestionOrFacts((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
  };

  const activeHint = activeHintTab ? hintsByLevel[activeHintTab] : null;
  const criterionList: FeedbackCriterion[] = evaluation
    ? [
        evaluation.criteria.issueIdentification,
        evaluation.criteria.legalAuthority,
        evaluation.criteria.applicationOfFacts,
        evaluation.criteria.argumentQuality,
        evaluation.criteria.missingConsiderations,
      ]
    : [];

  return (
    <div className="space-y-6 animate-in">
      {/* Top Header & Mode Switcher */}
      <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C6A463]/15 pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C6A463]">
              Socratic IRAC &amp; Verified Authority Engine
            </div>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#FAF8F3] mt-0.5">
              Nyaya AI Logic Solver
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#C6A463]/30 bg-[#08111F] hover:border-[#C6A463] text-xs font-medium text-[#DFC792]"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              Saved Sessions ({Math.max(savedSessions.length, cloudCount)})
            </button>

            <button
              type="button"
              onClick={handleSaveSession}
              disabled={savingHistory}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C6A463]/15 border border-[#C6A463]/40 hover:border-[#C6A463] disabled:opacity-50 text-xs font-semibold text-[#FAF8F3]"
            >
              <Save className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
              {savingHistory ? "Saving..." : "Save History"}
            </button>
          </div>
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="tablist" aria-label="Logic Solver Modes">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "scenario"}
            onClick={() => {
              setMode("scenario");
              if (linkedScenario) {
                setQuestionOrFacts(linkedScenario.caseFacts);
                setLegalDomain(linkedScenario.legalDomain);
                setJurisdiction(linkedScenario.jurisdiction);
              }
              setErrorMsg("");
            }}
            className={`p-4 rounded-2xl border text-left transition-all ${
              mode === "scenario"
                ? "bg-[#13233B] border-[#C6A463]"
                : "bg-[#08111F]/70 border-[#C6A463]/20 hover:border-[#C6A463]/45"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[#FAF8F3]">
                Scenario-Linked Reasoning
              </span>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#C6A463]/15 text-[#DFC792]">
                {linkedScenario ? linkedScenario.id : "Generator Link"}
              </span>
            </div>
            <p className="text-xs text-[#F7F4EC]/65 mt-1">
              Transfers Scenario ID and verified/hypothetical case facts directly from Scenario Generator.
            </p>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "independent"}
            onClick={() => {
              setMode("independent");
              if (linkedScenario && questionOrFacts === linkedScenario.caseFacts) {
                setQuestionOrFacts("");
              }
              setErrorMsg("");
            }}
            className={`p-4 rounded-2xl border text-left transition-all ${
              mode === "independent"
                ? "bg-[#13233B] border-[#C6A463]"
                : "bg-[#08111F]/70 border-[#C6A463]/20 hover:border-[#C6A463]/45"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[#FAF8F3]">
                Independent Legal Question
              </span>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#FAF8F3]/10 text-[#F7F4EC]/75">
                Free Input
              </span>
            </div>
            <p className="text-xs text-[#F7F4EC]/65 mt-1">
              Enter any legal question, statutory problem, or courtroom dilemma to study with progressive hints.
            </p>
          </button>
        </div>

        {/* Linked Scenario Banner */}
        {mode === "scenario" && linkedScenario && (
          <div
            className={`rounded-2xl p-4 border space-y-2 ${
              linkedScenario.isHypothetical
                ? "bg-amber-950/25 border-amber-400/40"
                : "bg-emerald-950/25 border-emerald-400/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider">
                {linkedScenario.isHypothetical ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-300" aria-hidden="true" />
                    <span className="text-amber-200">
                      Transferred Hypothetical · ID: {linkedScenario.id}
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                    <span className="text-emerald-200">
                      Verified Historical Case Transferred · ID: {linkedScenario.id}
                    </span>
                  </>
                )}
              </div>

              <span className="text-[11px] font-mono text-[#DFC792]">
                {linkedScenario.legalDomain} · {linkedScenario.difficulty}
              </span>
            </div>

            <div className="text-sm font-serif-display font-semibold text-[#FAF8F3]">
              {linkedScenario.title}
            </div>
            {linkedScenario.legalIssues.length > 0 && (
              <div className="text-xs text-[#F7F4EC]/80">
                <span className="font-mono text-[#C6A463]">Issues:</span>{" "}
                {linkedScenario.legalIssues.join(" | ")}
              </div>
            )}
          </div>
        )}

        {mode === "scenario" && !linkedScenario && (
          <div className="rounded-2xl p-4 bg-[#08111F] border border-[#C6A463]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 flex-1">
              <label
                htmlFor="manual-scenario-id"
                className="block text-[11px] font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Scenario ID (or click Solve with Logic AI from Scenario Generator)
              </label>
              <input
                id="manual-scenario-id"
                type="text"
                value={manualScenarioId}
                onChange={(e) => setManualScenarioId(e.target.value)}
                placeholder="e.g., hist-shreya-singhal-2015 or hist-arnesh-kumar-2014"
                className="w-full bg-[#0D192B] border border-[#C6A463]/25 rounded-xl px-3.5 py-2 text-xs text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              />
            </div>
            {onOpenGenerator && (
              <button
                type="button"
                onClick={onOpenGenerator}
                className="px-4 py-2.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider shrink-0"
              >
                Open Scenario Generator
              </button>
            )}
          </div>
        )}

        {/* History Drawer */}
        <AnimatePresence>
          {showHistory && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-[#C6A463]/20 pt-4 space-y-2.5"
            >
              <div className="text-xs font-mono uppercase tracking-wider text-[#DFC792]">
                Saved Logic Solver Conversations
              </div>
              {savedSessions.length === 0 ? (
                <p className="text-xs text-[#F7F4EC]/55">
                  No saved Logic Solver sessions yet. Request hints or evaluate an answer, then click Save History.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {savedSessions.map((sess) => (
                    <button
                      type="button"
                      key={sess.id}
                      onClick={() => handleLoadSession(sess)}
                      className="p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/20 hover:border-[#C6A463] text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#C6A463]">
                        <span>{sess.mode === "scenario" ? "SCENARIO-LINKED" : "INDEPENDENT"}</span>
                        <span>Hint Lvl {sess.highestHintLevel}</span>
                      </div>
                      <div className="text-sm font-semibold text-[#FAF8F3] line-clamp-1 mt-0.5">
                        {sess.title}
                      </div>
                      {sess.lastFeedback && (
                        <div className="text-[11px] text-emerald-300 mt-0.5">
                          Score: {sess.lastFeedback.overallScore}/100 ({sess.lastFeedback.gradeBand})
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Independent Mode Metadata Filters */}
        {mode === "independent" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="solver-domain"
                className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Legal Domain Context
              </label>
              <select
                id="solver-domain"
                value={legalDomain}
                onChange={(e) => setLegalDomain(e.target.value)}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              >
                {LEGAL_DOMAINS.map((dom) => (
                  <option key={dom} value={dom}>
                    {dom}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="solver-jurisdiction"
                className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Forum / Jurisdiction
              </label>
              <select
                id="solver-jurisdiction"
                value={jurisdiction}
                onChange={(e) => setJurisdiction(e.target.value)}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-2.5 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              >
                {JURISDICTIONS.map((jur) => (
                  <option key={jur} value={jur}>
                    {jur}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Facts / Legal Question Editor */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="logic-solver-input"
              className="text-xs font-mono uppercase tracking-wider text-[#C6A463]"
            >
              {mode === "scenario"
                ? "Verified / Transferred Case Facts & Question"
                : "Legal Question or Fact Pattern"}
            </label>
            <button
              type="button"
              onClick={startListening}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[11px] font-medium ${
                listening
                  ? "bg-[#C6A463]/20 border-[#C6A463] text-[#DFC792]"
                  : "bg-[#08111F] border-[#C6A463]/25 text-[#F7F4EC]/75 hover:border-[#C6A463]/50"
              }`}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#C6A463]" />}
              {listening ? "Listening..." : "Dictate"}
            </button>
          </div>
          <textarea
            id="logic-solver-input"
            rows={5}
            value={questionOrFacts}
            onChange={(e) => {
              setQuestionOrFacts(e.target.value);
              setErrorMsg("");
            }}
            placeholder={
              mode === "scenario"
                ? "Transferred case facts appear here..."
                : "Ask a legal reasoning question (e.g., 'Can secondary WhatsApp chats be admitted without a Section 63 BSA / Section 65B IEA certificate?' or 'When must police issue notice under Section 35 BNSS before arrest?')"
            }
            className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-2xl p-4 text-sm text-[#FAF8F3] placeholder:text-[#F7F4EC]/35 focus:outline-none focus:border-[#C6A463] leading-relaxed"
          />
        </div>

        {/* Progressive Hint Ladder Controls */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-[#C6A463] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              Progressive Hint Ladder (Anti-Spoiler Mode)
            </span>
            <span className="text-[11px] text-[#F7F4EC]/60">
              Level 1 &amp; 2 guide reasoning without revealing complete answers
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {HINT_LEVELS.map((lvl) => {
              const fetched = Boolean(hintsByLevel[lvl]);
              const lockedBySequence = lvl > 1 && unlockedHintLevel < lvl - 1;
              const isSelected = activeHintTab === lvl;
              return (
                <button
                  type="button"
                  key={lvl}
                  disabled={hintLoading || lockedBySequence}
                  onClick={() => handleRequestHint(lvl)}
                  className={`p-3.5 rounded-2xl border text-left transition-all flex items-start justify-between gap-2 ${
                    isSelected
                      ? "bg-[#13233B] border-[#C6A463] shadow-sm"
                      : lockedBySequence
                      ? "bg-[#08111F]/40 border-[#C6A463]/10 opacity-55 cursor-not-allowed"
                      : "bg-[#08111F] border-[#C6A463]/30 hover:border-[#C6A463]"
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-[#FAF8F3]">{HINT_LABELS[lvl].short}</div>
                    <div className="text-[11px] text-[#F7F4EC]/65 mt-0.5">{HINT_LABELS[lvl].desc}</div>
                  </div>
                  <span className="shrink-0 mt-0.5 text-[#C6A463]">
                    {lockedBySequence ? (
                      <Lock className="w-4 h-4 opacity-70" aria-hidden="true" />
                    ) : fetched ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Unlock className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && <ErrorState title="Logic Solver Notice" message={errorMsg} />}
        {saveNotice && (
          <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{saveNotice}</span>
          </div>
        )}
      </div>

      {/* Main Two-Column Study Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Progressive Hint Output + Answer Evaluation */}
        <div className="lg:col-span-8 space-y-6">
          {hintLoading && (
            <LoadingState
              title="Retrieving Verified Authorities & Reasoning Layer"
              subtitle="Searching verified Indian statutes and landmark judgments without fabricating citations..."
            />
          )}

          {!hintLoading && !activeHint && (
            <EmptyState
              icon={<Brain className="w-5 h-5" aria-hidden="true" />}
              title="Start with Conceptual Hint (Level 1)"
              description="Click Level 1 above to get structured issue-spotting prompts without spoiling the answer, or submit your written analysis directly below for 5-criterion rubric feedback."
            />
          )}

          {!hintLoading && activeHint && (
            <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-6 border border-[#C6A463]/30">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C6A463]/15 pb-4">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-[#C6A463]">
                    Hint Level {activeHint.hintLevel} of 3 ·{" "}
                    {activeHint.sourceMode === "ai-server"
                      ? "AI Tutor (Verified Grounding)"
                      : "Verified Legal Reasoning Engine"}
                  </span>
                  <h3 className="font-serif-display text-xl sm:text-2xl font-bold text-[#FAF8F3] mt-0.5">
                    {activeHint.hintTitle}
                  </h3>
                </div>

                {activeHint.nextLevelAvailable && (
                  <button
                    type="button"
                    onClick={() => handleRequestHint(activeHint.nextLevelAvailable as HintLevel)}
                    className="px-4 py-2 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider"
                  >
                    Unlock Level {activeHint.nextLevelAvailable}
                  </button>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-[#08111F]/80 border border-[#C6A463]/20 text-xs text-[#DFC792]">
                {activeHint.antiSpoilerNotice}
              </div>

              <p className="text-sm sm:text-base text-[#F7F4EC]/90 leading-relaxed">
                {activeHint.guidanceSummary}
              </p>

              {/* Prompts to Think Through */}
              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                  Key Analytical Prompts
                </h4>
                <ul className="space-y-2 text-sm text-[#F7F4EC]/85">
                  {activeHint.promptsToConsider.map((pt, idx) => (
                    <li key={idx} className="border-l-2 border-[#C6A463]/50 pl-3">
                      {pt}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Level 2+ Statutory Pointers */}
              {activeHint.statutoryPointers.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                    Statutory &amp; Precedent Checkpoints
                  </h4>
                  <ul className="space-y-2 text-xs sm:text-sm text-[#F7F4EC]/85 bg-[#08111F]/70 p-4 rounded-2xl border border-[#C6A463]/15">
                    {activeHint.statutoryPointers.map((ptr, idx) => (
                      <li key={idx}>• {ptr}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Epistemic Separation: Established Rules vs Disputed Interpretations vs Hypothetical Reasoning */}
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463] flex items-center gap-2">
                  <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                  Epistemic Distinction (Rules vs. Interpretation vs. Hypothetical)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-400/30 space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 font-bold">
                      Established Legal Rules
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#F7F4EC]/85 leading-relaxed">
                      {activeHint.epistemicBreakdown.establishedRules.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-400/30 space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                      Disputed Interpretations
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#F7F4EC]/85 leading-relaxed">
                      {activeHint.epistemicBreakdown.disputedInterpretations.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-sky-950/20 border border-sky-400/30 space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-sky-300 font-bold">
                      Hypothetical Reasoning
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#F7F4EC]/85 leading-relaxed">
                      {activeHint.epistemicBreakdown.hypotheticalReasoning.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Level 3 Only: Full Model IRAC Explanation */}
              {activeHint.modelAnalysis && (
                <div className="rounded-2xl bg-[#08111F] border border-[#C6A463]/40 p-5 space-y-4">
                  <div className="text-xs font-mono uppercase tracking-widest text-[#DFC792] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C6A463]" aria-hidden="true" />
                    Model IRAC Analysis (Level 3 Detailed Explanation)
                  </div>
                  <div className="space-y-3 text-sm text-[#F7F4EC]/90 leading-relaxed">
                    <div>
                      <span className="font-mono text-xs uppercase text-[#C6A463] block">
                        1. Issue Framing
                      </span>
                      {activeHint.modelAnalysis.issueFraming}
                    </div>
                    <div>
                      <span className="font-mono text-xs uppercase text-[#C6A463] block">
                        2. Applicable Statutes &amp; Verified Precedent
                      </span>
                      <div className="whitespace-pre-line">
                        {activeHint.modelAnalysis.applicableLawAndPrecedent}
                      </div>
                    </div>
                    <div>
                      <span className="font-mono text-xs uppercase text-[#C6A463] block">
                        3. Application to Facts
                      </span>
                      {activeHint.modelAnalysis.applicationToFacts}
                    </div>
                    <div>
                      <span className="font-mono text-xs uppercase text-[#C6A463] block">
                        4. Reasoned Conclusion
                      </span>
                      {activeHint.modelAnalysis.tentativeConclusion}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Submit Student Answer & Structured Rubric Evaluation */}
          <section className="glass-navy rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C6A463]/15 pb-3">
              <div>
                <h3 className="font-serif-display text-xl sm:text-2xl font-bold text-[#FAF8F3]">
                  Submit Your Legal Analysis
                </h3>
                <p className="text-xs text-[#F7F4EC]/60 mt-0.5">
                  Receive structured feedback on Issue Identification, Legal Authority, Application of
                  Facts, Argument Quality, and Missing Considerations.
                </p>
              </div>
              <Award className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />
            </div>

            <div>
              <label htmlFor="solver-student-answer" className="sr-only">
                Your Legal Analysis Submission
              </label>
              <textarea
                id="solver-student-answer"
                rows={5}
                value={studentAnswer}
                onChange={(e) => {
                  setStudentAnswer(e.target.value);
                  setErrorMsg("");
                }}
                placeholder="Draft your structured answer here (25–6,000 characters): state the issues, cite governing statutes/cases, apply the facts step-by-step, address counter-arguments, and state your conclusion..."
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-2xl p-4 text-sm text-[#FAF8F3] placeholder:text-[#F7F4EC]/35 focus:outline-none focus:border-[#C6A463] leading-relaxed"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleEvaluateAnswer}
                disabled={evalLoading}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                {evalLoading ? "Evaluating Submission..." : "Submit for Structured Feedback"}
              </button>
            </div>

            {evalLoading && (
              <LoadingState
                title="Grading Against Judicial IRAC Rubric"
                subtitle="Checking issue coverage, verified citations, fact linkage, and omitted arguments..."
              />
            )}

            {!evalLoading && evaluation && (
              <div className="space-y-5 pt-2">
                <div className="p-5 rounded-2xl bg-[#08111F] border border-[#C6A463]/40 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 max-w-xl">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                      Overall Rubric Assessment · {evaluation.gradeBand}
                    </div>
                    <p className="text-sm text-[#F7F4EC]/90 leading-relaxed">
                      {evaluation.overallSummary}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-3xl font-serif-display font-bold text-[#DFC792]">
                      {evaluation.overallScore}
                      <span className="text-base font-normal text-[#F7F4EC]/50">/100</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {criterionList.map((crit) => (
                    <div
                      key={crit.criterion}
                      className="p-4 rounded-2xl bg-[#08111F]/80 border border-[#C6A463]/20 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#FAF8F3]">{crit.criterion}</span>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#C6A463]/15 text-[#DFC792]">
                          {crit.score}/{crit.maxScore} · {crit.rating}
                        </span>
                      </div>
                      <p className="text-xs text-[#F7F4EC]/80 leading-relaxed">{crit.feedback}</p>
                      {crit.highlights.length > 0 && (
                        <ul className="text-[11px] text-[#DFC792]/80 space-y-0.5">
                          {crit.highlights.map((h, i) => (
                            <li key={i}>• {h}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-400/30 text-xs text-emerald-200">
                  <span className="font-mono uppercase tracking-wider font-bold">Recommended Next Step: </span>
                  {evaluation.nextStepRecommendation}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Verified Legal Knowledge Base & Study Thread */}
        <aside className="lg:col-span-4 space-y-6 h-fit">
          <div className="glass-navy rounded-3xl p-6 space-y-4">
            <h3 className="font-serif-display text-xl font-bold text-[#FAF8F3] border-b border-[#C6A463]/15 pb-3 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#C6A463]" aria-hidden="true" />
              Verified Supporting Authorities
            </h3>

            {(evaluation?.supportingAuthorities || activeHint?.supportingAuthorities || []).length === 0 ? (
              <p className="text-xs text-[#F7F4EC]/60 leading-relaxed">
                Request any Hint Level or submit an answer to retrieve verified Indian statutory
                provisions and Supreme Court judgments (never fabricated).
              </p>
            ) : (
              <div className="space-y-3">
                {(evaluation?.supportingAuthorities || activeHint?.supportingAuthorities || []).map(
                  (auth: VerifiedLegalAuthority) => (
                    <div
                      key={auth.id}
                      className="p-3.5 rounded-2xl bg-[#08111F]/80 border border-[#C6A463]/20 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-[#C6A463]">
                        <span>{auth.authorityType === "case" ? "Verified Judgment" : "Verified Statute"}</span>
                        {auth.decisionDate && <span>{auth.decisionDate}</span>}
                      </div>
                      <div className="text-xs font-semibold text-[#FAF8F3]">
                        {auth.caseName || auth.title}
                      </div>
                      {auth.statute && (
                        <div className="text-[11px] text-[#DFC792]">
                          {auth.statute}
                          {auth.section ? ` · ${auth.section}` : ""}
                        </div>
                      )}
                      {auth.court && (
                        <div className="text-[11px] text-[#F7F4EC]/65">
                          {auth.court}
                          {auth.citation ? ` · ${auth.citation}` : ""}
                        </div>
                      )}
                      <p className="text-[11px] text-[#F7F4EC]/75 leading-relaxed">{auth.summary}</p>
                      {auth.sourceUrl && (
                        <a
                          href={auth.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-mono text-[#DFC792] hover:underline pt-1"
                        >
                          Source Record
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          <div className="glass-navy rounded-3xl p-6 space-y-3">
            <h3 className="font-serif-display text-lg font-bold text-[#FAF8F3] border-b border-[#C6A463]/15 pb-2.5 flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#C6A463]" aria-hidden="true" />
              Session Reasoning Log ({messages.length})
            </h3>
            {messages.length === 0 ? (
              <p className="text-xs text-[#F7F4EC]/55">
                Hints and evaluations in this session appear chronologically here for saving.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-xl bg-[#08111F]/70 border border-[#C6A463]/15 text-xs space-y-1"
                  >
                    <div className="text-[10px] font-mono uppercase text-[#C6A463]">
                      {m.kind.replace("_", " ")}
                    </div>
                    <p className="text-[#F7F4EC]/80 line-clamp-3">{m.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
