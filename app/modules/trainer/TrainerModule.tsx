"use client";
import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { BookOpen, Brain, FileText, GraduationCap, Scale } from "lucide-react";
import { useGesture } from "../../components/ui/GestureContext";
import Solve from "./submodules/Solve";
import Generator, { type GeneratorToSolverPayload } from "./submodules/Generator";
import { toScenarioContext, type LogicSolverScenarioContext } from "../../lib/logic_solver/schema";
import { fromValidatedScenarioToCourtBrief, type CourtScenarioBrief } from "../../lib/court/schema";
import type { ValidatedScenario } from "../../lib/scenario/schema";
import Library from "./submodules/Library";
import Assessment from "./submodules/Assessment";
import Virtual from "./submodules/Virtual";

type SubmoduleId = "generator" | "logic" | "library" | "assessment" | "court";

const TABS: { id: SubmoduleId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "generator", label: "Scenario Generator", icon: FileText },
  { id: "logic", label: "Logic Solver", icon: Brain },
  { id: "library", label: "Library AI", icon: BookOpen },
  { id: "assessment", label: "Assessment", icon: GraduationCap },
  { id: "court", label: "Virtual Court Bench", icon: Scale },
];

export default function TrainerModule({
  initialSubmodule,
}: {
  initialSubmodule?: SubmoduleId;
}) {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode");
  const sub = searchParams.get("sub") as SubmoduleId | null;
  const resolvedInitial: SubmoduleId =
    initialSubmodule ||
    (mode === "court" ? "court" : sub && TABS.some((t) => t.id === sub) ? sub : "generator");

  const [active, setActive] = useState<SubmoduleId>(resolvedInitial);
  const [solverHandoff, setSolverHandoff] = useState<{
    scenario: LogicSolverScenarioContext;
    draftAnswer?: string;
    handoffVersion: number;
  } | null>(null);
  const [courtHandoff, setCourtHandoff] = useState<{
    scenario: CourtScenarioBrief;
    handoffVersion: number;
  } | null>(null);
  const { cursorX, cursorY, isPinching, isActive } = useGesture();

  const getHoveredTab = useCallback(() => {
    if (!isActive || typeof document === "undefined") return null;
    for (const tab of TABS) {
      const el = document.getElementById(`trainer-tab-${tab.id}`);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (
        cursorX >= rect.left &&
        cursorX <= rect.right &&
        cursorY >= rect.top &&
        cursorY <= rect.bottom
      ) {
        return tab.id;
      }
    }
    return null;
  }, [isActive, cursorX, cursorY]);

  const hoveredTab = isActive ? getHoveredTab() : null;

  useEffect(() => {
    if (!isActive || !isPinching) return;
    const hovered = getHoveredTab();
    if (hovered && hovered !== active) {
      const id = requestAnimationFrame(() => setActive(hovered));
      return () => cancelAnimationFrame(id);
    }
  }, [isPinching, isActive, active, getHoveredTab]);

  const handleSolveWithLogicAI = ({ scenario, draftAnswer }: GeneratorToSolverPayload) => {
    setSolverHandoff((prev) => ({
      scenario: toScenarioContext(scenario),
      draftAnswer,
      handoffVersion: (prev?.handoffVersion ?? 0) + 1,
    }));
    setActive("logic");
  };

  const handleArgueInCourtroom = (scenario: ValidatedScenario) => {
    setCourtHandoff((prev) => ({
      scenario: fromValidatedScenarioToCourtBrief(scenario),
      handoffVersion: (prev?.handoffVersion ?? 0) + 1,
    }));
    setActive("court");
  };

  return (
    <div className="space-y-6">
      {/* Top Tabs */}
      <div
        role="tablist"
        aria-label="Trainer Workbenches"
        className="flex gap-2.5 flex-wrap"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isHovered = hoveredTab === tab.id;
          const isActiveTab = active === tab.id;

          return (
            <button
              type="button"
              role="tab"
              aria-selected={isActiveTab}
              id={`trainer-tab-${tab.id}`}
              data-gesture-id={`trainer-tab-${tab.id}`}
              key={tab.id}
              onClick={() => setActive(tab.id)}
              className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium transition-all flex items-center gap-2 relative ${
                isActiveTab
                  ? "bg-gradient-to-r from-[#3B82F6] to-[#22D3EE] border-[#38BDF8] text-[#070D1B] font-semibold shadow-sm"
                  : isHovered
                  ? "bg-[#11203B] border-[#38BDF8]/50 text-[#F1F5F9]"
                  : "bg-[#0B1528]/80 border-[#38BDF8]/20 hover:border-[#38BDF8]/45 text-[#CBD5E1] hover:text-[#F1F5F9]"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {isHovered && !isActiveTab && (
                <span className="ml-1 text-[9px] bg-[#38BDF8] text-[#070D1B] font-bold px-1.5 py-0.5 rounded-full">
                  PINCH
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="mt-6" role="tabpanel">
        {active === "generator" && (
          <Generator
            onSolveWithLogicAI={handleSolveWithLogicAI}
            onArgueInCourtroom={handleArgueInCourtroom}
          />
        )}
        {active === "logic" && (
          <Solve
            key={solverHandoff ? `${solverHandoff.scenario.id}-${solverHandoff.handoffVersion}` : "independent"}
            initialScenario={solverHandoff?.scenario}
            initialDraftAnswer={solverHandoff?.draftAnswer}
            onOpenGenerator={() => setActive("generator")}
          />
        )}
        {active === "library" && <Library />}
        {active === "assessment" && <Assessment />}
        {active === "court" && (
          <Virtual
            key={courtHandoff ? `${courtHandoff.scenario.id}-${courtHandoff.handoffVersion}` : "default-court"}
            initialScenario={courtHandoff?.scenario || null}
            onResetHandoff={() => setCourtHandoff(null)}
          />
        )}
      </div>
    </div>
  );
}
