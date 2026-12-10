"use client";
import React from "react";

export default function AnimatedGrid() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 overflow-hidden pointer-events-none z-0"
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(198, 164, 99, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(198, 164, 99, 0.08) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#08111F]/40 to-[#08111F]" />
    </div>
  );
}
