import {
  computeRefundAmount,
  OFFER_CATEGORIES,
  OFFER_LEVELS,
  POLICY,
  type AllowedDuration,
  type OfferCategory,
  type OfferLevel,
} from "./policy";
import {
  getActiveLearnerBookingCount,
  getConservationSnapshot,
  getMemberBalance,
  getMemberById,
  isSlotOccupied,
} from "./selectors";
import {
  DomainError,
  type Booking,
  type LedgerEntry,
  type Offer,
  type ReserveEntry,
  type Review,
  type SkillSwapState,
  type Slot,
} from "./types";

function cloneState(state: SkillSwapState): SkillSwapState {
  return structuredClone(state);
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && startB < endA;
}

export function assertInvariants(state: SkillSwapState): void {
  if (state.schemaVersion !== 2) {
    throw new DomainError("STORAGE_ERROR", "Unsupported state schema version.");
  }

  const memberIds = new Set<string>();
  for (const m of state.members) {
    if (!m.id || typeof m.name !== "string" || m.startingCredits !== 10 || memberIds.has(m.id)) {
      throw new DomainError("STORAGE_ERROR", "Invalid or duplicate member record.");
    }
    memberIds.add(m.id);
  }
  if (!memberIds.has(state.selectedMemberId)) {
    throw new DomainError("STORAGE_ERROR", "Selected member missing from state.");
  }

  const offerMap = new Map<string, Offer>();
  for (const o of state.offers) {
    if (
      !o.id ||
      offerMap.has(o.id) ||
      !memberIds.has(o.mentorId) ||
      !(OFFER_CATEGORIES as readonly string[]).includes(o.category) ||
      !(OFFER_LEVELS as readonly string[]).includes(o.level) ||
      !(POLICY.DURATIONS_MINUTES as readonly number[]).includes(o.durationMinutes) ||
      !Number.isInteger(o.cost) ||
      o.cost < POLICY.COST_MIN ||
      o.cost > POLICY.COST_MAX
    ) {
      throw new DomainError("STORAGE_ERROR", "Invalid offer record in persisted state.");
    }
    offerMap.set(o.id, o);
  }

  const slotMap = new Map<string, Slot>();
  for (const s of state.slots) {
    if (
      !s.id ||
      slotMap.has(s.id) ||
      !offerMap.has(s.offerId) ||
      !Number.isFinite(s.startMs) ||
      !Number.isFinite(s.endMs) ||
      s.endMs <= s.startMs
    ) {
      throw new DomainError("STORAGE_ERROR", "Invalid slot record in persisted state.");
    }
    slotMap.set(s.id, s);
  }

  // Build single-pass O(M + B + L) ledger indexes
  const ledgerSumByMember = new Map<string, number>();
  const ledgerByBooking = new Map<string, LedgerEntry[]>();
  const seenLedgerIds = new Set<string>();

  for (const entry of state.ledger) {
    if (
      !entry.id ||
      seenLedgerIds.has(entry.id) ||
      !memberIds.has(entry.memberId) ||
      !Number.isInteger(entry.amount)
    ) {
      throw new DomainError("STORAGE_ERROR", "Invalid ledger entry in persisted state.");
    }
    seenLedgerIds.add(entry.id);
    ledgerSumByMember.set(
      entry.memberId,
      (ledgerSumByMember.get(entry.memberId) ?? 0) + entry.amount,
    );
    const list = ledgerByBooking.get(entry.bookingId);
    if (list) list.push(entry);
    else ledgerByBooking.set(entry.bookingId, [entry]);
  }

  for (const m of state.members) {
    const bal = m.startingCredits + (ledgerSumByMember.get(m.id) ?? 0);
    if (!Number.isInteger(bal) || bal < 0) {
      throw new DomainError("STORAGE_ERROR", "Negative or non-integer member balance.");
    }
  }

  const bookingMap = new Map<string, Booking>();
  const occupiedSlots = new Set<string>();

  for (const b of state.bookings) {
    if (
      !b.id ||
      bookingMap.has(b.id) ||
      !memberIds.has(b.learnerId) ||
      !memberIds.has(b.mentorId) ||
      b.learnerId === b.mentorId ||
      !Number.isInteger(b.cost) ||
      b.cost < POLICY.COST_MIN ||
      b.cost > POLICY.COST_MAX
    ) {
      throw new DomainError("STORAGE_ERROR", "Invalid booking record in persisted state.");
    }
    bookingMap.set(b.id, b);

    if (b.status === "Booked" || b.status === "Completed") {
      if (occupiedSlots.has(b.slotId)) {
        throw new DomainError("STORAGE_ERROR", "Duplicate slot occupancy detected.");
      }
      occupiedSlots.add(b.slotId);
    }

    const entries = ledgerByBooking.get(b.id) ?? [];
    const debits = entries.filter((l) => l.type === "booking");
    const refunds = entries.filter((l) => l.type === "refund");
    const earnings = entries.filter((l) => l.type === "earning");

    if (debits.length !== 1 || debits[0].amount !== -b.cost) {
      throw new DomainError("STORAGE_ERROR", "Booking debit ledger invariant violated.");
    }
    if (b.status === "Booked") {
      if (refunds.length !== 0 || earnings.length !== 0) {
        throw new DomainError("STORAGE_ERROR", "Booked session has unexpected settlement.");
      }
    } else if (b.status === "Completed") {
      if (refunds.length !== 0 || earnings.length !== 1 || earnings[0].amount !== b.cost) {
        throw new DomainError("STORAGE_ERROR", "Completed session earning invariant violated.");
      }
    } else if (b.status === "Cancelled") {
      if (earnings.length !== 0 || refunds.length !== 1) {
        throw new DomainError("STORAGE_ERROR", "Cancelled session refund invariant violated.");
      }
    } else {
      throw new DomainError("STORAGE_ERROR", "Invalid booking status in persisted state.");
    }
  }

  const reviewedBookings = new Set<string>();
  for (const r of state.reviews) {
    const b = bookingMap.get(r.bookingId);
    if (
      !r.id ||
      reviewedBookings.has(r.bookingId) ||
      !b ||
      b.status !== "Completed" ||
      b.learnerId !== r.learnerId ||
      b.offerId !== r.offerId ||
      !Number.isInteger(r.rating) ||
      r.rating < POLICY.RATING_MIN ||
      r.rating > POLICY.RATING_MAX
    ) {
      throw new DomainError("STORAGE_ERROR", "Invalid review record in persisted state.");
    }
    reviewedBookings.add(r.bookingId);
  }

  const conservation = getConservationSnapshot(state);
  if (!conservation.conserved) {
    throw new DomainError("STORAGE_ERROR", "Global credit conservation invariant violated.");
  }
}

export function selectMember(
  state: SkillSwapState,
  memberId: string,
): SkillSwapState {
  const member = getMemberById(state, memberId);
  if (!member) {
    throw new DomainError("UNAUTHORIZED", "Selected demo member does not exist.");
  }
  const next = cloneState(state);
  next.selectedMemberId = memberId;
  return next;
}

export function bookSession(
  state: SkillSwapState,
  input: {
    learnerId: string;
    offerId: string;
    slotId: string;
    nowMs: number;
    bookingIdOverride?: string;
  },
): { state: SkillSwapState; booking: Booking } {
  const learner = getMemberById(state, input.learnerId);
  const offer = state.offers.find((o) => o.id === input.offerId);
  const slot = state.slots.find((s) => s.id === input.slotId);

  if (!learner || !offer || !slot || slot.offerId !== offer.id) {
    throw new DomainError("SLOT_UNAVAILABLE");
  }

  if (offer.mentorId === input.learnerId) {
    throw new DomainError("SELF_BOOKING");
  }

  if (slot.startMs <= input.nowMs) {
    throw new DomainError("PAST_SLOT");
  }

  if (isSlotOccupied(state, slot.id)) {
    throw new DomainError("SLOT_UNAVAILABLE");
  }

  const balance = getMemberBalance(state, input.learnerId);
  if (balance < offer.cost) {
    throw new DomainError("INSUFFICIENT_CREDITS");
  }

  const activeCount = getActiveLearnerBookingCount(state, input.learnerId);
  if (activeCount >= POLICY.MAX_ACTIVE_LEARNER_BOOKINGS) {
    throw new DomainError("BOOKING_LIMIT");
  }

  // Overlap check against active Booked sessions for learner and mentor across both roles
  for (const existing of state.bookings) {
    if (existing.status !== "Booked") continue;
    const involvesParticipant =
      existing.learnerId === input.learnerId ||
      existing.mentorId === input.learnerId ||
      existing.learnerId === offer.mentorId ||
      existing.mentorId === offer.mentorId;
    if (!involvesParticipant) continue;

    if (intervalsOverlap(slot.startMs, slot.endMs, existing.startMs, existing.endMs)) {
      throw new DomainError("TIME_CONFLICT");
    }
  }

  const next = cloneState(state);
  const bookingId = input.bookingIdOverride ?? `SS-${makeUuid().slice(0, 8).toUpperCase()}`;

  const booking: Booking = {
    id: bookingId,
    learnerId: input.learnerId,
    mentorId: offer.mentorId,
    offerId: offer.id,
    slotId: slot.id,
    skillTitle: offer.title,
    startMs: slot.startMs,
    endMs: slot.endMs,
    cost: offer.cost,
    status: "Booked",
    createdAt: input.nowMs,
    completedAt: null,
    cancelledAt: null,
    refundAmount: null,
  };

  const ledgerEntry: LedgerEntry = {
    id: `led-${makeUuid().slice(0, 8)}`,
    memberId: input.learnerId,
    bookingId,
    type: "booking",
    amount: -offer.cost,
    createdAt: input.nowMs,
    description: `Booked "${offer.title}"`,
  };

  next.bookings.push(booking);
  next.ledger.push(ledgerEntry);
  assertInvariants(next);

  return { state: next, booking };
}

export function cancelSession(
  state: SkillSwapState,
  input: {
    actorId: string;
    bookingId: string;
    nowMs: number;
  },
): {
  state: SkillSwapState;
  booking: Booking;
  refundAmount: number;
  withheldAmount: number;
  isFullRefund: boolean;
} {
  const idx = state.bookings.findIndex((b) => b.id === input.bookingId);
  if (idx === -1) {
    throw new DomainError("INVALID_STATUS", "Booking not found.");
  }
  const existing = state.bookings[idx];

  if (existing.learnerId !== input.actorId) {
    throw new DomainError("UNAUTHORIZED");
  }

  if (existing.status !== "Booked") {
    throw new DomainError("INVALID_STATUS");
  }

  const { refundAmount, withheldAmount, isFullRefund } = computeRefundAmount(
    existing.cost,
    existing.startMs,
    input.nowMs,
  );

  const next = cloneState(state);
  const updated: Booking = {
    ...next.bookings[idx],
    status: "Cancelled",
    cancelledAt: input.nowMs,
    refundAmount,
  };
  next.bookings[idx] = updated;

  const refundLedger: LedgerEntry = {
    id: `led-${makeUuid().slice(0, 8)}`,
    memberId: existing.learnerId,
    bookingId: existing.id,
    type: "refund",
    amount: refundAmount,
    createdAt: input.nowMs,
    description: isFullRefund
      ? `Full cancellation refund for "${existing.skillTitle}"`
      : `Late cancellation refund (50% floor) for "${existing.skillTitle}"`,
  };
  next.ledger.push(refundLedger);

  if (withheldAmount > 0) {
    const reserveEntry: ReserveEntry = {
      bookingId: existing.id,
      amount: withheldAmount,
      createdAt: input.nowMs,
      reason: "Late cancellation withheld credits; non-spendable system reserve",
    };
    next.cancellationReserve.push(reserveEntry);
  }

  assertInvariants(next);

  return {
    state: next,
    booking: updated,
    refundAmount,
    withheldAmount,
    isFullRefund,
  };
}

export function completeSession(
  state: SkillSwapState,
  input: {
    actorId: string;
    bookingId: string;
    nowMs: number;
  },
): { state: SkillSwapState; booking: Booking; earnedAmount: number } {
  const idx = state.bookings.findIndex((b) => b.id === input.bookingId);
  if (idx === -1) {
    throw new DomainError("INVALID_STATUS", "Booking not found.");
  }
  const existing = state.bookings[idx];

  if (existing.mentorId !== input.actorId) {
    throw new DomainError("UNAUTHORIZED");
  }

  if (existing.status !== "Booked") {
    throw new DomainError("INVALID_STATUS");
  }

  // Official PDF/V3 rule: strictly after startMs, no end-time gate
  if (!(input.nowMs > existing.startMs)) {
    throw new DomainError("TOO_EARLY");
  }

  const next = cloneState(state);
  const updated: Booking = {
    ...next.bookings[idx],
    status: "Completed",
    completedAt: input.nowMs,
  };
  next.bookings[idx] = updated;

  const earningLedger: LedgerEntry = {
    id: `led-${makeUuid().slice(0, 8)}`,
    memberId: existing.mentorId,
    bookingId: existing.id,
    type: "earning",
    amount: existing.cost,
    createdAt: input.nowMs,
    description: `Earned for teaching "${existing.skillTitle}"`,
  };
  next.ledger.push(earningLedger);
  assertInvariants(next);

  return {
    state: next,
    booking: updated,
    earnedAmount: existing.cost,
  };
}

export function rateSession(
  state: SkillSwapState,
  input: {
    actorId: string;
    bookingId: string;
    rating: number;
    nowMs: number;
  },
): { state: SkillSwapState; review: Review } {
  const booking = state.bookings.find((b) => b.id === input.bookingId);
  if (!booking) {
    throw new DomainError("INVALID_STATUS", "Booking not found.");
  }

  if (booking.learnerId !== input.actorId) {
    throw new DomainError("UNAUTHORIZED");
  }

  if (booking.status !== "Completed") {
    throw new DomainError("INVALID_STATUS");
  }

  if (
    !Number.isInteger(input.rating) ||
    input.rating < POLICY.RATING_MIN ||
    input.rating > POLICY.RATING_MAX
  ) {
    throw new DomainError("INVALID_RATING");
  }

  if (state.reviews.some((r) => r.bookingId === booking.id)) {
    throw new DomainError("ALREADY_RATED");
  }

  const next = cloneState(state);
  const review: Review = {
    id: `rev-${makeUuid().slice(0, 8)}`,
    bookingId: booking.id,
    offerId: booking.offerId,
    learnerId: input.actorId,
    rating: input.rating,
    createdAt: input.nowMs,
  };
  next.reviews.push(review);
  assertInvariants(next);

  return { state: next, review };
}

export function createOfferWithSlots(
  state: SkillSwapState,
  input: {
    mentorId: string;
    title: string;
    category: string;
    level: string;
    durationMinutes: number;
    cost: number;
    description?: string;
    slotStartsMs: number[];
    nowMs: number;
  },
): { state: SkillSwapState; offer: Offer; slots: Slot[] } {
  const mentor = getMemberById(state, input.mentorId);
  if (!mentor) {
    throw new DomainError("UNAUTHORIZED");
  }

  const fieldErrors: Record<string, string> = {};
  const title = input.title.trim();
  const category = input.category.trim();
  const level = input.level.trim();
  const description = input.description?.trim() ?? "";

  if (title.length < POLICY.TITLE_MIN || title.length > POLICY.TITLE_MAX) {
    fieldErrors.title = `Title must be ${POLICY.TITLE_MIN}–${POLICY.TITLE_MAX} characters.`;
  }
  if (description.length > 1000) {
    fieldErrors.description = "Description must be 1000 characters or fewer.";
  }
  if (!(OFFER_CATEGORIES as readonly string[]).includes(category)) {
    fieldErrors.category = "Choose a valid category.";
  }
  if (!(OFFER_LEVELS as readonly string[]).includes(level)) {
    fieldErrors.level = "Choose Beginner, Intermediate, or Advanced.";
  }
  if (!(POLICY.DURATIONS_MINUTES as readonly number[]).includes(input.durationMinutes)) {
    fieldErrors.durationMinutes = "Duration must be 30 or 60 minutes.";
  }
  if (
    !Number.isInteger(input.cost) ||
    input.cost < POLICY.COST_MIN ||
    input.cost > POLICY.COST_MAX
  ) {
    fieldErrors.cost = "Credit cost must be a whole number from 1 to 5.";
  }
  if (!Array.isArray(input.slotStartsMs) || input.slotStartsMs.length === 0) {
    fieldErrors.slots = "Add at least one valid future time slot.";
  } else if (input.slotStartsMs.length > 20) {
    fieldErrors.slots = "Add at most 20 time slots per offer.";
  }

  const horizonEndMs = input.nowMs + POLICY.SLOT_HORIZON_DAYS * 24 * 3600_000;
  const durationMs = input.durationMinutes * 60_000;
  const proposedSlots: Array<{ startMs: number; endMs: number }> = [];

  if (Array.isArray(input.slotStartsMs)) {
    for (let i = 0; i < input.slotStartsMs.length; i++) {
      const startMs = input.slotStartsMs[i];
      if (!Number.isFinite(startMs)) {
        fieldErrors.slots = "One or more time slots have an invalid date/time.";
        break;
      }
      if (startMs <= input.nowMs) {
        fieldErrors.slots = "All time slots must be in the future.";
        break;
      }
      if (startMs > horizonEndMs) {
        fieldErrors.slots = `All time slots must be within the next ${POLICY.SLOT_HORIZON_DAYS} days.`;
        break;
      }
      const endMs = startMs + durationMs;
      // Check duplicate/overlap among proposed slots
      if (
        proposedSlots.some((p) => intervalsOverlap(p.startMs, p.endMs, startMs, endMs))
      ) {
        fieldErrors.slots = "Proposed time slots cannot duplicate or overlap each other.";
        break;
      }
      // Check conflicts against existing active Booked sessions for mentor
      const conflictWithBooking = state.bookings.some(
        (b) =>
          b.status === "Booked" &&
          (b.mentorId === input.mentorId || b.learnerId === input.mentorId) &&
          intervalsOverlap(b.startMs, b.endMs, startMs, endMs),
      );
      if (conflictWithBooking) {
        fieldErrors.slots =
          "One or more slots overlap your existing active booked sessions.";
        break;
      }
      proposedSlots.push({ startMs, endMs });
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new DomainError(
      "INVALID_OFFER",
      Object.values(fieldErrors)[0],
      fieldErrors,
    );
  }

  const next = cloneState(state);
  const offerId = `off-${makeUuid().slice(0, 8)}`;
  const offer: Offer = {
    id: offerId,
    mentorId: input.mentorId,
    title,
    category: category as OfferCategory,
    level: level as OfferLevel,
    durationMinutes: input.durationMinutes as AllowedDuration,
    cost: input.cost,
    createdAt: input.nowMs,
    description: description || undefined,
  };

  const createdSlots: Slot[] = proposedSlots
    .sort((a, b) => a.startMs - b.startMs)
    .map((p, idx) => ({
      id: `${offerId}-s${idx + 1}`,
      offerId,
      startMs: p.startMs,
      endMs: p.endMs,
    }));

  next.offers.push(offer);
  next.slots.push(...createdSlots);
  assertInvariants(next);

  return { state: next, offer, slots: createdSlots };
}
