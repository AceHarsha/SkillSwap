"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Code2, Languages, Music, Palette } from "lucide-react";

const ORBIT_CHIPS = [
  {
    label: "Code",
    icon: Code2,
    position: "top-2 left-4 sm:top-4 sm:left-6",
    bg: "rgba(36, 123, 160, 0.14)",
    color: "#1B6485",
  },
  {
    label: "Design",
    icon: Palette,
    position: "top-2 right-4 sm:top-4 sm:right-6",
    bg: "rgba(112, 193, 179, 0.28)",
    color: "#14604F",
  },
  {
    label: "Languages",
    icon: Languages,
    position: "bottom-2 left-3 sm:bottom-4 sm:left-5",
    bg: "rgba(178, 219, 191, 0.55)",
    color: "#14604F",
  },
  {
    label: "Music",
    icon: Music,
    position: "bottom-2 right-4 sm:bottom-4 sm:right-6",
    bg: "rgba(243, 255, 189, 0.88)",
    color: "#3F3800",
  },
] as const;

export function SkillExchangeOrbit() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [allowFineTilt, setAllowFineTilt] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const fineMq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");

    const update = () => {
      setAllowFineTilt(fineMq.matches && !reducedMq.matches);
    };
    update();

    fineMq.addEventListener("change", update);
    reducedMq.addEventListener("change", update);
    return () => {
      fineMq.removeEventListener("change", update);
      reducedMq.removeEventListener("change", update);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!allowFineTilt || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const nextRy = Math.max(-6, Math.min(6, nx * 12));
    const nextRx = Math.max(-6, Math.min(6, -ny * 12));

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      setTilt({ rx: nextRx, ry: nextRy });
    });
  }

  function handlePointerLeave() {
    if (!allowFineTilt) return;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setTilt({ rx: 0, ry: 0 });
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="animate-orbit-reveal relative mx-auto flex h-[170px] w-full max-w-[340px] select-none items-center justify-center sm:h-[260px] sm:max-w-[380px]"
      style={{ perspective: "var(--depth-perspective)" }}
    >
      <div
        className="relative flex h-full w-full items-center justify-center transition-transform duration-150 ease-out"
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
      >
        {/* Outer soft glow */}
        <div
          className="pointer-events-none absolute h-36 w-36 rounded-full opacity-75 sm:h-52 sm:w-52"
          style={{
            background:
              "radial-gradient(circle, rgba(112,193,179,0.34) 0%, rgba(243,255,189,0.28) 55%, transparent 72%)",
          }}
        />

        {/* Interlocking elliptical translucent rings */}
        <svg
          viewBox="0 0 320 220"
          className="pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
        >
          <defs>
            <linearGradient id="orbitRingA" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#247BA0" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#70C1B3" stopOpacity="0.35" />
            </linearGradient>
            <linearGradient id="orbitRingB" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#70C1B3" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#B2DBBF" stopOpacity="0.45" />
            </linearGradient>
          </defs>
          <ellipse
            cx="160"
            cy="110"
            rx="118"
            ry="54"
            transform="rotate(-16 160 110)"
            stroke="url(#orbitRingA)"
            strokeWidth="2.5"
            fill="rgba(255,255,255,0.16)"
          />
          <ellipse
            cx="160"
            cy="110"
            rx="118"
            ry="54"
            transform="rotate(18 160 110)"
            stroke="url(#orbitRingB)"
            strokeWidth="2.5"
            strokeDasharray="7 5"
          />
          {/* Specular glints */}
          <circle cx="72" cy="72" r="4" fill="#247BA0" fillOpacity="0.55" />
          <circle cx="250" cy="144" r="4.5" fill="#70C1B3" fillOpacity="0.75" />
          <circle cx="242" cy="64" r="3" fill="#FF1654" fillOpacity="0.45" />
        </svg>

        {/* Raised 3D-styled central time-credit token */}
        <div
          className="relative flex h-24 w-24 flex-col items-center justify-center rounded-full sm:h-32 sm:w-32"
          style={{
            transform: "translateZ(26px)",
            background:
              "linear-gradient(145deg, rgba(255,255,255,0.96) 0%, #E8F2EF 65%, #B2DBBF 100%)",
            border: "2px solid rgba(255, 255, 255, 0.9)",
            boxShadow:
              "0 14px 30px rgba(36, 123, 160, 0.22), inset 0 2px 6px rgba(255,255,255,0.95), inset 0 -4px 8px rgba(36,123,160,0.16)",
          }}
        >
          <span
            className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow-xs sm:h-12 sm:w-12"
            style={{
              background: "linear-gradient(135deg, #247BA0 0%, #70C1B3 100%)",
            }}
          >
            <ArrowLeftRight className="h-5 w-5 sm:h-6 sm:w-6" />
          </span>
          <span className="mt-1 text-[10px] font-bold tracking-wider uppercase text-[#102C39] sm:text-xs">
            Time Credit
          </span>
        </div>

        {/* 4 Orbiting skill domain chips */}
        {ORBIT_CHIPS.map((chip) => {
          const Icon = chip.icon;
          return (
            <div
              key={chip.label}
              className={`pointer-events-none absolute ${chip.position} inline-flex items-center gap-1.5 rounded-full border border-white/85 px-2.5 py-1 text-[11px] font-bold shadow-sm backdrop-blur-xs sm:px-3 sm:py-1.5 sm:text-xs`}
              style={{
                backgroundColor: chip.bg,
                color: chip.color,
                transform: "translateZ(18px)",
                boxShadow:
                  "0 6px 14px rgba(36, 123, 160, 0.14), inset 0 1px 0 rgba(255,255,255,0.85)",
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{chip.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
