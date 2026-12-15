"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  Coins,
  Compass,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { PARTICIPANT } from "@/lib/domain/policy";
import { SkillExchangeOrbit } from "@/components/SkillExchangeOrbit";
import { useSkillSwap } from "@/components/SkillSwapProvider";

const MODULES = [
  {
    title: "Skill Marketplace",
    href: "/marketplace",
    icon: Compass,
    description:
      "Browse 12+ peer offers with combined search, category/level filters, cost/rating sorting, and live slot counts.",
  },
  {
    title: "Credit Wallet",
    href: "/wallet",
    icon: Wallet,
    description:
      "Inspect your integer balance (10 starting credits + ledger sum), escrow holds, earnings, and complete history.",
  },
  {
    title: "Session Booking",
    href: "/marketplace",
    icon: CalendarCheck2,
    description:
      "Reserve open 30 or 60-minute slots across the next 7 days with all five validation guards enforced.",
  },
  {
    title: "My Sessions",
    href: "/sessions",
    icon: CalendarClock,
    description:
      "Track bookings by ID, cancel with 2-hour refund calculations, and rate completed sessions 1–5 stars.",
  },
  {
    title: "Mentor Desk",
    href: "/mentor",
    icon: GraduationCap,
    description:
      "Publish new offers with future slots, view sorted bookings on your skills, and mark sessions Completed.",
  },
];

export default function LandingPage() {
  const { hydrated, selectedMember, selectedBalance } = useSkillSwap();

  return (
    <div className="space-y-8 pb-6">
      {/* Hero Section: Identity + CTAs above fold on both 360px mobile & 1440px desktop */}
      <section className="glass-surface relative overflow-hidden p-5 sm:p-8 lg:p-10">
        {/* Mandatory Visible Identity Above Fold */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="neo-pill inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3.5 py-1.5 text-xs font-bold text-[#102C39] sm:text-sm">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: "var(--primary)" }}
            />
            <span>Developed by {PARTICIPANT.NAME}</span>
            <span aria-hidden="true" className="text-[#247BA0]">
              |
            </span>
            <span>Roll Number: {PARTICIPANT.ROLL_NUMBER}</span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#70C1B3]/50 bg-[#B2DBBF]/45 px-3 py-1 text-xs font-semibold text-[#14604F]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Public Demo · No Sign-In Required
          </span>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-bold uppercase tracking-wider text-[#1B6485]">
              <span style={{ color: "var(--primary-accessible)" }}>Skill</span>
              <span style={{ color: "var(--danger-accessible)" }}>Swap</span> · Exchange Knowledge · Learn Together
            </p>
            <h1
              className="mt-2 font-bold tracking-tight text-[#102C39]"
              style={{ fontSize: "clamp(2rem, 4.6vw, 3.35rem)", lineHeight: 1.08 }}
            >
              Teach what you know.{" "}
              <span style={{ color: "var(--primary-accessible)" }}>
                Learn what you need.
              </span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm text-[#37525C] sm:text-base">
              Exchange time, not money. Switch between demo members anytime—every
              member starts with <strong className="text-[#102C39]">10 time credits</strong>,
              can hold up to <strong className="text-[#102C39]">3 active bookings</strong>,
              and receives transparent 2-hour cancellation refunds.
            </p>

            {/* Primary & Secondary CTAs (unobstructed above fold) */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/marketplace"
                className="btn-primary inline-flex min-h-[46px] items-center gap-2 px-6 py-3 text-sm font-semibold sm:text-base"
              >
                <span>Explore Skills</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/mentor"
                className="btn-secondary inline-flex min-h-[46px] items-center gap-2 px-6 py-3 text-sm font-semibold sm:text-base"
              >
                <GraduationCap className="h-4 w-4 text-[#1B6485]" aria-hidden="true" />
                <span>Become a Mentor</span>
              </Link>
              <Link
                href="/wallet"
                className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-semibold text-[#1B6485] underline-offset-4 hover:underline"
              >
                <Wallet className="h-4 w-4" />
                <span>
                  {hydrated && selectedMember
                    ? `${selectedMember.name}: ${selectedBalance} cr`
                    : "Open Wallet"}
                </span>
              </Link>
            </div>

            {/* Compact Rules Row */}
            <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
              <div className="neo-surface px-3.5 py-2.5 text-xs">
                <div className="font-bold text-[#102C39]">10 Starting Credits</div>
                <div className="text-[#37525C]">1–5 integer credits per session</div>
              </div>
              <div className="neo-surface px-3.5 py-2.5 text-xs">
                <div className="font-bold text-[#102C39]">Max 3 Active Bookings</div>
                <div className="text-[#37525C]">Zero overlapping learner times</div>
              </div>
              <div className="neo-surface px-3.5 py-2.5 text-xs">
                <div className="font-bold text-[#102C39]">2-Hour Refund Rule</div>
                <div className="text-[#37525C]">100% before 2h · 50% floored inside</div>
              </div>
            </div>
          </div>

          {/* Signature Hero Sculpture: Skill Exchange Orbit (<= 170px on mobile, 260px on desktop) */}
          <div className="lg:col-span-5">
            <SkillExchangeOrbit />
          </div>
        </div>
      </section>

      {/* Three-step explanation: Teach, Earn, Learn */}
      <section aria-labelledby="how-it-works-heading">
        <h2
          id="how-it-works-heading"
          className="text-2xl font-bold tracking-tight text-[#102C39]"
        >
          How the Exchange Works
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            {
              step: "1. Teach",
              icon: GraduationCap,
              body: "Publish an offer from Mentor Desk (30 or 60 min, 1–5 credits) with available future slots over the next 7 days.",
            },
            {
              step: "2. Earn",
              icon: Sparkles,
              body: "Once your Booked session passes its start time, mark it Completed to credit the full session amount to your wallet.",
            },
            {
              step: "3. Learn",
              icon: BookOpen,
              body: "Browse 12+ offers, reserve non-overlapping sessions with instant ledger tracking, and rate completed sessions 1–5 stars.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="glass-surface card-lift p-6">
                <div className="neo-tile flex h-11 w-11 items-center justify-center text-[#1B6485]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-[#102C39]">{item.step}</h3>
                <p className="mt-1.5 text-sm text-[#37525C]">{item.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Five-Module Overview */}
      <section aria-labelledby="modules-heading">
        <h2
          id="modules-heading"
          className="text-2xl font-bold tracking-tight text-[#102C39]"
        >
          Five Core Modules
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.title}
                href={mod.href}
                className="glass-surface card-lift group flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="neo-tile flex h-10 w-10 items-center justify-center text-[#1B6485]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-[#37525C] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#1B6485]"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-3.5 text-base font-bold text-[#102C39]">
                    {mod.title}
                  </h3>
                  <p className="mt-1 text-sm text-[#37525C]">{mod.description}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Short Policy FAQ */}
      <section aria-labelledby="faq-heading" className="glass-surface p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Coins className="h-5 w-5 text-[#1B6485]" />
          <h2 id="faq-heading" className="text-xl font-bold text-[#102C39]">
            Credit &amp; Cancellation Rules
          </h2>
        </div>
        <div className="mt-4 grid gap-5 md:grid-cols-3">
          <div>
            <h3 className="text-sm font-bold text-[#102C39]">
              Balanced Ledger Reconciliation
            </h3>
            <p className="mt-1 text-sm text-[#37525C]">
              Every member begins with 10 credits. Balance is derived directly as{" "}
              <code className="font-mono text-xs">10 + sum(ledger entries)</code>{" "}
              after every booking, refund, and completion.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#102C39]">
              2-Hour Cancellation Split
            </h3>
            <p className="mt-1 text-sm text-[#37525C]">
              Cancelling at least 2 hours before start refunds 100% of credits.
              Inside 2 hours, refunds are <code className="font-mono text-xs">floor(cost / 2)</code>{" "}
              and the remainder enters a non-spendable system cancellation reserve.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#102C39]">
              Completion &amp; Ratings
            </h3>
            <p className="mt-1 text-sm text-[#37525C]">
              Mentors earn credits strictly when marking a Booked session Completed
              after its start time. Learners can then submit one 1–5 star rating.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
