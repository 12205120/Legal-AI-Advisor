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
      className="w-72 h-full bg-[#060C18] border-r border-[#38BDF8]/20 p-6 flex flex-col justify-between"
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
              <div className="font-serif-display text-2xl font-bold text-[#F1F5F9] leading-none">
                Nyaya <span className="text-[#38BDF8]">AI</span>
              </div>
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#94A3B8] mt-1">
                Legal Intelligence
              </div>
            </div>
          </button>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation drawer"
              className="lg:hidden p-2 rounded-lg border border-[#38BDF8]/20 text-[#CBD5E1] hover:text-white"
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
                    ? "bg-[#3B82F6]/15 border border-[#38BDF8]/40 text-[#F1F5F9] shadow-sm"
                    : isHovered
                    ? "bg-[#0B1528] border border-[#38BDF8]/25 text-[#F1F5F9]"
                    : "bg-transparent border border-transparent text-[#94A3B8] hover:bg-[#0B1528]/70 hover:text-[#F1F5F9]"
                }`}
              >
                {isActiveTab && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-gradient-to-b from-[#38BDF8] to-[#8B5CF6]"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActiveTab ? "text-[#38BDF8]" : "text-[#64748B]"
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-medium tracking-wide">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-6 border-t border-[#38BDF8]/15">
        {onReturnHome && (
          <button
            type="button"
            onClick={onReturnHome}
            className="w-full py-2.5 px-3.5 rounded-xl border border-[#38BDF8]/20 hover:border-[#38BDF8]/50 bg-[#0B1528]/70 text-xs font-medium text-[#CBD5E1] hover:text-[#7DD3FC] flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Return to Overview
          </button>
        )}

        <div
          className={`p-3.5 rounded-xl border transition-colors ${
            isActive
              ? "border-[#38BDF8]/35 bg-[#3B82F6]/10"
              : "border-[#38BDF8]/15 bg-[#0B1528]/50"
          }`}
        >
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#38BDF8] mb-1.5">
            {isActive ? "Gesture Control Active" : "Accessibility Mode"}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
            <span
              className={`w-2 h-2 rounded-full ${
                isActive ? "bg-emerald-400 animate-pulse" : "bg-[#64748B]"
              }`}
            />
            <span>{isActive ? "Camera hand tracking on" : "Keyboard & mouse active"}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
