import React from "react";
import { cn } from "@/lib/utils";

export function DevPilotLogo({
  size = 28,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="9"
        fill="#0B111B"
        stroke="#00E5C3"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      {/* Subtle Orbital Ring */}
      <circle
        cx="18"
        cy="18"
        r="11.5"
        stroke="#00E5C3"
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeDasharray="2.5 2.5"
      />
      {/* Central Pilot / Orchestrator Vector */}
      <path
        d="M18 8.5L25.5 23.5L18 20L10.5 23.5L18 8.5Z"
        fill="#00E5C3"
      />
      <path
        d="M18 13.5L21.2 20.5L18 19L14.8 20.5L18 13.5Z"
        fill="#06080C"
      />
      {/* 3 Orbiting Specialist Nodes */}
      <circle cx="18" cy="6.5" r="1.7" fill="#00E5C3" />
      <circle cx="28" cy="24" r="1.7" fill="#FFB020" />
      <circle cx="8" cy="24" r="1.7" fill="#FF7A45" />
    </svg>
  );
}
