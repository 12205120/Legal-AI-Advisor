"use client";
import { useEffect, useCallback } from "react";
import { ArrowLeft, ArrowLeftRight, Gavel, Scale, ShieldCheck, User, X } from "lucide-react";
import { useGesture } from "../ui/GestureContext";
import { BrandMark } from "../ui/BrandMark";

export default function Sidebar({
  active,
  setActive,
  onReturnHome,
  onCloseMobile,
}: {
  active: string;
  setActive: (tab: string) => void;
  onReturnHome?: () => void;
  onCloseMobile?: () => void;
}) {
  const { cursorX, cursorY, isPinching, isActive } = useGesture();

  const items = [
    { id: "arena", label: "Judicial Arena", icon: Gavel },
    { id: "trainer", label: "Trainer Suite", icon: Scale },
    { id: "mapper", label: "Law Mapper", icon: ArrowLeftRight },
    { id: "bail", label: "Bail Drafter", icon: ShieldCheck },
    { id: "profile", label: "Profile & Vault", icon: User },
  ];

  const getHoveredItem = useCallback(() => {
    if (!isActive || typeof document === "undefined") return null;
    for (const item of items) {
      const el = document.getElementById(`sidebar-item-${item.id}`);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (
        cursorX >= rect.left &&
        cursorX <= rect.right &&
        cursorY >= rect.top &&
        cursorY <= rect.bottom
      ) {
        return item.id;
      }
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, cursorX, cursorY]);

  const hoveredItem = isActive ? getHoveredItem() : null;

  useEffect(() => {
    if (!isActive || !isPinching) return;
    const hovered = getHoveredItem();
    if (hovered && hovered !== active) {
      setActive(hovered);
    }
  }, [isPinching, isActive, active, setActive, getHoveredItem]);

  return (
    <aside
      aria-label="Workspace Sidebar"
      className="w-72 h-full bg-[#060D18] border-r border-[#C6A463]/20 p-6 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-3 mb-8">
          <button
            type="button"
            onClick={() => onReturnHome?.()}
            className="flex items-center gap-3 text-left group rounded-xl p-1"
          >
            <BrandMark className="w-9 h-9" />
            <div>
              <div className="font-serif-display text-2xl font-bold text-[#FAF8F3] leading-none">
                Nyaya <span className="text-[#C6A463]">AI</span>
              </div>
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#F7F4EC]/50 mt-1">
                Chambers OS
              </div>
            </div>
          </button>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation drawer"
              className="lg:hidden p-2 rounded-lg border border-[#C6A463]/20 text-[#F7F4EC]/70 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav aria-label="Workspace Modules" className="space-y-2">
          {items.map((item) => {
            const Icon = item.icon;
            const isHovered = hoveredItem === item.id;
            const isActiveTab = active === item.id;

            return (
              <button
                type="button"
                id={`sidebar-item-${item.id}`}
                data-gesture-id={`sidebar-${item.id}`}
                key={item.id}
                onClick={() => setActive(item.id)}
                aria-current={isActiveTab ? "page" : undefined}
                className={`w-full relative p-3.5 rounded-xl flex items-center gap-3.5 text-left transition-all ${
                  isActiveTab
                    ? "bg-[#C6A463]/15 border border-[#C6A463]/40 text-[#FAF8F3] shadow-sm"
                    : isHovered
                    ? "bg-[#0D192B] border border-[#C6A463]/25 text-[#FAF8F3]"
                    : "bg-transparent border border-transparent text-[#F7F4EC]/65 hover:bg-[#0D192B]/60 hover:text-[#FAF8F3]"
                }`}
              >
                {isActiveTab && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#C6A463]"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActiveTab ? "text-[#C6A463]" : "text-[#F7F4EC]/50"
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-medium tracking-wide">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-6 border-t border-[#C6A463]/15">
        {onReturnHome && (
          <button
            type="button"
            onClick={onReturnHome}
            className="w-full py-2.5 px-3.5 rounded-xl border border-[#C6A463]/20 hover:border-[#C6A463]/50 bg-[#0D192B]/60 text-xs font-medium text-[#F7F4EC]/75 hover:text-[#DFC792] flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Return to Overview
          </button>
        )}

        <div
          className={`p-3.5 rounded-xl border transition-colors ${
            isActive
              ? "border-[#C6A463]/35 bg-[#C6A463]/10"
              : "border-[#C6A463]/15 bg-[#0D192B]/40"
          }`}
        >
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#C6A463] mb-1.5">
            {isActive ? "Gesture Control Active" : "Accessibility Mode"}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[#F7F4EC]/65">
            <span
              className={`w-2 h-2 rounded-full ${
                isActive ? "bg-emerald-400 animate-pulse" : "bg-[#F7F4EC]/30"
              }`}
            />
            <span>{isActive ? "Camera hand tracking on" : "Keyboard & mouse active"}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
