"use client";
import React, { useState } from "react";
import Link from "next/link";
import { Lock, ArrowLeft, CheckCircle2 } from "lucide-react";
import { BrandMark } from "../../components/ui/BrandMark";
import { ErrorState } from "../../components/ui/StateDisplay";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== "success") {
        setError(data.error || "Unable to update password. Please request a fresh recovery email.");
      } else {
        setDone(true);
      }
    } catch {
      setError("Unable to reach authentication service.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08111F] text-[#F7F4EC] flex items-center justify-center p-6">
      <div className="w-full max-w-md glass-navy rounded-3xl p-8 space-y-6">
        <div className="flex items-center gap-3">
          <BrandMark className="w-9 h-9" />
          <div>
            <div className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
              Nyaya <span className="text-[#C6A463]">AI</span>
            </div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-[#F7F4EC]/50">
              Password Recovery
            </div>
          </div>
        </div>

        {done ? (
          <div className="space-y-5 text-center py-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-950/50 border border-emerald-400/40 flex items-center justify-center mx-auto text-emerald-300">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="font-serif-display text-2xl font-bold text-[#FAF8F3]">
              Password Updated
            </h1>
            <p className="text-sm text-[#F7F4EC]/75 leading-relaxed">
              Your credentials have been securely updated. Return to your profile workspace to
              continue.
            </p>
            <Link
              href="/?tab=profile"
              className="inline-flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] text-[#08111F] text-xs font-bold uppercase tracking-wider"
            >
              Continue to Chambers
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <h1 className="font-serif-display text-3xl font-bold text-[#FAF8F3] flex items-center gap-2">
                <Lock className="w-5 h-5 text-[#C6A463]" aria-hidden="true" />
                Set New Password
              </h1>
              <p className="text-xs text-[#F7F4EC]/65">
                Choose a strong password of at least 8 characters.
              </p>
            </div>

            {error && <ErrorState title="Recovery Error" message={error} />}

            <div className="space-y-1.5">
              <label
                htmlFor="new-password"
                className="block text-[11px] font-mono uppercase tracking-wider text-[#C6A463]"
              >
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-password"
                className="block text-[11px] font-mono uppercase tracking-wider text-[#C6A463]"
              >
                Confirm Password
              </label>
              <input
                id="confirm-password"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={8}
                className="w-full bg-[#08111F] border border-[#C6A463]/25 p-3.5 rounded-xl text-sm text-[#FAF8F3] focus:border-[#C6A463] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-[#C6A463] hover:bg-[#DFC792] disabled:opacity-50 text-[#08111F] text-xs font-bold uppercase tracking-wider"
            >
              {loading ? "Updating Password..." : "Update Password"}
            </button>

            <Link
              href="/?tab=profile"
              className="inline-flex items-center gap-1.5 text-xs text-[#F7F4EC]/65 hover:text-[#DFC792]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to Sign In
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
