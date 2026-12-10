"use client";
import { useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Hand } from "lucide-react";
import { useGesture } from "./GestureContext";

const emptySubscribe = () => () => {};

export default function GestureToggle() {
  const { isActive, setGestureActive, gesture } = useGesture();
  const [showInfo, setShowInfo] = useState(false);
  const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  if (!isMounted) return null;

  const handleToggle = () => {
    if (!isActive) {
      setShowInfo(true);
      setTimeout(() => setShowInfo(false), 4000);
    }
    setGestureActive(!isActive);
  };

  return (
    <>
      <motion.button
        type="button"
        onClick={handleToggle}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        aria-pressed={isActive}
        aria-label={isActive ? "Disable gesture navigation" : "Enable gesture navigation"}
        className="fixed bottom-5 left-5 z-[9997] flex items-center gap-2.5 select-none rounded-xl px-4 py-2.5 backdrop-blur-xl transition-all border text-xs font-medium shadow-lg"
        style={{
          background: isActive ? "rgba(19, 35, 59, 0.92)" : "rgba(8, 17, 31, 0.85)",
          borderColor: isActive ? "rgba(198, 164, 99, 0.7)" : "rgba(198, 164, 99, 0.25)",
          color: isActive ? "#DFC792" : "rgba(247, 244, 236, 0.72)",
        }}
      >
        <span
          className={`w-2 h-2 rounded-full ${
            isActive ? "bg-emerald-400 animate-pulse" : "bg-[#F7F4EC]/30"
          }`}
        />
        <Hand className="w-4 h-4 text-[#C6A463]" aria-hidden="true" />
        <span>{isActive ? "Gesture On" : "Gesture Mode"}</span>
        {isActive && gesture !== "NONE" && (
          <span className="px-1.5 py-0.5 rounded bg-[#C6A463]/20 border border-[#C6A463]/35 text-[10px] font-mono text-[#DFC792]">
            {gesture}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {showInfo && (
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            className="fixed bottom-20 left-5 z-[9997] pointer-events-none rounded-2xl border border-[#C6A463]/35 bg-[#08111F]/95 p-4 max-w-xs shadow-2xl"
          >
            <div className="text-[#C6A463] font-mono font-semibold text-[11px] uppercase tracking-wider mb-2.5">
              Gesture Controls Active
            </div>
            <div className="space-y-1.5 text-xs text-[#F7F4EC]/80">
              <div><strong className="text-[#FAF8F3]">Point:</strong> Move cursor</div>
              <div><strong className="text-[#FAF8F3]">Pinch &amp; hold:</strong> Click element</div>
              <div><strong className="text-[#FAF8F3]">Open palm:</strong> Pause cursor</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
