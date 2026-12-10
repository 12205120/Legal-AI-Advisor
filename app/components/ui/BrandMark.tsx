"use client";
import React from "react";

export function BrandMark({ className = "w-9 h-9" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="10"
        fill="#0D192B"
        stroke="#C6A463"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <path
        d="M20 8V30M13 30H27M11 14H29"
        stroke="#C6A463"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M11 14L8 21.5C8 23.16 9.34 24.5 11 24.5C12.66 24.5 14 23.16 14 21.5L11 14Z"
        stroke="#DFC792"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M29 14L26 21.5C26 23.16 27.34 24.5 29 24.5C30.66 24.5 32 23.16 32 21.5L29 14Z"
        stroke="#DFC792"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="8.5" r="1.5" fill="#DFC792" />
    </svg>
  );
}
