"use client";

import React, { useMemo, useState } from "react";
import { CalendarClock, Compass, GraduationCap } from "lucide-react";
import { useSkillSwap } from "@/components/SkillSwapProvider";
import { SessionCard } from "@/components/SessionCard";
import { EmptyState } from "@/components/EmptyState";
import {
  getActiveLearnerBookingCount,
  getLearnerSessions,
  getMentorBookings,
} from "@/lib/domain/selectors";
import { POLICY } from "@/lib/domain/policy";
import type { BookingStatus } from "@/lib/domain/types";

type StatusFilter = "All" | BookingStatus;

export default function MySessionsPage() {
  const { hydrated, state, selectedMember, activeLearnerCount } = useSkillSwap();
  const [roleTab, setRoleTab] = useState<"learning" | "teaching">("learning");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("All");

  const learnerSessions = useMemo(() => {
    if (!state) return [];
    return getLearnerSessions(state, state.selectedMemberId);
  }, [state]);

  const teachingSessions = useMemo(() => {
    if (!state) return [];
    return getMentorBookings(state, state.selectedMemberId);
  }, [state]);

  const filteredLearner = useMemo(() => {
    if (statusFilter === "All") return learnerSessions;
    return learnerSessions.filter((s) => s.booking.status === statusFilter);
  }, [learnerSessions, statusFilter]);

  const filteredTeaching = useMemo(() => {
    if (statusFilter === "All") return teachingSessions;
    return teachingSessions.filter((s) => s.booking.status === statusFilter);
  }, [teachingSessions, statusFilter]);

  if (!hydrated || !state || !selectedMember) {
    return (
      <div className="space-y-4">
        <div className="glass-surface h-36 animate-pulse p-6" />
        <div className="glass-surface h-48 animate-pulse p-6" />
      </div>
    );
  }

  const activeTeachingCount = teachingSessions.filter(
    (s) => s.booking.status === "Booked",
  ).length;
  const learnerCountCheck = getActiveLearnerBookingCount(state, selectedMember.id);

  return (
    <div className="space-y-6">
      <section className="glass-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#102C39] sm:text-3xl">
              My Sessions
            </h1>
            <p className="mt-1 text-sm text-[#37525C]">
              Track bookings for <strong>{selectedMember.name}</strong>. Cancel
              Booked sessions or rate Completed sessions.
            </p>
          </div>
          <div className="neo-pill tabular-nums px-3.5 py-1.5 text-xs font-bold text-[#102C39]">
            Active Learner Bookings: {activeLearnerCount ?? learnerCountCheck} /{" "}
            {POLICY.MAX_ACTIVE_LEARNER_BOOKINGS}
          </div>
        </div>

        {/* Role Switcher */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRoleTab("learning")}
            className={`inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm font-semibold ${
              roleTab === "learning" ? "neo-pill-active" : "neo-pill"
            }`}
          >
            <Compass className="h-4 w-4" />
            <span>Learning ({learnerSessions.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setRoleTab("teaching")}
            className={`inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm font-semibold ${
              roleTab === "teaching" ? "neo-pill-active" : "neo-pill"
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            <span>
              Teaching ({teachingSessions.length} · {activeTeachingCount} active)
            </span>
          </button>
        </div>

        {/* Status Filters */}
        <div className="mt-3.5 flex flex-wrap gap-2">
          {(["All", "Booked", "Completed", "Cancelled"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] px-3.5 py-1 text-xs font-semibold ${
                statusFilter === st ? "neo-pill-active" : "neo-pill"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </section>

      {roleTab === "learning" ? (
        filteredLearner.length === 0 ? (
          <EmptyState
            illustration="clock"
            title="No learning sessions in this view"
            description="Browse the Skill Marketplace to reserve an upcoming 30 or 60-minute peer mentoring slot."
            actionLabel="Explore Skills"
            actionHref="/marketplace"
          />
        ) : (
          <div className="space-y-3">
            {filteredLearner.map((item) => (
              <SessionCard
                key={item.booking.id}
                booking={item.booking}
                counterpartyName={item.mentorName}
                role="learner"
                review={item.review}
                reserveAmount={item.reserveAmount}
              />
            ))}
          </div>
        )
      ) : filteredTeaching.length === 0 ? (
        <EmptyState
          illustration="book"
          title="No teaching sessions in this view"
          description="Publish an offer with open slots in Mentor Desk so peers can book sessions with you."
          actionLabel="Open Mentor Desk"
          actionHref="/mentor"
        />
      ) : (
        <div className="space-y-3">
          {filteredTeaching.map((item) => (
            <SessionCard
              key={item.booking.id}
              booking={item.booking}
              counterpartyName={item.learnerName}
              role="mentor"
            />
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-[#37525C]">
        <CalendarClock className="h-4 w-4 text-[#247BA0]" />
        <span>
          Note: Teaching bookings do not count toward the 3-booking learner cap.
        </span>
      </div>
    </div>
  );
}
