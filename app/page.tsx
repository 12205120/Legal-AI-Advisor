"use client";

import { useState, useEffect, Suspense } from "react";
import { motion } from "framer-motion";
import FuturisticLayout from "./components/layout/FuturisticLayout";
import TrainerModule from "./modules/trainer/TrainerModule";
import Mapper from "./modules/trainer/submodules/Mapper";
import Bail from "./modules/trainer/submodules/Bail";
import ProfileModule from "./modules/profile/ProfileModule";
import JudicialArenaModule from "./modules/arena/JudicialArenaModule";
import LandingPage, { WorkspaceTab, TrainerSubTab } from "./components/landing/LandingPage";

export default function Home() {
  const [view, setView] = useState<"landing" | "workspace">("landing");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("trainer");
  const [trainerInitialSub, setTrainerInitialSub] = useState<TrainerSubTab | undefined>(undefined);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get("mode");
    const tab = params.get("tab") as WorkspaceTab | null;
    const sub = params.get("sub") as TrainerSubTab | null;

    if (mode === "court") {
      const id = requestAnimationFrame(() => {
        setActiveTab("trainer");
        setTrainerInitialSub("court");
        setView("workspace");
      });
      return () => cancelAnimationFrame(id);
    } else if (tab && ["arena", "trainer", "mapper", "bail", "profile"].includes(tab)) {
      const id = requestAnimationFrame(() => {
        setActiveTab(tab);
        if (sub && ["generator", "logic", "library", "assessment", "court"].includes(sub)) {
          setTrainerInitialSub(sub);
        }
        setView("workspace");
      });
      return () => cancelAnimationFrame(id);
    }
  }, []);

  const handleOpenWorkspace = (tab: WorkspaceTab, trainerSub?: TrainerSubTab) => {
    setActiveTab(tab);
    setTrainerInitialSub(trainerSub);
    setView("workspace");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (view === "landing") {
    return <LandingPage onOpenWorkspace={handleOpenWorkspace} />;
  }

  return (
    <FuturisticLayout
      activeTab={activeTab}
      setActiveTab={(tab) => setActiveTab(tab as WorkspaceTab)}
      onReturnHome={() => setView("landing")}
    >
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full h-full"
      >
        {activeTab === "trainer" && (
          <div className="space-y-8">
            <div className="border-b border-[#C6A463]/20 pb-6">
              <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#C6A463] mb-2">
                Judicial Chambers · Training &amp; Research Workbench
              </div>
              <h1 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#FAF8F3] tracking-tight">
                Trainer &amp; Simulation Suite
              </h1>
              <p className="text-sm sm:text-base text-[#F7F4EC]/70 max-w-2xl mt-2 leading-relaxed">
                Generate grounded case scenarios, analyze statutory issues, query the FAISS Knowledge
                Vault, test doctrinal recall across 21 Indian acts, and argue before the Virtual Bench.
              </p>
            </div>
            <Suspense
              fallback={
                <div className="text-[#C6A463] animate-pulse text-xs tracking-widest uppercase py-8">
                  Loading Judicial Module...
                </div>
              }
            >
              <TrainerModule key={trainerInitialSub || "default"} initialSubmodule={trainerInitialSub} />
            </Suspense>
          </div>
        )}

        {activeTab === "arena" && <JudicialArenaModule />}
        {activeTab === "mapper" && <Mapper />}
        {activeTab === "bail" && <Bail />}
        {activeTab === "profile" && <ProfileModule />}
      </motion.div>
    </FuturisticLayout>
  );
}
