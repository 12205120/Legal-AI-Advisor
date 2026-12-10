"use client";
import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Archive,
  Camera,
  CameraOff,
  Copy,
  Gavel,
  LogOut,
  Mail,
  Mic,
  MicOff,
  Scale,
  Send,
  Users,
  X,
} from "lucide-react";
import { getBailApplications, BailApplication } from "../../../lib/bail_store";
import {
  LegalService,
  ArgumentAnalysis,
  getBackendUrl,
  getBackendWsUrl,
} from "../../../lib/legal_service";
import VRMAvatar from "../../../components/ui/VRMAvatar";
import { EmptyState, ErrorState, LoadingState } from "../../../components/ui/StateDisplay";

interface SpeechRec {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
}

export default function Virtual() {
  const searchParams = useSearchParams();
  const initialSession = searchParams.get("session");
  const urlRole = searchParams.get("role");

  // Pre-court setup states
  const [sessionId, setSessionId] = useState(initialSession || "");
  const [setupPhase, setSetupPhase] = useState(!initialSession);
  const [selectedLaw, setSelectedLaw] = useState("CONSTITUTIONAL LAW");
  const [role, setRole] = useState(urlRole || "Victim");
  const [opponent, setOpponent] = useState("AI Sara");
  const [judge, setJudge] = useState("AI Judge");

  const [showLinkModal, setShowLinkModal] = useState(false);
  const [inviteLink, setInviteLink] = useState("");
  const [inviteRecipient, setInviteRecipient] = useState("");
  const [inviteFeedback, setInviteFeedback] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);

  const hasAutoStarted = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  // In-court states
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [scenario, setScenario] = useState("Awaiting case scenario...");
  const [transcript, setTranscript] = useState<{ role: string; text: string }[]>([]);
  const [saraVideoUrl, setSaraVideoUrl] = useState("");
  const [userMessage, setUserMessage] = useState("");
  const [isLoadingScenario, setIsLoadingScenario] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [isAvatarTalking, setIsAvatarTalking] = useState(false);
  const [liveSubtitleText, setLiveSubtitleText] = useState("");
  const [fullPendingText, setFullPendingText] = useState("");
  const [courtNotice, setCourtNotice] = useState("");

  // Bail presentation
  const [showBailPanel, setShowBailPanel] = useState(false);
  const [savedBails, setSavedBails] = useState<BailApplication[]>([]);
  const [presentingBailId, setPresentingBailId] = useState<string | null>(null);

  // Analysis
  const [analysis, setAnalysis] = useState<ArgumentAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRec | null>(null);
  const saraAudioRef = useRef<HTMLAudioElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Lip-sync Typewriter Effect
  useEffect(() => {
    if (!fullPendingText) return;
    let i = 0;
    const chars = fullPendingText.split("");
    setLiveSubtitleText("");
    setIsAvatarTalking(true);
    const interval = setInterval(() => {
      if (i < chars.length) {
        setLiveSubtitleText((prev) => prev + chars[i]);
        i++;
      } else {
        clearInterval(interval);
        setIsAvatarTalking(false);
      }
    }, 45);
    return () => clearInterval(interval);
  }, [fullPendingText]);

  const speakOffline = (text: string) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);

      const setVoiceAndSpeak = () => {
        const voices = window.speechSynthesis.getVoices();
        utterance.voice =
          voices.find(
            (v) =>
              (v.lang.includes("en-IN") || v.lang.includes("hi-IN")) &&
              (v.name.includes("Female") ||
                v.name.includes("Heera") ||
                v.name.includes("Neerja") ||
                v.name.includes("Kajal"))
          ) ||
          voices.find(
            (v) =>
              v.name.includes("Female") ||
              v.name.includes("female") ||
              v.name.includes("Samantha") ||
              v.name.includes("Zira")
          ) ||
          voices[0] ||
          null;
        utterance.pitch = 1.15;
        utterance.rate = 0.96;
        utterance.onstart = () => setFullPendingText(text);
        utterance.onend = () => setIsAvatarTalking(false);
        utterance.onerror = () => setIsAvatarTalking(false);
        window.speechSynthesis.speak(utterance);
      };

      if (window.speechSynthesis.getVoices().length === 0) {
        window.speechSynthesis.onvoiceschanged = setVoiceAndSpeak;
      } else {
        setVoiceAndSpeak();
      }
    } else {
      setFullPendingText(text);
    }
  };

  const indianLaws = [
    "CONSTITUTIONAL LAW",
    "CRIMINAL LAW (IPC/BNS)",
    "CODE OF CRIMINAL PROCEDURE (CrPC/BNSS)",
    "INDIAN EVIDENCE ACT (IEA/BSA)",
    "CORPORATE & COMPANIES ACT",
    "FAMILY & PERSONAL LAWS",
    "CYBER & IT ACT",
    "CONTRACT & PROPERTY LAW",
  ];

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  const startCourtSession = async (overrideSessionId?: string) => {
    setShowLinkModal(false);
    setSetupPhase(false);
    setCourtNotice("");
    setSavedBails(getBailApplications());

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (SpeechRecognitionCtor) {
      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-IN";
      recognition.onresult = (event) => {
        let finalTranscript = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setUserMessage((prev) => (prev + " " + finalTranscript).trim());
        }
      };
      recognition.onerror = () => setMicOn(false);
      recognitionRef.current = recognition;
    }

    setTranscript([
      { role: "SYSTEM", text: `Case proceedings under ${selectedLaw}` },
      {
        role: judge,
        text: `The court is now in session. We will hear the matter regarding ${selectedLaw}. Advocates, you may proceed with opening statements.`,
      },
    ]);

    const wsUrl = getBackendWsUrl();
    const activeSessionId =
      overrideSessionId || sessionId || `session_${Math.random().toString(36).substring(2, 9)}`;
    if (!sessionId) setSessionId(activeSessionId);

    try {
      const ws = new WebSocket(`${wsUrl}/ws/legal_debate/${activeSessionId}`);
      ws.onopen = () => {
        ws.send(JSON.stringify({ setup: true, scenario, role }));
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.message) {
            const senderLabel =
              data.sender_role || (role === "Accused" ? "Public Prosecutor" : "Defense Counsel");
            setTranscript((prev) => [...prev, { role: senderLabel, text: data.message }]);
            speakOffline(data.message);
          } else if (data.query) {
            const senderLabel =
              data.role || (role === "Accused" ? "Public Prosecutor" : "Defense Counsel");
            setTranscript((prev) => [...prev, { role: senderLabel, text: data.query }]);
            speakOffline(data.query);
          }
          if (data.url) setSaraVideoUrl(data.url);
        } catch (err) {
          console.error(err);
        }
      };
      wsRef.current = ws;
    } catch {
      setCourtNotice("WebSocket room unavailable; continuing with local courtroom simulation.");
    }
  };

  useEffect(() => {
    if (initialSession && !hasAutoStarted.current) {
      hasAutoStarted.current = true;
      setTimeout(() => startCourtSession(initialSession), 350);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSession]);

  const handleEnterCourt = () => {
    const activeSessionId = sessionId || `session_${Math.random().toString(36).substring(2, 9)}`;
    if (!sessionId) setSessionId(activeSessionId);

    if (opponent === "Human" || judge === "Human") {
      const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3005";
      setInviteLink(`${origin}/?session=${activeSessionId}&mode=court`);
      setInviteFeedback("");
      setShowLinkModal(true);
    } else {
      startCourtSession(activeSessionId);
    }
  };

  useEffect(() => {
    return () => {
      wsRef.current?.close();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  // Fetch Scenario on Law Change
  useEffect(() => {
    if (!setupPhase) return;
    const fetchScenario = async () => {
      setIsLoadingScenario(true);
      setScenario("Generating case brief...");
      try {
        const res = await fetch(`${getBackendUrl()}/generate_scenario`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ law: selectedLaw }),
        });
        if (!res.ok) throw new Error("Backend unavailable");
        const data = await res.json();
        if (data.summary) {
          setScenario(
            `${data.caseTitle ? data.caseTitle + " · " : ""}${data.summary}${
              data.prosecution ? "\n\nProsecution: " + data.prosecution : ""
            }${data.defense ? "\nDefense: " + data.defense : ""}`
          );
        } else {
          throw new Error(data.error || "Scenario generation failed");
        }
      } catch {
        setScenario(
          `In re: Contested Dispute under ${selectedLaw} — Bench Simulation.\n` +
            `Facts: A dispute has been placed before the Court involving statutory compliance, admissibility of electronic records under BSA Section 63, and procedural safeguards under BNSS 2023. Counsel may proceed with opening submissions.`
        );
      }
      setIsLoadingScenario(false);
    };
    fetchScenario();
  }, [selectedLaw, setupPhase]);

  useEffect(() => {
    if (!setupPhase && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ setup: true, scenario, role }));
    }
  }, [scenario, role, setupPhase]);

  useEffect(() => {
    if (cameraOn) {
      navigator.mediaDevices
        .getUserMedia({ video: true })
        .then((stream) => {
          streamRef.current = stream;
          if (videoRef.current) videoRef.current.srcObject = stream;
        })
        .catch(() => {
          setCameraOn(false);
          setCourtNotice("Camera access denied or unavailable in this browser.");
        });
    } else {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, [cameraOn]);

  useEffect(() => {
    if (micOn && recognitionRef.current) {
      try {
        recognitionRef.current.start();
      } catch {
        // Ignore already-started errors
      }
    } else if (!micOn && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }, [micOn]);

  const sendMessage = () => {
    if (!userMessage.trim()) return;
    setTranscript((prev) => [...prev, { role: "YOU", text: userMessage }]);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ query: userMessage, role, opponent }));
    } else {
      const opponentLabel = role === "Accused" ? "Public Prosecutor" : "Defense Counsel";
      const localReply = `Milord, I formally object to my learned friend's submission. Under ${selectedLaw}, the evidentiary burden under BSA Section 63 and BNSS procedural safeguards has not been satisfied.`;
      setTimeout(() => {
        setTranscript((prev) => [...prev, { role: opponentLabel, text: localReply }]);
        speakOffline(localReply);
      }, 1000);
      setTimeout(() => {
        const judgeMsg = `Objection noted. Counsel, anchor your next submission to the facts outlined in the ${selectedLaw} record.`;
        setTranscript((prev) => [...prev, { role: judge, text: judgeMsg }]);
      }, 3600);
    }
    setUserMessage("");
  };

  const presentBail = (bail: BailApplication) => {
    setTranscript((prev) => [
      ...prev,
      { role: "YOU", text: `Presenting Bail Application for ${bail.applicantName} (${bail.bailType})` },
    ]);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          query: `I am formally presenting a bail application to the court:\n${bail.reason}\n\nThe full bail application has been filed under ${bail.bailType}. Grounds include: ${bail.caseDescription.substring(0, 200)}. Please respond as ${
            role === "Accused" ? "Public Prosecutor opposing this bail" : "Defense Counsel supporting this bail"
          }.`,
        })
      );
    } else {
      const opponentLabel = role === "Accused" ? "Public Prosecutor" : "Defense Counsel";
      const localReply =
        "Milord, we oppose this bail application unless strict conditions and sureties under BNSS Section 480 are imposed.";
      setTimeout(() => {
        setTranscript((prev) => [...prev, { role: opponentLabel, text: localReply }]);
        speakOffline(localReply);
      }, 1000);
      setTimeout(() => {
        const judgeMsg =
          "Bail application taken on record. Conditional relief may be considered subject to BNSS Section 480/482 compliance.";
        setTranscript((prev) => [...prev, { role: judge, text: judgeMsg }]);
      }, 3600);
    }
    setPresentingBailId(bail.id);
    setShowBailPanel(false);
  };

  const runJudicialAnalysis = async () => {
    const pros = transcript
      .filter((t) => t.role.includes("Prosecutor") || (role === "Victim" && t.role === "YOU"))
      .map((t) => t.text)
      .join("\n");
    const def = transcript
      .filter((t) => t.role.includes("Defense") || (role === "Accused" && t.role === "YOU"))
      .map((t) => t.text)
      .join("\n");

    setIsAnalyzing(true);
    try {
      const result = await LegalService.analyzeArguments(pros, def, scenario);
      if (result) {
        setAnalysis(result);
      } else {
        setCourtNotice("Could not fetch bench analysis from the backend engine.");
      }
    } catch {
      setCourtNotice("Bench analysis request encountered an error.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // ── SETUP PHASE ──
  if (setupPhase) {
    return (
      <div className="flex items-center justify-center py-4 animate-in">
        <div className="glass-navy rounded-3xl p-6 sm:p-10 w-full max-w-2xl space-y-6">
          <div className="text-center space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#C6A463]">
              BNSS Advocacy Bench · Session Setup
            </div>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3]">
              Configure Virtual Courtroom
            </h2>
          </div>

          <div className="space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="virtual-law-select"
                className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Statutory Law Focus
              </label>
              <select
                id="virtual-law-select"
                value={selectedLaw}
                onChange={(e) => setSelectedLaw(e.target.value)}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl p-3.5 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
              >
                {indianLaws.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-[#08111F] border border-[#C6A463]/25 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                <span>Case Brief Preview</span>
                {isLoadingScenario && <span className="animate-pulse">Loading brief...</span>}
              </div>
              {isLoadingScenario ? (
                <LoadingState
                  title="Preparing Courtroom Scenario"
                  subtitle="Retrieving statutory context and factual brief..."
                />
              ) : (
                <div className="text-xs sm:text-sm text-[#F7F4EC]/80 leading-relaxed max-h-36 overflow-y-auto pr-2 whitespace-pre-line">
                  {scenario}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                  Your Counsel Role
                </div>
                <div className="flex rounded-xl overflow-hidden border border-[#C6A463]/25">
                  {["Victim", "Accused"].map((r) => (
                    <button
                      type="button"
                      key={r}
                      onClick={() => setRole(r)}
                      className={`flex-1 py-3 text-xs font-semibold transition-colors ${
                        role === r
                          ? "bg-[#C6A463] text-[#08111F]"
                          : "bg-[#08111F] text-[#F7F4EC]/70 hover:bg-[#13233B]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                  Opposing Counsel
                </div>
                <div className="flex rounded-xl overflow-hidden border border-[#C6A463]/25">
                  {["AI Sara", "Human"].map((o) => (
                    <button
                      type="button"
                      key={o}
                      onClick={() => setOpponent(o)}
                      className={`flex-1 py-3 text-xs font-semibold transition-colors ${
                        opponent === o
                          ? "bg-[#C6A463] text-[#08111F]"
                          : "bg-[#08111F] text-[#F7F4EC]/70 hover:bg-[#13233B]"
                      }`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase tracking-wider text-[#C6A463]">
                Presiding Judge
              </div>
              <div className="flex rounded-xl overflow-hidden border border-[#C6A463]/25">
                {["AI Judge", "Human"].map((j) => (
                  <button
                    type="button"
                    key={j}
                    onClick={() => setJudge(j)}
                    className={`flex-1 py-3 text-xs font-semibold transition-colors ${
                      judge === j
                        ? "bg-[#C6A463] text-[#08111F]"
                        : "bg-[#08111F] text-[#F7F4EC]/70 hover:bg-[#13233B]"
                    }`}
                  >
                    {j}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleEnterCourt}
              className="w-full py-4 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2"
            >
              <Scale className="w-4 h-4" aria-hidden="true" />
              Enter BNSS Courtroom
            </button>
          </div>
        </div>

        {/* Invite Modal */}
        <AnimatePresence>
          {showLinkModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm px-4"
            >
              <div className="glass-navy rounded-3xl p-7 max-w-md w-full space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                    Invite Courtroom Participants
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowLinkModal(false)}
                    aria-label="Close invite modal"
                    className="p-1.5 rounded-lg text-[#F7F4EC]/60 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-[#F7F4EC]/70 leading-relaxed">
                  Share the session link directly or dispatch an email invitation to human peers.
                </p>

                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-[#08111F] border border-[#C6A463]/25 space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                      1. Direct Session Link
                    </div>
                    <div className="flex gap-2">
                      <div className="bg-[#060D18] p-2 rounded-lg flex-1 border border-white/10 text-[#DFC792] text-xs truncate select-all">
                        {inviteLink}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(inviteLink);
                          setCopiedInvite(true);
                          setTimeout(() => setCopiedInvite(false), 2000);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#C6A463]/35 text-xs text-[#FAF8F3] hover:bg-[#13233B] inline-flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        {copiedInvite ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#08111F] border border-[#C6A463]/25 space-y-2">
                    <label
                      htmlFor="lawyer_id_input"
                      className="block text-[10px] font-mono uppercase tracking-wider text-[#C6A463]"
                    >
                      2. Send Email Invite
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="lawyer_id_input"
                        type="text"
                        value={inviteRecipient}
                        onChange={(e) => setInviteRecipient(e.target.value)}
                        placeholder="advocate@example.com"
                        className="flex-1 bg-[#060D18] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!inviteRecipient.trim()) {
                            setInviteFeedback("Enter an email address or participant ID first.");
                            return;
                          }
                          try {
                            const res = await fetch("/api/court/invite", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                recipient: inviteRecipient.trim(),
                                inviteLink,
                                selectedLaw,
                                sessionId,
                              }),
                            });
                            const data = await res.json();
                            setInviteFeedback(data.message || data.error || "Invite processed.");
                          } catch {
                            setInviteFeedback("Could not send email. Please copy the link above.");
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#C6A463]/20 hover:bg-[#C6A463]/35 border border-[#C6A463]/40 text-[#DFC792] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                        Send
                      </button>
                    </div>
                    {inviteFeedback && (
                      <p className="text-[11px] text-[#DFC792] pt-1">{inviteFeedback}</p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => startCourtSession(sessionId)}
                  className="w-full py-3.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider"
                >
                  Start Hearing Session
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ── IN-COURT PHASE ──
  return (
    <div className="flex flex-col space-y-4 animate-in">
      <audio ref={saraAudioRef} className="hidden" />

      {/* Header */}
      <div className="glass-navy rounded-2xl px-4 sm:px-6 py-3.5 flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C6A463] font-semibold">
            Live BNSS Hearing · {selectedLaw}
          </span>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          {role !== "Judge" && role !== "Audience" && (
            <button
              type="button"
              onClick={() => {
                setSavedBails(getBailApplications());
                setShowBailPanel(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#13233B] hover:bg-[#192F4E] border border-[#C6A463]/35 text-[#FAF8F3] text-xs font-semibold"
            >
              <Archive className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
              Present Bail
              {savedBails.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#C6A463] text-[#08111F] text-[10px] font-bold">
                  {savedBails.length}
                </span>
              )}
            </button>
          )}

          {role !== "Audience" && (
            <button
              type="button"
              onClick={() => {
                const audienceLink = `${window.location.origin}/?session=${sessionId || "pending"}&mode=court&role=Audience`;
                navigator.clipboard.writeText(audienceLink);
                setCourtNotice("Public Spectator link copied to clipboard.");
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C6A463]/25 bg-[#08111F] hover:border-[#C6A463]/50 text-[#F7F4EC]/80 text-xs font-medium"
            >
              <Users className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
              Spectator Link
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSubtitles(!showSubtitles)}
            className={`text-[11px] font-mono px-3 py-2 rounded-xl border transition-colors ${
              showSubtitles
                ? "bg-[#C6A463]/20 border-[#C6A463]/50 text-[#DFC792]"
                : "bg-[#08111F] border-white/10 text-[#F7F4EC]/50"
            }`}
          >
            {showSubtitles ? "Subtitles On" : "Subtitles Off"}
          </button>

          <button
            type="button"
            onClick={() => {
              setSetupPhase(true);
              wsRef.current?.close();
              setSaraVideoUrl("");
              setCameraOn(false);
              setMicOn(false);
              setPresentingBailId(null);
              setIsAvatarTalking(false);
              if ("speechSynthesis" in window) window.speechSynthesis.cancel();
            }}
            className="inline-flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl border border-rose-400/30 bg-rose-950/20 text-rose-200 hover:bg-rose-950/40"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Leave Bench
          </button>
        </div>
      </div>

      {courtNotice && (
        <ErrorState
          title="Courtroom Notice"
          message={courtNotice}
          onRetry={() => setCourtNotice("")}
        />
      )}

      {/* Bail Panel Drawer */}
      <AnimatePresence>
        {showBailPanel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm"
            onClick={() => setShowBailPanel(false)}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="w-full max-w-3xl bg-[#08111F] border-t border-[#C6A463]/35 rounded-t-3xl p-6 sm:p-8 max-h-[65vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                  Saved BNSS Bail Petitions
                </h3>
                <button
                  type="button"
                  onClick={() => setShowBailPanel(false)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-[#C6A463]/25 text-[#F7F4EC]/70 hover:text-white"
                >
                  Close
                </button>
              </div>

              {savedBails.length === 0 ? (
                <EmptyState
                  icon={<Archive className="w-5 h-5" aria-hidden="true" />}
                  title="No Saved Petitions"
                  description="Draft and save a bail petition in the Bail Drafter module to present it here."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {savedBails.map((bail) => (
                    <div
                      key={bail.id}
                      className={`p-5 rounded-2xl border space-y-3 ${
                        presentingBailId === bail.id
                          ? "border-emerald-400/50 bg-emerald-950/20"
                          : "border-[#C6A463]/25 bg-[#0D192B]"
                      }`}
                    >
                      <div>
                        <div className="font-semibold text-sm text-[#DFC792]">
                          {bail.applicantName}
                        </div>
                        <div className="text-xs text-[#F7F4EC]/70 mt-0.5">{bail.bailType}</div>
                        <p className="text-xs text-[#F7F4EC]/60 mt-2 line-clamp-2">{bail.reason}</p>
                      </div>
                      {presentingBailId === bail.id ? (
                        <div className="px-3 py-1.5 rounded-lg bg-emerald-950/40 text-emerald-300 text-xs text-center font-semibold">
                          ✓ Presented to Bench
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => presentBail(bail)}
                          className="w-full py-2.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider"
                        >
                          Present to Court
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Court Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 min-h-[600px] lg:h-[74vh]">
        {/* LEFT — USER ADVOCATE */}
        {role !== "Judge" && role !== "Audience" && (
          <div className="lg:col-span-1 glass-navy rounded-3xl overflow-hidden flex flex-col min-h-[420px]">
            <div className="px-4 py-3 border-b border-[#C6A463]/15 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                  Counsel
                </div>
                <div className="text-xs font-bold text-[#FAF8F3] uppercase">{role}</div>
              </div>
              {cameraOn && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-950/50 border border-emerald-400/40 text-[10px] font-mono text-emerald-300">
                  Camera Live
                </span>
              )}
            </div>

            <div className="flex-1 bg-[#060D18] flex items-center justify-center relative min-h-[180px] overflow-hidden">
              {cameraOn ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="text-center space-y-2 p-4">
                  <div className="w-16 h-16 rounded-full border border-[#C6A463]/30 bg-[#0D192B] flex items-center justify-center mx-auto text-[#C6A463]">
                    <Scale className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div className="text-[11px] text-[#F7F4EC]/50">Camera Off</div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-[#C6A463]/15 flex gap-2">
              <button
                type="button"
                onClick={() => setCameraOn(!cameraOn)}
                aria-label={cameraOn ? "Turn off camera" : "Turn on camera"}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-medium ${
                  cameraOn
                    ? "bg-[#C6A463]/20 border-[#C6A463] text-[#DFC792]"
                    : "bg-[#08111F] border-[#C6A463]/20 text-[#F7F4EC]/70"
                }`}
              >
                {cameraOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
                <span>{cameraOn ? "Cam On" : "Cam"}</span>
              </button>
              <button
                type="button"
                onClick={() => setMicOn(!micOn)}
                aria-label={micOn ? "Stop dictation" : "Start dictation"}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-medium ${
                  micOn
                    ? "bg-[#C6A463]/20 border-[#C6A463] text-[#DFC792]"
                    : "bg-[#08111F] border-[#C6A463]/20 text-[#F7F4EC]/70"
                }`}
              >
                {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{micOn ? "Listening" : "Dictate"}</span>
              </button>
            </div>

            <div className="p-3 pt-0 space-y-2">
              <label htmlFor="court-submission-input" className="sr-only">
                Type your courtroom argument
              </label>
              <textarea
                id="court-submission-input"
                value={userMessage}
                onChange={(e) => setUserMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Type your submission... (Enter to present)"
                className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-3 py-2.5 text-xs sm:text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463] resize-none h-20"
              />
              <button
                type="button"
                onClick={sendMessage}
                className="w-full py-2.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Present Argument
              </button>
            </div>
          </div>
        )}

        {/* MIDDLE — JUDGE + TRANSCRIPT */}
        <div
          className={`flex flex-col gap-4 min-h-[460px] lg:h-full overflow-hidden ${
            role === "Judge" || role === "Audience" ? "lg:col-span-3" : "lg:col-span-2"
          }`}
        >
          <div className="glass-navy rounded-2xl p-4 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#C6A463]/15 border border-[#C6A463]/35 flex items-center justify-center text-[#C6A463]">
                <Gavel className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                  Presiding Bench
                </div>
                <div className="text-sm font-semibold text-[#FAF8F3]">{judge}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={runJudicialAnalysis}
              disabled={isAnalyzing}
              className="px-3.5 py-2 rounded-xl border border-[#C6A463]/35 bg-[#08111F] hover:bg-[#13233B] text-[#DFC792] text-xs font-semibold disabled:opacity-50"
            >
              {isAnalyzing ? "Evaluating..." : "Judge's Deep Analysis"}
            </button>
          </div>

          <div className="flex-1 glass-navy rounded-3xl p-5 flex flex-col overflow-hidden relative">
            <div className="mb-3 pb-3 border-b border-[#C6A463]/15 text-xs text-[#F7F4EC]/75 leading-relaxed max-h-24 overflow-y-auto pr-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463] mb-1">
                Case Scenario Record
              </div>
              <span className="whitespace-pre-line">{scenario}</span>
            </div>

            {analysis && (
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                className="absolute inset-0 z-40 bg-[#08111F]/96 backdrop-blur-xl p-6 rounded-3xl border border-[#C6A463]/35 overflow-y-auto space-y-5"
              >
                <div className="flex justify-between items-center">
                  <h3 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                    Bench Analysis Report
                  </h3>
                  <button
                    type="button"
                    onClick={() => setAnalysis(null)}
                    aria-label="Close analysis report"
                    className="p-1.5 rounded-lg text-[#F7F4EC]/60 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-[#0D192B] border border-[#C6A463]/25">
                    <div className="text-[10px] font-mono uppercase text-[#C6A463]">
                      Prosecution Strength
                    </div>
                    <div className="font-serif-display text-3xl font-bold text-[#FAF8F3] mt-1">
                      {analysis.prosecutionStrength}/10
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#0D192B] border border-[#C6A463]/25">
                    <div className="text-[10px] font-mono uppercase text-[#DFC792]">
                      Defense Strength
                    </div>
                    <div className="font-serif-display text-3xl font-bold text-[#FAF8F3] mt-1">
                      {analysis.defenseStrength}/10
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-wider text-[#C6A463] mb-1.5">
                      Judicial Reasoning
                    </h4>
                    <p className="text-sm text-[#F7F4EC]/85 leading-relaxed border-l-2 border-[#C6A463] pl-4">
                      {analysis.benchOpinion}
                    </p>
                  </div>
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-wider text-[#C6A463] mb-1.5">
                      Evidentiary &amp; Procedural Points
                    </h4>
                    <ul className="list-disc list-inside text-xs text-[#F7F4EC]/75 space-y-1">
                      {analysis.contradictions.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-xs font-mono uppercase tracking-wider text-[#C6A463] mb-1.5">
                      Authorities Cited
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {analysis.legalPrecedents.map((p, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-full bg-[#0D192B] border border-[#C6A463]/25 text-[11px] font-mono text-[#DFC792]"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {transcript.map((line, i) => (
                <div
                  key={i}
                  className={`flex flex-col ${line.role === "YOU" ? "items-end" : "items-start"}`}
                >
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463] mb-1">
                    {line.role}
                  </span>
                  <div
                    className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed max-w-[88%] ${
                      line.role === "YOU"
                        ? "bg-[#C6A463]/18 text-[#FAF8F3] border border-[#C6A463]/35 rounded-tr-sm"
                        : line.role === judge || line.role === "SYSTEM"
                        ? "bg-[#08111F] text-[#DFC792] border border-[#C6A463]/25 rounded-tl-sm italic"
                        : "bg-[#13233B] text-[#F7F4EC]/90 border border-white/10 rounded-tl-sm"
                    }`}
                  >
                    {line.text}
                  </div>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          </div>
        </div>

        {/* RIGHT — OPPOSING COUNSEL (3D VRM AVATAR) */}
        <div className="lg:col-span-1 glass-navy rounded-3xl overflow-hidden relative flex flex-col min-h-[360px]">
          <div className="px-4 py-3 border-b border-[#C6A463]/15 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                Opposition
              </div>
              <div className="text-xs font-bold text-[#FAF8F3] uppercase">
                {role === "Accused" ? "Public Prosecutor" : "Defense Counsel"}
              </div>
            </div>
            <span className="text-[10px] font-mono text-[#DFC792]">
              {opponent === "AI Sara" ? "AI Sara" : "Peer Mode"}
            </span>
          </div>

          <div className="flex-1 bg-[#060D18] flex items-center justify-center relative min-h-[280px]">
            {opponent === "AI Sara" ? (
              <>
                {saraVideoUrl ? (
                  <video
                    src={saraVideoUrl}
                    autoPlay
                    className="w-full h-full object-cover"
                    onPlay={() => setIsAvatarTalking(true)}
                    onEnded={() => setIsAvatarTalking(false)}
                    onPause={() => setIsAvatarTalking(false)}
                  />
                ) : (
                  <div className="w-full h-full relative overflow-hidden">
                    <VRMAvatar isTalking={isAvatarTalking} vrmUrl="/sara.vrm" />
                  </div>
                )}

                {showSubtitles && liveSubtitleText && !saraVideoUrl && (
                  <div className="absolute bottom-12 left-3 right-3 z-30">
                    <div className="bg-[#08111F]/90 px-3.5 py-2 rounded-xl border border-[#C6A463]/35 text-[#FAF8F3] text-xs text-center backdrop-blur-md">
                      {liveSubtitleText}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                title="Awaiting Peer Counsel"
                description="Share the session invite link to debate live with a human participant."
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
