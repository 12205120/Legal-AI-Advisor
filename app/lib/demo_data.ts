import type { AppRole, UserProfile } from "./auth/server-auth";

export interface DemoPersona {
  label: string;
  badge: string;
  description: string;
  profile: UserProfile;
}

export const DEMO_PERSONAS: Record<Exclude<AppRole, "admin">, DemoPersona> = {
  student: {
    label: "Student (Sample)",
    badge: "SAMPLE · STUDENT",
    description: "Unrestricted access to learning drills, scenario practice, and local draft saving.",
    profile: {
      id: "demo-student-001",
      email: "student.sample@nyaya-demo.local",
      first_name: "Ananya",
      last_name: "Verma",
      role: "student",
      requested_role: "student",
      verification_status: "unverified",
      university_id: "demo-univ-nlsiu",
      college_name: "National Law School of India University (NLSIU), Bengaluru",
      registration_no: "DEMO-LLB-2025-014",
      bar_council_id: null,
      judicial_id: null,
      verification_notes: "[SAMPLE DATA] Standard student workspace access.",
      verified_at: null,
      created_at: "2026-01-10T09:00:00.000Z",
      updated_at: "2026-01-10T09:00:00.000Z",
    },
  },
  legal_trainee: {
    label: "Legal Trainee (Sample)",
    badge: "SAMPLE · TRAINEE",
    description: "Chamber trainee mode for statutory mapping, bail drafting, and moot simulations.",
    profile: {
      id: "demo-trainee-002",
      email: "trainee.sample@nyaya-demo.local",
      first_name: "Rohan",
      last_name: "Kulkarni",
      role: "legal_trainee",
      requested_role: "legal_trainee",
      verification_status: "unverified",
      university_id: "demo-univ-ils",
      college_name: "ILS Law College, Pune",
      registration_no: "DEMO-TRN-2025-088",
      bar_council_id: null,
      judicial_id: null,
      verification_notes: "[SAMPLE DATA] Legal Trainee workspace access.",
      verified_at: null,
      created_at: "2026-01-10T09:00:00.000Z",
      updated_at: "2026-01-10T09:00:00.000Z",
    },
  },
  advocate: {
    label: "Advocate — Pending Review (Sample)",
    badge: "SAMPLE · PENDING VERIFICATION",
    description:
      "Demonstrates how a user who requests Advocate receives student privileges until Bar Council ID verification is approved.",
    profile: {
      id: "demo-advocate-003",
      email: "advocate.sample@nyaya-demo.local",
      first_name: "Meera",
      last_name: "Nair",
      role: "student", // Never auto-elevated without verification
      requested_role: "advocate",
      verification_status: "pending",
      university_id: null,
      college_name: null,
      registration_no: null,
      bar_council_id: "DEMO-MAH/2021/4412",
      judicial_id: null,
      verification_notes: "[SAMPLE DATA] Bar Council credential awaiting admin verification.",
      verified_at: null,
      created_at: "2026-01-10T09:00:00.000Z",
      updated_at: "2026-01-10T09:00:00.000Z",
    },
  },
  judge: {
    label: "Judge — Verified Sample (Demo)",
    badge: "SAMPLE · VERIFIED DEMO",
    description:
      "Demonstrates verified bench view after administrative credential approval (sample only, no live DB privilege).",
    profile: {
      id: "demo-judge-004",
      email: "judge.sample@nyaya-demo.local",
      first_name: "Justice A.K.",
      last_name: "Desai",
      role: "judge",
      requested_role: "judge",
      verification_status: "verified",
      university_id: null,
      college_name: null,
      registration_no: null,
      bar_council_id: null,
      judicial_id: "DEMO-JUD-MH-019",
      verification_notes: "[SAMPLE DATA] Simulated verified judicial profile for Demo Mode.",
      verified_at: "2026-01-11T10:00:00.000Z",
      created_at: "2026-01-10T09:00:00.000Z",
      updated_at: "2026-01-11T10:00:00.000Z",
    },
  },
};

export const DEMO_SAMPLE_RECORDS = {
  scenarios: [
    {
      id: "sample-scen-1",
      law_domain: "Code of Criminal Procedure (CrPC) / BNSS",
      case_title: "[SAMPLE] State of Maharashtra v. Aarav Deshmukh — BNSS Bail Review",
      case_number: "SAMPLE-CNR-MHPU01-2025-001",
      summary:
        "Sample scenario for exploring bail arguments under BNSS Sections 479, 480, and 482 without a live Supabase connection.",
    },
  ],
  documents: [
    {
      id: "sample-doc-1",
      title: "[SAMPLE] Draft Bail Petition under Sec. 480 BNSS",
      doc_type: "bail_application",
      bail_type: "Regular Bail (Sec. 480 BNSS)",
      created_at: "2026-01-12T11:30:00.000Z",
    },
  ],
};
