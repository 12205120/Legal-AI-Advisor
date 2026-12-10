"use client";
import React from "react";

export default function FloatingParticles() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
    >
      <div className="w-[620px] h-[620px] bg-[#C6A463]/6 rounded-full blur-[160px] absolute -top-[220px] -left-[180px]" />
      <div className="w-[700px] h-[700px] bg-[#1D3557]/25 rounded-full blur-[180px] absolute -bottom-[260px] -right-[200px]" />
    </div>
  );
}
