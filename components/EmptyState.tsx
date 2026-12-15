"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";

type IllustrationKind = "search" | "wallet" | "clock" | "book";

function PaletteIllustration({ kind }: { kind: IllustrationKind }) {
  return (
    <div
      aria-hidden="true"
      className="neo-tile relative flex h-16 w-16 items-center justify-center p-2"
    >
      <Image
        src="/brand/skillswap-symbol.webp"
        alt=""
        width={18}
        height={18}
        className="absolute -top-1.5 -right-1.5 h-[18px] w-[18px] rounded-full bg-white/90 object-contain p-0.5 shadow-xs"
      />
      <svg viewBox="0 0 64 64" className="h-12 w-12" fill="none">
        <circle cx="32" cy="32" r="26" fill="#B2DBBF" fillOpacity="0.45" />
        {kind === "search" ? (
          <>
            <circle
              cx="28"
              cy="28"
              r="11"
              stroke="#1B6485"
              strokeWidth="3"
              fill="#FFFFFF"
            />
            <path
              d="M36 36L46 46"
              stroke="#247BA0"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx="25" cy="25" r="2.5" fill="#70C1B3" />
          </>
        ) : kind === "wallet" ? (
          <>
            <rect
              x="14"
              y="20"
              width="36"
              height="24"
              rx="6"
              fill="#FFFFFF"
              stroke="#1B6485"
              strokeWidth="2.8"
            />
            <rect
              x="34"
              y="28"
              width="14"
              height="8"
              rx="3"
              fill="#F3FFBD"
              stroke="#247BA0"
              strokeWidth="2"
            />
            <circle cx="39" cy="32" r="1.8" fill="#1B6485" />
          </>
        ) : kind === "clock" ? (
          <>
            <circle
              cx="32"
              cy="32"
              r="14"
              fill="#FFFFFF"
              stroke="#1B6485"
              strokeWidth="2.8"
            />
            <path
              d="M32 23V32L38 35"
              stroke="#247BA0"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="44" cy="20" r="3" fill="#70C1B3" />
          </>
        ) : (
          <>
            <path
              d="M16 20C16 17.8 17.8 16 20 16H30V46H20C17.8 46 16 44.2 16 42V20Z"
              fill="#FFFFFF"
              stroke="#1B6485"
              strokeWidth="2.5"
            />
            <path
              d="M34 16H44C46.2 16 48 17.8 48 20V42C48 44.2 46.2 46 44 46H34V16Z"
              fill="#F3FFBD"
              stroke="#247BA0"
              strokeWidth="2.5"
            />
          </>
        )}
      </svg>
    </div>
  );
}

export function EmptyState({
  illustration = "book",
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: {
  illustration?: IllustrationKind;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  return (
    <div className="glass-surface flex flex-col items-center justify-center px-6 py-12 text-center">
      <PaletteIllustration kind={illustration} />
      <h3 className="mt-4 text-lg font-bold text-[#102C39]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#37525C]">{description}</p>
      {actionLabel && actionHref ? (
        <Link
          href={actionHref}
          className="btn-primary mt-5 inline-flex min-h-[44px] items-center px-5 py-2.5 text-sm font-semibold"
        >
          {actionLabel}
        </Link>
      ) : actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="btn-primary mt-5 inline-flex min-h-[44px] items-center px-5 py-2.5 text-sm font-semibold"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
