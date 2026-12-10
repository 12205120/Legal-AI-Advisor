"use client";
import React, { useState } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import AnimatedGrid from "../ui/AnimatedGrid";
import FloatingParticles from "../ui/FloatingParticles";
import { GestureProvider } from "../ui/GestureContext";
import GestureController from "../ui/GestureController";
import GestureCursor from "../ui/GestureCursor";
import GestureToggle from "../ui/GestureToggle";
import GestureOnboarding from "../ui/GestureOnboarding";

export default function FuturisticLayout({
  children,
  activeTab,
  setActiveTab,
  onReturnHome,
}: {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onReturnHome?: () => void;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <GestureProvider>
      <GestureController />
      <GestureCursor />
      <GestureToggle />
      <GestureOnboarding />

      <div className="relative min-h-screen bg-[#08111F] text-[#F7F4EC] overflow-x-hidden">
        <AnimatedGrid />
        <FloatingParticles />

        <div className="relative z-10 flex min-h-screen lg:h-screen">
          {/* Desktop Sidebar */}
          <div className="hidden lg:flex">
            <Sidebar
              active={activeTab}
              setActive={setActiveTab}
              onReturnHome={onReturnHome}
            />
          </div>

          {/* Mobile Drawer Sidebar */}
          {mobileNavOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-black/70 backdrop-blur-sm"
                onClick={() => setMobileNavOpen(false)}
                aria-hidden="true"
              />
              <div className="relative z-10 h-full">
                <Sidebar
                  active={activeTab}
                  setActive={(tab) => {
                    setActiveTab(tab);
                    setMobileNavOpen(false);
                  }}
                  onReturnHome={() => {
                    setMobileNavOpen(false);
                    onReturnHome?.();
                  }}
                  onCloseMobile={() => setMobileNavOpen(false)}
                />
              </div>
            </div>
          )}

          <div className="flex-1 flex flex-col min-w-0 bg-[#08111F]/65 backdrop-blur-xl lg:border-l border-[#C6A463]/15">
            <Topbar
              onOpenMobileNav={() => setMobileNavOpen(true)}
              onReturnHome={onReturnHome}
            />
            <main
              id="main-content"
              className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto overflow-x-hidden"
            >
              {children}
            </main>
          </div>
        </div>
      </div>
    </GestureProvider>
  );
}
