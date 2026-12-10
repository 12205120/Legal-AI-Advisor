"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Clock, GraduationCap, Lock, LogOut, Scale, ShieldCheck, User } from "lucide-react";
import { EmptyState, ErrorState } from "@/app/components/ui/StateDisplay";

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

interface StoredUser {
  email?: string;
  firstName?: string;
  first_name?: string;
  lastName?: string;
  last_name?: string;
  role?: string;
}

export default function ProfileModule() {
  const [activeRole, setActiveRole] = useState<string | null>(null);
  const [studentType, setStudentType] = useState<"LAW_STUDENT" | "NORMAL_USER" | null>(null);

  const [isLogin, setIsLogin] = useState(true);
  const [isOtpStep, setIsOtpStep] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [showAllHistory, setShowAllHistory] = useState(false);

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    otp: "",
    college: "",
    registrationNo: "",
    govtId: "",
    judicialId: "",
  });
  const [userProfile, setUserProfile] = useState<StoredUser | null>(null);
  const [userHistory, setUserHistory] = useState<HistoryItem[]>([]);
  const [usageStats, setUsageStats] = useState<UsageStatItem[]>([]);

  useEffect(() => {
    const savedUser = localStorage.getItem("nyaya_user");
    if (savedUser) {
      try {
        const user: StoredUser = JSON.parse(savedUser);
        setUserProfile(user);
        setFormData((prev) => ({
          ...prev,
          firstName: user.firstName || user.first_name || "",
          lastName: user.lastName || user.last_name || "",
          email: user.email || "",
        }));
        setActiveRole(user.role || "STUDENT");
        setIsAuthenticated(true);
      } catch {
        console.error("Failed to parse user session");
      }
    }

    import("@/app/lib/history").then((m) => {
      setUserHistory(m.getHistory());
      setUsageStats(m.getUsageStats());
    });
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setAuthError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setAuthError("");
    try {
      const authUrl = "/api/auth";

      if (isLogin) {
        const loginRes = await fetch(`${authUrl}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: formData.email, password: formData.password }),
        });
        const loginData = await loginRes.json();
        if (loginData.status === "success") {
          setUserProfile(loginData.user);
          setFormData((prev) => ({
            ...prev,
            firstName: loginData.user.first_name || "",
            lastName: loginData.user.last_name || "",
          }));
        } else {
          setAuthError(loginData.error || "Invalid login credentials.");
          setIsLoading(false);
          return;
        }
      } else {
        const regRes = await fetch(`${authUrl}/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: formData.email,
            password: formData.password,
            first_name: formData.firstName,
            last_name: formData.lastName,
            role: activeRole,
            college: formData.college,
            registration_no: formData.registrationNo,
            govt_id: formData.govtId,
            judicial_id: formData.judicialId,
          }),
        });
        const regData = await regRes.json();
        if (regData.status !== "success") {
          setAuthError(regData.error || "Registration failed.");
          setIsLoading(false);
          return;
        }
      }

      const otpRes = await fetch(`${authUrl}/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.email }),
      });

      if (otpRes.ok) {
        const otpData = await otpRes.json();
        if (otpData.status === "success") {
          setIsOtpStep(true);
        } else {
          setAuthError(otpData.message || "Failed to dispatch verification OTP.");
        }
      } else {
        setAuthError("Authentication server returned an error while sending OTP.");
      }
    } catch {
      setAuthError("Unable to reach authentication service. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpVerify = async (e: React.FormEvent, manualOtp?: string) => {
    e.preventDefault();
    setIsLoading(true);
    setAuthError("");
    const otpToVerify = manualOtp || formData.otp;
    try {
      const authUrl = "/api/auth";
      const res = await fetch(`${authUrl}/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.email, otp: otpToVerify }),
      });
      const data = await res.json();
      if (data.status === "success") {
        setIsOtpStep(false);
        setIsAuthenticated(true);
        const userData = {
          email: formData.email,
          firstName: formData.firstName || userProfile?.first_name || "",
          lastName: formData.lastName || userProfile?.last_name || "",
          role: activeRole || userProfile?.role || "STUDENT",
          ...userProfile,
        };
        localStorage.setItem("nyaya_user", JSON.stringify(userData));
      } else {
        setAuthError(data.error || "Invalid verification code.");
      }
    } catch {
      setAuthError("Verification failed. Please request a fresh OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  // Authenticated Dashboard View
  if (isAuthenticated) {
    const totalActions = usageStats.reduce((acc, s) => acc + s.count, 0);
    const stats = [
      { label: "Total Usage", value: totalActions.toString(), unit: "Actions" },
      { label: "History Entries", value: userHistory.length.toString(), unit: "Recorded" },
      {
        label: "Logic Analyses",
        value: (usageStats.find((s) => s.name === "Logic Solver")?.count || 0).toString(),
        unit: "Sessions",
      },
      {
        label: "Assessments",
        value: (usageStats.find((s) => s.name === "Assessment")?.count || 0).toString(),
        unit: "Completed",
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
      <div className="space-y-8 animate-in">
        {/* Profile Banner */}
        <div className="glass-navy rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#08111F] border border-[#C6A463]/50 flex items-center justify-center font-serif-display text-3xl font-bold text-[#DFC792]">
              {(formData.firstName?.[0] || formData.email?.[0] || "N").toUpperCase()}
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-[#C6A463]">
                Verified Chambers Identity
              </div>
              <h1 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3] mt-0.5">
                {formData.firstName ? `Welcome, ${formData.firstName}` : "Chambers Profile"}
              </h1>
              <div className="flex flex-wrap items-center gap-2.5 mt-2">
                <span className="px-3 py-0.5 rounded-full bg-[#C6A463]/15 border border-[#C6A463]/35 text-[#DFC792] text-[11px] font-mono uppercase">
                  {activeRole || "MEMBER"}
                </span>
                <span className="text-xs text-[#F7F4EC]/65">{formData.email}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsAuthenticated(false);
              setIsOtpStep(false);
              setFormData({
                firstName: "",
                lastName: "",
                email: "",
                password: "",
                otp: "",
                college: "",
                registrationNo: "",
                govtId: "",
                judicialId: "",
              });
              localStorage.removeItem("nyaya_user");
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#C6A463]/30 bg-[#08111F] hover:border-rose-400/50 text-xs font-semibold text-[#F7F4EC]/85 hover:text-rose-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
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

        {/* Breakdown & History */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-navy rounded-3xl p-6 sm:p-8 space-y-6">
            <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
              Module Activity Distribution
            </h2>
            <div className="space-y-5">
              {modules.map((mod) => (
                <div key={mod.name} className="space-y-2">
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

          <div className="glass-navy rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
                Activity Log
              </h2>
              <Clock className="w-4 h-4 text-[#C6A463]" aria-hidden="true" />
            </div>

            {visibleHistory.length === 0 ? (
              <EmptyState
                title="No Activity Yet"
                description="Use Scenario Generator, Logic Solver, Library AI, or Assessment to record local session history."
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
                    className="w-full py-2.5 rounded-xl border border-[#C6A463]/25 text-xs font-semibold text-[#DFC792] hover:bg-[#13233B] transition-colors"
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

  // Unauthenticated / Onboarding Flow
  const currentStepKey = isOtpStep
    ? "otp"
    : !isLogin && !activeRole
    ? "role"
    : !isLogin && activeRole === "STUDENT" && !studentType
    ? "student_type"
    : "details";

  return (
    <div className="min-h-[70vh] flex items-center justify-center py-6">
      <div className="w-full max-w-2xl">
        <AnimatePresence mode="wait">
          {currentStepKey === "otp" && (
            <motion.div
              key="step-otp"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="glass-navy rounded-3xl p-8 sm:p-10 text-center space-y-6"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#C6A463]/15 border border-[#C6A463]/35 flex items-center justify-center mx-auto text-[#C6A463]">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="font-serif-display text-3xl font-bold text-[#FAF8F3]">
                  Email Verification Required
                </h2>
                <p className="text-sm text-[#F7F4EC]/70">
                  Enter the 6-digit verification code sent to{" "}
                  <strong className="text-[#FAF8F3]">{formData.email}</strong>.
                </p>
              </div>

              {authError && <ErrorState title="Verification Issue" message={authError} />}

              <form onSubmit={handleOtpVerify} className="space-y-5">
                <label htmlFor="otp-input" className="sr-only">
                  6-digit OTP verification code
                </label>
                <input
                  id="otp-input"
                  type="text"
                  name="otp"
                  value={formData.otp}
                  onChange={handleInputChange}
                  placeholder="Enter 6-digit code"
                  className="w-full bg-[#08111F] border border-[#C6A463]/30 p-5 rounded-2xl text-[#FAF8F3] text-center text-2xl font-mono tracking-[0.4em] focus:border-[#C6A463] focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-4 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  {isLoading ? "Verifying Code..." : "Verify & Enter Chambers"}
                </button>
              </form>

              <button
                type="button"
                onClick={() => setIsOtpStep(false)}
                className="text-xs text-[#F7F4EC]/60 hover:text-[#DFC792] uppercase tracking-wider font-semibold"
              >
                ← Back to Sign In
              </button>
            </motion.div>
          )}

          {currentStepKey === "role" && (
            <motion.div
              key="step-role"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="space-y-8 text-center"
            >
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#C6A463]">
                  Step 1 of 3 · Identity Setup
                </div>
                <h2 className="font-serif-display text-4xl font-bold text-[#FAF8F3]">
                  Select Your Legal Role
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    id: "STUDENT",
                    label: "Citizen / Student",
                    desc: "Legal study & research",
                    icon: GraduationCap,
                  },
                  {
                    id: "LAWYER",
                    label: "Advocate",
                    desc: "Practice & drafting tools",
                    icon: Scale,
                  },
                  {
                    id: "JUDGE",
                    label: "Judicial Officer",
                    desc: "Bench evaluation view",
                    icon: ShieldCheck,
                  },
                ].map((r) => {
                  const Icon = r.icon;
                  return (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() => setActiveRole(r.id)}
                      className="glass-navy rounded-2xl p-6 text-center hover:border-[#C6A463] transition-all space-y-3"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#C6A463]/15 border border-[#C6A463]/30 flex items-center justify-center mx-auto text-[#C6A463]">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="font-serif-display text-xl font-bold text-[#FAF8F3]">
                        {r.label}
                      </div>
                      <p className="text-xs text-[#F7F4EC]/65">{r.desc}</p>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIsLogin(true)}
                className="text-xs font-semibold text-[#DFC792] hover:underline uppercase tracking-wider"
              >
                Already registered? Sign In
              </button>
            </motion.div>
          )}

          {currentStepKey === "student_type" && (
            <motion.div
              key="step-student-type"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="glass-navy rounded-3xl p-8 space-y-6"
            >
              <div className="text-center space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-[0.22em] text-[#C6A463]">
                  Step 2 of 3
                </div>
                <h2 className="font-serif-display text-3xl font-bold text-[#FAF8F3]">
                  Specify Academic or Citizen Track
                </h2>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setStudentType("LAW_STUDENT")}
                  className="w-full p-5 rounded-2xl bg-[#08111F] border border-[#C6A463]/25 hover:border-[#C6A463] text-left transition-colors"
                >
                  <div className="font-serif-display text-xl font-bold text-[#FAF8F3]">
                    Law Student
                  </div>
                  <div className="text-xs text-[#F7F4EC]/65 mt-1">
                    Enrolled in an Indian law college or university faculty
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setStudentType("NORMAL_USER")}
                  className="w-full p-5 rounded-2xl bg-[#08111F] border border-[#C6A463]/25 hover:border-[#C6A463] text-left transition-colors"
                >
                  <div className="font-serif-display text-xl font-bold text-[#FAF8F3]">
                    Citizen Researcher
                  </div>
                  <div className="text-xs text-[#F7F4EC]/65 mt-1">
                    Exploring Indian statutes, rights, and legal literacy
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveRole(null)}
                className="text-xs text-[#F7F4EC]/60 hover:text-[#DFC792] uppercase tracking-wider font-semibold"
              >
                ← Back to Roles
              </button>
            </motion.div>
          )}

          {currentStepKey === "details" && (
            <motion.div
              key="step-details"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="glass-navy rounded-3xl p-7 sm:p-10 space-y-6"
            >
              {!isLogin && (
                <button
                  type="button"
                  onClick={() => (studentType ? setStudentType(null) : setActiveRole(null))}
                  className="text-xs text-[#F7F4EC]/60 hover:text-[#DFC792] uppercase tracking-wider font-semibold"
                >
                  ← Change Role Selection
                </button>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C6A463] flex items-center gap-2">
                  <User className="w-3.5 h-3.5" aria-hidden="true" />
                  Nyaya AI Authentication
                </div>
                <h2 className="font-serif-display text-3xl sm:text-4xl font-bold text-[#FAF8F3]">
                  {isLogin ? "Sign In to Chambers" : "Complete Registration"}
                </h2>
              </div>

              {authError && <ErrorState title="Authentication Error" message={authError} />}

              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin && (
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

                {!isLogin && activeRole === "STUDENT" && studentType === "LAW_STUDENT" && (
                  <div className="space-y-4">
                    <select
                      name="college"
                      required
                      value={formData.college}
                      onChange={handleInputChange}
                      className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                    >
                      <option value="" disabled>
                        Select Law College
                      </option>
                      {lawColleges.map((c, i) => (
                        <option key={i} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      name="registrationNo"
                      placeholder="College Registration No."
                      required
                      value={formData.registrationNo}
                      onChange={handleInputChange}
                      className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                    />
                  </div>
                )}

                {!isLogin && activeRole === "LAWYER" && (
                  <input
                    type="text"
                    name="govtId"
                    placeholder="Advocate Bar Council Enrollment ID"
                    required
                    value={formData.govtId}
                    onChange={handleInputChange}
                    className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                  />
                )}

                {!isLogin && activeRole === "JUDGE" && (
                  <input
                    type="text"
                    name="judicialId"
                    placeholder="Judicial Officer / Academic Faculty ID"
                    required
                    value={formData.judicialId}
                    onChange={handleInputChange}
                    className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                  />
                )}

                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  placeholder="Password"
                  className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
                  required
                />

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-4 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  {isLoading
                    ? "Authenticating..."
                    : isLogin
                    ? "Continue with Email OTP"
                    : "Create Account & Send OTP"}
                </button>

                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsLogin(!isLogin);
                      setAuthError("");
                    }}
                    className="text-xs text-[#DFC792] hover:underline font-medium"
                  >
                    {isLogin ? "New to Nyaya AI? Register an account" : "Already registered? Sign in"}
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
