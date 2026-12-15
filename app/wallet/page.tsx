"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Lock,
  ShieldCheck,
  Wallet as WalletIcon,
} from "lucide-react";
import { useSkillSwap } from "@/components/SkillSwapProvider";
import { LedgerBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import {
  getConservationSnapshot,
  getMemberWalletBreakdown,
} from "@/lib/domain/selectors";
import { formatLocalDateTime, formatSignedCredits } from "@/lib/domain/format";

function escapeCsvCell(value: string | number): string {
  const s = String(value);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export default function WalletPage() {
  const { hydrated, state, selectedMember, walletPulse } = useSkillSwap();

  const breakdown = useMemo(() => {
    if (!state) return null;
    return getMemberWalletBreakdown(state, state.selectedMemberId);
  }, [state]);

  const conservation = useMemo(() => {
    if (!state) return null;
    return getConservationSnapshot(state);
  }, [state]);

  function handleExportCsv() {
    if (!breakdown || !selectedMember) return;
    const header = ["Date", "Type", "Amount", "Booking ID", "Description"];
    const rows = breakdown.entriesNewestFirst.map((entry) => [
      new Date(entry.createdAt).toISOString(),
      entry.type,
      entry.amount,
      entry.bookingId,
      entry.description,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(escapeCsvCell).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `skillswap-ledger-${selectedMember.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!hydrated || !state || !breakdown || !selectedMember) {
    return (
      <div className="space-y-4">
        <div className="glass-surface h-40 animate-pulse p-6" />
        <div className="glass-surface h-64 animate-pulse p-6" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Wallet Card with Raised 3D-styled Token & Reconciliation */}
      <section className="glass-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              key={walletPulse?.key ?? "static"}
              className={`neo-tile flex h-14 w-14 items-center justify-center rounded-2xl ${
                walletPulse ? "animate-token-pulse" : ""
              }`}
            >
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-xs"
                style={{
                  background: "linear-gradient(135deg, #247BA0 0%, #70C1B3 100%)",
                }}
              >
                <WalletIcon className="h-5 w-5" />
              </span>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#37525C]">
                {selectedMember.name} · Credit Wallet
              </div>
              <div className="tabular-nums flex items-baseline gap-2.5">
                <span className="text-3xl font-extrabold text-[#102C39] sm:text-4xl">
                  {breakdown.balance} credits
                </span>
                {walletPulse ? (
                  <span className="animate-check-pop rounded-full bg-[#B2DBBF]/75 px-2.5 py-0.5 text-xs font-extrabold text-[#14604F]">
                    {formatSignedCredits(walletPulse.delta)} cr
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums inline-flex items-center gap-1.5 rounded-full border border-[#70C1B3]/50 bg-[#B2DBBF]/45 px-3.5 py-1.5 text-xs font-semibold text-[#14604F]">
              <ShieldCheck className="h-4 w-4" />
              Reconciled: 10 + ({formatSignedCredits(breakdown.ledgerSum)}) ={" "}
              {breakdown.balance} cr
            </span>

            {breakdown.entriesNewestFirst.length > 0 ? (
              <button
                type="button"
                onClick={handleExportCsv}
                className="btn-secondary inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5 text-[#1B6485]" />
                Export CSV
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Summary Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#37525C]">
            <span>Starting Grant</span>
            <WalletIcon className="h-4 w-4 text-[#247BA0]" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#102C39]">
            {breakdown.startingCredits} cr
          </div>
          <p className="mt-1 text-xs text-[#37525C]">
            Fixed initial credits per member
          </p>
        </div>

        <div className="glass-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#37525C]">
            <span>In Active Bookings</span>
            <Lock className="h-4 w-4 text-[#1B6485]" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#1B6485]">
            {breakdown.heldCredits} cr
          </div>
          <p className="mt-1 text-xs text-[#37525C]">
            Pending Booked learner sessions
          </p>
        </div>

        <div className="glass-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#37525C]">
            <span>Teaching Earned</span>
            <ArrowDownLeft className="h-4 w-4 text-[#14604F]" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#14604F]">
            {breakdown.earnedCredits} cr
          </div>
          <p className="mt-1 text-xs text-[#37525C]">
            Credited only upon completion
          </p>
        </div>

        <div className="glass-surface p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#37525C]">
            <span>Net Learning Spend</span>
            <ArrowUpRight className="h-4 w-4 text-[#37525C]" />
          </div>
          <div className="tabular-nums mt-2 text-2xl font-bold text-[#102C39]">
            {breakdown.netSpentCredits} cr
          </div>
          <p className="mt-1 text-xs text-[#37525C]">
            Booking debits minus refunds
          </p>
        </div>
      </div>

      {/* Platform Conservation Note */}
      {conservation ? (
        <div className="neo-surface flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-[#37525C]">
          <span>
            <strong>System Credit Conservation:</strong> Member balances (
            <span className="tabular-nums">{conservation.sumMemberBalances}</span>) +
            Booked escrow (
            <span className="tabular-nums">{conservation.reservedInBooked}</span>) +
            Cancellation reserve (
            <span className="tabular-nums">{conservation.systemReserve}</span>) ={" "}
            <strong className="tabular-nums text-[#102C39]">
              {conservation.totalAccounted} / {conservation.totalStarting}
            </strong>{" "}
            total starting credits.
          </span>
          <span className="font-semibold text-[#14604F]">
            {conservation.conserved ? "100% Conserved" : "Check Needed"}
          </span>
        </div>
      ) : null}

      {/* Ledger History */}
      <section className="glass-strong overflow-hidden p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#102C39]">
            Transaction Ledger ({breakdown.entriesNewestFirst.length})
          </h2>
          <Link
            href="/marketplace"
            className="text-sm font-semibold text-[#1B6485] hover:underline"
          >
            Browse Marketplace →
          </Link>
        </div>

        {breakdown.entriesNewestFirst.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              illustration="wallet"
              title="No ledger transactions yet"
              description={`${selectedMember.name} starts with 10 credits. Book a session or complete a teaching session to record ledger entries.`}
              actionLabel="Explore Skills"
              actionHref="/marketplace"
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#247BA0]/18 text-xs font-bold uppercase tracking-wide text-[#37525C]">
                  <th className="py-2.5 pr-4">Date &amp; Time</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Booking ID</th>
                  <th className="py-2.5 pr-4">Session Reference</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#247BA0]/12">
                {breakdown.entriesNewestFirst.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/50">
                    <td className="py-3 pr-4 whitespace-nowrap text-xs text-[#37525C]">
                      {formatLocalDateTime(entry.createdAt)}
                    </td>
                    <td className="py-3 pr-4">
                      <LedgerBadge type={entry.type} />
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#102C39]">
                      {entry.bookingId}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#102C39]">
                      {entry.description}
                    </td>
                    <td
                      className={`tabular-nums py-3 text-right font-extrabold ${
                        entry.amount > 0
                          ? "text-[#14604F]"
                          : entry.amount < 0
                            ? "text-[#B51B45]"
                            : "text-[#37525C]"
                      }`}
                    >
                      {formatSignedCredits(entry.amount)} cr
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
