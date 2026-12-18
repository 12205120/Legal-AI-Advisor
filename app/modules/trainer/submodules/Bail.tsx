"use client";
import { useState, useEffect, useRef } from "react";
import jsPDF from "jspdf";
import { AlertTriangle, Archive, Download, ExternalLink, FileSignature, Scale, ShieldCheck, Trash2 } from "lucide-react";
import { useGesture } from "../../../components/ui/GestureContext";
import {
  getBailApplications,
  saveBailApplication,
  deleteBailApplication,
  BailApplication,
} from "../../../lib/bail_store";
import { EmptyState, ErrorState, LoadingState } from "../../../components/ui/StateDisplay";

interface BailReference {
  title: string;
  sectionOrCitation: string;
  sourceUrl: string;
}

interface BailData {
  bailType: string;
  reason: string;
  draftTemplate: string;
  verifiedReferences?: BailReference[];
  temporalNotes?: string[];
  advocateReviewWarning?: string;
  sourceMode?: string;
  error?: string;
}

const BAIL_GROUNDS = [
  "BNSS Section 479 (Half-term Served)",
  "First-time Offender (1/3rd term)",
  "No prior criminal record",
  "Permanent resident of jurisdiction",
  "Health / Medical grounds",
  "Investigation is complete",
  "Willing to surrender passport",
  "Offence is bailable per BNSS Schedule I",
];

export default function Bail() {
  const [tab, setTab] = useState<"new" | "vault">("new");

  // Form fields
  const [applicantName, setApplicantName] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [firNumber, setFirNumber] = useState("");
  const [policeStation, setPoliceStation] = useState("");
  const [charges, setCharges] = useState("");
  const [caseDescription, setCaseDescription] = useState("");
  const [selectedGrounds, setSelectedGrounds] = useState<string[]>([]);

  // Result
  const [loading, setLoading] = useState(false);
  const [bailResult, setBailResult] = useState<BailData | null>(null);
  const [draftContent, setDraftContent] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [validationError, setValidationError] = useState("");

  // Vault
  const [vault, setVault] = useState<BailApplication[]>([]);
  const [selectedVaultId, setSelectedVaultId] = useState<string | null>(null);

  // Gesture Signature System
  const { cursorX, cursorY, isPinching, isActive } = useGesture();
  const [isSigning, setIsSigning] = useState(false);
  const [placingSignature, setPlacingSignature] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [placedSignature, setPlacedSignature] = useState<{ x: number; y: number; data: string } | null>(
    null
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draftAreaRef = useRef<HTMLDivElement>(null);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isSigning || !isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (isPinching) {
      const rect = canvas.getBoundingClientRect();
      const x = cursorX - rect.left;
      const y = cursorY - rect.top;
      if (lastPosRef.current) {
        ctx.beginPath();
        ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
        ctx.lineTo(x, y);
        ctx.strokeStyle = "#C6A463";
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      lastPosRef.current = { x, y };
    } else {
      lastPosRef.current = null;
    }
  }, [cursorX, cursorY, isPinching, isSigning, isActive]);

  useEffect(() => {
    if (!placingSignature || !isActive || !signatureDataUrl) return;
    if (isPinching) {
      const rect = draftAreaRef.current?.getBoundingClientRect();
      if (rect && cursorX >= rect.left && cursorX <= rect.right && cursorY >= rect.top && cursorY <= rect.bottom) {
        setPlacedSignature({
          data: signatureDataUrl,
          x: cursorX - rect.left,
          y: cursorY - rect.top,
        });
        setPlacingSignature(false);
      }
    }
  }, [isPinching, cursorX, cursorY, placingSignature, signatureDataUrl, isActive]);

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isActive) return;
    if (e.buttons !== 1) {
      lastPosRef.current = null;
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (lastPosRef.current) {
      ctx.beginPath();
      ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
      ctx.lineTo(x, y);
      ctx.strokeStyle = "#C6A463";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.stroke();
    }
    lastPosRef.current = { x, y };
  };

  const handleSaveSignature = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      setSignatureDataUrl(canvas.toDataURL("image/png"));
      setIsSigning(false);
      setPlacingSignature(true);
    }
  };

  const handleClearSignature = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSignatureDataUrl(null);
    setPlacedSignature(null);
  };

  const handleDraftClick = (e: React.MouseEvent) => {
    if (!placingSignature || isActive || !signatureDataUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setPlacedSignature({
      data: signatureDataUrl,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
    setPlacingSignature(false);
  };

  useEffect(() => {
    setVault(getBailApplications());
  }, [tab]);

  const toggleGround = (g: string) =>
    setSelectedGrounds((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );

  const handleSuggestBail = async () => {
    if (!applicantName.trim() || !idNumber.trim() || !caseDescription.trim()) {
      setValidationError(
        "Please provide the Applicant Name, ID Number, and Case Description before generating a draft."
      );
      return;
    }
    if (caseDescription.trim().length < 15) {
      setValidationError(
        "Please provide a Case Summary of at least 15 characters so statutory bail provisions can be accurately assessed."
      );
      return;
    }
    setValidationError("");
    setLoading(true);
    setBailResult(null);
    setDraftContent("");
    setSavedMsg("");

    try {
      const res = await fetch("/api/bail/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicantName: applicantName.trim(),
          idNumber: idNumber.trim(),
          firNumber: firNumber.trim() || undefined,
          policeStation: policeStation.trim() || undefined,
          charges: charges.trim() || undefined,
          caseDescription: caseDescription.trim(),
          selectedGrounds,
          saveToCloud: false,
        }),
      });
      const data = await res.json();

      if (!res.ok || data?.status === "invalid_input" || data?.status === "error" || data?.error) {
        setBailResult({
          bailType: "",
          reason: "",
          draftTemplate: "",
          error: data?.error || "Unable to verify bail provisions for the submitted record.",
        });
        return;
      }

      setBailResult({
        bailType: data.bailType,
        reason: data.reason,
        draftTemplate: data.draftTemplate,
        verifiedReferences: Array.isArray(data.verifiedReferences) ? data.verifiedReferences : [],
        temporalNotes: Array.isArray(data.temporalNotes) ? data.temporalNotes : [],
        advocateReviewWarning: data.advocateReviewWarning,
        sourceMode: data.sourceMode,
      });
      if (data.draftTemplate) setDraftContent(data.draftTemplate);
    } catch {
      setBailResult({
        bailType: "",
        reason: "",
        draftTemplate: "",
        error: "Network error reaching the server Bail Drafting Engine. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToVault = () => {
    if (!bailResult || bailResult.error || !draftContent) return;
    saveBailApplication({
      applicantName,
      idNumber,
      firNumber,
      policeStation,
      charges,
      caseDescription,
      bailType: bailResult.bailType,
      reason: bailResult.reason,
      draftTemplate: draftContent,
    });
    setSavedMsg("Saved to Bail Vault");
    setVault(getBailApplications());
    setTimeout(() => setSavedMsg(""), 3000);
  };

  const downloadPDF = (content: string, includeSignature = false) => {
    const doc = new jsPDF();
    const margin = 15;
    const maxLineWidth = 180;
    const fontSize = 11;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(fontSize);
    const lines = doc.splitTextToSize(content, maxLineWidth);
    let y = margin;
    for (const line of lines) {
      if (y > 275) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += (fontSize * 1.5) / doc.internal.scaleFactor;
    }
    if (includeSignature && placedSignature?.data) {
      try {
        if (y > 245) {
          doc.addPage();
          y = margin;
        }
        doc.addImage(placedSignature.data, "PNG", margin, y + 4, 48, 22);
      } catch {
        // Ignore image serialization issues
      }
    }
    doc.save("Bail_Application_Draft.pdf");
  };

  const selectedVault = vault.find((a) => a.id === selectedVaultId) ?? null;

  return (
    <div className="space-y-6 animate-in">
      {/* Page Header */}
      <div className="border-b border-[#C6A463]/20 pb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#C6A463] mb-1.5">
            BNSS Chapter XXXV · Sections 479, 480 &amp; 482
          </div>
          <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3]">
            BNSS Bail Intelligence &amp; Petition Drafter
          </h1>
          <p className="text-sm text-[#F7F4EC]/70 mt-1.5 max-w-2xl">
            Evaluate bail eligibility, generate editable court drafts, sign on canvas, and store
            petitions in your browser Vault for Virtual Courtroom presentation.
          </p>
        </div>

        <div className="flex gap-2" role="tablist" aria-label="Bail Module Views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "new"}
            onClick={() => setTab("new")}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors border ${
              tab === "new"
                ? "bg-[#C6A463] border-[#C6A463] text-[#08111F]"
                : "bg-[#0D192B] border-[#C6A463]/25 text-[#F7F4EC]/75 hover:border-[#C6A463]/50"
            }`}
          >
            New Application
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "vault"}
            onClick={() => setTab("vault")}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors border inline-flex items-center gap-2 ${
              tab === "vault"
                ? "bg-[#C6A463] border-[#C6A463] text-[#08111F]"
                : "bg-[#0D192B] border-[#C6A463]/25 text-[#F7F4EC]/75 hover:border-[#C6A463]/50"
            }`}
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            Vault ({vault.length})
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="glass-navy rounded-3xl p-6 sm:p-8 relative overflow-hidden">
        {/* Signature Canvas Overlay */}
        {isSigning && (
          <div className="fixed inset-0 z-50 bg-[#08111F]/90 backdrop-blur-md flex flex-col items-center justify-center p-4">
            <div className="text-[#C6A463] font-mono text-xs tracking-widest uppercase mb-4">
              Draw Counsel / Applicant Signature (Mouse or Gesture Pinch)
            </div>
            <canvas
              ref={canvasRef}
              width={720}
              height={320}
              className="w-full max-w-2xl border border-[#C6A463]/50 rounded-2xl bg-[#0D192B] cursor-crosshair shadow-2xl"
              onMouseMove={handleCanvasMouseMove}
            />
            <div className="flex flex-wrap gap-3 mt-5">
              <button
                type="button"
                onClick={handleClearSignature}
                className="px-5 py-2.5 rounded-xl border border-rose-400/40 bg-rose-950/30 text-rose-200 text-xs font-semibold"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setIsSigning(false)}
                className="px-5 py-2.5 rounded-xl border border-[#C6A463]/25 bg-[#0D192B] text-[#F7F4EC]/80 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSignature}
                className="px-6 py-2.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold"
              >
                Save &amp; Place Signature
              </button>
            </div>
          </div>
        )}

        {/* NEW APPLICATION */}
        {tab === "new" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  id: "bail-name",
                  label: "Applicant Full Name *",
                  val: applicantName,
                  set: setApplicantName,
                  ph: "e.g., Rajesh Kumar",
                },
                {
                  id: "bail-id",
                  label: "ID Number (Aadhaar / PAN / Passport) *",
                  val: idNumber,
                  set: setIdNumber,
                  ph: "e.g., AADHAAR 1234 5678 9012",
                },
                {
                  id: "bail-fir",
                  label: "FIR Number (Optional)",
                  val: firNumber,
                  set: setFirNumber,
                  ph: "e.g., FIR No. 142/2024",
                },
                {
                  id: "bail-ps",
                  label: "Police Station",
                  val: policeStation,
                  set: setPoliceStation,
                  ph: "e.g., Lajpat Nagar PS, Delhi",
                },
              ].map((field) => (
                <div key={field.id} className="space-y-1.5">
                  <label
                    htmlFor={field.id}
                    className="block text-[11px] font-mono uppercase tracking-wider text-[#C6A463]"
                  >
                    {field.label}
                  </label>
                  <input
                    id={field.id}
                    type="text"
                    placeholder={field.ph}
                    className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm font-mono text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
                    value={field.val}
                    onChange={(e) => {
                      field.set(e.target.value);
                      setValidationError("");
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="bail-charges"
                className="block text-[11px] font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Charges (IPC / BNS Sections)
              </label>
              <input
                id="bail-charges"
                type="text"
                placeholder="e.g., BNS 103 (Murder), IPC 420 / BNS 318 (Cheating)"
                className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm font-mono text-[#FAF8F3] focus:outline-none focus:border-[#C6A463]"
                value={charges}
                onChange={(e) => setCharges(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="bail-description"
                className="block text-[11px] font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Full Case Description *
              </label>
              <textarea
                id="bail-description"
                rows={4}
                placeholder="Describe the case background, custody status, and key facts..."
                className="w-full p-3.5 bg-[#08111F] border border-[#C6A463]/25 rounded-xl text-sm text-[#FAF8F3] focus:outline-none focus:border-[#C6A463] resize-none"
                value={caseDescription}
                onChange={(e) => {
                  setCaseDescription(e.target.value);
                  setValidationError("");
                }}
              />
            </div>

            <div className="space-y-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                Grounds for Bail (Select all that apply)
              </div>
              <div className="flex flex-wrap gap-2">
                {BAIL_GROUNDS.map((g) => (
                  <button
                    type="button"
                    key={g}
                    onClick={() => toggleGround(g)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs transition-colors border ${
                      selectedGrounds.includes(g)
                        ? "bg-[#C6A463]/20 border-[#C6A463] text-[#DFC792] font-medium"
                        : "bg-[#08111F] border-[#C6A463]/20 text-[#F7F4EC]/70 hover:border-[#C6A463]/45"
                    }`}
                  >
                    {selectedGrounds.includes(g) ? "✓ " : ""}
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {validationError && <ErrorState title="Missing Required Fields" message={validationError} />}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSuggestBail}
                disabled={loading}
                className="px-7 py-3.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors inline-flex items-center gap-2"
              >
                <Scale className="w-4 h-4" aria-hidden="true" />
                {loading ? "Drafting Petition..." : "Generate Bail Draft"}
              </button>
            </div>

            {loading && (
              <LoadingState
                title="Evaluating BNSS Bail Provisions"
                subtitle="Assessing Sections 479, 480 & 482 and formatting petition paragraphs..."
              />
            )}

            {bailResult && !loading && (
              <div className="space-y-5 pt-2">
                {bailResult.error ? (
                  <ErrorState message={bailResult.error} onRetry={handleSuggestBail} />
                ) : (
                  <>
                    <div className="p-6 rounded-2xl bg-[#08111F] border border-[#C6A463]/35 grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-2">
                        <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-[#C6A463]">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Recommended Bail Type
                        </div>
                        <h3 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                          {bailResult.bailType}
                        </h3>
                      </div>
                      <div className="md:col-span-2 md:border-l border-[#C6A463]/20 md:pl-6 space-y-1.5">
                        <div className="text-[11px] font-mono uppercase tracking-widest text-[#DFC792]">
                          BNSS Rationale
                        </div>
                        <p className="text-sm text-[#F7F4EC]/80 leading-relaxed">
                          {bailResult.reason}
                        </p>
                      </div>
                    </div>

                    {bailResult.advocateReviewWarning && (
                      <div className="p-4 rounded-xl bg-amber-950/35 border border-amber-400/35 flex items-start gap-3">
                        <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                        <p className="text-xs text-amber-100/90 leading-relaxed">
                          {bailResult.advocateReviewWarning}
                        </p>
                      </div>
                    )}

                    {bailResult.verifiedReferences && bailResult.verifiedReferences.length > 0 && (
                      <div className="p-4 rounded-xl bg-[#08111F]/90 border border-[#C6A463]/25 space-y-2.5">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                          Verified Statutory Authorities &amp; Sources
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {bailResult.verifiedReferences.map((ref, idx) => (
                            <a
                              key={`${ref.sectionOrCitation}-${idx}`}
                              href={ref.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B172B] border border-[#C6A463]/25 hover:border-[#C6A463]/55 text-xs text-[#FAF8F3] transition-colors"
                            >
                              <span>
                                {ref.title} · {ref.sectionOrCitation}
                              </span>
                              <ExternalLink className="w-3 h-3 text-[#C6A463]" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                        {bailResult.temporalNotes && bailResult.temporalNotes.length > 0 && (
                          <div className="pt-1 space-y-1 text-[11px] text-[#F7F4EC]/65">
                            {bailResult.temporalNotes.map((note, idx) => (
                              <p key={idx}>• {note}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="p-6 rounded-2xl bg-[#08111F]/80 border border-[#C6A463]/25 space-y-4">
                      <div className="flex flex-wrap justify-between items-center gap-3">
                        <h4 className="font-serif-display text-xl font-semibold text-[#FAF8F3]">
                          Editable Bail Petition Draft
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {!signatureDataUrl && (
                            <button
                              type="button"
                              onClick={() => setIsSigning(true)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C6A463]/35 bg-[#0D192B] text-[#DFC792] text-xs font-semibold hover:border-[#C6A463]"
                            >
                              <FileSignature className="w-3.5 h-3.5" aria-hidden="true" />
                              Sign
                            </button>
                          )}
                          {signatureDataUrl && placingSignature && (
                            <span className="px-3.5 py-2 rounded-xl bg-amber-950/40 border border-amber-400/40 text-amber-200 text-xs font-medium animate-pulse">
                              Click draft below to place signature
                            </span>
                          )}
                          {signatureDataUrl && placedSignature && (
                            <button
                              type="button"
                              onClick={() => {
                                setPlacedSignature(null);
                                setSignatureDataUrl(null);
                              }}
                              className="px-3.5 py-2 rounded-xl border border-rose-400/35 bg-rose-950/30 text-rose-200 text-xs font-semibold"
                            >
                              Clear Signature
                            </button>
                          )}
                          {savedMsg ? (
                            <span className="px-4 py-2 rounded-xl bg-emerald-950/40 border border-emerald-400/40 text-emerald-300 text-xs font-semibold">
                              ✓ {savedMsg}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={handleSaveToVault}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#C6A463]/35 bg-[#13233B] hover:bg-[#192F4E] text-[#FAF8F3] text-xs font-semibold"
                            >
                              <Archive className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
                              Save to Vault
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadPDF(draftContent, true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            Export PDF
                          </button>
                        </div>
                      </div>

                      <div
                        ref={draftAreaRef}
                        className="relative w-full rounded-xl overflow-hidden border border-[#C6A463]/20"
                        onClick={handleDraftClick}
                        style={{ cursor: placingSignature ? "crosshair" : "text" }}
                      >
                        <textarea
                          aria-label="Editable Bail Application Draft"
                          className="w-full h-96 p-5 bg-[#060D18] text-[#F7F4EC]/90 font-mono text-xs sm:text-sm leading-relaxed focus:outline-none resize-y"
                          value={draftContent}
                          onChange={(e) => setDraftContent(e.target.value)}
                        />
                        {placedSignature && (
                          <div
                            className="absolute pointer-events-none"
                            style={{
                              left: Math.max(8, placedSignature.x - 70),
                              top: Math.max(8, placedSignature.y - 32),
                            }}
                          >
                            <img
                              src={placedSignature.data}
                              alt="Placed counsel signature"
                              className="w-[140px] object-contain opacity-95"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* VAULT */}
        {tab === "vault" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 min-h-[380px]">
            <div className="lg:col-span-1 space-y-2.5 overflow-y-auto max-h-[560px] pr-1">
              {vault.length === 0 ? (
                <EmptyState
                  icon={<Archive className="w-5 h-5" aria-hidden="true" />}
                  title="Bail Vault Empty"
                  description="Generate a bail draft in the New Application tab and click Save to Vault."
                  actionLabel="Create Application"
                  onAction={() => setTab("new")}
                />
              ) : (
                vault.map((app) => (
                  <button
                    type="button"
                    key={app.id}
                    onClick={() => setSelectedVaultId(app.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors ${
                      selectedVaultId === app.id
                        ? "bg-[#13233B] border-[#C6A463] text-[#FAF8F3]"
                        : "bg-[#08111F]/70 border-[#C6A463]/20 hover:border-[#C6A463]/45 text-[#F7F4EC]/80"
                    }`}
                  >
                    <div className="font-semibold text-sm text-[#DFC792]">{app.applicantName}</div>
                    <div className="text-xs text-[#F7F4EC]/70 mt-1">{app.bailType}</div>
                    <div className="text-[11px] font-mono text-[#F7F4EC]/45 mt-1">
                      {new Date(app.createdAt).toLocaleDateString("en-IN")}
                      {app.firNumber ? ` · FIR: ${app.firNumber}` : ""}
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="lg:col-span-2">
              {!selectedVault ? (
                <EmptyState
                  icon={<Scale className="w-5 h-5" aria-hidden="true" />}
                  title="Select a Saved Petition"
                  description="Choose any stored application on the left to inspect its BNSS rationale, export PDF, or present it in the Virtual Court Bench."
                />
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start justify-between flex-wrap gap-3">
                    <div>
                      <h3 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                        {selectedVault.applicantName}
                      </h3>
                      <p className="text-xs font-mono text-[#C6A463] mt-0.5">
                        {selectedVault.bailType}
                      </p>
                      {selectedVault.charges && (
                        <p className="text-xs text-[#F7F4EC]/55 mt-1">
                          Charges: {selectedVault.charges}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => downloadPDF(selectedVault.draftTemplate)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Export PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteBailApplication(selectedVault.id);
                          setVault(getBailApplications());
                          setSelectedVaultId(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-400/35 bg-rose-950/30 hover:bg-rose-950/50 text-rose-200 text-xs font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#08111F] border border-[#C6A463]/20 space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-[#C6A463]">
                      Legal Rationale
                    </div>
                    <p className="text-xs sm:text-sm text-[#F7F4EC]/80 leading-relaxed">
                      {selectedVault.reason}
                    </p>
                  </div>

                  <textarea
                    aria-label="Saved bail petition text"
                    className="w-full h-72 p-4 bg-[#060D18] border border-[#C6A463]/20 rounded-xl text-[#F7F4EC]/85 font-mono text-xs leading-relaxed focus:outline-none resize-y"
                    value={selectedVault.draftTemplate}
                    readOnly
                  />

                  <div className="p-3.5 rounded-xl bg-[#13233B]/60 border border-[#C6A463]/25 text-center text-xs text-[#DFC792]">
                    Open <strong>Trainer → Virtual Court Bench</strong> to present this petition
                    during a live hearing.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
