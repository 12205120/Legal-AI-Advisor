"use client";
import { useState } from "react";
import { CheckCircle2, ExternalLink, GraduationCap, XCircle, Zap } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

interface AssessmentReference {
  title: string;
  sectionOrCitation: string;
  sourceUrl: string;
}

interface QuestionData {
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  verifiedReferences?: AssessmentReference[];
  disclaimer?: string;
  error?: string;
}

export default function Assessment() {
  const [law, setLaw] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [loading, setLoading] = useState(false);
  const [questionData, setQuestionData] = useState<QuestionData | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [validationError, setValidationError] = useState("");

  const generateQuestion = async () => {
    if (!law || !difficulty) {
      setValidationError("Please select both a legal domain and a difficulty level.");
      return;
    }

    setValidationError("");
    setLoading(true);
    setQuestionData(null);
    setSelectedOption(null);
    setIsCorrect(null);

    try {
      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(15000)
          : undefined;
      const res = await fetch("/api/trainer/assessment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ law, difficulty }),
        signal,
      });
      const data = await res.json();
      if (!res.ok || data?.status === "error" || data?.status === "invalid_input" || data?.error) {
        setQuestionData({
          question: "",
          options: [],
          correctAnswer: "",
          explanation: "",
          error: data?.error || "Unable to generate a verified assessment question.",
        });
      } else {
        setQuestionData({
          question: data.question,
          options: data.options,
          correctAnswer: data.correctAnswer,
          explanation: data.explanation,
          verifiedReferences: Array.isArray(data.verifiedReferences)
            ? data.verifiedReferences
            : [],
          disclaimer: typeof data.disclaimer === "string" ? data.disclaimer : undefined,
        });
        import("@/app/lib/history").then((m) => {
          m.addHistory("Assessment", `Completed ${difficulty} assessment on ${law}`);
        });
      }
    } catch {
      setQuestionData({
        question: "",
        options: [],
        correctAnswer: "",
        explanation: "",
        error: "Unable to connect to the server Assessment Engine. Please retry.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOptionSelect = (option: string) => {
    if (selectedOption || !questionData) return;
    setSelectedOption(option);
    setIsCorrect(option === questionData.correctAnswer);
  };

  return (
    <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-8 animate-in">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C6A463]/15 pb-5">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C6A463]">
            21 Indian Legal Acts · Doctrinal Testing
          </div>
          <h2 className="font-serif-display text-2xl sm:text-3xl font-bold text-[#FAF8F3] mt-1">
            Judicial Assessment Interface
          </h2>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#08111F] border border-[#C6A463]/25 text-[11px] font-mono text-[#DFC792]">
          MCQ &amp; Reasoning
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-2">
          <label
            htmlFor="assessment-law-select"
            className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
          >
            Legal Domain (21 Acts)
          </label>
          <select
            id="assessment-law-select"
            onChange={(e) => {
              setLaw(e.target.value);
              setValidationError("");
            }}
            className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
            value={law}
          >
            <option value="" disabled>Select Legal Domain</option>
            <option value="IPC-BNS">Indian Penal Code (IPC) / BNS</option>
            <option value="CrPC-BNSS">Code of Criminal Procedure (CrPC) / BNSS</option>
            <option value="IEA-BSA">Indian Evidence Act (IEA) / BSA</option>
            <option value="Constitution">Constitutional Law of India</option>
            <option value="Contract Act">Indian Contract Act, 1872</option>
            <option value="Family Law">Hindu/Muslim Personal Laws</option>
            <option value="Transfer of Property">Transfer of Property Act, 1882</option>
            <option value="Specific Relief">Specific Relief Act, 1963</option>
            <option value="Negotiable Instruments">Negotiable Instruments Act, 1881</option>
            <option value="Companies Act">Companies Act, 2013</option>
            <option value="Consumer Protection">Consumer Protection Act, 2019</option>
            <option value="Motor Vehicles">Motor Vehicles Act, 1988</option>
            <option value="Information Technology">IT Act, 2000</option>
            <option value="Arbitration">Arbitration and Conciliation Act, 1996</option>
            <option value="Limitation Act">Limitation Act, 1963</option>
            <option value="Insolvency">Insolvency and Bankruptcy Code (IBC)</option>
            <option value="Environmental Law">Environment Protection Act, 1986</option>
            <option value="Labour Law">Industrial Disputes Act, 1947</option>
            <option value="Intellectual Property">Trademark/Copyright/Patent Acts</option>
            <option value="PoCSO">PoCSO Act, 2012</option>
            <option value="NDPS">NDPS Act, 1985</option>
          </select>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="assessment-difficulty-select"
            className="block text-xs font-mono uppercase tracking-wider text-[#C6A463]"
          >
            Difficulty Tier
          </label>
          <select
            id="assessment-difficulty-select"
            onChange={(e) => {
              setDifficulty(e.target.value);
              setValidationError("");
            }}
            className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
            value={difficulty}
          >
            <option value="" disabled>Select Difficulty</option>
            <option value="Beginner">Level 1: Beginner</option>
            <option value="Intermediate">Level 2: Intermediate</option>
            <option value="Advanced">Level 3: Advanced</option>
          </select>
        </div>
      </div>

      {validationError && <ErrorState title="Selection Needed" message={validationError} />}

      <button
        type="button"
        onClick={generateQuestion}
        disabled={loading}
        className="w-full py-4 px-6 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] font-bold text-xs uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2"
      >
        <Zap className="w-4 h-4" aria-hidden="true" />
        {loading ? "Synthesizing Question..." : "Commence Assessment"}
      </button>

      {loading && (
        <LoadingState
          title="Preparing Doctrinal Question"
          subtitle={`Generating ${difficulty || "calibrated"} question for ${law || "selected law"}...`}
        />
      )}

      {!loading && !questionData && !validationError && (
        <EmptyState
          icon={<GraduationCap className="w-5 h-5" aria-hidden="true" />}
          title="Select a Statute and Difficulty"
          description="Practice practical legal questions across 21 Indian acts and review statutory explanations after each answer."
        />
      )}

      {questionData && !loading && (
        <div className="space-y-6 pt-2">
          {questionData.error ? (
            <ErrorState message={questionData.error} onRetry={generateQuestion} />
          ) : (
            <>
              <div className="p-6 bg-[#08111F] border-l-4 border-[#C6A463] rounded-r-2xl">
                <h3 className="text-lg sm:text-xl font-medium text-[#FAF8F3] leading-relaxed">
                  {questionData.question}
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {questionData.options.map((option, index) => {
                  const isSelected = selectedOption === option;
                  const isCorrectAnswer = option === questionData.correctAnswer;

                  let optionClasses =
                    "bg-[#08111F]/80 border-[#C6A463]/20 hover:border-[#C6A463] text-[#F7F4EC] cursor-pointer";

                  if (selectedOption) {
                    if (isCorrectAnswer) {
                      optionClasses =
                        "bg-emerald-950/35 border-emerald-400/60 text-emerald-200";
                    } else if (isSelected) {
                      optionClasses = "bg-rose-950/35 border-rose-400/60 text-rose-200";
                    } else {
                      optionClasses = "bg-[#08111F]/40 border-white/5 text-[#F7F4EC]/40 cursor-not-allowed";
                    }
                  }

                  return (
                    <button
                      type="button"
                      key={index}
                      onClick={() => handleOptionSelect(option)}
                      disabled={Boolean(selectedOption)}
                      className={`p-4 sm:p-5 rounded-xl border text-left transition-all flex items-start gap-3.5 ${optionClasses}`}
                    >
                      <span className="w-7 h-7 rounded-lg bg-[#0D192B] border border-[#C6A463]/30 flex items-center justify-center font-mono text-xs text-[#DFC792] shrink-0">
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span className="text-sm leading-relaxed pt-0.5">{option}</span>
                    </button>
                  );
                })}
              </div>

              {selectedOption && (
                <div
                  className={`p-6 rounded-2xl border space-y-3 ${
                    isCorrect
                      ? "bg-emerald-950/25 border-emerald-400/35"
                      : "bg-rose-950/25 border-rose-400/35"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="w-6 h-6 text-emerald-400" aria-hidden="true" />
                        <h4 className="font-serif-display text-xl font-bold text-emerald-300">
                          Judgment Correct
                        </h4>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-6 h-6 text-rose-400" aria-hidden="true" />
                        <h4 className="font-serif-display text-xl font-bold text-rose-300">
                          Objection Overruled — Incorrect
                        </h4>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                    Legal Reasoning
                  </div>
                  <p className="text-sm text-[#F7F4EC]/85 leading-relaxed">
                    {questionData.explanation}
                  </p>
                  {questionData.verifiedReferences && questionData.verifiedReferences.length > 0 && (
                    <div className="pt-3 border-t border-[#C6A463]/15 space-y-2">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[#DFC792]">
                        Verified Statutory Sources
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {questionData.verifiedReferences.map((ref, idx) => (
                          <a
                            key={`${ref.sectionOrCitation}-${idx}`}
                            href={ref.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B172B] border border-[#C6A463]/25 hover:border-[#C6A463]/55 text-xs text-[#FAF8F3] transition-colors"
                          >
                            <span>
                              {ref.title} · {ref.sectionOrCitation}
                            </span>
                            <ExternalLink className="w-3 h-3 text-[#C6A463]" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {questionData.disclaimer && (
                    <p className="text-[11px] text-[#F7F4EC]/55 pt-1">
                      {questionData.disclaimer}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
