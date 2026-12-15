"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Code2, Languages, Music, Palette } from "lucide-react";

const ORBIT_CHIPS = [
  {
    label: "Code",
    icon: Code2,
    position: "top-1 left-2 sm:top-3 sm:left-4",
    bg: "rgba(36, 123, 160, 0.14)",
    color: "#1B6485",
  },
  {
    label: "Design",
    icon: Palette,
    position: "top-1 right-2 sm:top-3 sm:right-4",
    bg: "rgba(112, 193, 179, 0.28)",
    color: "#14604F",
  },
  {
    label: "Languages",
    icon: Languages,
    position: "bottom-2 left-1 sm:bottom-5 sm:left-3",
    bg: "rgba(178, 219, 191, 0.58)",
    color: "#14604F",
  },
  {
    label: "Music",
    icon: Music,
    position: "bottom-2 right-2 sm:bottom-5 sm:right-4",
    bg: "rgba(255, 22, 84, 0.12)",
    color: "#B51B45",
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
      className="animate-orbit-reveal relative mx-auto flex h-[210px] w-full max-w-[330px] select-none items-center justify-center sm:h-[310px] sm:max-w-[390px]"
      style={{ perspective: "var(--depth-perspective)" }}
    >
      <div
        className="relative flex h-full w-full items-center justify-center transition-transform duration-200 ease-out"
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
      >
        {/* Ambient mint, ocean blue & selective rose aura */}
        <div
          className="pointer-events-none absolute h-44 w-44 rounded-full opacity-85 sm:h-64 sm:w-64"
          style={{
            background:
              "radial-gradient(circle at 35% 40%, rgba(112,193,179,0.34), transparent 62%), radial-gradient(circle at 68% 60%, rgba(255,22,84,0.14), transparent 60%), radial-gradient(circle at 50% 50%, rgba(243,255,189,0.4), transparent 72%)",
          }}
        />

        {/* Subtle orbital paths */}
        <svg
          viewBox="0 0 360 280"
          className="pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
        >
          <defs>
            <linearGradient id="orbitPathA" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#247BA0" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#70C1B3" stopOpacity="0.25" />
            </linearGradient>
            <linearGradient id="orbitPathB" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF1654" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#70C1B3" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          <ellipse
            cx="180"
            cy="140"
            rx="144"
            ry="82"
            transform="rotate(-14 180 140)"
            stroke="url(#orbitPathA)"
            strokeWidth="2"
            fill="rgba(255,255,255,0.18)"
          />
          <ellipse
            cx="180"
            cy="140"
            rx="144"
            ry="82"
            transform="rotate(14 180 140)"
            stroke="url(#orbitPathB)"
            strokeWidth="1.8"
            strokeDasharray="6 6"
          />
        </svg>

        {/* Ground contact shadow */}
        <div
          className="pointer-events-none absolute bottom-3 h-5 w-36 rounded-full blur-md sm:bottom-5 sm:w-48"
          style={{
            background: "rgba(36, 123, 160, 0.2)",
          }}
        />

        {/* Official Soft Glass 3D SkillSwap Symbol */}
        <div
          className="animate-orbit-float pointer-events-none relative flex items-center justify-center"
          style={{ transform: "translateZ(26px)" }}
        >
          <Image
            src="/brand/skillswap-symbol.webp"
            alt=""
            width={280}
            height={280}
            priority
            className="h-[180px] w-[180px] object-contain drop-shadow-[0_14px_26px_rgba(36,123,160,0.18)] sm:h-[270px] sm:w-[270px]"
          />
        </div>

        {/* 4 Floating Skill Chips */}
        {ORBIT_CHIPS.map((chip) => {
          const Icon = chip.icon;
          return (
            <div
              key={chip.label}
              className={`pointer-events-none absolute ${chip.position} inline-flex items-center gap-1.5 rounded-full border border-white/85 px-2.5 py-1 text-[11px] font-bold shadow-sm backdrop-blur-xs sm:px-3 sm:py-1.5 sm:text-xs`}
              style={{
                backgroundColor: chip.bg,
                color: chip.color,
                transform: "translateZ(22px)",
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
