"use client";
import React, { useState, useEffect } from "react";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  Gavel,
  GraduationCap,
  HeartHandshake,
  Lock,
  Menu,
  Scale,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Video,
  X,
  ArrowLeftRight,
} from "lucide-react";
import { BrandMark } from "../ui/BrandMark";

export type WorkspaceTab = "arena" | "trainer" | "mapper" | "bail" | "profile";
export type TrainerSubTab = "generator" | "logic" | "library" | "assessment" | "court";

interface LandingPageProps {
  onOpenWorkspace: (tab: WorkspaceTab, trainerSub?: TrainerSubTab) => void;
}

const TRAINER_TOOLS: {
  id: TrainerSubTab;
  title: string;
  eyebrow: string;
  summary: string;
  highlights: string[];
  sampleLabel: string;
  sampleTitle: string;
  sampleBody: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "generator",
    title: "Scenario Generator",
    eyebrow: "Case Synthesis",
    summary:
      "Constructs structured Indian trial briefs anchored in Maharashtra district venues, CNR formatting, BNS/IPC statutory sections, evidence lockers, and landmark precedents.",
    highlights: [
      "Covers 9 Indian statutory domains including BNS, BNSS, Contract, and IT Act",
      "Generates prosecution submissions, defense grounds, and framed charges",
      "Saves activity directly to your local workspace history",
    ],
    sampleLabel: "Sample Brief Structure",
    sampleTitle: "District & Sessions Court · Structured CNR Brief",
    sampleBody:
      "Produces parties, factual narrative grounded in constitutional due process (e.g., Maneka Gandhi v. Union of India), forensic evidence checklist, and competing counsel arguments.",
    icon: <FileText className="w-5 h-5" aria-hidden="true" />,
  },
  {
    id: "logic",
    title: "Logic Solver",
    eyebrow: "Statutory Reasoning",
    summary:
      "Analyzes fact patterns using voice dictation (en-IN) or written submissions, mapping issues to BNS and IPC provisions and outlining next procedural steps under BNSS.",
    highlights: [
      "Built-in browser speech-to-text dictation tuned for Indian English",
      "Retrieves matching excerpts from the 4,073-chunk FAISS Knowledge Vault",
      "Highlights statutory ingredients, evidentiary gaps, and procedural compliance",
    ],
    sampleLabel: "Reasoning Pipeline",
    sampleTitle: "Fact Pattern → BNS/IPC Mapping → Procedural Next Steps",
    sampleBody:
      "Evaluates mens rea, actus reus, electronic certification under BSA Section 63, and preliminary bail eligibility under BNSS Chapter XXXV.",
    icon: <Brain className="w-5 h-5" aria-hidden="true" />,
  },
  {
    id: "library",
    title: "Library AI",
    eyebrow: "Judicial Archive",
    summary:
      "Queries Nyaya AI's indexed statutory and Supreme Court vault alongside curated constitutional dossiers to surface key provisions, rulings, and practical implications.",
    highlights: [
      "Connected to the backend FAISS Knowledge Vault (/library_search)",
      "Cross-references BNS 2023, BNSS 2023, BSA 2023, and Supreme Court texts",
      "Includes quick-access briefs for Articles 21 & 29, BNS 103, and Privacy Law",
    ],
    sampleLabel: "Archive Output",
    sampleTitle: "Overview · Key Provisions · Precedents · 2023 Amendments",
    sampleBody:
      "Surfaces statutory text, historical context, judicial rationale, and comparative considerations in a clean, readable legal dossier.",
    icon: <BookOpen className="w-5 h-5" aria-hidden="true" />,
  },
  {
    id: "assessment",
    title: "Assessment",
    eyebrow: "Doctrinal Drills",
    summary:
      "Generates practical multiple-choice questions across 21 Indian legal acts and three difficulty tiers, providing immediate statutory reasoning after every answer.",
    highlights: [
      "21 Indian domains: BNS, BNSS, BSA, Constitution, IBC, PoCSO, NDPS & more",
      "Three calibrated levels: Beginner, Intermediate, and Advanced",
      "Explains why an objection is sustained or overruled with section citations",
    ],
    sampleLabel: "Practice Scope",
    sampleTitle: "21 Indian Legal Acts · Instant Reasoning Feedback",
    sampleBody:
      "Tests practical bar and law-school readiness on bail thresholds, criminal liability, evidence admissibility, and commercial statutes.",
    icon: <GraduationCap className="w-5 h-5" aria-hidden="true" />,
  },
  {
    id: "court",
    title: "Virtual Courtroom",
    eyebrow: "Advocacy Simulation",
    summary:
      "Live WebSocket debate bench where you argue as Victim or Accused counsel opposite AI Sara (3D VRM advocate) or invited peers, present saved bail applications, and request bench analysis.",
    highlights: [
      "Real-time WebSocket hearing room with optional peer & spectator invite links",
      "3D VRM advocate avatar (sara.vrm) with speech synthesis and live subtitles",
      "One-click Bail Vault presentation and comparative Judge's Deep Analysis",
    ],
    sampleLabel: "Courtroom Flow",
    sampleTitle: "Setup Brief → Oral / Typed Submissions → Bench Analysis",
    sampleBody:
      "Supports microphone dictation, opposing counsel rebuttals, bail application filing from your local vault, and structured contradiction scoring.",
    icon: <Video className="w-5 h-5" aria-hidden="true" />,
  },
];

const NAV_LINKS = [
  { href: "#problem", label: "The Challenge" },
  { href: "#modules", label: "Modules" },
  { href: "#trainer-preview", label: "Trainer Suite" },
  { href: "#technology", label: "Architecture" },
  { href: "#impact", label: "Impact" },
  { href: "#universities", label: "Universities" },
  { href: "#responsible-ai", label: "Ethics" },
];

export default function LandingPage({ onOpenWorkspace }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activePreview, setActivePreview] = useState<TrainerSubTab>("generator");

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const selectedTool = TRAINER_TOOLS.find((t) => t.id === activePreview) || TRAINER_TOOLS[0];

  return (
    <div className="min-h-screen bg-[#08111F] text-[#F7F4EC]">
      {/* 1. PROFESSIONAL NAVIGATION BAR & IDENTITY */}
      <header className="sticky top-0 z-50 border-b border-[#C6A463]/20 bg-[#08111F]/88 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="flex items-center gap-3.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A463] rounded-xl p-1"
          >
            <BrandMark className="w-10 h-10 transition-transform duration-300 group-hover:scale-105" />
            <div>
              <div className="font-serif-display text-2xl font-bold tracking-tight text-[#F7F4EC] leading-none">
                Nyaya <span className="text-[#C6A463]">AI</span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-[#F7F4EC]/55 mt-1 font-medium">
                Judicial Intelligence System
              </div>
            </div>
          </a>

          <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-7">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-xs font-medium tracking-wide text-[#F7F4EC]/75 hover:text-[#DFC792] transition-colors py-1"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenWorkspace("profile")}
              className="px-4 py-2.5 rounded-xl border border-[#C6A463]/30 text-xs font-semibold text-[#F7F4EC]/90 hover:border-[#C6A463] hover:text-[#DFC792] transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenWorkspace("trainer")}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold tracking-wide transition-colors shadow-lg shadow-[#C6A463]/15"
            >
              Open Workspace
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="lg:hidden p-2.5 rounded-xl border border-[#C6A463]/25 bg-[#0D192B] text-[#F7F4EC] hover:border-[#C6A463]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            id="mobile-nav-drawer"
            className="lg:hidden border-t border-[#C6A463]/20 bg-[#08111F] px-6 py-6 space-y-4"
          >
            <nav aria-label="Mobile Navigation" className="flex flex-col gap-3">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sm font-medium text-[#F7F4EC]/85 hover:text-[#C6A463] py-1.5 border-b border-white/5"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenWorkspace("profile");
                }}
                className="flex-1 py-3 rounded-xl border border-[#C6A463]/35 text-sm font-semibold text-[#F7F4EC]"
              >
                Profile &amp; Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenWorkspace("trainer");
                }}
                className="flex-1 py-3 rounded-xl bg-[#C6A463] text-[#08111F] text-sm font-bold"
              >
                Open Workspace
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="main-content">
        {/* 2. HERO SECTION */}
        <section id="top" className="relative overflow-hidden border-b border-[#C6A463]/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 lg:py-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
              <div className="lg:col-span-7 space-y-7">
                <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-[#C6A463]/35 bg-[#0D192B]/80 text-[#DFC792] text-xs font-medium tracking-wider uppercase">
                  <Scale className="w-3.5 h-3.5 text-[#C6A463]" aria-hidden="true" />
                  Indian Statutory &amp; Advocacy Intelligence · BNS · BNSS · BSA 2023
                </div>

                <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-6xl font-bold text-[#FAF8F3] tracking-tight leading-[1.08]">
                  Reimagining the Future of Justice Through Artificial Intelligence
                </h1>

                <p className="text-base sm:text-lg text-[#F7F4EC]/75 leading-relaxed max-w-2xl">
                  Nyaya AI brings structured legal research, IPC-to-BNS statutory mapping, BNSS bail
                  application drafting, and simulated courtroom advocacy into one accessible
                  workspace built for Indian law students, researchers, and practitioners.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace("trainer", "generator")}
                    className="inline-flex items-center gap-2.5 px-7 py-4 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-sm font-bold tracking-wide transition-all shadow-xl shadow-[#C6A463]/15"
                  >
                    Enter Judicial Workspace
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace("arena")}
                    className="inline-flex items-center gap-2 px-6 py-4 rounded-xl border border-[#C6A463]/50 bg-[#13233B] hover:bg-[#1C3254] text-[#FAF8F3] text-sm font-semibold transition-colors"
                  >
                    <Gavel className="w-4 h-4 text-[#C6A463]" aria-hidden="true" />
                    Open Judicial Arena
                  </button>
                  <a
                    href="#trainer-preview"
                    className="inline-flex items-center gap-2 px-6 py-4 rounded-xl border border-[#C6A463]/35 bg-[#0D192B]/70 hover:bg-[#13233B] text-[#F7F4EC] text-sm font-semibold transition-colors"
                  >
                    Explore Trainer Suite
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-[#C6A463]/15">
                  <div>
                    <div className="font-mono text-xs text-[#C6A463] uppercase tracking-widest">
                      Criminal Code Transition
                    </div>
                    <div className="text-sm text-[#F7F4EC]/85 mt-1 font-medium">
                      IPC / CrPC / IEA to BNS / BNSS / BSA
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xs text-[#C6A463] uppercase tracking-widest">
                      Indexed Corpus
                    </div>
                    <div className="text-sm text-[#F7F4EC]/85 mt-1 font-medium">
                      58 Legal PDFs · 4,073 FAISS Chunks
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-xs text-[#C6A463] uppercase tracking-widest">
                      Platform Scope
                    </div>
                    <div className="text-sm text-[#F7F4EC]/85 mt-1 font-medium">
                      Independent Education &amp; Research Tool
                    </div>
                  </div>
                </div>
              </div>

              {/* Refined Judicial Imagery Frame */}
              <div className="lg:col-span-5">
                <div className="relative rounded-3xl overflow-hidden border border-[#C6A463]/30 bg-[#0D192B] shadow-2xl">
                  <div className="aspect-[4/4.3] relative">
                    <img
                      src="/supreme%20court.jpg"
                      alt="Architectural dome of the Supreme Court of India symbolizing constitutional jurisprudence"
                      className="w-full h-full object-cover object-center opacity-85"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#08111F] via-[#08111F]/35 to-transparent" />
                    <div className="absolute bottom-0 inset-x-0 p-6 sm:p-7 space-y-3">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#08111F]/80 border border-[#C6A463]/35 text-[11px] font-mono text-[#DFC792]">
                        CHAMBERS WORKBENCH · v2
                      </div>
                      <h2 className="font-serif-display text-2xl font-semibold text-[#FAF8F3]">
                        Grounded in Indian Statutes &amp; Landmark Precedents
                      </h2>
                      <p className="text-xs text-[#F7F4EC]/75 leading-relaxed">
                        Built to help learners and advocates analyze issues, draft BNSS bail
                        petitions, and practice oral advocacy in a structured digital courtroom.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. THE PROBLEM NYAYA AI ADDRESSES */}
        <section id="problem" className="bg-[#F7F4EC] text-[#141E30] py-20 md:py-24 border-b border-[#141E30]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mb-14 space-y-4">
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#8E6F36] font-semibold">
                Why Nyaya AI Exists
              </div>
              <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#08111F]">
                Bridging India&apos;s Statutory Transition &amp; Practical Advocacy Gap
              </h2>
              <p className="text-base sm:text-lg text-[#4A5568] leading-relaxed">
                With the replacement of the IPC 1860, CrPC 1973, and Indian Evidence Act 1872 by
                the Bharatiya Nyaya Sanhita (BNS), Bharatiya Nagarik Suraksha Sanhita (BNSS), and
                Bharatiya Sakshya Adhiniyam (BSA) 2023, legal education and everyday research face
                immediate practical friction.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {[
                {
                  title: "Cross-Statute Complexity",
                  description:
                    "Practitioners, students, and citizens routinely encounter legacy IPC/CrPC citations in older judgments while needing accurate BNS and BNSS equivalents.",
                  tag: "IPC 1860 → BNS 2023",
                },
                {
                  title: "Limited Advocacy Practice",
                  description:
                    "Law students outside major moot circuits rarely have on-demand opportunities to argue bail applications, face cross-questions, and test statutory reasoning.",
                  tag: "Experiential Legal Training",
                },
                {
                  title: "Procedural Drafting Friction",
                  description:
                    "Structuring bail grounds under BNSS Chapter XXXV (including undertrial safeguards under Section 479) requires clear templates and careful fact mapping.",
                  tag: "Accessible Legal Drafting",
                },
              ].map((item) => (
                <article
                  key={item.title}
                  className="rounded-2xl bg-[#FAF8F3] border border-[#141E30]/12 p-7 shadow-sm hover:border-[#C6A463] transition-colors flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <span className="inline-block font-mono text-[11px] uppercase tracking-wider text-[#8E6F36] bg-[#C6A463]/15 px-3 py-1 rounded-full">
                      {item.tag}
                    </span>
                    <h3 className="font-serif-display text-2xl font-bold text-[#08111F]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#4A5568] leading-relaxed">{item.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. FOUR MODULE CARDS: TRAINER, MAPPER, BAIL, PROFILE */}
        <section id="modules" className="py-20 md:py-24 bg-[#08111F] border-b border-[#C6A463]/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
              <div className="max-w-2xl space-y-3">
                <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#C6A463]">
                  Integrated Platform Modules
                </div>
                <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#FAF8F3] tracking-tight">
                  Four Specialized Legal Workspaces
                </h2>
              </div>
              <p className="text-sm text-[#F7F4EC]/70 max-w-md leading-relaxed">
                Every module connects directly to live frontend workflows and FastAPI / Next.js
                endpoints—launch any workspace directly below.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                {
                  tab: "arena" as WorkspaceTab,
                  title: "Judicial Arena",
                  subtitle: "Autonomous 5-Agent Moot Bench & Human Evaluator",
                  description:
                    "Structured AI vs AI adversarial courtroom across verified historical precedents and fictional disputes, with Legal Researcher, Citation Verifier, and mandatory Human Evaluation.",
                  features: [
                    "5 specialized courtroom & citation-audit agents",
                    "Historical Indian cases, hypotheticals & private briefs",
                    "Non-binding AI summary + Human rubric override",
                  ],
                  icon: <Gavel className="w-6 h-6 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  tab: "trainer" as WorkspaceTab,
                  title: "Trainer",
                  subtitle: "5-Tool Judicial Simulation & Research Suite",
                  description:
                    "Includes Scenario Generator, Logic Solver, Library AI, 21-Act Assessment, and the Virtual Courtroom Bench with AI Sara.",
                  features: ["Scenario Generator & Logic Solver", "FAISS-backed Library & 21-Act Drills", "WebSocket Virtual Court Bench"],
                  icon: <Scale className="w-6 h-6 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  tab: "mapper" as WorkspaceTab,
                  title: "Mapper",
                  subtitle: "IPC 1860 to BNS 2023 Neural Cross-Reference",
                  description:
                    "Search any legacy IPC section or offence name to inspect its Bharatiya Nyaya Sanhita equivalent, punishment profile, and legislative modifications.",
                  features: ["Instant IPC-to-BNS comparison", "Modification analysis from FAISS vault", "Built-in fallback reference for key sections"],
                  icon: <ArrowLeftRight className="w-6 h-6 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  tab: "bail" as WorkspaceTab,
                  title: "Bail",
                  subtitle: "BNSS Chapter XXXV Application Drafter & Vault",
                  description:
                    "Evaluates regular vs. anticipatory bail grounds under BNSS Sections 479, 480, and 482, drafts an editable petition, supports canvas signing, and exports to PDF.",
                  features: ["Editable BNSS bail petition generator", "Browser-saved Vault & Courtroom presentation", "Signature canvas & jsPDF export"],
                  icon: <ShieldCheck className="w-6 h-6 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  tab: "profile" as WorkspaceTab,
                  title: "Profile",
                  subtitle: "Role Identity, OTP Verification & Activity Log",
                  description:
                    "Supports Citizen/Student, Advocate, and Judge onboarding with bcrypt password hashing, email OTP verification, and personal workspace usage logs.",
                  features: ["Role-tailored registration flow", "Email OTP verification via /api/auth", "Postgres persistence & local activity stats"],
                  icon: <UserCheck className="w-6 h-6 text-[#C6A463]" aria-hidden="true" />,
                },
              ].map((mod) => (
                <div
                  key={mod.tab}
                  className="rounded-3xl glass-navy p-8 flex flex-col justify-between gap-6 hover:border-[#C6A463]/50 transition-all"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#C6A463]/10 border border-[#C6A463]/30 flex items-center justify-center">
                        {mod.icon}
                      </div>
                      <span className="font-mono text-[11px] uppercase tracking-widest text-[#DFC792]/80">
                        Module · {mod.title}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-serif-display text-3xl font-bold text-[#FAF8F3]">
                        {mod.title}
                      </h3>
                      <p className="text-xs font-medium text-[#C6A463] mt-1">{mod.subtitle}</p>
                    </div>
                    <p className="text-sm text-[#F7F4EC]/75 leading-relaxed">{mod.description}</p>
                    <ul className="space-y-2 pt-2">
                      {mod.features.map((feat) => (
                        <li key={feat} className="flex items-center gap-2.5 text-xs text-[#F7F4EC]/80">
                          <CheckCircle2 className="w-4 h-4 text-[#C6A463] shrink-0" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenWorkspace(mod.tab)}
                    className="w-full py-3.5 px-5 rounded-xl bg-[#13233B] hover:bg-[#C6A463] text-[#F7F4EC] hover:text-[#08111F] border border-[#C6A463]/30 text-xs font-bold tracking-wider uppercase transition-colors inline-flex items-center justify-center gap-2"
                  >
                    Open {mod.title} Module
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. DETAILED TRAINER PREVIEW (ALL 5 COMPONENTS) */}
        <section id="trainer-preview" className="bg-[#FAF8F3] text-[#141E30] py-20 md:py-24 border-b border-[#141E30]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mb-12 space-y-3">
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#8E6F36] font-semibold">
                Inside the Trainer Module
              </div>
              <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#08111F] tracking-tight">
                Five Focused Tools for Legal Mastery
              </h2>
              <p className="text-base text-[#4A5568] leading-relaxed">
                Select any Trainer instrument below to inspect its workflow and launch directly into
                the interactive workbench.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Keyboard-accessible vertical tablist */}
              <div
                role="tablist"
                aria-label="Trainer Module Tools"
                className="lg:col-span-5 flex flex-col gap-2.5"
              >
                {TRAINER_TOOLS.map((tool) => {
                  const isSelected = tool.id === activePreview;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-controls={`trainer-panel-${tool.id}`}
                      id={`trainer-preview-tab-${tool.id}`}
                      onClick={() => setActivePreview(tool.id)}
                      className={`text-left p-4 sm:p-5 rounded-2xl border transition-all flex items-start gap-4 ${
                        isSelected
                          ? "bg-[#08111F] text-[#FAF8F3] border-[#08111F] shadow-lg"
                          : "bg-white text-[#141E30] border-[#141E30]/12 hover:border-[#C6A463]"
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isSelected
                            ? "bg-[#C6A463]/20 text-[#DFC792]"
                            : "bg-[#F1ECE0] text-[#8E6F36]"
                        }`}
                      >
                        {tool.icon}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-[10px] font-mono uppercase tracking-widest ${
                            isSelected ? "text-[#C6A463]" : "text-[#8E6F36]"
                          }`}
                        >
                          {tool.eyebrow}
                        </div>
                        <div className="font-serif-display text-xl font-bold mt-0.5">
                          {tool.title}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active preview panel */}
              <div
                role="tabpanel"
                id={`trainer-panel-${selectedTool.id}`}
                aria-labelledby={`trainer-preview-tab-${selectedTool.id}`}
                className="lg:col-span-7 rounded-3xl bg-[#08111F] text-[#F7F4EC] p-7 sm:p-10 border border-[#C6A463]/25 shadow-2xl space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C6A463]/15 pb-5">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                      {selectedTool.eyebrow}
                    </div>
                    <h3 className="font-serif-display text-3xl font-bold text-[#FAF8F3] mt-1">
                      {selectedTool.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace("trainer", selectedTool.id)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors"
                  >
                    Launch Tool
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <p className="text-sm sm:text-base text-[#F7F4EC]/80 leading-relaxed">
                  {selectedTool.summary}
                </p>

                <ul className="space-y-2.5">
                  {selectedTool.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-3 text-sm text-[#F7F4EC]/85">
                      <CheckCircle2 className="w-4 h-4 text-[#C6A463] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                <div className="rounded-2xl bg-[#0D192B] border border-[#C6A463]/20 p-5 space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-[#C6A463]">
                    {selectedTool.sampleLabel}
                  </div>
                  <div className="text-sm font-semibold text-[#FAF8F3]">
                    {selectedTool.sampleTitle}
                  </div>
                  <p className="text-xs text-[#F7F4EC]/70 leading-relaxed">
                    {selectedTool.sampleBody}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. TECHNOLOGY & INNOVATION */}
        <section id="technology" className="py-20 md:py-24 bg-[#08111F] border-b border-[#C6A463]/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mb-14 space-y-3">
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#C6A463]">
                Technology &amp; Architecture
              </div>
              <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#FAF8F3] tracking-tight">
                Engineered for Grounded Retrieval &amp; Resilient Inference
              </h2>
              <p className="text-base text-[#F7F4EC]/75 leading-relaxed">
                Built on Next.js 16 and FastAPI, combining semantic vector search with hybrid local
                and cloud language-model routing so core workflows remain responsive across desktop
                and cloud environments.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  title: "Hybrid Llama 3 Inference",
                  detail:
                    "Routes prompts to local Ollama (llama3:latest) when running locally, or configured cloud Llama 3 / Gemini endpoints in deployment.",
                  icon: <Cpu className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  title: "FAISS Legal Knowledge Vault",
                  detail:
                    "Indexes 4,073 chunks from 58 Indian legal PDFs (including BNS 2023, IPC, and Supreme Court materials) with lexical fallback retrieval.",
                  icon: <Database className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  title: "3D Courtroom & WebSockets",
                  detail:
                    "Real-time WebSocket courtroom channels paired with a Three.js VRM advocate avatar (sara.vrm) and speech synthesis.",
                  icon: <Sparkles className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  title: "Touchless Accessibility",
                  detail:
                    "Optional client-side MediaPipe hand-gesture navigation and Web Speech dictation (en-IN) for hands-free workspace interaction.",
                  icon: <HeartHandshake className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />,
                },
              ].map((tech) => (
                <div
                  key={tech.title}
                  className="rounded-2xl glass-navy p-6 space-y-3 hover:border-[#C6A463]/40 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#C6A463]/10 border border-[#C6A463]/25 flex items-center justify-center">
                    {tech.icon}
                  </div>
                  <h3 className="font-serif-display text-xl font-bold text-[#FAF8F3]">
                    {tech.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#F7F4EC]/70 leading-relaxed">
                    {tech.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 7. SOCIAL IMPACT & 8. UNIVERSITY COLLABORATION */}
        <section id="impact" className="bg-[#F7F4EC] text-[#141E30] py-20 md:py-24 border-b border-[#141E30]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
            {/* Social Impact */}
            <div className="rounded-3xl bg-[#FAF8F3] border border-[#141E30]/12 p-8 sm:p-10 space-y-5 shadow-sm">
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#8E6F36] font-semibold">
                Social Impact in India
              </div>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#08111F] tracking-tight">
                Expanding Access to Structured Legal Literacy
              </h2>
              <p className="text-sm sm:text-base text-[#4A5568] leading-relaxed">
                Legal clarity should not be confined to expensive chambers or metropolitan law
                libraries. Nyaya AI is designed to help first-generation law students, rural and
                semi-urban advocates, and everyday citizens understand how BNS, BNSS, and
                constitutional safeguards apply to real situations.
              </p>
              <ul className="space-y-3 pt-2 text-sm text-[#141E30]/85">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#8E6F36] shrink-0 mt-1" aria-hidden="true" />
                  Plain-language explanations alongside exact statutory section references.
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#8E6F36] shrink-0 mt-1" aria-hidden="true" />
                  Accessible browser-first tools requiring no specialized hardware.
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#8E6F36] shrink-0 mt-1" aria-hidden="true" />
                  Practical bail-drafting literacy grounded in BNSS Chapter XXXV procedures.
                </li>
              </ul>
            </div>

            {/* University Collaboration */}
            <div
              id="universities"
              className="rounded-3xl bg-[#08111F] text-[#F7F4EC] border border-[#C6A463]/30 p-8 sm:p-10 space-y-5 shadow-xl"
            >
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#C6A463]">
                Academic &amp; Moot Collaboration
              </div>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3] tracking-tight">
                Built for Indian Law Faculties &amp; Moot Societies
              </h2>
              <p className="text-sm sm:text-base text-[#F7F4EC]/75 leading-relaxed">
                We welcome collaboration with Indian law universities, moot court committees, and
                campus legal-aid clinics interested in piloting structured BNS/BNSS advocacy drills
                and doctrinal assessments for their students.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="rounded-2xl bg-[#0D192B] border border-[#C6A463]/20 p-4 space-y-1">
                  <div className="text-xs font-semibold text-[#DFC792]">Moot Bench Practice</div>
                  <p className="text-xs text-[#F7F4EC]/70 leading-relaxed">
                    Run timed prosecution vs. defense exercises using the Virtual Courtroom and
                    invite links.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0D192B] border border-[#C6A463]/20 p-4 space-y-1">
                  <div className="text-xs font-semibold text-[#DFC792]">21-Act Question Drills</div>
                  <p className="text-xs text-[#F7F4EC]/70 leading-relaxed">
                    Supplement classroom teaching across Constitutional, Criminal, Contract, and
                    Corporate modules.
                  </p>
                </div>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onOpenWorkspace("profile")}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  Register as Law Student or Faculty
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 9. RESPONSIBLE AI & PRIVACY PRINCIPLES */}
        <section id="responsible-ai" className="py-20 md:py-24 bg-[#08111F] border-b border-[#C6A463]/15">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mb-12 space-y-3">
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#C6A463]">
                Responsible AI &amp; Privacy
              </div>
              <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#FAF8F3] tracking-tight">
                Transparent Boundaries &amp; User-Controlled Data
              </h2>
              <p className="text-base text-[#F7F4EC]/75 leading-relaxed">
                Legal technology demands epistemic honesty. Nyaya AI is engineered as an assistive
                educational and research platform with explicit guardrails.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  title: "Assistive Tool, Not Counsel",
                  body: "Outputs are intended for legal education, research, and drafting assistance—never as a substitute for a licensed Advocate or judicial advice.",
                  icon: <Scale className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  title: "No Official Court Integration",
                  body: "Nyaya AI is an independent software platform and is not affiliated with eCourts, the Supreme Court of India, or any High Court registry.",
                  icon: <ShieldCheck className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  title: "Local Draft Control",
                  body: "Saved bail applications and workspace activity logs stay in your own browser storage unless you choose to export them as PDFs.",
                  icon: <Lock className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />,
                },
                {
                  title: "Hashed Credentials & OTP",
                  body: "Account passwords and verification codes are hashed with bcrypt, and optional camera/microphone permissions remain strictly user-initiated.",
                  icon: <CheckCircle2 className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />,
                },
              ].map((principle) => (
                <div key={principle.title} className="rounded-2xl glass-navy p-6 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-[#C6A463]/10 border border-[#C6A463]/25 flex items-center justify-center">
                    {principle.icon}
                  </div>
                  <h3 className="font-serif-display text-xl font-bold text-[#FAF8F3]">
                    {principle.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#F7F4EC]/70 leading-relaxed">
                    {principle.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 10. PROFESSIONAL FOOTER */}
      <footer className="bg-[#060D18] text-[#F7F4EC]/70 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-[#C6A463]/15">
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center gap-3">
                <BrandMark className="w-9 h-9" />
                <div>
                  <div className="font-serif-display text-xl font-bold text-[#FAF8F3]">
                    Nyaya <span className="text-[#C6A463]">AI</span>
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-[#F7F4EC]/50">
                    Judicial Intelligence System
                  </div>
                </div>
              </div>
              <p className="text-xs leading-relaxed max-w-sm text-[#F7F4EC]/60">
                An independent Indian legal intelligence, statutory mapping, and simulated
                advocacy platform supporting BNS, BNSS, and BSA 2023 workflows.
              </p>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                Platform
              </div>
              <ul className="space-y-2 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace("trainer")}
                    className="hover:text-[#DFC792] transition-colors"
                  >
                    Trainer Suite
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace("mapper")}
                    className="hover:text-[#DFC792] transition-colors"
                  >
                    IPC → BNS Mapper
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace("bail")}
                    className="hover:text-[#DFC792] transition-colors"
                  >
                    BNSS Bail Drafter
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace("profile")}
                    className="hover:text-[#DFC792] transition-colors"
                  >
                    Account &amp; Profile
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <div className="text-xs font-mono uppercase tracking-widest text-[#C6A463]">
                Overview
              </div>
              <ul className="grid grid-cols-2 gap-2 text-xs">
                {NAV_LINKS.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className="hover:text-[#DFC792] transition-colors">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[11px] text-[#F7F4EC]/50">
            <p>© {new Date().getFullYear()} Nyaya AI. Built for legal research &amp; education in India.</p>
            <p>Educational &amp; simulation software · Always verify citations against official Gazette bare acts.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
