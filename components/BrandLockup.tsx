"use client";

import React from "react";
import Image from "next/image";

export function BrandLockup({
  variant = "navbar",
}: {
  variant?: "navbar" | "footer";
}) {
  if (variant === "footer") {
    return (
      <div className="flex items-center gap-3">
        <Image
          src="/brand/skillswap-symbol.webp"
          alt=""
          width={38}
          height={38}
          className="h-[38px] w-[38px] shrink-0 object-contain"
        />
        <div className="leading-tight">
          <div className="text-lg font-extrabold tracking-tight">
            <span style={{ color: "var(--primary)" }}>Skill</span>
            <span style={{ color: "var(--rose)" }}>Swap</span>
          </div>
          <div className="text-xs font-semibold text-[#1B6485]">
            Exchange Knowledge · Learn Together
          </div>
        </div>
      </div>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <Image
        src="/brand/skillswap-symbol.webp"
        alt=""
        width={40}
        height={40}
        priority
        className="h-[30px] w-[30px] shrink-0 object-contain sm:h-[40px] sm:w-[40px]"
      />
      <span className="text-[19px] font-extrabold tracking-tight sm:text-[23px]">
        <span style={{ color: "var(--primary)" }}>Skill</span>
        <span style={{ color: "var(--rose)" }}>Swap</span>
      </span>
    </span>
  );
}
