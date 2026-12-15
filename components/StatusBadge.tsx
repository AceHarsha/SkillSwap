"use client";

import React from "react";
import type { BookingStatus, LedgerEntryType } from "@/lib/domain/types";

export function StatusBadge({
  status,
  hasStarted,
}: {
  status: BookingStatus;
  hasStarted?: boolean;
}) {
  if (status === "Booked") {
    if (hasStarted) {
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
          style={{
            backgroundColor: "var(--lemon)",
            color: "#4B4200",
            border: "1px solid rgba(75, 66, 0, 0.22)",
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
          Booked · Started (Ready to Complete)
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
        style={{
          backgroundColor: "rgba(36, 123, 160, 0.12)",
          color: "var(--primary-accessible)",
          border: "1px solid rgba(36, 123, 160, 0.24)",
        }}
      >
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: "var(--primary)" }}
        />
        Booked
      </span>
    );
  }

  if (status === "Completed") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
        style={{
          backgroundColor: "var(--mint)",
          color: "var(--success-accessible)",
          border: "1px solid rgba(20, 96, 79, 0.22)",
        }}
      >
        Completed
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{
        backgroundColor: "rgba(255, 22, 84, 0.1)",
        color: "var(--danger-accessible)",
        border: "1px solid rgba(255, 22, 84, 0.24)",
      }}
    >
      Cancelled
    </span>
  );
}

const LEDGER_META: Record<
  LedgerEntryType,
  { label: string; bg: string; color: string; border: string }
> = {
  booking: {
    label: "Session Booking",
    bg: "rgba(36, 123, 160, 0.12)",
    color: "var(--primary-accessible)",
    border: "rgba(36, 123, 160, 0.24)",
  },
  refund: {
    label: "Cancellation Refund",
    bg: "rgba(243, 255, 189, 0.85)",
    color: "#4B4200",
    border: "rgba(75, 66, 0, 0.2)",
  },
  earning: {
    label: "Teaching Earned",
    bg: "rgba(178, 219, 191, 0.55)",
    color: "var(--success-accessible)",
    border: "rgba(20, 96, 79, 0.22)",
  },
};

export function LedgerBadge({ type }: { type: LedgerEntryType }) {
  const meta = LEDGER_META[type];
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{
        backgroundColor: meta.bg,
        color: meta.color,
        border: `1px solid ${meta.border}`,
      }}
    >
      {meta.label}
    </span>
  );
}
