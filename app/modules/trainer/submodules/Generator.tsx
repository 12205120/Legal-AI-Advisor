"use client";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  DIFFICULTY_LEVELS,
  JURISDICTIONS,
  LEGAL_DOMAINS,
  type DifficultyLevel,
  type Jurisdiction,
  type LegalDomain,
  type ScenarioType,
  type ValidatedScenario,
} from "@/app/lib/scenario/schema";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

interface LocalSavedEntry {
  id: string;
  title: string;
  scenarioType: ScenarioType;
  legalDomain: string;
  savedAt: string;
  scenario: ValidatedScenario;
}

const LOCAL_SCENARIO_KEY = "nyaya_saved_scenarios";

export interface GeneratorToSolverPayload {
  scenario: ValidatedScenario;
  draftAnswer?: string;
}

export default function Generator({
  onProceedToLogicSolver,
  onSolveWithLogicAI,
  onArgueInCourtroom,
}: {
  onProceedToLogicSolver?: (formattedText: string) => void;
  onSolveWithLogicAI?: (payload: GeneratorToSolverPayload) => void;
  onArgueInCourtroom?: (scenario: ValidatedScenario) => void;
}) {
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction | "">("");
  const [legalDomain, setLegalDomain] = useState<LegalDomain | "">("");
  const [difficulty, setDifficulty] = useState<DifficultyLevel | "">("");
  const [scenarioType, setScenarioType] = useState<ScenarioType>("hypothetical");
  const [focusTopic, setFocusTopic] = useState("");

  const [scenario, setScenario] = useState<ValidatedScenario | null>(null);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [infoNote, setInfoNote] = useState("");

  // Save & Submit Answer states
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState("");
  const [showAnswerBox, setShowAnswerBox] = useState(false);
  const [answerText, setAnswerText] = useState("");
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [answerFeedback, setAnswerFeedback] = useState("");
  const [answerError, setAnswerError] = useState("");

  // History panel
  const [showHistory, setShowHistory] = useState(false);
  const [savedScenarios, setSavedScenarios] = useState<LocalSavedEntry[]>([]);
  const [cloudHistoryCount, setCloudHistoryCount] = useState<number>(0);

  const loadHistory = useCallback(async () => {
    try {
      const localRaw = localStorage.getItem(LOCAL_SCENARIO_KEY);
      if (localRaw) {
        setSavedScenarios(JSON.parse(localRaw));
      }
    } catch {
      // Ignore invalid local storage
    }

    try {
      const res = await fetch("/api/trainer/scenario/history", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && Array.isArray(data.scenarios)) {
          setCloudHistoryCount(data.scenarios.length);
        }
      }
    } catch {
      // Ignore network errors
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const runGeneration = async (isRegenerate = false) => {
    if (!jurisdiction || !legalDomain || !difficulty) {
      setErrorMsg("Please select Jurisdiction, Legal Domain, and Difficulty Level.");
      return;
    }
    if (focusTopic.trim().length > 200) {
      setErrorMsg("Focus topic must be 200 characters or fewer.");
      return;
    }

    setErrorMsg("");
    setInfoNote("");
    setSaveFeedback("");
    setAnswerFeedback("");
    setAnswerError("");
    setLoading(true);
    if (!isRegenerate) {
      setScenario(null);
      setShowAnswerBox(false);
      setAnswerText("");
    }

    const excludeIds = isRegenerate && scenario ? [...seenIds, scenario.id] : [];

    try {
      const res = await fetch("/api/trainer/scenario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jurisdiction,
          legalDomain,
          difficulty,
          scenarioType,
          focusTopic: focusTopic.trim() || undefined,
          excludeIds,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.scenario) {
        setErrorMsg(data.error || "Unable to generate scenario. Please adjust your selection.");
        return;
      }

      setScenario(data.scenario);
      if (data.note) setInfoNote(data.note);
      setSeenIds((prev) =>
        isRegenerate ? [...prev.slice(-15), data.scenario.id] : [data.scenario.id]
      );

      import("@/app/lib/history").then((m) => {
        m.addHistory(
          "Scenario Generator",
          `[${data.scenario.scenarioType.toUpperCase()}] ${data.scenario.title}`
        );
      });
    } catch {
      setErrorMsg("Unable to reach the scenario generator endpoint. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveScenario = async () => {
    if (!scenario) return;
    setSaving(true);
    setSaveFeedback("");

    // Always keep a copy in local workspace history
    const localEntry: LocalSavedEntry = {
      id: scenario.id,
      title: scenario.title,
      scenarioType: scenario.scenarioType,
      legalDomain: scenario.legalDomain,
      savedAt: new Date().toISOString(),
      scenario,
    };
    const nextLocal = [localEntry, ...savedScenarios.filter((x) => x.id !== scenario.id)].slice(
      0,
      20
    );
    setSavedScenarios(nextLocal);
    try {
      localStorage.setItem(LOCAL_SCENARIO_KEY, JSON.stringify(nextLocal));
    } catch {
      // Ignore storage quota errors
    }

    try {
      const res = await fetch("/api/trainer/scenario/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_scenario", scenario }),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveFeedback(data.message || "Saved to your Supabase student history.");
        setCloudHistoryCount((c) => c + 1);
      } else {
        setSaveFeedback(
          `Saved locally in browser. (${data.error || "Sign in with Supabase to sync to cloud."})`
        );
      }
    } catch {
      setSaveFeedback("Saved locally in browser history.");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!scenario) return;
    if (answerText.trim().length < 20) {
      setAnswerError("Please write at least 20 characters explaining your legal analysis.");
      return;
    }

    setAnswerError("");
    setAnswerFeedback("");
    setSubmittingAnswer(true);

    try {
      const res = await fetch("/api/trainer/scenario/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_answer",
          scenario,
          answerText: answerText.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setAnswerFeedback(data.message || "Answer recorded to your student history.");
        import("@/app/lib/history").then((m) => {
          m.addHistory("Scenario Generator", `Submitted answer for: ${scenario.title}`);
        });
      } else {
        // Record locally in workspace history while informing about Supabase auth
        import("@/app/lib/history").then((m) => {
          m.addHistory("Scenario Generator", `Drafted answer for: ${scenario.title}`);
        });
        setAnswerFeedback(
          `Recorded in local activity log. (${data.error || "Connect Supabase & sign in to persist to student_answers."})`
        );
      }
    } catch {
      setAnswerError("Unable to submit answer right now. Please try again.");
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleProceed = () => {
    if (!scenario) return;
    if (onSolveWithLogicAI) {
      onSolveWithLogicAI({
        scenario,
        draftAnswer: answerText.trim() || undefined,
      });
      return;
    }
    if (!onProceedToLogicSolver) return;
    const summaryPrompt = [
      `SCENARIO (${scenario.isHypothetical ? "HYPOTHETICAL" : "VERIFIED HISTORICAL CASE"}): ${scenario.title}`,
      `Jurisdiction: ${scenario.jurisdiction} | Domain: ${scenario.legalDomain} | Level: ${scenario.difficulty}`,
      `Parties: ${scenario.parties.petitionerOrProsecution} vs. ${scenario.parties.respondentOrAccused}`,
      `Facts: ${scenario.caseFacts}`,
      `Legal Issues:\n- ${scenario.legalIssues.join("\n- ")}`,
      `Statutory Focus: ${scenario.statutoryFocus.join(", ")}`,
      answerText.trim() ? `My Preliminary Submission: ${answerText.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    onProceedToLogicSolver(summaryPrompt);
  };

  return (
    <div className="space-y-6 animate-in">
      {/* Control Panel */}
      <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C6A463]/15 pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C6A463]">
              Schema-Validated Legal Training Engine
            </div>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#FAF8F3] mt-0.5">
              Judicial Scenario Generator
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#C6A463]/30 bg-[#08111F] hover:border-[#C6A463] text-xs font-medium text-[#DFC792]"
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            Saved History ({Math.max(savedScenarios.length, cloudHistoryCount)})
          </button>
        </div>

        {/* Scenario Type Toggle */}
        <div className="space-y-2">
          <span className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]">
            Scenario Mode
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Scenario Type">
            {[
              {
                id: "hypothetical" as const,
                title: "Original Hypothetical Scenario",
                desc: "Generates fictional parties, facts, procedural background, and exam questions (clearly marked hypothetical).",
              },
              {
                id: "historical" as const,
                title: "Historical Case-Based Learning",
                desc: "Retrieves verified Indian judgments only—preserving original case name, court, date, citations & links.",
              },
            ].map((opt) => {
              const active = scenarioType === opt.id;
              return (
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  key={opt.id}
                  onClick={() => {
                    setScenarioType(opt.id);
                    setErrorMsg("");
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    active
                      ? "bg-[#13233B] border-[#C6A463] shadow-sm"
                      : "bg-[#08111F]/70 border-[#C6A463]/20 hover:border-[#C6A463]/45"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#FAF8F3]">{opt.title}</span>
                    <span
                      className={`w-3.5 h-3.5 rounded-full border ${
                        active ? "bg-[#C6A463] border-[#C6A463]" : "border-[#C6A463]/40"
                      }`}
                    />
                  </div>
                  <p className="text-xs text-[#F7F4EC]/65 mt-1.5 leading-relaxed">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="gen-jurisdiction"
              className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
            >
              Jurisdiction / Forum *
            </label>
            <select
              id="gen-jurisdiction"
              value={jurisdiction}
              onChange={(e) => {
                setJurisdiction(e.target.value as Jurisdiction);
                setErrorMsg("");
              }}
              className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-3 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
            >
              <option value="">Select jurisdiction...</option>
              {JURISDICTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gen-domain"
              className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
            >
              Legal Domain *
            </label>
            <select
              id="gen-domain"
              value={legalDomain}
              onChange={(e) => {
                setLegalDomain(e.target.value as LegalDomain);
                setErrorMsg("");
              }}
              className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-3 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
            >
              <option value="">Select legal domain...</option>
              {LEGAL_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gen-difficulty"
              className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
            >
              Difficulty Level *
            </label>
            <select
              id="gen-difficulty"
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value as DifficultyLevel);
                setErrorMsg("");
              }}
              className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-3 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
            >
              <option value="">Select difficulty...</option>
              {DIFFICULTY_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Focus Topic + Submit */}
        <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-end">
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="gen-focus"
              className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
            >
              Specific Legal Issue or Topic (Optional)
            </label>
            <input
              id="gen-focus"
              type="text"
              maxLength={200}
              value={focusTopic}
              onChange={(e) => setFocusTopic(e.target.value)}
              placeholder="e.g., Electronic evidence under BSA § 63, Anticipatory bail, Article 21..."
              className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-3 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
            />
          </div>

          <button
            type="button"
            onClick={() => runGeneration(false)}
            disabled={loading}
            className="px-7 py-3.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2 shrink-0"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {loading
              ? "Preparing Scenario..."
              : scenarioType === "historical"
              ? "Retrieve Verified Case"
              : "Generate Hypothetical"}
          </button>
        </div>
      </div>

      {/* Saved History Drawer */}
      {showHistory && (
        <div className="glass-navy rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
              Saved Scenarios (Local History)
            </h3>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs text-[#DFC792] hover:underline"
            >
              Close
            </button>
          </div>
          {savedScenarios.length === 0 ? (
            <EmptyState
              title="No Saved Scenarios Yet"
              description="Generate a scenario and click Save Scenario to keep it in your workspace history."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {savedScenarios.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => {
                    setScenario(item.scenario);
                    setShowHistory(false);
                  }}
                  className="p-4 rounded-2xl bg-[#08111F] border border-[#C6A463]/20 hover:border-[#C6A463] text-left space-y-1 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-[#C6A463]">
                    <span>{item.scenarioType}</span>
                    <span>{new Date(item.savedAt).toLocaleDateString("en-IN")}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#FAF8F3] line-clamp-1">
                    {item.title}
                  </div>
                  <div className="text-xs text-[#F7F4EC]/60">{item.legalDomain}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <ErrorState
          title="Scenario Request Notice"
          message={errorMsg}
          onRetry={() => runGeneration(false)}
        />
      )}

      <AnimatePresence mode="wait">
        {loading && (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <LoadingState
              title={
                scenarioType === "historical"
                  ? "Querying Verified Legal Knowledge Database"
                  : "Generating Schema-Validated Hypothetical Scenario"
              }
              subtitle={
                scenarioType === "historical"
                  ? "Retrieving unaltered Indian case citations, court metadata, and source links..."
                  : "Crafting fictional parties, procedural posture, legal issues, and research areas..."
              }
            />
          </motion.div>
        )}

        {!loading && !scenario && !errorMsg && (
          <EmptyState
            icon={<FileText className="w-5 h-5" aria-hidden="true" />}
            title="Select Parameters to Begin"
            description="Choose a Jurisdiction, Legal Domain, Difficulty, and Scenario Mode above to generate an original fictional exercise or inspect a verified landmark Indian case."
          />
        )}

        {scenario && !loading && (
          <motion.div
            key={scenario.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Verification / Hypothetical Banner */}
            {scenario.isHypothetical ? (
              <div className="rounded-2xl border border-amber-400/40 bg-amber-950/25 p-4 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider text-amber-200 font-bold">
                    {scenario.disclaimerLabel}
                  </div>
                  <p className="text-xs text-[#F7F4EC]/75 mt-1">
                    All party names and facts below are fictional training material. No real court
                    citations have been fabricated.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/25 p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="text-xs font-mono uppercase tracking-wider text-emerald-200 font-bold">
                    {scenario.disclaimerLabel}
                  </div>
                  {infoNote && (
                    <p className="text-xs text-[#F7F4EC]/75 mt-1">{infoNote}</p>
                  )}
                </div>
              </div>
            )}

            {/* Case Header */}
            <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                    <span>{scenario.legalDomain}</span>
                    <span>·</span>
                    <span>{scenario.difficulty}</span>
                    <span>·</span>
                    <span>{scenario.court}</span>
                    {!scenario.isHypothetical && (
                      <>
                        <span>·</span>
                        <span>Decided: {scenario.decisionDate}</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-serif-display text-2xl sm:text-4xl font-bold text-[#FAF8F3] leading-tight">
                    {scenario.title}
                  </h3>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => runGeneration(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#C6A463]/35 bg-[#08111F] hover:border-[#C6A463] text-xs font-semibold text-[#FAF8F3]"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
                    Regenerate
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveScenario}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#C6A463]/35 bg-[#13233B] hover:bg-[#192F4E] text-xs font-semibold text-[#DFC792]"
                  >
                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                    {saving ? "Saving..." : "Save Scenario"}
                  </button>
                </div>
              </div>

              {saveFeedback && (
                <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{saveFeedback}</span>
                </div>
              )}

              {/* Historical Citations & Source Links */}
              {!scenario.isHypothetical && (
                <div className="p-4 rounded-2xl bg-[#08111F] border border-[#C6A463]/25 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                      Verified Citations:
                    </span>
                    {scenario.citations.map((cit) => (
                      <span
                        key={cit}
                        className="px-2.5 py-0.5 rounded-full bg-[#13233B] border border-[#C6A463]/35 font-mono text-xs text-[#DFC792]"
                      >
                        {cit}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {scenario.sourceLinks.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[#DFC792] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        {src.label}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Parties & Statutory Focus */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className="p-4 rounded-2xl bg-[#08111F]/80 border border-[#C6A463]/15">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                    Petitioner / Prosecution
                  </div>
                  <div className="text-sm font-semibold text-[#FAF8F3] mt-1">
                    {scenario.parties.petitionerOrProsecution}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#08111F]/80 border border-[#C6A463]/15">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                    Respondent / Accused
                  </div>
                  <div className="text-sm font-semibold text-[#FAF8F3] mt-1">
                    {scenario.parties.respondentOrAccused}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-[#08111F]/80 border border-[#C6A463]/15">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                    Statutory Focus
                  </div>
                  <div className="text-xs font-mono text-[#DFC792] mt-1 leading-relaxed">
                    {scenario.statutoryFocus.join(" · ")}
                  </div>
                </div>
              </div>
            </div>

            {/* Procedural Background & Facts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <section className="glass-navy rounded-2xl p-6 space-y-2.5">
                  <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                    Procedural Background
                  </h4>
                  <p className="text-sm text-[#F7F4EC]/85 leading-relaxed">
                    {scenario.proceduralBackground}
                  </p>
                </section>

                <section className="glass-navy rounded-2xl p-6 space-y-2.5">
                  <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                    {scenario.isHypothetical ? "Fictional Case Facts" : "Verified Case Facts"}
                  </h4>
                  <p className="text-sm sm:text-base text-[#F7F4EC]/90 leading-relaxed">
                    {scenario.caseFacts}
                  </p>
                </section>

                <section className="glass-navy rounded-2xl p-6 space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                    Questions for Legal Analysis
                  </h4>
                  <ol className="list-decimal list-inside space-y-2.5 text-sm text-[#F7F4EC]/85 leading-relaxed">
                    {scenario.questions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ol>
                </section>
              </div>

              {/* Issues & Research Areas */}
              <div className="space-y-6">
                <section className="glass-navy rounded-2xl p-6 space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463] flex items-center gap-2">
                    <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                    Legal Issues
                  </h4>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-[#F7F4EC]/85 leading-relaxed">
                    {scenario.legalIssues.map((issue, idx) => (
                      <li key={idx} className="border-l-2 border-[#C6A463]/50 pl-3">
                        {issue}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="glass-navy rounded-2xl p-6 space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-widest text-[#C6A463] flex items-center gap-2">
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    Suggested Research Areas
                  </h4>
                  <ul className="space-y-2 text-xs sm:text-sm text-[#F7F4EC]/80">
                    {scenario.suggestedResearchAreas.map((area, idx) => (
                      <li key={idx}>• {area}</li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>

            {/* Student Actions Bar */}
            <div className="glass-navy rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#F7F4EC]/75">
                  Next steps: draft your response for assessment history or analyze this matter in
                  the Logic Solver.
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAnswerBox((prev) => !prev)}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#C6A463]/40 bg-[#08111F] hover:border-[#C6A463] text-xs font-bold uppercase tracking-wider text-[#FAF8F3]"
                  >
                    <Send className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
                    {showAnswerBox ? "Hide Answer Editor" : "Submit Answer"}
                  </button>

                  {(onSolveWithLogicAI || onProceedToLogicSolver) && (
                    <button
                      type="button"
                      onClick={handleProceed}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                      Solve with Logic AI
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  {onArgueInCourtroom && (
                    <button
                      type="button"
                      onClick={() => onArgueInCourtroom(scenario)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#C6A463]/40 bg-[#13233B] hover:border-[#C6A463] text-xs font-bold uppercase tracking-wider text-[#DFC792] transition-colors"
                    >
                      Argue in Virtual Court
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {showAnswerBox && (
                <div className="pt-4 border-t border-[#C6A463]/15 space-y-3">
                  <label
                    htmlFor="student-answer-textarea"
                    className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                  >
                    Your Legal Analysis &amp; Response (20–5,000 characters)
                  </label>
                  <textarea
                    id="student-answer-textarea"
                    rows={5}
                    value={answerText}
                    onChange={(e) => {
                      setAnswerText(e.target.value);
                      setAnswerError("");
                    }}
                    placeholder="Analyze the legal issues, cite relevant Indian statutory provisions, and answer the questions above..."
                    className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-2xl p-4 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
                  />

                  {answerError && <ErrorState title="Answer Validation" message={answerError} />}
                  {answerFeedback && (
                    <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-400/35 text-xs text-emerald-200">
                      {answerFeedback}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSubmitAnswer}
                      disabled={submittingAnswer}
                      className="px-6 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider"
                    >
                      {submittingAnswer ? "Submitting..." : "Save Written Answer"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
