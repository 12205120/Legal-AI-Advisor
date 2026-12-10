"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, MapPin, Scale, Sparkles } from "lucide-react";
import { getBackendUrl } from "@/app/lib/legal_service";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";

const indianLaws = [
  "Indian Penal Code (IPC) / Bharatiya Nyaya Sanhita (BNS)",
  "Code of Criminal Procedure (CrPC) / BNSS",
  "Indian Contract Act",
  "Constitution of India",
  "Companies Act",
  "Cyber Law (IT Act)",
  "Family Law (Hindu Marriage Act)",
  "Negotiable Instruments Act",
  "Prevention of Corruption Act",
];

interface ScenarioData {
  caseTitle?: string;
  caseNumber?: string;
  court?: string;
  accusedName?: string;
  victimName?: string;
  sections?: string;
  summary?: string;
  prosecution?: string;
  defense?: string;
  keyEvidence?: string;
  charges?: string;
  error?: string;
}

export default function Generator() {
  const [selectedLaw, setSelectedLaw] = useState("");
  const [scenario, setScenario] = useState<ScenarioData | null>(null);
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState("");

  const generateScenario = async () => {
    if (!selectedLaw) {
      setValidationError("Please choose an Indian statutory domain before generating a brief.");
      return;
    }
    setValidationError("");
    setLoading(true);
    setScenario(null);

    const localScenarios: Record<string, ScenarioData> = {
      "Indian Penal Code (IPC) / Bharatiya Nyaya Sanhita (BNS)": {
        caseTitle: "State vs Rahul Malhotra (Theft Case)",
        caseNumber: `CR-${new Date().getFullYear()}-${Math.floor(Math.random() * 9000) + 1000}`,
        court: "Metropolitan Magistrate Court, New Delhi",
        accusedName: "Rahul Malhotra",
        victimName: "Siddharth Verma",
        sections: "BNS Section 303, Section 305",
        summary:
          "The accused is alleged to have entered the victim's premises and removed a high-value laptop and documents without consent. CCTV footage shows a person matching the accused's description leaving the area.",
        prosecution:
          "Argues that the intent to steal is evident from the time of entry and the concealment of the item. Fingerprints found at the scene match the accused.",
        defense:
          "Claims mistaken identity and that the accused was in a different part of the city. Alibi witnesses are being produced.",
        keyEvidence: "- CCTV Footage\n- Fingerprint Analysis\n- Stolen Item Recovery",
        charges: "Theft in dwelling house, Dishonest misappropriation of property.",
      },
      "Code of Criminal Procedure (CrPC) / BNSS": {
        caseTitle: "In re: Bail Application of Amit Sharma",
        caseNumber: `BAIL-${new Date().getFullYear()}-042`,
        court: "Sessions Court, Mumbai",
        accusedName: "Amit Sharma (Accused)",
        victimName: "State of Maharashtra",
        sections: "BNSS Section 480, 482",
        summary:
          "The applicant seeks regular bail after being in custody for 15 days in connection with a financial fraud case. The investigation is ongoing.",
        prosecution:
          "Opposes bail citing the seriousness of the economic offence and the possibility of tampering with evidence.",
        defense:
          "Argues that the applicant has cooperated fully and is not a flight risk. Principle of 'Bail is the rule, Jail is the exception' cited.",
        keyEvidence: "- Bank Statements\n- Audit Report\n- Passport Seizure Receipt",
        charges: "Application for release on bail pending trial.",
      },
    };

    const fallbackScenario = localScenarios[selectedLaw] || {
      caseTitle: `Judicial Inquiry: ${selectedLaw}`,
      caseNumber: `GEN-${new Date().getFullYear()}-${Math.floor(Math.random() * 900) + 100}`,
      court: "District & Sessions Court (Simulation)",
      accusedName: "Respondent Party A",
      victimName: "Complainant / State",
      sections: "Applicable Statutory Clauses",
      summary: `A contested legal scenario involving ${selectedLaw}. The dispute examines statutory compliance, evidentiary admissibility under BSA 2023, and constitutional proportionality.`,
      prosecution: "Argues for strict statutory enforcement to safeguard public interest.",
      defense: "Argues for procedural fairness and due process protections under Article 21.",
      keyEvidence: "- Documentary Records\n- Witness Statements",
      charges: "Formal judicial review and statutory determination.",
    };

    try {
      const response = await fetch(`${getBackendUrl()}/generate_scenario`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ law: selectedLaw }),
      });
      if (response.ok) {
        const data = await response.json();
        setScenario(data.error ? fallbackScenario : data);
      } else {
        setScenario(fallbackScenario);
      }
    } catch {
      setScenario(fallbackScenario);
    } finally {
      setLoading(false);
      import("@/app/lib/history").then((m) => {
        m.addHistory("Scenario Generator", `Generated scenario for: ${selectedLaw}`);
      });
    }
  };

  return (
    <div className="space-y-6 animate-in">
      {/* Controls */}
      <div className="glass-navy rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row gap-5 items-stretch md:items-end">
        <div className="flex-1 space-y-2">
          <label
            htmlFor="scenario-law-select"
            className="block text-xs font-mono uppercase tracking-widest text-[#C6A463]"
          >
            Select Indian Legal Domain
          </label>
          <select
            id="scenario-law-select"
            value={selectedLaw}
            onChange={(e) => {
              setSelectedLaw(e.target.value);
              setValidationError("");
            }}
            className="w-full bg-[#08111F] border border-[#C6A463]/25 rounded-xl px-4 py-3.5 text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463] transition-colors cursor-pointer"
          >
            <option value="">Choose a statutory act or domain...</option>
            {indianLaws.map((law) => (
              <option key={law} value={law}>
                {law}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={generateScenario}
          disabled={loading}
          className="px-7 py-3.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] font-bold text-xs uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2 shrink-0"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          {loading ? "Drafting Brief..." : "Generate Case Brief"}
        </button>
      </div>

      {validationError && (
        <ErrorState title="Selection Required" message={validationError} />
      )}

      {/* Output */}
      <AnimatePresence mode="wait">
        {loading && (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <LoadingState
              title="Drafting Indian Judicial Case Brief"
              subtitle="Synthesizing factual narrative, statutory provisions, and opposing counsel submissions..."
            />
          </motion.div>
        )}

        {!loading && !scenario && !validationError && (
          <EmptyState
            icon={<FileText className="w-5 h-5" aria-hidden="true" />}
            title="Ready to Generate a Case Brief"
            description="Choose an Indian statutory domain above to construct a structured trial scenario with court details, evidence locker, and counsel arguments."
          />
        )}

        {scenario && !loading && (
          <motion.div
            key="scenario"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="space-y-6"
          >
            {scenario.error ? (
              <ErrorState message={scenario.error} onRetry={generateScenario} />
            ) : (
              <>
                {/* Case Header */}
                <div className="glass-navy rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row items-start justify-between gap-6">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="px-2.5 py-1 rounded-full bg-[#C6A463]/15 border border-[#C6A463]/35 text-[#DFC792] text-[10px] font-mono uppercase tracking-widest">
                        BNSS Case File
                      </span>
                      <span className="text-xs font-mono text-[#F7F4EC]/60">{scenario.caseNumber}</span>
                    </div>
                    <h2 className="font-serif-display text-2xl sm:text-4xl font-bold text-[#FAF8F3] leading-tight">
                      {scenario.caseTitle}
                    </h2>
                    <div className="flex items-center gap-2 text-xs text-[#F7F4EC]/70">
                      <MapPin className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
                      <span>{scenario.court}</span>
                    </div>
                  </div>

                  <div className="w-full lg:w-64 p-4 rounded-2xl bg-[#08111F]/80 border border-[#C6A463]/25">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-[#C6A463] mb-1.5">
                      Applicable Statutes
                    </div>
                    <p className="text-xs font-mono text-[#FAF8F3] leading-relaxed">
                      {scenario.sections}
                    </p>
                  </div>
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-6">
                    <div className="glass-navy rounded-2xl p-6 sm:p-7">
                      <h3 className="text-xs font-mono uppercase tracking-widest text-[#C6A463] mb-3">
                        Factual Narrative
                      </h3>
                      <p className="text-sm sm:text-base text-[#F7F4EC]/85 leading-relaxed">
                        {scenario.summary}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="rounded-2xl bg-emerald-950/20 border border-emerald-500/25 p-6">
                        <h3 className="text-xs font-mono uppercase tracking-widest text-emerald-300 mb-3">
                          Prosecution Submissions
                        </h3>
                        <p className="text-xs sm:text-sm text-[#F7F4EC]/80 leading-relaxed whitespace-pre-line">
                          {scenario.prosecution}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#0D192B] border border-[#C6A463]/30 p-6">
                        <h3 className="text-xs font-mono uppercase tracking-widest text-[#DFC792] mb-3">
                          Defense Grounds
                        </h3>
                        <p className="text-xs sm:text-sm text-[#F7F4EC]/80 leading-relaxed whitespace-pre-line">
                          {scenario.defense}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="glass-navy rounded-2xl p-6 space-y-4">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-widest text-[#C6A463]">
                          Accused / Respondent
                        </div>
                        <div className="text-base font-semibold text-[#FAF8F3] mt-1">
                          {scenario.accusedName}
                        </div>
                      </div>
                      <div className="pt-4 border-t border-[#C6A463]/15">
                        <div className="text-[10px] font-mono uppercase tracking-widest text-[#C6A463]">
                          Complainant / State
                        </div>
                        <div className="text-base font-semibold text-[#FAF8F3] mt-1">
                          {scenario.victimName}
                        </div>
                      </div>
                    </div>

                    <div className="glass-navy rounded-2xl p-6">
                      <h3 className="text-xs font-mono uppercase tracking-widest text-[#C6A463] mb-3 flex items-center gap-2">
                        <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                        Evidence Record
                      </h3>
                      <div className="text-xs font-mono text-[#F7F4EC]/75 leading-relaxed whitespace-pre-line">
                        {scenario.keyEvidence}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Charges */}
                <div className="glass-navy rounded-2xl p-6">
                  <h3 className="text-xs font-mono uppercase tracking-widest text-[#C6A463] mb-2">
                    Framed Charges
                  </h3>
                  <p className="text-xs sm:text-sm font-mono text-[#F7F4EC]/85 border-l-2 border-[#C6A463] pl-4 py-1">
                    {scenario.charges}
                  </p>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
