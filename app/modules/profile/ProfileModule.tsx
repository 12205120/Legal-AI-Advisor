"use client";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  GraduationCap,
  KeyRound,
  LogOut,
  RefreshCw,
  Save,
  Scale,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "@/app/components/ui/StateDisplay";
import type {
  AppRole,
  SupabaseConnectionState,
  UserProfile,
} from "@/app/lib/auth/server-auth";
import { DEMO_PERSONAS, DEMO_SAMPLE_RECORDS } from "@/app/lib/demo_data";

const lawColleges = [
  "National Law School of India University (NLSIU), Bengaluru",
  "National Law University (NLU), Delhi",
  "NALSAR University of Law, Hyderabad",
  "The West Bengal National University of Juridical Sciences (NUJS), Kolkata",
  "Symbiosis Law School, Pune",
  "Faculty of Law, University of Delhi",
  "Jindal Global Law School, Sonipat",
  "Government Law College, Mumbai",
  "ILS Law College, Pune",
  "Gujarat National Law University (GNLU), Gandhinagar",
];

interface HistoryItem {
  type: string;
  action: string;
  time: string;
}

interface UsageStatItem {
  name: string;
  progress: number;
  count: number;
}

interface VerificationReq {
  id: string;
  requested_role: "advocate" | "judge";
  credential_id: string;
  issuing_authority: string;
  status: string;
  created_at: string;
}

type AuthMode = "login" | "register" | "forgot";

const ROLE_LABELS: Record<AppRole, string> = {
  student: "Student",
  legal_trainee: "Legal Trainee",
  advocate: "Advocate",
  judge: "Judge",
  admin: "Administrator",
};

export default function ProfileModule() {
  const [connectionState, setConnectionState] = useState<SupabaseConnectionState | "checking">(
    "checking"
  );
  const [connectionDetail, setConnectionDetail] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Editable profile details state
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editCollegeName, setEditCollegeName] = useState("");
  const [editRegistrationNo, setEditRegistrationNo] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveMsg, setProfileSaveMsg] = useState("");
  const [profileSaveErr, setProfileSaveErr] = useState("");

  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [selectedSignupRole, setSelectedSignupRole] = useState<Exclude<AppRole, "admin"> | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");
  const [showAllHistory, setShowAllHistory] = useState(false);

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    college: "",
    registrationNo: "",
    govtId: "",
    judicialId: "",
  });

  // Verification submission state
  const [verifRequests, setVerifRequests] = useState<VerificationReq[]>([]);
  const [verifRole, setVerifRole] = useState<"advocate" | "judge">("advocate");
  const [verifCredentialId, setVerifCredentialId] = useState("");
  const [verifAuthority, setVerifAuthority] = useState("Bar Council of India");
  const [verifNotes, setVerifNotes] = useState("");
  const [verifLoading, setVerifLoading] = useState(false);
  const [verifMessage, setVerifMessage] = useState("");

  const [userHistory, setUserHistory] = useState<HistoryItem[]>([]);
  const [usageStats, setUsageStats] = useState<UsageStatItem[]>([]);

  const syncEditFields = (p: UserProfile) => {
    setEditFirstName(p.first_name || "");
    setEditLastName(p.last_name || "");
    setEditCollegeName(p.college_name || "");
    setEditRegistrationNo(p.registration_no || "");
    setProfileSaveMsg("");
    setProfileSaveErr("");
  };

  const loadSession = useCallback(async () => {
    setCheckingSession(true);
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setConnectionState("connection_error");
        setConnectionDetail(`Auth status check returned HTTP ${res.status}.`);
        setProfile(null);
        return;
      }

      const data = await res.json();
      const nextState: SupabaseConnectionState =
        data.connectionState ||
        (data.configured
          ? data.authenticated
            ? "connected"
            : "authentication_required"
          : "configuration_missing");

      setConnectionState(nextState);
      setConnectionDetail(typeof data.message === "string" ? data.message : "");

      if (data.authenticated && data.profile) {
        setProfile(data.profile);
        syncEditFields(data.profile);
        setIsDemoMode(false);
        localStorage.setItem(
          "nyaya_user",
          JSON.stringify({
            email: data.profile.email,
            firstName: data.profile.first_name,
            lastName: data.profile.last_name,
            role: data.profile.role,
          })
        );
        // Fetch verification requests if authenticated
        fetch("/api/verification/request")
          .then((r) => (r.ok ? r.json() : null))
          .then((vr) => {
            if (vr?.requests) setVerifRequests(vr.requests);
          })
          .catch(() => {});
      } else {
        setProfile(null);
      }
    } catch {
      setConnectionState("connection_error");
      setConnectionDetail("Could not reach /api/auth/me to verify Supabase session.");
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
    import("@/app/lib/history").then((m) => {
      setUserHistory(m.getHistory());
      setUsageStats(m.getUsageStats());
    });
  }, [loadSession]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setAuthError("");
    setAuthSuccess("");
  };

  const enterDemoPersona = (personaKey: Exclude<AppRole, "admin">) => {
    const demo = DEMO_PERSONAS[personaKey];
    setProfile(demo.profile);
    syncEditFields(demo.profile);
    setIsDemoMode(true);
    setAuthError("");
    setAuthSuccess("");
  };

  const handleSaveProfileDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setProfileSaveMsg("");
    setProfileSaveErr("");

    if (!editFirstName.trim()) {
      setProfileSaveErr("First name cannot be blank.");
      return;
    }

    if (isDemoMode) {
      setProfile({
        ...profile,
        first_name: editFirstName.trim(),
        last_name: editLastName.trim(),
        college_name: editCollegeName.trim() || null,
        registration_no: editRegistrationNo.trim() || null,
      });
      setProfileSaveMsg("[DEMO MODE] Updated sample profile locally (not saved to Supabase).");
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: editFirstName.trim(),
          last_name: editLastName.trim(),
          college_name: editCollegeName.trim(),
          registration_no: editRegistrationNo.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "success" || !data.profile) {
        setProfileSaveErr(data.error || "Could not update profile details.");
        return;
      }
      setProfile(data.profile);
      syncEditFields(data.profile);
      setProfileSaveMsg("Profile updated securely in Supabase.");
    } catch {
      setProfileSaveErr("Network error updating profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setAuthError("");
    setAuthSuccess("");

    try {
      if (authMode === "forgot") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: formData.email }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.error || "Unable to send password recovery email.");
        } else {
          setAuthSuccess(
            data.message || "Recovery email sent. Follow the link in your inbox to reset your password."
          );
        }
        return;
      }

      if (authMode === "login") {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: formData.email, password: formData.password }),
        });
        const data = await res.json();
        if (!res.ok || data.status !== "success") {
          setAuthError(data.error || "Invalid email or password.");
          return;
        }
        await loadSession();
        return;
      }

      // Registration
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.email,
          password: formData.password,
          first_name: formData.firstName,
          last_name: formData.lastName,
          role: selectedSignupRole || "student",
          college: formData.college,
          registration_no: formData.registrationNo,
          govt_id: formData.govtId,
          judicial_id: formData.judicialId,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        setAuthError(data.error || "Registration could not be completed.");
        return;
      }

      if (data.requiresEmailConfirmation) {
        setAuthSuccess(
          data.message ||
            "Account created. Confirm your email address before signing in. Professional roles remain pending verification."
        );
        setAuthMode("login");
      } else {
        await loadSession();
      }
    } catch {
      setAuthError("Unable to reach the authentication endpoint. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    if (!isDemoMode) {
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    }
    localStorage.removeItem("nyaya_user");
    setProfile(null);
    setIsDemoMode(false);
    setAuthMode("login");
    setSelectedSignupRole(null);
  };

  const handleVerificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      setVerifMessage(
        "[DEMO MODE] Sample verification submitted locally. Connect Supabase to submit real credentials."
      );
      return;
    }
    setVerifLoading(true);
    setVerifMessage("");
    try {
      const res = await fetch("/api/verification/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requested_role: verifRole,
          credential_id: verifCredentialId,
          issuing_authority: verifAuthority,
          supporting_notes: verifNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifMessage(data.error || "Could not submit verification request.");
      } else {
        setVerifMessage(data.message);
        setVerifCredentialId("");
        setVerifNotes("");
        if (data.request) {
          setVerifRequests((prev) => [data.request, ...prev]);
        }
      }
    } catch {
      setVerifMessage("Network error while submitting verification request.");
    } finally {
      setVerifLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <LoadingState
        title="Checking Chambers Session"
        subtitle="Verifying authentication status and server-assigned role permissions..."
      />
    );
  }

  // ── AUTHENTICATED OR DEMO DASHBOARD VIEW ──
  if (profile) {
    const isVerifiedPro =
      profile.verification_status === "verified" &&
      (profile.role === "advocate" || profile.role === "judge" || profile.role === "admin");

    const totalActions = usageStats.reduce((acc, s) => acc + s.count, 0);
    const stats = [
      { label: "Workspace Actions", value: totalActions.toString(), unit: "Recorded" },
      { label: "History Entries", value: userHistory.length.toString(), unit: "Local" },
      {
        label: "Logic Analyses",
        value: (usageStats.find((s) => s.name === "Logic Solver")?.count || 0).toString(),
        unit: "Sessions",
      },
      {
        label: "Assessments",
        value: (usageStats.find((s) => s.name === "Assessment")?.count || 0).toString(),
        unit: "Drills",
      },
    ];

    const modules =
      usageStats.length > 0
        ? usageStats
        : [
            { name: "Logic Solver", progress: 0, count: 0 },
            { name: "Scenario Generator", progress: 0, count: 0 },
            { name: "Assessment", progress: 0, count: 0 },
            { name: "Library", progress: 0, count: 0 },
          ];

    const visibleHistory = showAllHistory ? userHistory : userHistory.slice(0, 6);

    return (
      <div className="space-y-6 animate-in">
        {isDemoMode && (
          <div className="rounded-2xl border border-amber-400/40 bg-amber-950/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-amber-200 font-bold">
                  Demo Mode Active — Sample Data Only
                </div>
                <p className="text-xs text-[#F7F4EC]/75 mt-1">
                  You are viewing sample profile data ({profile.email}). Changes are not saved to
                  Supabase.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["student", "legal_trainee", "advocate", "judge"] as const).map((k) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => enterDemoPersona(k)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-mono border transition-colors ${
                    profile.id === DEMO_PERSONAS[k].profile.id
                      ? "bg-[#C6A463] border-[#C6A463] text-[#08111F] font-bold"
                      : "bg-[#08111F] border-[#C6A463]/30 text-[#F7F4EC]/80"
                  }`}
                >
                  {ROLE_LABELS[k]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Profile Header */}
        <div className="glass-navy rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#08111F] border border-[#C6A463]/50 flex items-center justify-center font-serif-display text-3xl font-bold text-[#DFC792]">
              {(profile.first_name?.[0] || profile.email?.[0] || "N").toUpperCase()}
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-[#C6A463]">
                {isDemoMode ? "Sample Persona" : "Supabase Verified Session"}
              </div>
              <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3] mt-0.5">
                {profile.first_name
                  ? `${profile.first_name} ${profile.last_name}`.trim()
                  : "Chambers Profile"}
              </h1>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className="px-3 py-0.5 rounded-full bg-[#C6A463]/15 border border-[#C6A463]/35 text-[#DFC792] text-[11px] font-mono uppercase">
                  Active Role: {ROLE_LABELS[profile.role]}
                </span>
                {isVerifiedPro ? (
                  <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-emerald-950/50 border border-emerald-400/40 text-emerald-300 text-[11px] font-mono">
                    <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Verified Professional
                  </span>
                ) : profile.verification_status === "pending" ? (
                  <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-amber-950/50 border border-amber-400/40 text-amber-200 text-[11px] font-mono">
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    {ROLE_LABELS[profile.requested_role]} Verification Pending
                  </span>
                ) : null}
                <span className="text-xs text-[#F7F4EC]/65">{profile.email}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#C6A463]/30 bg-[#08111F] hover:border-rose-400/50 text-xs font-semibold text-[#F7F4EC]/85 hover:text-rose-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            {isDemoMode ? "Exit Demo Mode" : "Sign Out"}
          </button>
        </div>

        {/* Role Security Notice when pending */}
        {profile.requested_role !== profile.role && (
          <div className="rounded-2xl border border-[#C6A463]/30 bg-[#0D192B]/80 p-5 text-xs sm:text-sm text-[#F7F4EC]/80 leading-relaxed">
            <strong className="text-[#DFC792]">Privilege Safeguard:</strong> You requested the{" "}
            <strong>{ROLE_LABELS[profile.requested_role]}</strong> role. Professional privileges
            are never granted solely from signup selection—your active server-enforced role remains{" "}
            <strong>{ROLE_LABELS[profile.role]}</strong> until your credential verification request
            is approved.
          </div>
        )}

        {/* Editable Profile Information */}
        <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-[#C6A463]">
                Profile Details
              </div>
              <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                Account &amp; Academic Details
              </h2>
            </div>
            <span className="text-[11px] font-mono text-[#F7F4EC]/55">
              Role &amp; verification fields are server-managed
            </span>
          </div>

          <form onSubmit={handleSaveProfileDetails} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-edit-first"
                  className="block text-[11px] font-mono uppercase text-[#C6A463]"
                >
                  First Name
                </label>
                <input
                  id="profile-edit-first"
                  type="text"
                  required
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-edit-last"
                  className="block text-[11px] font-mono uppercase text-[#C6A463]"
                >
                  Last Name
                </label>
                <input
                  id="profile-edit-last"
                  type="text"
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-edit-college"
                  className="block text-[11px] font-mono uppercase text-[#C6A463]"
                >
                  Institution / Chambers
                </label>
                <input
                  id="profile-edit-college"
                  type="text"
                  value={editCollegeName}
                  onChange={(e) => setEditCollegeName(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-edit-reg"
                  className="block text-[11px] font-mono uppercase text-[#C6A463]"
                >
                  Registration No.
                </label>
                <input
                  id="profile-edit-reg"
                  type="text"
                  value={editRegistrationNo}
                  onChange={(e) => setEditRegistrationNo(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                />
              </div>
            </div>

            {profileSaveErr && <ErrorState title="Profile Update Error" message={profileSaveErr} />}
            {profileSaveMsg && (
              <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-400/35 text-xs text-emerald-200">
                {profileSaveMsg}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                {savingProfile ? "Saving..." : "Save Profile Changes"}
              </button>
            </div>
          </form>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat) => (
            <div key={stat.label} className="glass-navy rounded-2xl p-5 space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#C6A463]">
                {stat.label}
              </div>
              <div className="font-serif-display text-3xl font-bold text-[#FAF8F3]">
                {stat.value}{" "}
                <span className="text-xs font-sans font-normal text-[#F7F4EC]/55">{stat.unit}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Verification Request + Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Professional Verification Workflow */}
            {!isVerifiedPro && (
              <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-5">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono uppercase tracking-widest text-[#C6A463]">
                    Separate Credential Verification
                  </div>
                  <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                    Apply for Advocate or Judge Verification
                  </h2>
                  <p className="text-xs text-[#F7F4EC]/65 leading-relaxed">
                    Submit your Bar Council enrollment or Judicial Officer credentials for review.
                    Privileges upgrade only after server-side approval.
                  </p>
                </div>

                <form onSubmit={handleVerificationSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="verif-role"
                        className="block text-[11px] font-mono uppercase text-[#C6A463]"
                      >
                        Requested Role
                      </label>
                      <select
                        id="verif-role"
                        value={verifRole}
                        onChange={(e) => {
                          const r = e.target.value as "advocate" | "judge";
                          setVerifRole(r);
                          setVerifAuthority(
                            r === "advocate"
                              ? "Bar Council of India / State Bar"
                              : "High Court / Judicial Registry"
                          );
                        }}
                        className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3 rounded-xl text-sm text-[#FAF8F3]"
                      >
                        <option value="advocate">Advocate</option>
                        <option value="judge">Judge</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="verif-cred"
                        className="block text-[11px] font-mono uppercase text-[#C6A463]"
                      >
                        {verifRole === "advocate" ? "Bar Council Enrollment ID" : "Judicial Officer ID"}
                      </label>
                      <input
                        id="verif-cred"
                        type="text"
                        required
                        value={verifCredentialId}
                        onChange={(e) => setVerifCredentialId(e.target.value)}
                        placeholder={verifRole === "advocate" ? "e.g., MAH/2021/4412" : "e.g., JUD-MH-019"}
                        className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3 rounded-xl text-sm font-mono text-[#FAF8F3]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="verif-auth"
                      className="block text-[11px] font-mono uppercase text-[#C6A463]"
                    >
                      Issuing Authority
                    </label>
                    <input
                      id="verif-auth"
                      type="text"
                      required
                      value={verifAuthority}
                      onChange={(e) => setVerifAuthority(e.target.value)}
                      className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3 rounded-xl text-sm text-[#FAF8F3]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="verif-notes"
                      className="block text-[11px] font-mono uppercase text-[#C6A463]"
                    >
                      Supporting Notes (Optional)
                    </label>
                    <input
                      id="verif-notes"
                      type="text"
                      value={verifNotes}
                      onChange={(e) => setVerifNotes(e.target.value)}
                      placeholder="Court jurisdiction or institution reference"
                      className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3 rounded-xl text-sm text-[#FAF8F3]"
                    />
                  </div>

                  {verifMessage && (
                    <div className="p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/35 text-xs text-[#DFC792]">
                      {verifMessage}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={verifLoading}
                    className="px-5 py-3 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider"
                  >
                    {verifLoading ? "Submitting..." : "Submit Verification Request"}
                  </button>
                </form>

                {verifRequests.length > 0 && (
                  <div className="pt-3 border-t border-[#C6A463]/15 space-y-2">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                      Recent Verification Submissions
                    </div>
                    {verifRequests.map((vr) => (
                      <div
                        key={vr.id}
                        className="p-3 rounded-xl bg-[#08111F] border border-[#C6A463]/15 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#FAF8F3] uppercase">
                            {vr.requested_role}
                          </span>{" "}
                          <span className="font-mono text-[#F7F4EC]/60">· {vr.credential_id}</span>
                        </div>
                        <span className="font-mono text-[11px] uppercase text-[#DFC792]">
                          {vr.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Module Distribution */}
            <div className="glass-navy rounded-3xl p-6 sm:p-8 space-y-5">
              <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                Module Activity Distribution
              </h2>
              <div className="space-y-4">
                {modules.map((mod) => (
                  <div key={mod.name} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#F7F4EC]/85 font-medium">{mod.name}</span>
                      <span className="font-mono text-[#DFC792]">
                        {mod.progress}% ({mod.count})
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-[#08111F] rounded-full overflow-hidden border border-[#C6A463]/15">
                      <div
                        className="h-full bg-[#C6A463] rounded-full transition-all duration-700"
                        style={{ width: `${mod.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {isDemoMode && (
              <div className="glass-navy rounded-3xl p-6 space-y-3">
                <div className="text-[11px] font-mono uppercase tracking-widest text-[#C6A463]">
                  [SAMPLE DATA] Sample Workspace Records
                </div>
                {DEMO_SAMPLE_RECORDS.scenarios.map((s) => (
                  <div
                    key={s.id}
                    className="p-4 rounded-xl bg-[#08111F] border border-[#C6A463]/20 space-y-1"
                  >
                    <div className="text-xs font-semibold text-[#DFC792]">{s.case_title}</div>
                    <p className="text-xs text-[#F7F4EC]/70">{s.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Activity Feed */}
          <div className="glass-navy rounded-3xl p-6 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                Activity Log
              </h2>
              <Clock className="w-4 h-4 text-[#C6A463]" aria-hidden="true" />
            </div>

            {visibleHistory.length === 0 ? (
              <EmptyState
                title="No Activity Yet"
                description="Use Scenario Generator, Logic Solver, Library AI, or Assessment to record workspace history."
              />
            ) : (
              <div className="space-y-2.5">
                {visibleHistory.map((item, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-xl bg-[#08111F]/80 border border-[#C6A463]/15 space-y-1"
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#C6A463]">
                        {item.type}
                      </span>
                      <span className="text-[10px] text-[#F7F4EC]/45">{item.time}</span>
                    </div>
                    <p className="text-xs text-[#F7F4EC]/85 leading-relaxed">{item.action}</p>
                  </div>
                ))}

                {userHistory.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllHistory((prev) => !prev)}
                    className="w-full py-2.5 rounded-xl border border-[#C6A463]/25 text-xs font-semibold text-[#DFC792] hover:bg-[#13233B]"
                  >
                    {showAllHistory ? "Show Fewer Entries" : `View All History (${userHistory.length})`}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── SIGN IN / REGISTER / FORGOT PASSWORD FLOW ──
  const showRoleStep = authMode === "register" && !selectedSignupRole;

  return (
    <div className="min-h-[70vh] flex items-center justify-center py-6">
      <div className="w-full max-w-2xl space-y-5">
        {connectionState === "configuration_missing" && (
          <div className="rounded-2xl border border-amber-400/35 bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#F7F4EC]/80 leading-relaxed space-y-1">
              <div>
                <strong className="text-amber-200">Supabase Not Connected Yet:</strong> Configure{" "}
                <code className="font-mono text-[#DFC792]">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code className="font-mono text-[#DFC792]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
                <code className="font-mono">.env.local</code>, or preview role workflows in Demo Mode.
              </div>
              {connectionDetail && (
                <div className="text-[11px] font-mono text-amber-200/80">{connectionDetail}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => enterDemoPersona("student")}
              className="px-4 py-2 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold shrink-0"
            >
              Try Demo Mode
            </button>
          </div>
        )}

        {connectionState === "connection_error" && (
          <div className="rounded-2xl border border-rose-400/40 bg-rose-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#F7F4EC]/85 leading-relaxed space-y-1">
              <div className="font-semibold text-rose-200">
                Supabase Connection Error (Credentials Found, Service Unreachable)
              </div>
              <div>
                {connectionDetail ||
                  "Unable to reach your live Supabase project. Verify internet connectivity, project status, and API key validity."}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadSession}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C6A463]/40 bg-[#08111F] text-xs font-semibold text-[#DFC792]"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => enterDemoPersona("student")}
                className="px-3.5 py-2 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold"
              >
                Demo Mode
              </button>
            </div>
          </div>
        )}

        {connectionState === "authentication_required" && (
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/20 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-100">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>
                <strong>Supabase Connected:</strong> Live project &amp; database verified. Sign in or
                register to access your persistent profile.
              </span>
            </div>
          </div>
        )}

        <AnimatePresence mode="wait">
          {showRoleStep ? (
            <motion.div
              key="step-role"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6 text-center"
            >
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#C6A463]">
                  Step 1 of 2 · Role Selection
                </div>
                <h2 className="font-serif-display text-4xl font-bold text-[#FAF8F3]">
                  Choose Your Account Role
                </h2>
                <p className="text-xs text-[#F7F4EC]/65 max-w-lg mx-auto">
                  Advocate and Judge accounts receive standard Student privileges until submitted
                  credentials are verified server-side.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                {[
                  {
                    id: "student" as const,
                    label: "Student",
                    desc: "Law students and citizen learners studying Indian statutes.",
                    badge: "Immediate Access",
                    icon: GraduationCap,
                  },
                  {
                    id: "legal_trainee" as const,
                    label: "Legal Trainee",
                    desc: "Chamber interns and junior trainees drafting petitions.",
                    badge: "Immediate Access",
                    icon: Briefcase,
                  },
                  {
                    id: "advocate" as const,
                    label: "Advocate",
                    desc: "Practicing counsel submitting Bar Council enrollment ID.",
                    badge: "Requires Verification",
                    icon: Scale,
                  },
                  {
                    id: "judge" as const,
                    label: "Judge",
                    desc: "Judicial officer submitting Judicial Officer ID.",
                    badge: "Requires Verification",
                    icon: ShieldCheck,
                  },
                ].map((r) => {
                  const Icon = r.icon;
                  return (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() => setSelectedSignupRole(r.id)}
                      className="glass-navy rounded-2xl p-6 hover:border-[#C6A463] transition-all space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-[#C6A463]/15 border border-[#C6A463]/30 flex items-center justify-center text-[#C6A463]">
                          <Icon className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#DFC792]">
                          {r.badge}
                        </span>
                      </div>
                      <div className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                        {r.label}
                      </div>
                      <p className="text-xs text-[#F7F4EC]/65 leading-relaxed">{r.desc}</p>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setAuthMode("login")}
                className="text-xs font-semibold text-[#DFC792] hover:underline uppercase tracking-wider"
              >
                Already have an account? Sign In
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="step-form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="glass-navy rounded-3xl p-7 sm:p-10 space-y-6"
            >
              {authMode === "register" && selectedSignupRole && (
                <button
                  type="button"
                  onClick={() => setSelectedSignupRole(null)}
                  className="text-xs text-[#F7F4EC]/60 hover:text-[#DFC792] uppercase tracking-wider font-semibold"
                >
                  ← Change Role ({ROLE_LABELS[selectedSignupRole]})
                </button>
              )}

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C6A463] flex items-center gap-2">
                    {authMode === "forgot" ? (
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <User className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    Supabase Auth · Nyaya AI
                  </div>
                  <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3]">
                    {authMode === "login"
                      ? "Sign In to Chambers"
                      : authMode === "forgot"
                      ? "Password Recovery"
                      : `Register as ${ROLE_LABELS[selectedSignupRole || "student"]}`}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => enterDemoPersona("student")}
                  className="px-3.5 py-2 rounded-xl border border-[#C6A463]/30 bg-[#08111F] hover:border-[#C6A463] text-[11px] font-mono text-[#DFC792]"
                >
                  Demo Mode
                </button>
              </div>

              {authError && <ErrorState title="Authentication Notice" message={authError} />}
              {authSuccess && (
                <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-400/35 text-xs sm:text-sm text-emerald-200 leading-relaxed">
                  {authSuccess}
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {authMode === "register" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      name="firstName"
                      value={formData.firstName}
                      onChange={handleInputChange}
                      placeholder="First Name"
                      className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                      required
                    />
                    <input
                      type="text"
                      name="lastName"
                      value={formData.lastName}
                      onChange={handleInputChange}
                      placeholder="Last Name"
                      className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                      required
                    />
                  </div>
                )}

                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder="Email Address"
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                  required
                />

                {authMode === "register" &&
                  (selectedSignupRole === "student" || selectedSignupRole === "legal_trainee") && (
                    <div className="space-y-4">
                      <select
                        name="college"
                        value={formData.college}
                        onChange={handleInputChange}
                        className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                      >
                        <option value="">Select Law College / University (Optional)</option>
                        {lawColleges.map((c, i) => (
                          <option key={i} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        name="registrationNo"
                        placeholder="University / Chamber Registration No. (Optional)"
                        value={formData.registrationNo}
                        onChange={handleInputChange}
                        className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                      />
                    </div>
                  )}

                {authMode === "register" && selectedSignupRole === "advocate" && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      name="govtId"
                      placeholder="Advocate Bar Council Enrollment ID"
                      required
                      value={formData.govtId}
                      onChange={handleInputChange}
                      className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm font-mono text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                    />
                    <p className="text-[11px] text-[#DFC792]/80">
                      Note: Professional Advocate privileges remain disabled until your Bar
                      Council ID is verified.
                    </p>
                  </div>
                )}

                {authMode === "register" && selectedSignupRole === "judge" && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      name="judicialId"
                      placeholder="Judicial Officer ID"
                      required
                      value={formData.judicialId}
                      onChange={handleInputChange}
                      className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm font-mono text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                    />
                    <p className="text-[11px] text-[#DFC792]/80">
                      Note: Judicial privileges remain disabled until your Judicial Officer ID is
                      verified.
                    </p>
                  </div>
                )}

                {authMode !== "forgot" && (
                  <input
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    placeholder="Password (min. 8 characters)"
                    minLength={8}
                    className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                    required
                  />
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-4 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  {isLoading
                    ? "Processing..."
                    : authMode === "login"
                    ? "Sign In"
                    : authMode === "forgot"
                    ? "Send Recovery Link"
                    : "Create Account"}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
                  {authMode === "login" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("register");
                          setSelectedSignupRole(null);
                          setAuthError("");
                          setAuthSuccess("");
                        }}
                        className="text-[#DFC792] hover:underline font-medium"
                      >
                        Create new account
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode("forgot");
                          setAuthError("");
                          setAuthSuccess("");
                        }}
                        className="text-[#F7F4EC]/65 hover:text-[#DFC792]"
                      >
                        Forgot password?
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("login");
                        setAuthError("");
                        setAuthSuccess("");
                      }}
                      className="text-[#DFC792] hover:underline font-medium"
                    >
                      Back to Sign In
                    </button>
                  )}
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
