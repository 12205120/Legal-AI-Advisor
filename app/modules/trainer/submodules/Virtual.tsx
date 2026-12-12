"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Gavel,
  History,
  LogOut,
  Mail,
  Mic,
  MicOff,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { getBailApplications, type BailApplication } from "../../../lib/bail_store";
import {
  COURT_COUNTRIES,
  COURT_DIFFICULTIES,
  COURT_DOMAINS,
  COURT_TYPES,
  EDUCATIONAL_SIMULATION_DISCLAIMER,
  fromValidatedScenarioToCourtBrief,
  getCuratedCourtScenarios,
  HEARING_STAGES,
  type AdvocacyRole,
  type CourtCountry,
  type CourtEvaluationResult,
  type CourtScenarioBrief,
  type CourtTranscriptEntry,
  type CourtTurnResponse,
  type CourtType,
  type HearingStageId,
  type JudgeMode,
  type OpponentMode,
  type WorkspaceInterfaceTab,
} from "../../../lib/court/schema";
import type { DifficultyLevel, LegalDomain, ValidatedScenario } from "../../../lib/scenario/schema";
import { EmptyState, ErrorState, LoadingState } from "../../../components/ui/StateDisplay";

interface SpeechRec {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult:
    | ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void)
    | null;
  onerror: (() => void) | null;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRec;
  webkitSpeechRecognition?: new () => SpeechRec;
}

interface LocalCourtHistoryEntry {
  sessionCode: string;
  scenarioTitle: string;
  legalDomain: string;
  userRole: AdvocacyRole;
  overallScore: number;
  gradeBand: string;
  timestamp: string;
}

const LOCAL_COURT_HISTORY_KEY = "nyaya_virtual_court_history_v2";

function generateSessionCode(): string {
  return `NYAYA-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
}

export default function Virtual({
  initialScenario,
  onResetHandoff,
}: {
  initialScenario?: CourtScenarioBrief | null;
  onResetHandoff?: () => void;
}) {
  const searchParams = useSearchParams();
  const urlSession = searchParams.get("session");
  const urlRole = searchParams.get("role");

  const curatedCatalog = useMemo(() => getCuratedCourtScenarios(), []);

  // Setup configuration states
  const [setupPhase, setSetupPhase] = useState(true);
  const [sessionCode, setSessionCode] = useState<string>(() => urlSession || generateSessionCode());
  const [country, setCountry] = useState<CourtCountry>("India");
  const [courtType, setCourtType] = useState<string>(COURT_TYPES[0]);
  const [legalDomain, setLegalDomain] = useState<LegalDomain>("Constitutional Law");
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("Intermediate");
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    initialScenario?.id || "hist-puttaswamy-2017"
  );
  const [customScenario, setCustomScenario] = useState<CourtScenarioBrief | null>(
    initialScenario || null
  );
  const [userRole, setUserRole] = useState<AdvocacyRole>(
    urlRole === "Defence / Respondent" || urlRole === "Accused"
      ? "Defence / Respondent"
      : "Prosecution / Petitioner"
  );
  const [opponentMode, setOpponentMode] = useState<OpponentMode>("AI Opponent");
  const [judgeMode, setJudgeMode] = useState<JudgeMode>("AI Judge");

  const [generatingHypothetical, setGeneratingHypothetical] = useState(false);
  const [setupError, setSetupError] = useState("");
  const [setupNotice, setSetupNotice] = useState(
    urlSession ? `Joined invite session ${urlSession}. Confirm scenario & side below to start.` : ""
  );

  // Invite Modal states (for Human Opponent / Human Judge)
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteLink, setInviteLink] = useState("");
  const [inviteRecipient, setInviteRecipient] = useState("");
  const [inviteFeedback, setInviteFeedback] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);

  // History panel
  const [showHistory, setShowHistory] = useState(false);
  const [localHistory, setLocalHistory] = useState<LocalCourtHistoryEntry[]>([]);
  const [cloudHistoryCount, setCloudHistoryCount] = useState(0);

  // Active Hearing states
  const [currentStage, setCurrentStage] = useState<HearingStageId>("opening");
  const [activeInterfaceTab, setActiveInterfaceTab] = useState<WorkspaceInterfaceTab>(
    "Prosecution / Petitioner"
  );
  const [transcript, setTranscript] = useState<CourtTranscriptEntry[]>([]);
  const [submissionText, setSubmissionText] = useState("");
  const [selectedExhibits, setSelectedExhibits] = useState<string[]>([]);
  const [selectedStatutes, setSelectedStatutes] = useState<string[]>([]);
  const [judgeDraftNote, setJudgeDraftNote] = useState("");
  const [humanJudgeEvalNotes, setHumanJudgeEvalNotes] = useState("");

  const [submittingTurn, setSubmittingTurn] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [courtNotice, setCourtNotice] = useState("");
  const [courtError, setCourtError] = useState("");
  const [evaluation, setEvaluation] = useState<CourtEvaluationResult | null>(null);
  const [savedToCloud, setSavedToCloud] = useState(false);

  // Progressive Voice enhancements (optional browser Web Speech API — NO video)
  const [speechSupported] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const win = window as SpeechRecognitionWindow;
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  });
  const [micOn, setMicOn] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const recognitionRef = useRef<SpeechRec | null>(null);

  // Saved Bail integration
  const [showBailPanel, setShowBailPanel] = useState(false);
  const [savedBails, setSavedBails] = useState<BailApplication[]>([]);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Determine filtered scenarios cleanly
  const matchingCatalog = useMemo(() => {
    const byDomain = curatedCatalog.filter((c) => c.legalDomain === legalDomain);
    return byDomain.length > 0 ? byDomain : curatedCatalog;
  }, [curatedCatalog, legalDomain]);

  const activeScenario: CourtScenarioBrief = useMemo(() => {
    if (customScenario && customScenario.id === selectedScenarioId) {
      return customScenario;
    }
    return (
      curatedCatalog.find((c) => c.id === selectedScenarioId) ||
      matchingCatalog[0] ||
      curatedCatalog[0]
    );
  }, [customScenario, curatedCatalog, matchingCatalog, selectedScenarioId]);

  const loadHistoryAndBails = useCallback(async () => {
    try {
      const res = await fetch("/api/court/sessions", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.sessions)) {
          setCloudHistoryCount(data.sessions.length);
        }
      }
    } catch {
      // Offline / unauthenticated safe fallback
    }

    try {
      const raw = localStorage.getItem(LOCAL_COURT_HISTORY_KEY);
      if (raw) {
        setLocalHistory(JSON.parse(raw) as LocalCourtHistoryEntry[]);
      }
      setSavedBails(getBailApplications());
    } catch {
      // Ignore storage parsing issues
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadHistoryAndBails();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadHistoryAndBails]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  // Progressive speech recognition setup
  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as SpeechRecognitionWindow;
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) return;

    const rec = new RecognitionCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-IN";
    rec.onresult = (event) => {
      let chunk = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) {
          chunk += `${event.results[i][0].transcript} `;
        }
      }
      if (chunk.trim()) {
        setSubmissionText((prev) => (prev ? `${prev} ${chunk.trim()}` : chunk.trim()));
      }
    };
    rec.onerror = () => setMicOn(false);
    recognitionRef.current = rec;

    return () => {
      try {
        rec.stop();
      } catch {
        // Ignore cleanup
      }
    };
  }, []);

  const toggleMic = () => {
    if (!recognitionRef.current) {
      setCourtNotice("Speech-to-text is not supported in this browser; continue typing below.");
      return;
    }
    if (micOn) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      setMicOn(false);
    } else {
      try {
        recognitionRef.current.start();
        setMicOn(true);
      } catch {
        setCourtNotice("Could not access microphone; please type your submission directly.");
        setMicOn(false);
      }
    }
  };

  const speakText = (text: string) => {
    if (!ttsEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.98;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore TTS synthesis errors
    }
  };

  const handleDomainChange = (nextDomain: LegalDomain) => {
    setLegalDomain(nextDomain);
    setSetupError("");
    const firstMatch = curatedCatalog.find((c) => c.legalDomain === nextDomain);
    if (firstMatch && (!customScenario || selectedScenarioId !== customScenario.id)) {
      setSelectedScenarioId(firstMatch.id);
    }
  };

  const handleGenerateHypothetical = async () => {
    setGeneratingHypothetical(true);
    setSetupError("");
    setSetupNotice("");
    try {
      const res = await fetch("/api/trainer/scenario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jurisdiction: country === "India" ? courtType.split(" (")[0] || "Supreme Court of India" : "Comparative Moot Court",
          legalDomain,
          difficulty,
          scenarioType: "hypothetical",
          topicHint: "Virtual Courtroom advocacy hearing dispute",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.scenario) {
        setSetupError(data.error || "Could not generate hypothetical courtroom scenario.");
        return;
      }
      const converted = fromValidatedScenarioToCourtBrief(
        data.scenario as ValidatedScenario,
        country,
        courtType as CourtType
      );
      setCustomScenario(converted);
      setSelectedScenarioId(converted.id);
      setSetupNotice("Loaded newly generated Hypothetical Scenario for advocacy simulation.");
    } catch {
      setSetupError("Network error while generating hypothetical scenario.");
    } finally {
      setGeneratingHypothetical(false);
    }
  };

  const launchHearing = (codeToUse: string) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setSessionCode(codeToUse);
    setCurrentStage("opening");
    setActiveInterfaceTab(userRole);
    setEvaluation(null);
    setSavedToCloud(false);
    setCourtError("");
    setSelectedExhibits([]);
    setSelectedStatutes([]);
    setSavedBails(getBailApplications());

    setCourtNotice(
      opponentMode === "Human Opponent" || judgeMode === "Human Judge"
        ? `Session ${codeToUse} active. Share the invite link for human participants or switch bench perspective tabs below during live co-located demonstration.`
        : "Text-first Virtual Courtroom session active. Advance sequentially through all 5 hearing stages."
    );

    setTranscript([
      {
        id: `sys-${Date.now()}`,
        timestamp: nowTime,
        stage: "opening",
        speakerRole: "System",
        speakerName: "Court Registry",
        text: `${EDUCATIONAL_SIMULATION_DISCLAIMER} Docket: "${activeScenario.title}" (${
          activeScenario.isHypothetical ? "Hypothetical Simulation" : "Verified Historical Case"
        }) · Forum: ${courtType}.`,
        isSimulated: true,
      },
      {
        id: `judge-open-${Date.now()}`,
        timestamp: nowTime,
        stage: "opening",
        speakerRole: "Judge Bench",
        speakerName: judgeMode === "AI Judge" ? "Hon'ble AI Bench" : "Presiding Human Bench",
        text: `The Court is in session. Matter: ${activeScenario.title}. Counsel for ${userRole}, please present your Opening Submissions anchored to the applicable statutes and Exhibits E-1 to E-3.`,
        isSimulated: true,
      },
    ]);

    setSetupPhase(false);
    setShowInviteModal(false);
  };

  const handlePrepareEnterCourt = () => {
    setSetupError("");
    const code = sessionCode || generateSessionCode();
    if (!sessionCode) setSessionCode(code);

    if (opponentMode === "Human Opponent" || judgeMode === "Human Judge") {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      setInviteLink(`${origin}/?session=${encodeURIComponent(code)}&mode=court`);
      setInviteFeedback("");
      setCopiedInvite(false);
      setShowInviteModal(true);
    } else {
      launchHearing(code);
    }
  };

  const handleSendInvite = async () => {
    if (!inviteRecipient.trim()) {
      setInviteFeedback("Enter an email address or participant label first.");
      return;
    }
    setInviteFeedback("Dispatching invite...");
    try {
      const res = await fetch("/api/court/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient: inviteRecipient.trim(),
          inviteLink,
          selectedLaw: `${legalDomain} — ${courtType}`,
          sessionId: sessionCode,
        }),
      });
      const data = await res.json();
      setInviteFeedback(data.message || data.error || "Invite recorded.");
    } catch {
      setInviteFeedback("Could not reach invite mailer; copy the direct courtroom link below.");
    }
  };

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch {
      setInviteFeedback("Clipboard blocked by browser. Copy the link manually.");
    }
  };

  const toggleExhibit = (code: string) => {
    setSelectedExhibits((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  };

  const toggleStatute = (stat: string) => {
    setSelectedStatutes((prev) =>
      prev.includes(stat) ? prev.filter((x) => x !== stat) : [...prev, stat]
    );
  };

  const handleSubmitAdvocacyTurn = async () => {
    const trimmed = submissionText.trim();
    if (trimmed.length < 10) {
      setCourtError("Please enter a substantive legal submission (at least 10 characters).");
      return;
    }

    setCourtError("");
    setSubmittingTurn(true);
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const speakingAs: AdvocacyRole =
      activeInterfaceTab === "Judge Bench" ? userRole : activeInterfaceTab;

    const userEntry: CourtTranscriptEntry = {
      id: `turn-${Date.now()}`,
      timestamp: nowTime,
      stage: currentStage,
      speakerRole: speakingAs,
      speakerName: `${speakingAs}${speakingAs === userRole ? " (You)" : " (Co-Counsel)"}`,
      text: trimmed,
      citedExhibits: selectedExhibits,
      citedStatutes: selectedStatutes,
    };

    const nextTranscript = [...transcript, userEntry];
    setTranscript(nextTranscript);
    setSubmissionText("");

    try {
      const res = await fetch("/api/court/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country,
          courtType,
          legalDomain,
          difficulty,
          userRole,
          actingRole: speakingAs,
          opponentMode,
          judgeMode,
          stage: currentStage,
          submission: trimmed,
          citedStatutes: selectedStatutes,
          citedExhibits: selectedExhibits,
          scenario: activeScenario,
          transcript: nextTranscript,
        }),
      });

      const data = (await res.json()) as CourtTurnResponse & { error?: string };
      if (!res.ok) {
        setCourtError(data.error || "Could not process opposing courtroom response.");
        return;
      }

      if (data.citationVerificationNotice) {
        setCourtNotice(data.citationVerificationNotice);
      }

      const appended: CourtTranscriptEntry[] = [];
      const replyTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      if (data.opponentReply) {
        appended.push({
          id: `opp-${Date.now() + 1}`,
          timestamp: replyTime,
          stage: currentStage,
          speakerRole: data.opponentReply.speakerRole,
          speakerName: data.opponentReply.speakerName,
          text: data.opponentReply.text,
          citedStatutes: data.opponentReply.citedStatutes,
          isSimulated: true,
        });
        speakText(data.opponentReply.text);
      }

      if (data.judgeObservation) {
        appended.push({
          id: `judge-${Date.now() + 2}`,
          timestamp: replyTime,
          stage: currentStage,
          speakerRole: "Judge Bench",
          speakerName: data.judgeObservation.speakerName,
          text: data.judgeObservation.questionOrDirective,
          isSimulated: true,
        });
      }

      if (appended.length > 0) {
        setTranscript((prev) => [...prev, ...appended]);
      }

      setSelectedExhibits([]);
      setSelectedStatutes([]);
    } catch {
      setCourtError("Network error communicating with Virtual Courtroom server.");
    } finally {
      setSubmittingTurn(false);
    }
  };

  const handleJudgePostEntry = () => {
    const note = judgeDraftNote.trim();
    if (note.length < 5) {
      setCourtError("Enter a judicial question or bench directive (at least 5 characters).");
      return;
    }
    setCourtError("");
    const entry: CourtTranscriptEntry = {
      id: `judge-manual-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      stage: currentStage,
      speakerRole: "Judge Bench",
      speakerName: judgeMode === "Human Judge" ? "Presiding Human Judge" : "Bench Observation",
      text: note,
    };
    setTranscript((prev) => [...prev, entry]);
    setJudgeDraftNote("");
  };

  const handleAdvanceStage = (targetStage?: HearingStageId) => {
    const idx = HEARING_STAGES.findIndex((s) => s.id === currentStage);
    const nextStageDef =
      (targetStage && HEARING_STAGES.find((s) => s.id === targetStage)) ||
      HEARING_STAGES[Math.min(HEARING_STAGES.length - 1, idx + 1)];
    if (!nextStageDef || nextStageDef.id === currentStage) return;

    setCurrentStage(nextStageDef.id);
    setTranscript((prev) => [
      ...prev,
      {
        id: `stage-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        stage: nextStageDef.id,
        speakerRole: "System",
        speakerName: "Bench Registry",
        text: `Stage ${nextStageDef.order}: ${nextStageDef.label} — ${nextStageDef.guidance}`,
      },
    ]);
  };

  const handlePresentBailInCourt = (bail: BailApplication) => {
    setSubmissionText(
      `Applying for ${bail.bailType} on behalf of Applicant (${bail.applicantName}, Ref: ${bail.idNumber}) in FIR ${
        bail.firNumber || "N/A"
      } concerning charges (${bail.charges || "BNSS Chapter XXXV"}): ${bail.reason}`
    );
    setShowBailPanel(false);
    setCourtNotice(`Loaded saved Bail Application for ${bail.applicantName} into submission editor.`);
  };

  const handleRunEvaluation = async () => {
    const advocacyTurns = transcript.filter((t) => t.speakerRole === userRole);
    if (advocacyTurns.length === 0) {
      setCourtError(`Submit at least one argument as ${userRole} before requesting evaluation.`);
      return;
    }

    setCourtError("");
    setEvaluating(true);
    setCurrentStage("judgment");

    try {
      const res = await fetch("/api/court/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionCode,
          country,
          courtType,
          legalDomain,
          difficulty,
          userRole,
          opponentMode,
          judgeMode,
          scenario: activeScenario,
          transcript,
          humanJudgeNotes: humanJudgeEvalNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.evaluation) {
        setCourtError(data.error || "Could not compute judicial evaluation.");
        return;
      }

      const evalObj = data.evaluation as CourtEvaluationResult;
      setEvaluation(evalObj);
      setSavedToCloud(Boolean(data.savedToCloud));

      const histEntry: LocalCourtHistoryEntry = {
        sessionCode,
        scenarioTitle: activeScenario.title,
        legalDomain,
        userRole,
        overallScore: evalObj.overallScore,
        gradeBand: evalObj.gradeBand,
        timestamp: new Date().toISOString(),
      };
      try {
        const next = [histEntry, ...localHistory.filter((h) => h.sessionCode !== sessionCode)].slice(
          0,
          15
        );
        setLocalHistory(next);
        localStorage.setItem(LOCAL_COURT_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
      if (data.savedToCloud) {
        loadHistoryAndBails();
      }
    } catch {
      setCourtError("Network error generating final judicial assessment.");
    } finally {
      setEvaluating(false);
    }
  };

  const handleExportTranscript = () => {
    const lines = [
      "NYAYA AI VIRTUAL COURTROOM — EDUCATIONAL HEARING RECORD",
      EDUCATIONAL_SIMULATION_DISCLAIMER,
      `Session Code: ${sessionCode}`,
      `Forum: ${courtType} (${country}) | Domain: ${legalDomain} | Difficulty: ${difficulty}`,
      `Scenario: ${activeScenario.title} (${
        activeScenario.isHypothetical ? "Hypothetical" : "Verified Historical"
      })`,
      `Your Role: ${userRole} | Opponent: ${opponentMode} | Judge: ${judgeMode}`,
      "",
      "--- HEARING TRANSCRIPT ---",
      ...transcript.map(
        (t) =>
          `[${t.timestamp}] [${t.stage.toUpperCase()}] ${t.speakerName}: ${t.text}${
            t.citedExhibits?.length ? ` (Exhibits: ${t.citedExhibits.join(", ")})` : ""
          }${t.citedStatutes?.length ? ` (Statutes: ${t.citedStatutes.join("; ")})` : ""}`
      ),
    ];

    if (evaluation) {
      lines.push(
        "",
        "--- JUDICIAL EVALUATION ---",
        `Overall Score: ${evaluation.overallScore}/100 (${evaluation.gradeBand})`,
        `Legal Reasoning: ${evaluation.legalReasoningScore}/100`,
        `Argument Quality: ${evaluation.argumentQualityScore}/100`,
        `Evidence Usage: ${evaluation.evidenceUsageScore}/100`,
        `Legal Citation Accuracy: ${evaluation.legalCitationAccuracyScore}/100`,
        `Judge Feedback: ${evaluation.judgeFeedback}`,
        `Final Assessment: ${evaluation.finalEducationalAssessment}`
      );
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sessionCode}_Courtroom_Record.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetToSetup = () => {
    setSetupPhase(true);
    setEvaluation(null);
    setTranscript([]);
    setSessionCode(generateSessionCode());
    setCourtNotice("");
    setCourtError("");
    onResetHandoff?.();
  };

  const currentStageMeta =
    HEARING_STAGES.find((s) => s.id === currentStage) || HEARING_STAGES[0];

  // ── PHASE 1: COURTROOM SETUP ────────────────────────────────────────────────
  if (setupPhase) {
    return (
      <div className="space-y-6 animate-in">
        {/* Persistent Educational Simulation Notice */}
        <div className="rounded-2xl border border-amber-400/35 bg-amber-950/25 px-4 py-3 flex items-start gap-3 text-xs text-amber-100">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{EDUCATIONAL_SIMULATION_DISCLAIMER}</span>
        </div>

        {/* Header */}
        <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#C6A463]/20 pb-5">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#C6A463] mb-1.5">
                Virtual Courtroom Level 2 · Multi-Bench Advocacy Simulation
              </div>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3]">
                Configure Courtroom Session
              </h2>
              <p className="text-sm text-[#F7F4EC]/70 mt-1 max-w-2xl">
                Select jurisdiction, forum, legal domain, verified or hypothetical matter, and opposing
                advocacy &amp; judicial modes.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowHistory((p) => !p)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#C6A463]/30 bg-[#08111F] hover:border-[#C6A463] text-xs font-medium text-[#DFC792]"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              Hearing History ({Math.max(localHistory.length, cloudHistoryCount)})
            </button>
          </div>

          {showHistory && (
            <div className="rounded-2xl bg-[#08111F]/90 border border-[#C6A463]/25 p-4 space-y-3">
              <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                Recent Courtroom Hearings
              </div>
              {localHistory.length === 0 ? (
                <EmptyState
                  title="No Completed Hearings Yet"
                  description="Completed simulations and 4-pillar evaluations will appear here."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {localHistory.map((h) => (
                    <div
                      key={h.sessionCode}
                      className="p-3.5 rounded-xl bg-[#0D192B]/80 border border-[#C6A463]/15 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-[#FAF8F3]">
                        <span className="truncate">{h.scenarioTitle}</span>
                        <span className="text-[#C6A463] font-mono shrink-0 ml-2">
                          {h.overallScore}/100 ({h.gradeBand})
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#F7F4EC]/55">
                        {h.sessionCode} · {h.userRole} · {h.legalDomain}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Setup Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="court-country-select"
                className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Country / Jurisdiction
              </label>
              <select
                id="court-country-select"
                value={country}
                onChange={(e) => setCountry(e.target.value as CourtCountry)}
                className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              >
                {COURT_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="court-type-select"
                className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Court Type
              </label>
              <select
                id="court-type-select"
                value={courtType}
                onChange={(e) => setCourtType(e.target.value)}
                className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              >
                {COURT_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="court-domain-select"
                className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Legal Domain
              </label>
              <select
                id="court-domain-select"
                value={legalDomain}
                onChange={(e) => handleDomainChange(e.target.value as LegalDomain)}
                className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              >
                {COURT_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="court-difficulty-select"
                className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Difficulty
              </label>
              <select
                id="court-difficulty-select"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              >
                {COURT_DIFFICULTIES.map((dl) => (
                  <option key={dl} value={dl}>
                    {dl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Scenario Selection & Hypothetical Generator */}
          <div className="rounded-2xl bg-[#08111F]/90 border border-[#C6A463]/25 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                  Scenario Selection
                </div>
                <div className="text-xs text-[#F7F4EC]/65 mt-0.5">
                  Choose a verified Indian precedent brief or generate a fresh hypothetical case.
                </div>
              </div>
              <button
                type="button"
                onClick={handleGenerateHypothetical}
                disabled={generatingHypothetical}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#C6A463]/40 bg-[#13233B] hover:border-[#C6A463] disabled:opacity-50 text-xs font-semibold text-[#DFC792]"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {generatingHypothetical ? "Generating..." : "Generate Hypothetical Matter"}
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="court-scenario-select" className="sr-only">
                Select Hearing Scenario
              </label>
              <select
                id="court-scenario-select"
                value={selectedScenarioId}
                onChange={(e) => setSelectedScenarioId(e.target.value)}
                className="w-full p-3.5 bg-[#0D192B] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              >
                {customScenario && (
                  <option value={customScenario.id}>
                    [{customScenario.isHypothetical ? "Hypothetical" : "Transferred"}]{" "}
                    {customScenario.title}
                  </option>
                )}
                {curatedCatalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    [Verified · {item.legalDomain} · {item.difficulty}] {item.title}
                  </option>
                ))}
              </select>
            </div>

            {generatingHypothetical && (
              <LoadingState title="Drafting structured hypothetical dispute..." />
            )}
            {setupError && <ErrorState title="Scenario Error" message={setupError} />}
            {setupNotice && (
              <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-400/35 text-xs text-emerald-200">
                {setupNotice}
              </div>
            )}

            {/* Selected Case Brief Preview */}
            <div className="p-4 rounded-xl bg-[#0D192B]/80 border border-[#C6A463]/20 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif-display text-xl font-bold text-[#FAF8F3]">
                  {activeScenario.title}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-wider ${
                    activeScenario.isHypothetical
                      ? "bg-amber-950/40 border-amber-400/40 text-amber-200"
                      : "bg-emerald-950/40 border-emerald-400/40 text-emerald-200"
                  }`}
                >
                  {activeScenario.isHypothetical
                    ? "Hypothetical Simulation"
                    : `Verified Judgment${activeScenario.decisionDate ? ` · ${activeScenario.decisionDate}` : ""}`}
                </span>
              </div>
              <p className="text-xs text-[#F7F4EC]/80 leading-relaxed">{activeScenario.caseFacts}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {activeScenario.applicableStatutes.map((s) => (
                  <span
                    key={s}
                    className="px-2.5 py-0.5 rounded-full bg-[#08111F] border border-[#C6A463]/30 text-[11px] font-mono text-[#DFC792]"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Role, Opponent & Judge Selectors */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <span className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                Your Advocacy Role
              </span>
              <div className="grid grid-cols-1 gap-2">
                {(["Prosecution / Petitioner", "Defence / Respondent"] as const).map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setUserRole(r)}
                    className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${
                      userRole === r
                        ? "bg-[#13233B] border-[#C6A463] text-[#FAF8F3]"
                        : "bg-[#08111F] border-[#C6A463]/20 text-[#F7F4EC]/70 hover:border-[#C6A463]/45"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                Opposing Counsel Mode
              </span>
              <div className="grid grid-cols-1 gap-2">
                {(["AI Opponent", "Human Opponent"] as const).map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setOpponentMode(m)}
                    className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${
                      opponentMode === m
                        ? "bg-[#13233B] border-[#C6A463] text-[#FAF8F3]"
                        : "bg-[#08111F] border-[#C6A463]/20 text-[#F7F4EC]/70 hover:border-[#C6A463]/45"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                Presiding Judge Mode
              </span>
              <div className="grid grid-cols-1 gap-2">
                {(["AI Judge", "Human Judge"] as const).map((j) => (
                  <button
                    type="button"
                    key={j}
                    onClick={() => setJudgeMode(j)}
                    className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${
                      judgeMode === j
                        ? "bg-[#13233B] border-[#C6A463] text-[#FAF8F3]"
                        : "bg-[#08111F] border-[#C6A463]/20 text-[#F7F4EC]/70 hover:border-[#C6A463]/45"
                    }`}
                  >
                    {j}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="text-xs font-mono text-[#F7F4EC]/60">
              Session ID: <span className="text-[#DFC792]">{sessionCode}</span> · Text-first mode
              active
            </div>
            <button
              type="button"
              onClick={handlePrepareEnterCourt}
              className="px-8 py-4 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 transition-colors shadow-lg shadow-[#C6A463]/15"
            >
              <Gavel className="w-4 h-4" aria-hidden="true" />
              Enter Virtual Courtroom
            </button>
          </div>
        </div>

        {/* Invite Modal for Human Opponent / Human Judge */}
        {showInviteModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="court-invite-modal-title"
            className="fixed inset-0 z-50 bg-[#08111F]/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div className="glass-navy rounded-3xl p-6 sm:p-8 max-w-lg w-full space-y-5 border border-[#C6A463]/40">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                    Human Bench Invitation
                  </div>
                  <h3
                    id="court-invite-modal-title"
                    className="font-serif-display text-2xl font-bold text-[#FAF8F3] mt-1"
                  >
                    Invite Participant ({sessionCode})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  aria-label="Close invite dialog"
                  className="p-2 rounded-lg border border-[#C6A463]/25 text-[#F7F4EC]/70 hover:text-[#FAF8F3]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-[#F7F4EC]/75 leading-relaxed">
                Send this session link by email or copy it directly. During a demonstration, you can
                also switch between Prosecution, Defence, and Judge Bench interfaces inside the room.
              </p>

              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Courtroom Invite Link"
                  value={inviteLink}
                  className="flex-1 min-w-0 p-3 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-xs font-mono text-[#DFC792]"
                />
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="px-4 py-2 rounded-xl border border-[#C6A463]/35 bg-[#13233B] text-xs font-semibold text-[#FAF8F3] inline-flex items-center gap-1.5 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  {copiedInvite ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={inviteRecipient}
                  onChange={(e) => setInviteRecipient(e.target.value)}
                  placeholder="Colleague or Judge email (optional)"
                  aria-label="Participant Email or ID"
                  className="flex-1 min-w-0 p-3 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-xs text-[#FAF8F3]"
                />
                <button
                  type="button"
                  onClick={handleSendInvite}
                  className="px-4 py-2 rounded-xl border border-[#C6A463]/35 bg-[#08111F] hover:border-[#C6A463] text-xs font-semibold text-[#DFC792] inline-flex items-center gap-1.5 shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  Send
                </button>
              </div>

              {inviteFeedback && (
                <div className="text-xs text-[#DFC792] bg-[#08111F] border border-[#C6A463]/20 rounded-xl p-3">
                  {inviteFeedback}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => launchHearing(sessionCode)}
                  className="px-6 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider"
                >
                  Open Courtroom Now
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── PHASE 2: ACTIVE LEVEL 2 COURTROOM ───────────────────────────────────────
  return (
    <div className="space-y-5 animate-in">
      {/* Persistent Educational Notice */}
      <div className="rounded-2xl border border-amber-400/35 bg-amber-950/25 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-100 flex-wrap">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <span>{EDUCATIONAL_SIMULATION_DISCLAIMER}</span>
        </div>
        <span className="font-mono text-[11px] text-amber-200/90">Session: {sessionCode}</span>
      </div>

      {/* Courtroom Top Status Bar */}
      <div className="glass-navy rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C6A463]">
            {courtType} · {legalDomain} · {difficulty}
          </div>
          <h2 className="font-serif-display text-xl sm:text-2xl font-bold text-[#FAF8F3] truncate">
            {activeScenario.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-[#08111F] border border-[#C6A463]/30 text-[11px] font-mono text-[#DFC792]">
            {userRole}
          </span>
          <span className="px-3 py-1 rounded-full bg-[#08111F] border border-[#C6A463]/20 text-[11px] font-mono text-[#F7F4EC]/75">
            {opponentMode} · {judgeMode}
          </span>
          <button
            type="button"
            onClick={() => setTtsEnabled((p) => !p)}
            title="Toggle optional browser voice read-aloud"
            className="px-3 py-1.5 rounded-xl border border-[#C6A463]/25 bg-[#08111F] text-xs text-[#DFC792] inline-flex items-center gap-1.5"
          >
            {ttsEnabled ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Voice {ttsEnabled ? "On" : "Off"}
          </button>
          <button
            type="button"
            onClick={resetToSetup}
            className="px-3.5 py-1.5 rounded-xl border border-rose-400/35 bg-rose-950/30 hover:bg-rose-950/50 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Exit Bench
          </button>
        </div>
      </div>

      {/* 5-Stage Structured Hearing Stepper */}
      <div className="glass-navy rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
            Hearing Progress · Stage {currentStageMeta.order}/5: {currentStageMeta.label}
          </div>
          {currentStage !== "judgment" && (
            <button
              type="button"
              onClick={() => handleAdvanceStage()}
              className="px-3.5 py-1.5 rounded-lg border border-[#C6A463]/40 bg-[#13233B] hover:border-[#C6A463] text-xs font-semibold text-[#DFC792] inline-flex items-center gap-1"
            >
              Advance to Next Stage
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {HEARING_STAGES.map((st) => {
            const isCurrent = st.id === currentStage;
            const isDone = st.order < currentStageMeta.order;
            return (
              <button
                type="button"
                key={st.id}
                onClick={() => handleAdvanceStage(st.id)}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  isCurrent
                    ? "bg-[#C6A463]/20 border-[#C6A463] text-[#FAF8F3]"
                    : isDone
                    ? "bg-emerald-950/25 border-emerald-400/35 text-emerald-200"
                    : "bg-[#08111F]/80 border-[#C6A463]/15 text-[#F7F4EC]/60 hover:border-[#C6A463]/40"
                }`}
              >
                <div className="text-[10px] font-mono uppercase">Stage {st.order}</div>
                <div className="text-xs font-semibold truncate">{st.label}</div>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[#F7F4EC]/70">{currentStageMeta.guidance}</p>
      </div>

      {/* Main Courtroom Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Main Column: Role Interface + Transcript + Composer + Evaluation */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {/* Separate Role Interfaces Switcher */}
          <div className="glass-navy rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                Role Bench Interfaces
              </span>
              <span className="text-[11px] text-[#F7F4EC]/60">
                Active bench view:{" "}
                <strong className="text-[#FAF8F3]">{activeInterfaceTab}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="tablist">
              {(
                [
                  "Prosecution / Petitioner",
                  "Defence / Respondent",
                  "Judge Bench",
                ] as WorkspaceInterfaceTab[]
              ).map((tab) => {
                const isSelected = activeInterfaceTab === tab;
                const isOwn = tab === userRole;
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    key={tab}
                    onClick={() => setActiveInterfaceTab(tab)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      isSelected
                        ? "bg-[#13233B] border-[#C6A463] text-[#FAF8F3]"
                        : "bg-[#08111F] border-[#C6A463]/20 text-[#F7F4EC]/65 hover:border-[#C6A463]/45"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{tab}</span>
                      {isOwn && (
                        <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#C6A463]/20 text-[#DFC792]">
                          Yours
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bench-Specific Role Instructions / Judge Bench Controls */}
            {activeInterfaceTab === "Prosecution / Petitioner" && (
              <div className="p-3.5 rounded-xl bg-sky-950/20 border border-sky-400/25 text-xs text-sky-100 space-y-1">
                <div className="font-mono uppercase text-[10px] text-sky-300">
                  Prosecution / Petitioner Console · {activeScenario.parties.prosecutionOrPetitioner}
                </div>
                <p>
                  Establish jurisdiction, prima facie breach, and statutory burden using Case File
                  Exhibits (E-1–E-3) and verified statutory provisions.
                </p>
              </div>
            )}

            {activeInterfaceTab === "Defence / Respondent" && (
              <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-400/25 text-xs text-amber-100 space-y-1">
                <div className="font-mono uppercase text-[10px] text-amber-300">
                  Defence / Respondent Console · {activeScenario.parties.defenceOrRespondent}
                </div>
                <p>
                  Raise procedural safeguards, evidentiary admissibility thresholds (IEA/BSA), and
                  proportionality defences against Prosecution claims.
                </p>
              </div>
            )}

            {activeInterfaceTab === "Judge Bench" && (
              <div className="p-4 rounded-xl bg-[#08111F] border border-[#C6A463]/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463] flex items-center gap-1.5">
                    <Gavel className="w-3.5 h-3.5" aria-hidden="true" />
                    Presiding Judge Bench ({judgeMode})
                  </div>
                  <button
                    type="button"
                    onClick={handleRunEvaluation}
                    disabled={evaluating}
                    className="px-4 py-2 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider"
                  >
                    {evaluating ? "Evaluating..." : "Conclude & Issue Evaluation"}
                  </button>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="judge-directive-input"
                    className="block text-[11px] font-mono text-[#F7F4EC]/75"
                  >
                    Pose Judicial Question or Record Bench Ruling onto Transcript
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="judge-directive-input"
                      type="text"
                      value={judgeDraftNote}
                      onChange={(e) => setJudgeDraftNote(e.target.value)}
                      placeholder="e.g., Counsel, reconcile Exhibit E-2 with Section 63 BSA requirements..."
                      className="flex-1 min-w-0 p-2.5 bg-[#0D192B] border border-[#C6A463]/25 rounded-xl text-xs text-[#FAF8F3]"
                    />
                    <button
                      type="button"
                      onClick={handleJudgePostEntry}
                      className="px-4 py-2 rounded-xl border border-[#C6A463]/40 bg-[#13233B] text-xs font-semibold text-[#DFC792] shrink-0"
                    >
                      Post Bench Note
                    </button>
                  </div>
                </div>

                {judgeMode === "Human Judge" && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="human-judge-eval-notes"
                      className="block text-[11px] font-mono text-[#DFC792]"
                    >
                      Human Presiding Judge Final Feedback (included in Assessment)
                    </label>
                    <textarea
                      id="human-judge-eval-notes"
                      rows={2}
                      value={humanJudgeEvalNotes}
                      onChange={(e) => setHumanJudgeEvalNotes(e.target.value)}
                      placeholder="Enter presiding judge assessment notes for counsel..."
                      className="w-full p-2.5 bg-[#0D192B] border border-[#C6A463]/25 rounded-xl text-xs text-[#FAF8F3]"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {courtNotice && (
            <div className="p-3.5 rounded-2xl bg-[#0D192B] border border-[#C6A463]/30 text-xs text-[#DFC792]">
              {courtNotice}
            </div>
          )}
          {courtError && <ErrorState title="Courtroom Input Error" message={courtError} />}

          {/* Hearing Transcript */}
          <div className="glass-navy rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#C6A463]/15 pb-3">
              <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463] flex items-center gap-2">
                <Scale className="w-4 h-4" aria-hidden="true" />
                Official Simulated Hearing Transcript ({transcript.length})
              </div>
              <button
                type="button"
                onClick={handleExportTranscript}
                className="text-xs text-[#DFC792] hover:underline inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export Record
              </button>
            </div>

            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {transcript.map((entry) => {
                const roleStyles =
                  entry.speakerRole === "Judge Bench"
                    ? "bg-[#C6A463]/10 border-[#C6A463]/40 text-[#FAF8F3]"
                    : entry.speakerRole === "System"
                    ? "bg-[#08111F]/90 border-[#C6A463]/20 text-[#F7F4EC]/75"
                    : entry.speakerRole === "Prosecution / Petitioner"
                    ? "bg-sky-950/30 border-sky-400/35 text-[#FAF8F3]"
                    : "bg-amber-950/25 border-amber-400/35 text-[#FAF8F3]";

                return (
                  <div key={entry.id} className={`p-3.5 rounded-xl border space-y-1.5 ${roleStyles}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="font-bold text-[#DFC792]">{entry.speakerName}</span>
                      <span className="text-[#F7F4EC]/50">
                        {entry.stage.toUpperCase()} · {entry.timestamp}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed">{entry.text}</p>
                    {(entry.citedExhibits?.length || entry.citedStatutes?.length) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {entry.citedExhibits?.map((ex) => (
                          <span
                            key={ex}
                            className="px-2 py-0.5 rounded bg-[#08111F] border border-[#C6A463]/30 text-[10px] font-mono text-[#DFC792]"
                          >
                            Exhibit {ex}
                          </span>
                        ))}
                        {entry.citedStatutes?.map((st) => (
                          <span
                            key={st}
                            className="px-2 py-0.5 rounded bg-[#08111F] border border-emerald-400/30 text-[10px] font-mono text-emerald-200"
                          >
                            {st}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={transcriptEndRef} />
            </div>
          </div>

          {/* Argument Composer (when in Prosecution or Defence view) */}
          {activeInterfaceTab !== "Judge Bench" && (
            <div className="glass-navy rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="court-submission-textarea"
                  className="text-xs font-mono uppercase tracking-wider text-[#C6A463]"
                >
                  Submit Oral Argument ({activeInterfaceTab})
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBailPanel((p) => !p)}
                    className="px-3 py-1.5 rounded-lg border border-[#C6A463]/25 bg-[#08111F] text-[11px] text-[#DFC792] inline-flex items-center gap-1"
                  >
                    <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                    Bail Vault ({savedBails.length})
                  </button>
                  <button
                    type="button"
                    onClick={toggleMic}
                    disabled={!speechSupported}
                    title={
                      speechSupported
                        ? "Toggle browser speech-to-text dictation"
                        : "Speech-to-text unsupported in this browser"
                    }
                    className={`px-3 py-1.5 rounded-lg border text-[11px] inline-flex items-center gap-1 ${
                      micOn
                        ? "border-rose-400 bg-rose-950/40 text-rose-200"
                        : "border-[#C6A463]/25 bg-[#08111F] text-[#F7F4EC]/75 disabled:opacity-40"
                    }`}
                  >
                    {micOn ? (
                      <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {micOn ? "Stop Dictation" : "Dictate"}
                  </button>
                </div>
              </div>

              {showBailPanel && (
                <div className="p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/25 space-y-2">
                  <div className="text-[11px] font-mono text-[#C6A463]">
                    Saved Bail Drafts (Click to load into argument)
                  </div>
                  {savedBails.length === 0 ? (
                    <p className="text-xs text-[#F7F4EC]/60">
                      No saved bail applications in Bail Vault yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {savedBails.map((b) => (
                        <button
                          type="button"
                          key={b.id}
                          onClick={() => handlePresentBailInCourt(b)}
                          className="p-2.5 rounded-lg border border-[#C6A463]/20 hover:border-[#C6A463] text-left text-xs text-[#FAF8F3]"
                        >
                          <div className="font-semibold truncate">{b.applicantName}</div>
                          <div className="text-[11px] text-[#DFC792] truncate">{b.bailType}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(selectedExhibits.length > 0 || selectedStatutes.length > 0) && (
                <div className="flex flex-wrap gap-2 items-center text-[11px]">
                  <span className="font-mono text-[#F7F4EC]/60">Attached to next submission:</span>
                  {selectedExhibits.map((ex) => (
                    <button
                      type="button"
                      key={ex}
                      onClick={() => toggleExhibit(ex)}
                      className="px-2 py-0.5 rounded bg-[#13233B] border border-[#C6A463]/40 text-[#DFC792] font-mono"
                    >
                      Exhibit {ex} ×
                    </button>
                  ))}
                  {selectedStatutes.map((st) => (
                    <button
                      type="button"
                      key={st}
                      onClick={() => toggleStatute(st)}
                      className="px-2 py-0.5 rounded bg-emerald-950/40 border border-emerald-400/40 text-emerald-200 font-mono"
                    >
                      {st} ×
                    </button>
                  ))}
                </div>
              )}

              <textarea
                id="court-submission-textarea"
                rows={4}
                value={submissionText}
                onChange={(e) => {
                  setSubmissionText(e.target.value);
                  setCourtError("");
                }}
                placeholder={`Address the Bench as ${activeInterfaceTab}. Click Exhibits (E-1–E-3) or Applicable Statutes in the Case File panel to attach citations...`}
                className="w-full p-4 bg-[#08111F] border border-[#C6A463]/25 rounded-2xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleRunEvaluation}
                  disabled={evaluating}
                  className="px-5 py-3 rounded-xl border border-[#C6A463]/40 bg-[#08111F] hover:border-[#C6A463] disabled:opacity-50 text-xs font-bold uppercase tracking-wider text-[#DFC792] inline-flex items-center gap-2"
                >
                  <Award className="w-4 h-4" aria-hidden="true" />
                  {evaluating ? "Scoring..." : "Conclude & Request Judge Evaluation"}
                </button>

                <button
                  type="button"
                  onClick={handleSubmitAdvocacyTurn}
                  disabled={submittingTurn}
                  className="px-6 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  {submittingTurn ? "Presenting..." : "Submit Argument"}
                </button>
              </div>
            </div>
          )}

          {/* Evaluation & Educational Assessment Report */}
          {evaluating && <LoadingState title="Generating 4-pillar judicial evaluation..." />}
          {evaluation && (
            <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-6 border border-[#C6A463]/40">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C6A463]/20 pb-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                    Judicial Assessment &amp; Educational Order
                  </div>
                  <h3 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#FAF8F3] mt-1">
                    {evaluation.overallScore}/100 · {evaluation.gradeBand}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  {savedToCloud && (
                    <span className="px-3 py-1 rounded-full bg-emerald-950/40 border border-emerald-400/40 text-[11px] text-emerald-200 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Saved to Supabase
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleExportTranscript}
                    className="px-4 py-2 rounded-xl border border-[#C6A463]/35 bg-[#08111F] text-xs font-semibold text-[#DFC792] inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Export Report
                  </button>
                </div>
              </div>

              {/* 4 Required Score Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Legal Reasoning", score: evaluation.legalReasoningScore },
                  { label: "Argument Quality", score: evaluation.argumentQualityScore },
                  { label: "Evidence Usage", score: evaluation.evidenceUsageScore },
                  { label: "Citation Accuracy", score: evaluation.legalCitationAccuracyScore },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="p-4 rounded-2xl bg-[#08111F]/90 border border-[#C6A463]/20 text-center space-y-1"
                  >
                    <div className="text-2xl font-serif-display font-bold text-[#DFC792]">
                      {m.score}%
                    </div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#F7F4EC]/75">
                      {m.label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-2xl bg-[#08111F] border border-[#C6A463]/20 space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                  Judge Feedback
                </div>
                <p className="text-sm text-[#FAF8F3]/90 leading-relaxed">
                  {evaluation.judgeFeedback}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-400/25 space-y-2">
                  <div className="font-mono uppercase text-emerald-300">Strengths</div>
                  <ul className="space-y-1 text-[#F7F4EC]/85 list-disc pl-4">
                    {evaluation.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-400/25 space-y-2">
                  <div className="font-mono uppercase text-amber-300">Areas to Strengthen</div>
                  <ul className="space-y-1 text-[#F7F4EC]/85 list-disc pl-4">
                    {evaluation.weaknesses.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-2xl bg-[#08111F] border border-[#C6A463]/25 space-y-2">
                  <div className="font-mono uppercase text-[#C6A463]">Missed Considerations</div>
                  <ul className="space-y-1 text-[#F7F4EC]/85 list-disc pl-4">
                    {evaluation.missedConsiderations.map((mc, idx) => (
                      <li key={idx}>{mc}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {evaluation.unverifiedCitationsFlagged.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-400/35 text-xs text-rose-200">
                  <strong>Unverified External Citations Flagged:</strong>{" "}
                  {evaluation.unverifiedCitationsFlagged.join(", ")} — Verify against India Code or
                  official court reporters before citing.
                </div>
              )}

              <div className="p-4 rounded-2xl bg-[#0D192B] border border-[#C6A463]/30 space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  Final Educational Assessment
                </div>
                <p className="text-sm text-[#FAF8F3]/90 leading-relaxed">
                  {evaluation.finalEducationalAssessment}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar: Case File, Exhibits & Applicable Statutes */}
        <aside className="lg:col-span-4 space-y-5 min-w-0">
          {/* Case File & Sources */}
          <div className="glass-navy rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                Case File Dossier
              </div>
              <span className="text-[10px] font-mono text-[#DFC792]">
                {activeScenario.isHypothetical ? "Hypothetical" : "Verified"}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <span className="font-mono text-[#F7F4EC]/55">Prosecution/Petitioner: </span>
                <span className="text-[#FAF8F3] font-medium">
                  {activeScenario.parties.prosecutionOrPetitioner}
                </span>
              </div>
              <div>
                <span className="font-mono text-[#F7F4EC]/55">Defence/Respondent: </span>
                <span className="text-[#FAF8F3] font-medium">
                  {activeScenario.parties.defenceOrRespondent}
                </span>
              </div>
            </div>

            <p className="text-xs text-[#F7F4EC]/80 leading-relaxed">{activeScenario.caseFacts}</p>

            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-mono uppercase text-[#C6A463]">Framed Issues</div>
              <ul className="space-y-1 text-xs text-[#F7F4EC]/80 list-disc pl-4">
                {activeScenario.legalIssues.map((iss, idx) => (
                  <li key={idx}>{iss}</li>
                ))}
              </ul>
            </div>

            {activeScenario.sourceLinks.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[#C6A463]/15">
                <div className="text-[11px] font-mono uppercase text-[#C6A463]">
                  Authoritative Sources
                </div>
                {activeScenario.sourceLinks.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-xs text-[#DFC792] hover:underline break-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {src.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Evidence Exhibits (Interactive Citation Attachment) */}
          <div className="glass-navy rounded-2xl p-5 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463] flex items-center gap-1.5">
              <FileText className="w-4 h-4" aria-hidden="true" />
              Evidence Exhibits
            </div>
            <p className="text-[11px] text-[#F7F4EC]/60">
              Select exhibits to cite them directly in your next submission.
            </p>
            <div className="space-y-2.5">
              {activeScenario.evidenceItems.map((ex) => {
                const attached = selectedExhibits.includes(ex.exhibitCode);
                return (
                  <div
                    key={ex.exhibitCode}
                    className={`p-3 rounded-xl border space-y-1.5 ${
                      attached
                        ? "bg-[#13233B] border-[#C6A463]"
                        : "bg-[#08111F] border-[#C6A463]/20"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#FAF8F3]">
                        {ex.exhibitCode}: {ex.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleExhibit(ex.exhibitCode)}
                        className="px-2 py-0.5 rounded border border-[#C6A463]/40 text-[10px] font-mono text-[#DFC792]"
                      >
                        {attached ? "Cited ✓" : "+ Cite"}
                      </button>
                    </div>
                    <p className="text-[11px] text-[#F7F4EC]/75 leading-relaxed">{ex.summary}</p>
                    <div className="text-[10px] font-mono text-[#F7F4EC]/50">{ex.sourceLabel}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Applicable Statutes */}
          <div className="glass-navy rounded-2xl p-5 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463] flex items-center gap-1.5">
              <Users className="w-4 h-4" aria-hidden="true" />
              Applicable Statutes &amp; Precedents
            </div>
            <div className="flex flex-wrap gap-2">
              {activeScenario.applicableStatutes.map((stat) => {
                const cited = selectedStatutes.includes(stat);
                return (
                  <button
                    type="button"
                    key={stat}
                    onClick={() => toggleStatute(stat)}
                    className={`px-3 py-1.5 rounded-xl border text-left text-xs font-mono transition-colors ${
                      cited
                        ? "bg-emerald-950/40 border-emerald-400/50 text-emerald-200"
                        : "bg-[#08111F] border-[#C6A463]/25 text-[#DFC792] hover:border-[#C6A463]"
                    }`}
                  >
                    {cited ? "✓ " : "+ "}
                    {stat}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
