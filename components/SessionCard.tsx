"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Star,
  User,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "./StatusBadge";
import { ConfirmDialog } from "./ConfirmDialog";
import { computeRefundAmount } from "@/lib/domain/policy";
import { formatLocalTimeRange } from "@/lib/domain/format";
import { DomainError, type Booking, type Review } from "@/lib/domain/types";
import { useSkillSwap } from "./SkillSwapProvider";

interface SessionCardProps {
  booking: Booking;
  counterpartyName: string;
  role: "learner" | "mentor";
  review?: Review | null;
  reserveAmount?: number;
}

export function SessionCard({
  booking,
  counterpartyName,
  role,
  review = null,
  reserveAmount = 0,
}: SessionCardProps) {
  const {
    nowMs,
    cancelBookingAction,
    completeBookingAction,
    rateBookingAction,
    pushToast,
  } = useSkillSwap();

  const [confirmMode, setConfirmMode] = useState<"cancel" | "complete" | null>(
    null,
  );
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [justRated, setJustRated] = useState(false);

  const hasStarted = nowMs > booking.startMs;
  const canLearnerCancel = role === "learner" && booking.status === "Booked";
  const canMentorComplete =
    role === "mentor" && booking.status === "Booked" && nowMs > booking.startMs;
  const canLearnerRate =
    role === "learner" && booking.status === "Completed" && !review;

  const refundPreview = useMemo(() => {
    if (!canLearnerCancel) return null;
    return computeRefundAmount(booking.cost, booking.startMs, nowMs);
  }, [canLearnerCancel, booking.cost, booking.startMs, nowMs]);

  function handleConfirm() {
    setInlineError(null);
    try {
      if (confirmMode === "cancel") {
        const res = cancelBookingAction(booking.id);
        setConfirmMode(null);
        pushToast({
          tone: "info",
          title: `Booking ${res.booking.id} cancelled`,
          detail:
            res.withheldAmount > 0
              ? `Refunded ${res.refundAmount} cr. ${res.withheldAmount} cr recorded in non-spendable cancellation reserve.`
              : `Full refund of ${res.refundAmount} cr added to your wallet.`,
        });
      } else if (confirmMode === "complete") {
        const res = completeBookingAction(booking.id);
        setConfirmMode(null);
        pushToast({
          tone: "success",
          title: `Completed ${res.booking.id}`,
          detail: `+${res.earnedAmount} cr earned and added to your wallet.`,
        });
      }
    } catch (err) {
      setConfirmMode(null);
      const msg =
        err instanceof DomainError || err instanceof Error
          ? err.message
          : "Action could not be completed.";
      setInlineError(msg);
      pushToast({ tone: "error", title: "Action rejected", detail: msg });
    }
  }

  function handleSubmitRating(ratingValue: number) {
    setInlineError(null);
    try {
      rateBookingAction({ bookingId: booking.id, rating: ratingValue });
      setJustRated(true);
      pushToast({
        tone: "success",
        title: `Rated ${ratingValue}/5 stars`,
        detail: `Updated average rating for ${booking.skillTitle}.`,
      });
    } catch (err) {
      const msg =
        err instanceof DomainError || err instanceof Error
          ? err.message
          : "Could not save rating.";
      setInlineError(msg);
      pushToast({ tone: "error", title: "Rating rejected", detail: msg });
    }
  }

  return (
    <article className="glass-surface p-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-[#247BA0]/20 bg-white/85 px-2 py-0.5 font-mono text-xs font-bold text-[#102C39]">
              {booking.id}
            </span>
            <StatusBadge
              status={booking.status}
              hasStarted={booking.status === "Booked" && hasStarted}
            />
          </div>

          <h3 className="text-lg font-bold text-[#102C39]">{booking.skillTitle}</h3>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#37525C] sm:text-sm">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#102C39]">
              <User className="h-3.5 w-3.5 text-[#247BA0]" />
              {role === "learner"
                ? `Mentor: ${counterpartyName}`
                : `Learner: ${counterpartyName}`}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5 text-[#247BA0]" />
              {formatLocalTimeRange(booking.startMs, booking.endMs)}
            </span>
            <span className="tabular-nums inline-flex items-center gap-1 font-bold text-[#1B6485]">
              <Clock className="h-3.5 w-3.5" />
              {booking.cost} {booking.cost === 1 ? "credit" : "credits"}
            </span>
          </div>

          {booking.status === "Cancelled" && booking.refundAmount !== null ? (
            <div className="text-xs text-[#37525C]">
              Refunded: <strong className="text-[#102C39]">{booking.refundAmount} cr</strong>
              {reserveAmount > 0
                ? ` · ${reserveAmount} cr withheld in system cancellation reserve`
                : " (100% early refund)"}
            </div>
          ) : null}
        </div>

        {/* Role Actions */}
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {canLearnerCancel ? (
            <button
              type="button"
              onClick={() => {
                setInlineError(null);
                setConfirmMode("cancel");
              }}
              className="btn-danger inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2 text-xs font-semibold sm:text-sm"
            >
              <XCircle className="h-4 w-4" />
              <span>Cancel Session</span>
            </button>
          ) : null}

          {role === "mentor" && booking.status === "Booked" ? (
            <button
              type="button"
              disabled={!canMentorComplete}
              onClick={() => {
                setInlineError(null);
                setConfirmMode("complete");
              }}
              title={
                canMentorComplete
                  ? "Mark completed and receive credits"
                  : "Available strictly after session start time"
              }
              className="btn-primary inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {canMentorComplete ? "Mark Completed" : "Available After Start"}
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Rating Area for Learner Completed Sessions */}
      {role === "learner" && booking.status === "Completed" ? (
        <div className="mt-4 border-t border-[#247BA0]/12 pt-3.5">
          {review ? (
            <div
              className={`inline-flex items-center gap-2 rounded-xl border border-[#70C1B3]/50 bg-[#B2DBBF]/40 px-3 py-1.5 text-xs font-semibold text-[#14604F] ${
                justRated ? "animate-check-pop" : ""
              }`}
            >
              <div className="flex items-center gap-0.5" aria-label={`Rated ${review.rating} out of 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`h-3.5 w-3.5 ${
                      n <= review.rating
                        ? "fill-[#14604F] text-[#14604F]"
                        : "text-[#37525C]/40"
                    }`}
                  />
                ))}
              </div>
              <span>Saved review ({review.rating}/5)</span>
            </div>
          ) : canLearnerRate ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#102C39]">
                  Rate this completed session:
                </span>
                <div role="radiogroup" aria-label="Session rating" className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={selectedRating === star}
                      aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
                      onClick={() => setSelectedRating(star)}
                      className={`flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border transition-colors ${
                        star <= selectedRating
                          ? "border-[#1B6485] bg-[#F3FFBD] text-[#102C39]"
                          : "border-[#247BA0]/20 bg-white/80 text-[#37525C]"
                      }`}
                    >
                      <Star
                        className={`h-4 w-4 ${
                          star <= selectedRating
                            ? "fill-[#247BA0] text-[#1B6485]"
                            : "text-[#37525C]/50"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSubmitRating(selectedRating)}
                className="btn-primary min-h-[40px] px-4 py-1.5 text-xs font-semibold"
              >
                Submit Rating ({selectedRating}/5)
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {inlineError ? (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-[#FF1654]/30 bg-white/85 px-3 py-2 text-xs font-medium text-[#B51B45]"
        >
          {inlineError}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmMode !== null}
        title={
          confirmMode === "complete"
            ? "Mark Session Completed"
            : "Confirm Session Cancellation"
        }
        description={
          confirmMode === "complete"
            ? "Confirm that this session has started and mark it Completed. The full session credits will transfer to your wallet."
            : "Refunds follow the 2-hour rule using the exact current time at submission."
        }
        details={
          confirmMode === "complete" ? (
            <div className="space-y-1 text-xs sm:text-sm">
              <div>
                <strong>Booking ID:</strong> {booking.id}
              </div>
              <div>
                <strong>Learner:</strong> {counterpartyName}
              </div>
              <div className="tabular-nums">
                <strong>Credits Earned:</strong> +{booking.cost} credits
              </div>
            </div>
          ) : refundPreview ? (
            <div className="space-y-1 text-xs sm:text-sm">
              <div>
                <strong>Booking ID:</strong> {booking.id}
              </div>
              <div className="tabular-nums">
                <strong>Estimated Refund:</strong> +{refundPreview.refundAmount} cr (
                {refundPreview.isFullRefund ? "100% Early" : "50% Floored Late"})
              </div>
              {refundPreview.withheldAmount > 0 ? (
                <div className="tabular-nums text-[#B51B45]">
                  <strong>System Cancellation Reserve:</strong>{" "}
                  {refundPreview.withheldAmount} cr (non-spendable)
                </div>
              ) : null}
            </div>
          ) : null
        }
        confirmLabel={
          confirmMode === "complete" ? "Complete & Earn Credits" : "Confirm Cancel"
        }
        confirmTone={confirmMode === "complete" ? "primary" : "danger"}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmMode(null)}
      />
    </article>
  );
}
