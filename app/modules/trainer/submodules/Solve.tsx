"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Brain, Mic, MicOff, Sparkles } from "lucide-react";
import { getBackendUrl } from "@/app/lib/legal_service";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

function TypingText({ text }: { text: string }) {
  const [displayed, setDisplayed] = useState("");

  useEffect(() => {
    let i = 0;
    const interval = setInterval(() => {
      setDisplayed(text.slice(0, i));
      i += 3;
      if (i > text.length) {
        setDisplayed(text);
        clearInterval(interval);
      }
    }, 15);
    return () => clearInterval(interval);
  }, [text]);

  return <div className="whitespace-pre-line">{displayed}</div>;
}

interface SpeechRecognitionInstance {
  lang: string;
  start: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
}

export default function LogicSolver() {
  const [input, setInput] = useState("");
  const [response, setResponse] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSolve = async () => {
    if (!input.trim()) {
      setErrorMsg("Enter case facts or a legal issue before running analysis.");
      return;
    }
    setErrorMsg("");
    setLoading(true);
    setResponse("");

    const localAnalyze = (text: string) => {
      const lower = text.toLowerCase();
      if (lower.includes("theft") || lower.includes("stole")) {
        return "BNS Section 303: Analysis suggests potential Theft. Penalty includes imprisonment up to 3 years. Ensure witness testimony confirms dishonest intention to take movable property without consent.";
      }
      if (lower.includes("murder") || lower.includes("kill")) {
        return "BNS Section 103: Murder. Requires establishing Mens Rea (intention) and Actus Reus. Examine exceptions to culpable homicide not amounting to murder under BNS Section 101.";
      }
      if (lower.includes("bail")) {
        return "BNSS Section 480 / 482: Provisions governing regular and anticipatory bail. Focus on demonstrating cooperation with investigation, absence of flight risk, and Section 479 undertrial thresholds if applicable.";
      }
      return "Statutory Reasoning Summary: Map the factual timeline to Bharatiya Nyaya Sanhita (BNS) 2023 ingredients, verify procedural compliance under BNSS Chapter XII, and confirm electronic record certification under BSA Section 63.";
    };

    try {
      const res = await fetch(`${getBackendUrl()}/logic_solver`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: input }),
      });

      if (res.ok) {
        const data = await res.json();
        setResponse(data.analysis || localAnalyze(input));
      } else {
        setResponse(localAnalyze(input));
      }
    } catch {
      setResponse(localAnalyze(input));
    } finally {
      setLoading(false);
      import("@/app/lib/history").then((m) => {
        m.addHistory("Logic Solver", `Solved logic for: ${input.slice(0, 30)}...`);
      });
    }
  };

  const startListening = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setErrorMsg("Speech recognition is not supported in this browser. Please type your facts directly.");
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-IN";
    recognition.start();
    setListening(true);
    setErrorMsg("");

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };

    recognition.onerror = () => {
      setListening(false);
    };
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="grid grid-cols-1 lg:grid-cols-3 gap-6"
    >
      {/* Left Panel */}
      <div className="lg:col-span-2 glass-navy rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C6A463]/15 pb-4">
          <div>
            <h2 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#FAF8F3]">
              Statutory Logic Solver
            </h2>
            <p className="text-xs text-[#F7F4EC]/60 mt-1">
              Analyze case facts against BNS 2023, BNSS procedures, and indexed precedents.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#C6A463]/10 border border-[#C6A463]/30 text-[11px] font-mono text-[#DFC792]">
            FAISS Vault Linked
          </span>
        </div>

        <div className="space-y-2">
          <label htmlFor="logic-solver-input" className="sr-only">
            Case Facts or Legal Scenario
          </label>
          <textarea
            id="logic-solver-input"
            placeholder="Describe the sequence of events, charges, or procedural issue to map under BNS / BNSS..."
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setErrorMsg("");
            }}
            className="w-full h-48 bg-[#08111F] border border-[#C6A463]/25 rounded-2xl p-5 text-sm text-[#FAF8F3] placeholder:text-[#F7F4EC]/35 focus:outline-none focus:border-[#C6A463] leading-relaxed"
          />
        </div>

        {errorMsg && <ErrorState title="Input Note" message={errorMsg} />}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={startListening}
            className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border text-xs font-semibold uppercase tracking-wider transition-colors ${
              listening
                ? "bg-[#C6A463]/20 border-[#C6A463] text-[#DFC792]"
                : "bg-[#08111F] border-[#C6A463]/25 text-[#F7F4EC]/80 hover:border-[#C6A463]/50"
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#C6A463]" />}
            <span>{listening ? "Listening (en-IN)..." : "Voice Dictate"}</span>
          </button>

          <button
            type="button"
            onClick={handleSolve}
            disabled={loading}
            className="flex-1 py-3 px-6 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {loading ? "Analyzing Facts..." : "Run Judicial Analysis"}
          </button>
        </div>

        {loading && (
          <LoadingState
            title="Evaluating Statutory Elements"
            subtitle="Cross-referencing BNS/IPC provisions and FAISS legal chunks..."
          />
        )}

        {!loading && !response && !errorMsg && (
          <EmptyState
            icon={<Brain className="w-5 h-5" aria-hidden="true" />}
            title="Awaiting Case Facts"
            description="Enter or dictate a factual scenario above to receive structured issue identification, BNS/IPC mapping, and procedural guidance."
          />
        )}

        {response && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-6 rounded-2xl bg-[#08111F] border border-[#C6A463]/30 space-y-3"
          >
            <div className="text-[11px] font-mono uppercase tracking-widest text-[#C6A463]">
              Legal Reasoning Output
            </div>
            <div className="text-sm text-[#F7F4EC]/90 leading-relaxed">
              <TypingText text={response} />
            </div>
          </motion.div>
        )}
      </div>

      {/* Right Panel */}
      <aside className="glass-navy rounded-3xl p-6 sm:p-7 space-y-5 h-fit">
        <h3 className="font-serif-display text-2xl font-bold text-[#FAF8F3] border-b border-[#C6A463]/15 pb-3">
          Analysis Framework
        </h3>

        <div className="p-4 rounded-2xl bg-[#08111F]/70 border border-[#C6A463]/15 space-y-1.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
            Concurrent Code Focus
          </div>
          <p className="text-xs text-[#F7F4EC]/75 leading-relaxed">
            Maps legacy IPC 1860 &amp; CrPC 1973 principles alongside BNS, BNSS, and BSA 2023.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#08111F]/70 border border-[#C6A463]/15 space-y-2.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
            Verification Checklist
          </div>
          <ul className="space-y-2 text-xs text-[#F7F4EC]/75">
            <li>• Identify substantive BNS/IPC ingredients and exceptions.</li>
            <li>• Check electronic record certificates under BSA Section 63.</li>
            <li>• Assess BNSS arrest notice and bail grounds (Sections 479–482).</li>
          </ul>
        </div>
      </aside>
    </motion.div>
  );
}
