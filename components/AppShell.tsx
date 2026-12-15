"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarClock,
  Compass,
  GraduationCap,
  Home,
  RotateCcw,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useSkillSwap } from "./SkillSwapProvider";
import { ConfirmDialog } from "./ConfirmDialog";
import { getMemberBalance } from "@/lib/domain/selectors";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/marketplace", label: "Marketplace", icon: Compass },
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/sessions", label: "My Sessions", icon: CalendarClock },
  { href: "/mentor", label: "Mentor Desk", icon: GraduationCap },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    hydrated,
    state,
    selectedMember,
    selectedBalance,
    recoveryError,
    walletPulse,
    toasts,
    dismissToast,
    switchMember,
    resetDemo,
  } = useSkillSwap();

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col pb-24 md:pb-10">
      {/* Floating Frosted Glass Navbar */}
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
        <div className="glass-surface mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 font-bold tracking-tight text-[#102C39]"
            >
              <span
                className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm"
                style={{
                  background: "linear-gradient(135deg, #247BA0 0%, #70C1B3 100%)",
                }}
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-base sm:text-lg">SkillSwap</span>
            </Link>
          </div>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden items-center gap-1 lg:flex"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href ||
                    (item.href === "/marketplace" && pathname.startsWith("/book/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? "bg-[#1B6485] text-white shadow-xs"
                      : "text-[#37525C] hover:bg-white/80 hover:text-[#102C39]"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Persistent Demo Member Switcher + Token Wallet Pill + Reset Demo */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Token-shaped live wallet badge */}
            <Link
              href="/wallet"
              key={walletPulse?.key ?? "idle"}
              className={`tabular-nums inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#70C1B3]/60 bg-[#B2DBBF]/55 px-3 py-1.5 text-xs font-bold text-[#14604F] hover:bg-[#B2DBBF]/80 sm:text-sm ${
                walletPulse ? "animate-token-pulse" : ""
              }`}
              title="Open Credit Wallet"
            >
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold text-white"
                style={{ backgroundColor: "var(--primary-accessible)" }}
              >
                C
              </span>
              <span>{hydrated ? `${selectedBalance} cr` : "— cr"}</span>
              {walletPulse ? (
                <span className="rounded-full bg-white/85 px-1.5 py-0.2 text-[11px] font-extrabold text-[#1B6485]">
                  {walletPulse.delta > 0
                    ? `+${walletPulse.delta}`
                    : walletPulse.delta}
                </span>
              ) : null}
            </Link>

            {/* Demo Member Selector */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="demo-member-select" className="sr-only">
                Active Demo Member
              </label>
              <div className="relative flex items-center">
                <Users
                  className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#1B6485]"
                  aria-hidden="true"
                />
                <select
                  id="demo-member-select"
                  aria-label="Demo Member"
                  disabled={!hydrated || !state}
                  value={selectedMember?.id ?? "m1"}
                  onChange={(e) => switchMember(e.target.value)}
                  className="input-field min-h-[40px] max-w-[165px] cursor-pointer py-1.5 pr-3 pl-8 text-xs font-semibold sm:max-w-[210px] sm:text-sm"
                >
                  {state
                    ? state.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({getMemberBalance(state, m.id)} cr)
                        </option>
                      ))
                    : null}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="btn-secondary inline-flex min-h-[40px] items-center gap-1 px-2.5 py-1.5 text-xs font-semibold"
                aria-label="Reset demo data"
                title="Reset demo data"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#1B6485]" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Small honest demo notice & any storage recovery error */}
      <div className="mx-auto mt-2.5 w-full max-w-[1280px] space-y-2 px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#247BA0]/15 bg-white/65 px-3.5 py-1.5 text-xs text-[#37525C]">
          <span>
            Public Demo · Fictional members &amp; browser-local persistence (saved after refresh, not shared across devices).
          </span>
          {hydrated && selectedMember ? (
            <span className="font-semibold text-[#102C39]">
              Acting as: {selectedMember.name}
            </span>
          ) : null}
        </div>

        {recoveryError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-[#FF1654]/30 bg-white/90 px-3.5 py-2 text-xs font-medium text-[#B51B45]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{recoveryError}</span>
          </div>
        ) : null}
      </div>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 sm:px-6">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="glass-strong fixed right-2.5 bottom-2.5 left-2.5 z-40 flex items-center justify-around px-1.5 py-1.5 lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href ||
                (item.href === "/marketplace" && pathname.startsWith("/book/"));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[44px] flex-1 flex-col items-center justify-center rounded-xl px-1 py-1 text-[10px] font-semibold sm:text-xs ${
                active
                  ? "bg-[#1B6485] text-white"
                  : "text-[#37525C] hover:bg-white/60"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="mt-0.5 truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Reset Demo Confirmation */}
      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Demo Data?"
        description="This restores the 6 demo members, 12+ skill offers, fresh 7-day slots, and initial ledger fixtures relative to the current time."
        confirmLabel="Reset Demo"
        confirmTone="danger"
        onConfirm={() => {
          resetDemo();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {/* Accessible Toasts */}
      <div
        aria-live="polite"
        className="fixed right-4 bottom-20 z-50 flex w-full max-w-sm flex-col gap-2 lg:bottom-5"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="glass-strong animate-check-pop flex items-start justify-between gap-3 p-3.5 text-sm"
            style={{
              borderColor:
                t.tone === "error"
                  ? "rgba(255, 22, 84, 0.35)"
                  : t.tone === "success"
                    ? "rgba(20, 96, 79, 0.32)"
                    : "rgba(36, 123, 160, 0.25)",
            }}
          >
            <div>
              <div
                className="font-semibold"
                style={{
                  color:
                    t.tone === "error"
                      ? "var(--danger-accessible)"
                      : t.tone === "success"
                        ? "var(--success-accessible)"
                        : "var(--text-primary)",
                }}
              >
                {t.title}
              </div>
              {t.detail ? (
                <div className="mt-0.5 text-xs text-[#37525C]">{t.detail}</div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="rounded p-1 text-[#37525C] hover:bg-white/70"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
