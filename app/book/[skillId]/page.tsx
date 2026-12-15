"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Star,
  User,
} from "lucide-react";
import { useSkillSwap } from "@/components/SkillSwapProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  getMemberName,
  getOfferRatingStats,
  getOpenSlotsForOffer,
} from "@/lib/domain/selectors";
import { formatLocalTimeRange, getLocalTimeZoneLabel } from "@/lib/domain/format";
import { POLICY } from "@/lib/domain/policy";
import { DomainError, type Booking } from "@/lib/domain/types";

export default function BookOfferPage() {
  const params = useParams<{ skillId: string }>();
  const offerId = params.skillId;

  const {
    hydrated,
    state,
    nowMs,
    selectedMember,
    selectedBalance,
    activeLearnerCount,
    bookSlotAction,
    pushToast,
  } = useSkillSwap();

  const [selectedSlotId, setSelectedSlotId] = useState<string>("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const offer = useMemo(
    () => state?.offers.find((o) => o.id === offerId) ?? null,
    [state, offerId],
  );

  const openSlots = useMemo(() => {
    if (!state || !offer) return [];
    return getOpenSlotsForOffer(state, offer.id, nowMs);
  }, [state, offer, nowMs]);

  const effectiveSelectedSlot = useMemo(() => {
    if (openSlots.length === 0) return null;
    return openSlots.find((s) => s.id === selectedSlotId) ?? openSlots[0];
  }, [openSlots, selectedSlotId]);

  const ratingStats = useMemo(() => {
    if (!state || !offer) return { average: null, count: 0, formatted: "Not rated yet" };
    return getOfferRatingStats(state, offer.id);
  }, [state, offer]);

  if (!hydrated || !state) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="glass-surface h-44 animate-pulse p-6" />
        <div className="glass-surface h-64 animate-pulse p-6" />
      </div>
    );
  }

  if (!offer) {
    return (
      <div className="glass-surface mx-auto max-w-2xl p-8 text-center">
        <h1 className="text-xl font-bold text-[#102C39]">Offer not found</h1>
        <p className="mt-2 text-sm text-[#37525C]">
          The requested skill offer could not be found in the current store.
        </p>
        <Link
          href="/marketplace"
          className="btn-primary mt-5 inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Marketplace
        </Link>
      </div>
    );
  }

  const mentorName = getMemberName(state, offer.mentorId);
  const isOwnOffer = selectedMember?.id === offer.mentorId;
  const projectedBalance = selectedBalance - offer.cost;

  function handleConfirmBooking() {
    if (!offer || !effectiveSelectedSlot || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = bookSlotAction({
        offerId: offer.id,
        slotId: effectiveSelectedSlot.id,
      });
      setConfirmOpen(false);
      setConfirmedBooking(created);
      pushToast({
        tone: "success",
        title: `Booking confirmed (${created.id})`,
        detail: `Deducted ${created.cost} cr. Remaining balance: ${selectedBalance - created.cost} cr.`,
      });
    } catch (err) {
      setConfirmOpen(false);
      const msg =
        err instanceof DomainError || err instanceof Error
          ? err.message
          : "Could not complete booking.";
      setError(msg);
      pushToast({ tone: "error", title: "Booking blocked", detail: msg });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href="/marketplace"
        className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-[#1B6485] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Skill Marketplace
      </Link>

      {/* Offer Header */}
      <section className="glass-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[#70C1B3]/50 bg-[#B2DBBF]/45 px-3 py-0.5 text-xs font-bold text-[#14604F]">
              {offer.category}
            </span>
            <span className="rounded-full border border-[#247BA0]/20 bg-white/80 px-3 py-0.5 text-xs font-semibold text-[#37525C]">
              {offer.level}
            </span>
            <span className="tabular-nums rounded-full border border-[#247BA0]/20 bg-white/80 px-3 py-0.5 text-xs font-semibold text-[#37525C]">
              {offer.durationMinutes} min
            </span>
          </div>
          <span className="tabular-nums rounded-full bg-[#1B6485] px-3.5 py-1 text-sm font-bold text-white">
            {offer.cost} {offer.cost === 1 ? "credit" : "credits"}
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-bold text-[#102C39] sm:text-3xl">
          {offer.title}
        </h1>

        <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-[#37525C]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#102C39]">
            <User className="h-4 w-4 text-[#247BA0]" />
            Mentor: {mentorName}
          </span>
          <span className="tabular-nums inline-flex items-center gap-1 font-semibold">
            <Star
              className={`h-4 w-4 ${
                ratingStats.average !== null
                  ? "fill-[#247BA0] text-[#1B6485]"
                  : "text-[#37525C]/45"
              }`}
            />
            {ratingStats.average !== null
              ? `${ratingStats.formatted} (${ratingStats.count} reviews)`
              : "Not rated yet"}
          </span>
        </div>

        {offer.description ? (
          <p className="mt-3 text-sm text-[#37525C] sm:text-base">
            {offer.description}
          </p>
        ) : null}
      </section>

      {confirmedBooking ? (
        <section
          role="status"
          className="glass-strong animate-check-pop border-[#14604F]/35 p-6"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#14604F]" />
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-[#102C39]">
                Session Booked Successfully!
              </h2>
              <p className="text-sm text-[#37525C]">
                Booking ID:{" "}
                <strong className="select-all font-mono text-[#102C39]">
                  {confirmedBooking.id}
                </strong>
              </p>
              <p className="tabular-nums text-sm text-[#37525C]">
                Deducted <strong>{confirmedBooking.cost} cr</strong> for{" "}
                {formatLocalTimeRange(
                  confirmedBooking.startMs,
                  confirmedBooking.endMs,
                )}
                . Current wallet balance: <strong>{selectedBalance} cr</strong>.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <Link
                  href="/sessions"
                  className="btn-primary inline-flex min-h-[42px] items-center px-4 py-2 text-sm font-semibold"
                >
                  View in My Sessions
                </Link>
                <Link
                  href="/wallet"
                  className="btn-secondary inline-flex min-h-[42px] items-center px-4 py-2 text-sm font-semibold"
                >
                  Check Ledger in Wallet
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="glass-strong flex items-start gap-2.5 border-[#FF1654]/35 p-4 text-sm text-[#B51B45]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold">Booking Blocked</div>
            <div>{error}</div>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Tactile Slot Picker */}
        <section className="glass-surface p-6 lg:col-span-7">
          <h2 className="text-lg font-bold text-[#102C39]">
            Available Time Slots (Next 7 Days)
          </h2>
          <p className="mt-1 text-xs text-[#37525C]">
            Timezone: {getLocalTimeZoneLabel()} · One learner per slot.
          </p>

          {openSlots.length === 0 ? (
            <div className="mt-4 rounded-xl border border-[#FF1654]/25 bg-[#FF1654]/8 p-4 text-sm font-medium text-[#B51B45]">
              Fully Booked — no open future slots remain for this offer.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {openSlots.map((slot) => {
                const selected = effectiveSelectedSlot?.id === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => {
                      setSelectedSlotId(slot.id);
                      setError(null);
                    }}
                    className={`flex min-h-[56px] w-full items-center justify-between gap-3 p-3.5 text-left ${
                      selected ? "neo-slot-selected" : "neo-slot"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-[#102C39]">
                        <CalendarClock className="h-4 w-4 text-[#1B6485]" />
                        <span>{formatLocalTimeRange(slot.startMs, slot.endMs)}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#37525C]">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{offer.durationMinutes} min session</span>
                      </div>
                    </div>
                    <span className="tabular-nums rounded-full bg-[#247BA0]/12 px-3 py-1 text-xs font-extrabold text-[#1B6485]">
                      {offer.cost} cr
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Booking Summary & Submit */}
        <aside className="glass-surface flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <h2 className="text-lg font-bold text-[#102C39]">Booking Summary</h2>
            <p className="mt-1 text-xs text-[#37525C]">
              Booking as <strong>{selectedMember?.name}</strong>
            </p>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-[#37525C]">Current Balance</dt>
                <dd className="tabular-nums font-bold text-[#102C39]">
                  {selectedBalance} cr
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#37525C]">Session Cost</dt>
                <dd className="tabular-nums font-bold text-[#1B6485]">
                  -{offer.cost} cr
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#247BA0]/15 pt-2">
                <dt className="font-bold text-[#102C39]">Projected Balance</dt>
                <dd
                  className={`tabular-nums font-bold ${
                    projectedBalance < 0 ? "text-[#B51B45]" : "text-[#14604F]"
                  }`}
                >
                  {projectedBalance} cr
                </dd>
              </div>
              <div className="flex justify-between pt-1">
                <dt className="text-[#37525C]">Active Bookings</dt>
                <dd className="tabular-nums font-semibold text-[#102C39]">
                  {activeLearnerCount} / {POLICY.MAX_ACTIVE_LEARNER_BOOKINGS}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-xl border border-[#70C1B3]/45 bg-[#B2DBBF]/35 p-3.5 text-xs text-[#102C39]">
              <div className="flex items-center gap-1.5 font-bold text-[#14604F]">
                <ShieldCheck className="h-4 w-4" />
                Cancellation Terms
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#37525C]">
                <li>Cancel ≥ 2h before start: full {offer.cost} cr refund.</li>
                <li>
                  Cancel &lt; 2h before start: {Math.floor(offer.cost / 2)} cr refund
                  (50% rounded down).
                </li>
                <li>Mentor receives credits only when marked Completed after start.</li>
              </ul>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            {isOwnOffer ? (
              <div className="rounded-xl border border-[#FF1654]/25 bg-[#FF1654]/8 px-3 py-2.5 text-xs font-semibold text-[#B51B45]">
                Your offer: you cannot book your own offer. Switch demo member to book.
              </div>
            ) : null}

            <button
              type="button"
              disabled={!effectiveSelectedSlot}
              onClick={() => {
                setError(null);
                setConfirmOpen(true);
              }}
              className="btn-primary flex min-h-[46px] w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-55"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {!effectiveSelectedSlot ? "No Open Slots" : "Review & Confirm Booking"}
              </span>
            </button>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Session Booking"
        description="Submitting deducts credits immediately and creates an immutable booking record."
        details={
          effectiveSelectedSlot ? (
            <div className="space-y-1 text-xs sm:text-sm">
              <div>
                <strong>Offer:</strong> {offer.title} ({offer.durationMinutes} min)
              </div>
              <div>
                <strong>Mentor:</strong> {mentorName}
              </div>
              <div>
                <strong>Time:</strong>{" "}
                {formatLocalTimeRange(
                  effectiveSelectedSlot.startMs,
                  effectiveSelectedSlot.endMs,
                )}
              </div>
              <div className="tabular-nums">
                <strong>Debit:</strong> -{offer.cost} cr (New balance: {projectedBalance} cr)
              </div>
            </div>
          ) : null
        }
        confirmLabel="Confirm Booking"
        pending={submitting}
        onConfirm={handleConfirmBooking}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
