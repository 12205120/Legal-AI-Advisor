"use client";
import React from "react";
import { AlertCircle, Loader2, Scale, RefreshCw } from "lucide-react";

export function LoadingState({
  title = "Retrieving Legal Records",
  subtitle = "Cross-referencing verified statutes and indexed authorities...",
}: {
  title?: string;
  subtitle?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-[#38BDF8]/20 bg-[#0B1528]/80 backdrop-blur-md p-8 md:p-10 flex flex-col items-center justify-center text-center space-y-4"
    >
      <div className="w-12 h-12 rounded-full border border-[#38BDF8]/30 bg-[#3B82F6]/15 flex items-center justify-center">
        <Loader2 className="w-5 h-5 text-[#38BDF8] animate-spin" aria-hidden="true" />
      </div>
      <div className="space-y-1.5 max-w-md">
        <p className="font-serif-display text-xl font-semibold text-[#F1F5F9] tracking-tight">
          {title}
        </p>
        <p className="text-xs text-[#94A3B8] leading-relaxed">{subtitle}</p>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[#38BDF8]/15 bg-[#0B1528]/50 p-8 md:p-10 flex flex-col items-center justify-center text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl border border-[#38BDF8]/25 bg-[#3B82F6]/10 flex items-center justify-center text-[#38BDF8]">
        {icon || <Scale className="w-5 h-5" aria-hidden="true" />}
      </div>
      <div className="space-y-1.5 max-w-md">
        <h3 className="font-serif-display text-xl font-semibold text-[#F1F5F9]">{title}</h3>
        <p className="text-sm text-[#94A3B8] leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-2 px-5 py-2.5 rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 border border-[#38BDF8]/40 text-[#7DD3FC] text-xs font-semibold tracking-wider uppercase transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Unable to Complete Request",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-rose-400/30 bg-rose-950/25 p-5 md:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-300 shrink-0">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h4 className="text-sm font-semibold text-[#F1F5F9]">{title}</h4>
          <p className="text-xs text-[#CBD5E1] mt-1 leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#38BDF8]/35 bg-[#0B1528] hover:bg-[#11203B] text-[#7DD3FC] text-xs font-semibold transition-colors shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}
