"use client";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Menu } from "lucide-react";
import { getBackendUrl } from "@/app/lib/legal_service";

const emptySubscribe = () => () => {};

function readStoredInitials(): string {
  try {
    const saved = localStorage.getItem("nyaya_user");
    if (saved) {
      const user = JSON.parse(saved);
      const first = (user.firstName || user.first_name || "").trim()[0] || "";
      const last = (user.lastName || user.last_name || "").trim()[0] || "";
      const emailChar = (user.email || "").trim()[0] || "N";
      return (first + last || emailChar).toUpperCase();
    }
  } catch {
    // Ignore invalid localStorage payload
  }
  return "NY";
}

export default function Topbar({
  onOpenMobileNav,
  onReturnHome,
}: {
  onOpenMobileNav?: () => void;
  onReturnHome?: () => void;
}) {
  const initials = useSyncExternalStore(emptySubscribe, readStoredInitials, () => "NY");
  const [engineLabel, setEngineLabel] = useState("Checking Engine...");
  const [engineOnline, setEngineOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    const backendUrl = getBackendUrl();

    if (!backendUrl) {
      fetch("/api/mapper", { cache: "no-store" })
        .then((r) => {
          if (cancelled) return;
          if (r.ok) {
            setEngineOnline(true);
            setEngineLabel("Next.js Judicial Engine · Active");
          } else {
            setEngineOnline(false);
            setEngineLabel("Client Reference Mode");
          }
        })
        .catch(() => {
          if (!cancelled) {
            setEngineOnline(false);
            setEngineLabel("Client Reference Mode");
          }
        });

      return () => {
        cancelled = true;
      };
    }

    const signal =
      typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(3500)
        : undefined;

    fetch(`${backendUrl}/health`, { signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && data.status === "ok") {
          setEngineOnline(true);
          if (data.ollama_reachable) {
            setEngineLabel(`Llama 3 Local · ${data.vault_chunks ?? 0} FAISS Chunks`);
          } else if (data.cloud_llm_configured) {
            setEngineLabel(`Cloud AI Active · ${data.vault_chunks ?? 0} FAISS Chunks`);
          } else {
            setEngineLabel(`FAISS Vault Ready · ${data.vault_chunks ?? 0} Chunks`);
          }
        } else {
          setEngineOnline(false);
          setEngineLabel("Client Reference Mode");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEngineOnline(false);
          setEngineLabel("Client Reference Mode");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <header className="h-18 sm:h-20 flex items-center justify-between px-4 sm:px-8 border-b border-[#C6A463]/15 bg-[#08111F]/70 backdrop-blur-md shrink-0">
      <div className="flex items-center gap-3 sm:gap-5">
        {onOpenMobileNav && (
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open workspace navigation"
            className="lg:hidden p-2 rounded-xl border border-[#C6A463]/25 bg-[#0D192B] text-[#F7F4EC]"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div className="flex flex-col">
          <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C6A463] font-semibold">
            Nyaya AI Chambers
          </span>
          <span className="text-[#F7F4EC]/55 text-xs hidden sm:inline">
            Indian Statutory &amp; Advocacy Intelligence
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-5">
        {onReturnHome && (
          <button
            type="button"
            onClick={onReturnHome}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#F7F4EC]/70 hover:text-[#DFC792] px-3 py-1.5 rounded-lg border border-[#C6A463]/20 hover:border-[#C6A463]/40 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Overview
          </button>
        )}

        <div className="hidden md:flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-[#C6A463]/20 bg-[#0D192B]/80">
          <span
            className={`w-2 h-2 rounded-full ${
              engineOnline === true
                ? "bg-emerald-400"
                : engineOnline === false
                ? "bg-amber-400"
                : "bg-[#C6A463] animate-pulse"
            }`}
          />
          <span className="text-[11px] font-mono text-[#F7F4EC]/75">{engineLabel}</span>
        </div>

        <div
          aria-label={`Workspace profile ${initials}`}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#0D192B] border border-[#C6A463]/50 flex items-center justify-center text-xs font-bold text-[#DFC792]"
        >
          {initials}
        </div>
      </div>
    </header>
  );
}
