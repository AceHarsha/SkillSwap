"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Coins,
  GraduationCap,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { useSkillSwap } from "@/components/SkillSwapProvider";
import { SessionCard } from "@/components/SessionCard";
import { EmptyState } from "@/components/EmptyState";
import {
  OFFER_CATEGORIES,
  OFFER_LEVELS,
  POLICY,
  type AllowedDuration,
} from "@/lib/domain/policy";
import {
  getMemberWalletBreakdown,
  getMentorBookings,
  getMentorOffersWithStats,
  isSlotOccupied,
} from "@/lib/domain/selectors";
import { formatLocalTimeRange, getLocalTimeZoneLabel } from "@/lib/domain/format";
import { intervalsOverlap } from "@/lib/domain/engine";
import { DomainError } from "@/lib/domain/types";

function defaultDateTime(): { date: string; time: string } {
  const target = new Date(Date.now() + 24 * 3600_000);
  target.setMinutes(0, 0, 0);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, "0");
  const d = String(target.getDate()).padStart(2, "0");
  const h = String(target.getHours()).padStart(2, "0");
  return { date: `${y}-${m}-${d}`, time: `${h}:00` };
}

export default function MentorDeskPage() {
  const { hydrated, state, nowMs, selectedMember, createOfferAction, pushToast } =
    useSkillSwap();

  const initialDt = defaultDateTime();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>(OFFER_CATEGORIES[0]);
  const [level, setLevel] = useState<string>(OFFER_LEVELS[0]);
  const [durationMinutes, setDurationMinutes] = useState<AllowedDuration>(60);
  const [cost, setCost] = useState<number>(3);
  const [description, setDescription] = useState("");

  const [slotDate, setSlotDate] = useState(initialDt.date);
  const [slotTime, setSlotTime] = useState(initialDt.time);
  const [queuedSlots, setQueuedSlots] = useState<number[]>([]);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mentorOffers = useMemo(() => {
    if (!state) return [];
    return getMentorOffersWithStats(state, state.selectedMemberId, nowMs);
  }, [state, nowMs]);

  const mentorBookings = useMemo(() => {
    if (!state) return [];
    return getMentorBookings(state, state.selectedMemberId);
  }, [state]);

  const walletStats = useMemo(() => {
    if (!state) return null;
    return getMemberWalletBreakdown(state, state.selectedMemberId);
  }, [state]);

  function handleAddQueuedSlot() {
    setFormError(null);
    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy.slots;
      return copy;
    });
    const parsed = new Date(`${slotDate}T${slotTime}`);
    const startMs = parsed.getTime();
    if (Number.isNaN(startMs)) {
      setFieldErrors((prev) => ({
        ...prev,
        slots: "Choose a valid date and start time.",
      }));
      return;
    }
    if (startMs <= Date.now()) {
      setFieldErrors((prev) => ({
        ...prev,
        slots: "Slot start time must be in the future.",
      }));
      return;
    }
    if (startMs > Date.now() + POLICY.SLOT_HORIZON_DAYS * 24 * 3600_000) {
      setFieldErrors((prev) => ({
        ...prev,
        slots: `Slot must be within the next ${POLICY.SLOT_HORIZON_DAYS} days.`,
      }));
      return;
    }
    const durationMs = durationMinutes * 60_000;
    const endMs = startMs + durationMs;
    if (
      queuedSlots.some((existingStart) =>
        intervalsOverlap(existingStart, existingStart + durationMs, startMs, endMs),
      )
    ) {
      setFieldErrors((prev) => ({
        ...prev,
        slots: "Queued time slots cannot duplicate or overlap each other.",
      }));
      return;
    }
    setQueuedSlots((prev) => [...prev, startMs].sort((a, b) => a - b));
  }

  function handleCreateOffer(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    try {
      const res = createOfferAction({
        title,
        category,
        level,
        durationMinutes,
        cost: Number(cost),
        description,
        slotStartsMs: queuedSlots,
      });
      setTitle("");
      setDescription("");
      setQueuedSlots([]);
      pushToast({
        tone: "success",
        title: `Published "${res.offer.title}"`,
        detail: `${res.slots.length} open slot(s) now visible in the Skill Marketplace.`,
      });
    } catch (err) {
      if (err instanceof DomainError) {
        setFormError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setFormError(err instanceof Error ? err.message : "Could not create offer.");
      }
    }
  }

  if (!hydrated || !state || !selectedMember || !walletStats) {
    return (
      <div className="space-y-4">
        <div className="glass-surface h-40 animate-pulse p-6" />
        <div className="glass-surface h-72 animate-pulse p-6" />
      </div>
    );
  }

  const completedCount = mentorBookings.filter(
    (b) => b.booking.status === "Completed",
  ).length;

  return (
    <div className="space-y-6">
      {/* Header & Raised Earnings Panel */}
      <section className="glass-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#102C39] sm:text-3xl">
              Mentor Desk
            </h1>
            <p className="mt-1 text-sm text-[#37525C]">
              Create skill offers for <strong>{selectedMember.name}</strong> (
              {getLocalTimeZoneLabel()}) and complete bookings after start time.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="neo-surface px-4 py-2.5">
              <div className="text-[11px] font-bold uppercase text-[#37525C]">
                Your Offers
              </div>
              <div className="tabular-nums text-lg font-extrabold text-[#102C39]">
                {mentorOffers.length}
              </div>
            </div>
            <div className="neo-surface px-4 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-[#14604F]">
                <Coins className="h-3.5 w-3.5" /> Teaching Earned
              </div>
              <div className="tabular-nums text-lg font-extrabold text-[#14604F]">
                {walletStats.earnedCredits} cr
              </div>
            </div>
            <div className="neo-surface px-4 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-[#1B6485]">
                <CheckCircle2 className="h-3.5 w-3.5" /> Completed
              </div>
              <div className="tabular-nums text-lg font-extrabold text-[#102C39]">
                {completedCount}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create Offer Form */}
        <section className="glass-surface p-6 lg:col-span-6">
          <h2 className="text-lg font-bold text-[#102C39]">Create Skill Offer</h2>
          <p className="mt-1 text-xs text-[#37525C]">
            Duration must be 30 or 60 min; cost is an integer from 1 to 5 credits.
            Add at least one future time slot within the next 7 days.
          </p>

          {formError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-[#FF1654]/30 bg-white/90 p-3 text-xs font-medium text-[#B51B45]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          <form onSubmit={handleCreateOffer} noValidate className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="offer-title"
                className="block text-xs font-bold uppercase tracking-wide text-[#37525C]"
              >
                Skill Title
              </label>
              <input
                id="offer-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? "offer-title-error" : undefined}
                placeholder="e.g. TypeScript Fundamentals"
                className="input-field mt-1 min-h-[42px] w-full px-3.5 py-2 text-sm"
              />
              {fieldErrors.title ? (
                <p id="offer-title-error" className="mt-1 text-xs font-medium text-[#B51B45]">
                  {fieldErrors.title}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="offer-category"
                  className="block text-xs font-bold uppercase tracking-wide text-[#37525C]"
                >
                  Category
                </label>
                <select
                  id="offer-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="input-field mt-1 min-h-[42px] w-full px-3 py-2 text-sm"
                >
                  {OFFER_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {fieldErrors.category ? (
                  <p className="mt-1 text-xs font-medium text-[#B51B45]">
                    {fieldErrors.category}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="offer-level"
                  className="block text-xs font-bold uppercase tracking-wide text-[#37525C]"
                >
                  Level
                </label>
                <select
                  id="offer-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className="input-field mt-1 min-h-[42px] w-full px-3 py-2 text-sm"
                >
                  {OFFER_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                {fieldErrors.level ? (
                  <p className="mt-1 text-xs font-medium text-[#B51B45]">
                    {fieldErrors.level}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="offer-duration"
                  className="block text-xs font-bold uppercase tracking-wide text-[#37525C]"
                >
                  Duration
                </label>
                <select
                  id="offer-duration"
                  value={durationMinutes}
                  onChange={(e) =>
                    setDurationMinutes(Number(e.target.value) as AllowedDuration)
                  }
                  className="input-field mt-1 min-h-[42px] w-full px-3 py-2 text-sm"
                >
                  {POLICY.DURATIONS_MINUTES.map((d) => (
                    <option key={d} value={d}>
                      {d} minutes
                    </option>
                  ))}
                </select>
                {fieldErrors.durationMinutes ? (
                  <p className="mt-1 text-xs font-medium text-[#B51B45]">
                    {fieldErrors.durationMinutes}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="offer-cost"
                  className="block text-xs font-bold uppercase tracking-wide text-[#37525C]"
                >
                  Credit Cost (1–5)
                </label>
                <input
                  id="offer-cost"
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  value={cost}
                  onChange={(e) => setCost(Number(e.target.value))}
                  aria-invalid={Boolean(fieldErrors.cost)}
                  aria-describedby={fieldErrors.cost ? "offer-cost-error" : undefined}
                  className="input-field mt-1 min-h-[42px] w-full px-3.5 py-2 text-sm"
                />
                {fieldErrors.cost ? (
                  <p id="offer-cost-error" className="mt-1 text-xs font-medium text-[#B51B45]">
                    {fieldErrors.cost}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor="offer-description"
                className="block text-xs font-bold uppercase tracking-wide text-[#37525C]"
              >
                Description (optional)
              </label>
              <textarea
                id="offer-description"
                rows={2}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={
                  fieldErrors.description ? "offer-description-error" : undefined
                }
                placeholder="What will you cover in this session?"
                className="input-field mt-1 w-full px-3.5 py-2 text-sm"
              />
              {fieldErrors.description ? (
                <p
                  id="offer-description-error"
                  className="mt-1 text-xs font-medium text-[#B51B45]"
                >
                  {fieldErrors.description}
                </p>
              ) : null}
            </div>

            {/* Slot Builder */}
            <div className="neo-surface space-y-2.5 p-3.5">
              <div className="text-xs font-bold uppercase tracking-wide text-[#102C39]">
                Time Slots (Next 7 Days)
              </div>
              <div className="grid gap-2 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label htmlFor="slot-date" className="sr-only">
                    Slot date
                  </label>
                  <input
                    id="slot-date"
                    type="date"
                    value={slotDate}
                    onChange={(e) => setSlotDate(e.target.value)}
                    className="input-field min-h-[40px] w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor="slot-time" className="sr-only">
                    Slot start time
                  </label>
                  <input
                    id="slot-time"
                    type="time"
                    value={slotTime}
                    onChange={(e) => setSlotTime(e.target.value)}
                    className="input-field min-h-[40px] w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleAddQueuedSlot}
                    className="btn-secondary flex min-h-[40px] w-full items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <CalendarPlus className="h-3.5 w-3.5 text-[#1B6485]" /> Add Slot
                  </button>
                </div>
              </div>

              {fieldErrors.slots ? (
                <p className="text-xs font-medium text-[#B51B45]">
                  {fieldErrors.slots}
                </p>
              ) : null}

              {queuedSlots.length > 0 ? (
                <ul className="space-y-1.5 pt-1">
                  {queuedSlots.map((startMs) => (
                    <li
                      key={startMs}
                      className="flex items-center justify-between rounded-lg border border-[#247BA0]/18 bg-white/85 px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-[#102C39]">
                        {formatLocalTimeRange(
                          startMs,
                          startMs + durationMinutes * 60_000,
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setQueuedSlots((prev) => prev.filter((x) => x !== startMs))
                        }
                        aria-label="Remove slot"
                        className="rounded p-1 text-[#B51B45] hover:bg-[#FF1654]/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#37525C]">
                  Click <strong>Add Slot</strong> to attach at least one future time
                  slot before publishing.
                </p>
              )}
            </div>

            <button
              type="submit"
              className="btn-primary flex min-h-[46px] w-full items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              <span>Publish Offer to Marketplace</span>
            </button>
          </form>
        </section>

        {/* Own Offers Overview */}
        <section className="space-y-4 lg:col-span-6">
          <h2 className="text-xl font-bold text-[#102C39]">
            Your Published Offers ({mentorOffers.length})
          </h2>
          {mentorOffers.length === 0 ? (
            <EmptyState
              illustration="book"
              title="No offers published yet"
              description="Use the Create Skill Offer form to publish your first skill and start earning time credits."
            />
          ) : (
            <div className="space-y-3">
              {mentorOffers.map(({ offer, slots, openSlots, rating }) => (
                <div key={offer.id} className="glass-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="rounded-full bg-[#B2DBBF]/45 px-2.5 py-0.5 font-bold text-[#14604F]">
                          {offer.category}
                        </span>
                        <span className="rounded-full bg-white/80 px-2.5 py-0.5 font-semibold text-[#37525C]">
                          {offer.level} · {offer.durationMinutes}m
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-base font-bold text-[#102C39]">
                        {offer.title}
                      </h3>
                    </div>
                    <div className="text-right">
                      <div className="tabular-nums text-sm font-extrabold text-[#1B6485]">
                        {offer.cost} cr
                      </div>
                      <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#37525C]">
                        <Star className="h-3 w-3 text-[#1B6485]" />
                        {rating.average !== null
                          ? `${rating.formatted} (${rating.count})`
                          : "Not rated yet"}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {slots.map((s) => {
                      const occupied = isSlotOccupied(state, s.id);
                      const isPast = s.startMs <= nowMs;
                      return (
                        <span
                          key={s.id}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            occupied
                              ? "border-[#247BA0]/25 bg-[#247BA0]/12 text-[#1B6485]"
                              : isPast
                                ? "border-[#37525C]/20 bg-white/60 text-[#37525C]"
                                : "border-[#70C1B3]/50 bg-[#B2DBBF]/35 text-[#14604F]"
                          }`}
                        >
                          {formatLocalTimeRange(s.startMs, s.endMs)} ·{" "}
                          {occupied ? "Occupied" : isPast ? "Past" : "Open"}
                        </span>
                      );
                    })}
                  </div>
                  <div className="mt-2 text-xs text-[#37525C]">
                    Open future slots: <strong>{openSlots.length}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Mentor Bookings List Sorted Ascending by Start Time */}
      <section className="space-y-3">
        <h2 className="text-xl font-bold text-[#102C39]">
          Bookings on Your Offers ({mentorBookings.length})
        </h2>
        {mentorBookings.length === 0 ? (
          <EmptyState
            illustration="clock"
            title="No bookings on your offers yet"
            description="When peers reserve your open slots, they appear here sorted by start time so you can mark them Completed after start."
          />
        ) : (
          <div className="space-y-3">
            {mentorBookings.map((item) => (
              <SessionCard
                key={item.booking.id}
                booking={item.booking}
                counterpartyName={item.learnerName}
                role="mentor"
              />
            ))}
          </div>
        )}
      </section>

      <div className="flex items-center gap-2 text-xs text-[#37525C]">
        <GraduationCap className="h-4 w-4 text-[#247BA0]" />
        <span>
          Mentors may mark a Booked session Completed strictly after its start time
          to receive full credits.
        </span>
      </div>
    </div>
  );
}
