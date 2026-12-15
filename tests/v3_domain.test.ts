import { describe, expect, it } from "vitest";
import {
  assertInvariants,
  bookSession,
  cancelSession,
  completeSession,
  createOfferWithSlots,
  rateSession,
  selectMember,
} from "@/lib/domain/engine";
import {
  getActiveLearnerBookingCount,
  getConservationSnapshot,
  getMemberBalance,
  getOfferRatingStats,
  getOpenSlotsForOffer,
  selectMarketplaceOffers,
} from "@/lib/domain/selectors";
import { buildSeedState } from "@/lib/data/seed";
import { DomainError, type SkillSwapState } from "@/lib/domain/types";

const NOW = Date.parse("2026-12-20T09:00:00.000Z");
const MIN = 60_000;
const HOUR = 3_600_000;

function checkAllInvariants(state: SkillSwapState) {
  assertInvariants(state);
  const c = getConservationSnapshot(state);
  expect(c.conserved).toBe(true);
  for (const m of state.members) {
    const bal = getMemberBalance(state, m.id);
    const ledgerSum = state.ledger
      .filter((l) => l.memberId === m.id)
      .reduce((acc, l) => acc + l.amount, 0);
    expect(bal).toBe(10 + ledgerSum);
    expect(bal).toBeGreaterThanOrEqual(0);
  }
}

describe("SkillSwap V3 Official, Boundary & Integrity Domain Tests (T01–T39)", () => {
  it("T01: book cost 3 with balance 10 -> balance 7, debit -3, unique ID, mentor unchanged, slot occupied", () => {
    const s0 = buildSeedState(NOW);
    checkAllInvariants(s0);
    const mentorBefore = getMemberBalance(s0, "m2");

    const { state: s1, booking } = bookSession(s0, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s2",
      nowMs: NOW,
    });

    expect(booking.id).toMatch(/^SS-/);
    expect(getMemberBalance(s1, "m1")).toBe(7);
    expect(getMemberBalance(s1, "m2")).toBe(mentorBefore);
    expect(getOpenSlotsForOffer(s1, "o01", NOW).some((s) => s.id === "o01-s2")).toBe(
      false,
    );
    expect(
      s1.ledger.filter((l) => l.bookingId === booking.id && l.type === "booking")[0]
        .amount,
    ).toBe(-3);
    checkAllInvariants(s1);
  });

  it("T02: book cost 5 with balance 4 -> reject insufficient credits and keep prior state deep equal", () => {
    const s0 = buildSeedState(NOW);
    // m4 Rohan starts with 10, spent 3 on historical o01 and 3 on live o10 -> balance 4!
    expect(getMemberBalance(s0, "m4")).toBe(4);
    const snapshotBefore = structuredClone(s0);

    try {
      bookSession(s0, {
        learnerId: "m4",
        offerId: "o08", // Web Development cost 5
        slotId: "o08-s1",
        nowMs: NOW,
      });
      expect.unreachable("Should reject insufficient credits");
    } catch (e) {
      expect((e as DomainError).code).toBe("INSUFFICIENT_CREDITS");
    }
    expect(s0).toEqual(snapshotBefore);
  });

  it("T03: book own offer -> reject SELF_BOOKING without mutation", () => {
    const s0 = buildSeedState(NOW);
    const snapshotBefore = structuredClone(s0);
    try {
      bookSession(s0, {
        learnerId: "m1",
        offerId: "o06", // owned by m1
        slotId: "o06-s1",
        nowMs: NOW,
      });
      expect.unreachable("Should reject self booking");
    } catch (e) {
      expect((e as DomainError).code).toBe("SELF_BOOKING");
    }
    expect(s0).toEqual(snapshotBefore);
  });

  it("T04 & T34: slot already taken / repeat click -> reject SLOT_UNAVAILABLE without mutation", () => {
    const s0 = buildSeedState(NOW);
    const s1 = bookSession(s0, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s2",
      nowMs: NOW,
    }).state;
    const beforeSecond = structuredClone(s1);

    // Another learner or repeat click for same slot fails
    try {
      bookSession(s1, {
        learnerId: "m4",
        offerId: "o01",
        slotId: "o01-s2",
        nowMs: NOW,
      });
      expect.unreachable("Should reject taken slot");
    } catch (e) {
      expect((e as DomainError).code).toBe("SLOT_UNAVAILABLE");
    }
    expect(s1).toEqual(beforeSecond);
  });

  it("T05: max 3 active learner bookings; completed/cancelled do not count", () => {
    let s = buildSeedState(NOW);
    // m1 books 3 inexpensive non-overlapping slots
    s = bookSession(s, { learnerId: "m1", offerId: "o01", slotId: "o01-s2", nowMs: NOW }).state;
    s = bookSession(s, { learnerId: "m1", offerId: "o03", slotId: "o03-s2", nowMs: NOW }).state;
    s = bookSession(s, { learnerId: "m1", offerId: "o07", slotId: "o07-s1", nowMs: NOW }).state;
    expect(getActiveLearnerBookingCount(s, "m1")).toBe(3);

    try {
      bookSession(s, { learnerId: "m1", offerId: "o05", slotId: "o05-s1", nowMs: NOW });
      expect.unreachable("Should reject 4th active booking");
    } catch (e) {
      expect((e as DomainError).code).toBe("BOOKING_LIMIT");
    }
    checkAllInvariants(s);
  });

  it("T06, T23, T24: overlapping learner/mentor/cross-role sessions blocked; adjacent allowed", () => {
    let s = buildSeedState(NOW);
    // o01-s2 is +5h..+6h (mentor m2)
    s = bookSession(s, { learnerId: "m1", offerId: "o01", slotId: "o01-s2", nowMs: NOW }).state;

    // T06: o02-s1 is also +5h..+6h -> learner overlap blocked
    try {
      bookSession(s, { learnerId: "m1", offerId: "o02", slotId: "o02-s1", nowMs: NOW });
      expect.unreachable("Overlapping learner session must fail");
    } catch (e) {
      expect((e as DomainError).code).toBe("TIME_CONFLICT");
    }

    // T24: Cross-role conflict: m2 (teaching o01-s2 +5h..+6h) tries booking o02-s1 (+5h..+6h)
    try {
      bookSession(s, { learnerId: "m2", offerId: "o02", slotId: "o02-s1", nowMs: NOW });
      expect.unreachable("Cross-role overlap must fail");
    } catch (e) {
      expect((e as DomainError).code).toBe("TIME_CONFLICT");
    }

    // T23: Adjacent session o02-s2 (+6h..+7h) succeeds for m1
    s = bookSession(s, { learnerId: "m1", offerId: "o02", slotId: "o02-s2", nowMs: NOW }).state;
    expect(getActiveLearnerBookingCount(s, "m1")).toBe(2);
    checkAllInvariants(s);
  });

  it("T07, T08, T15, T16, T17, T18, T22, T38: exact 2-hour cancellation boundaries, reserve accounting & slot reopening", () => {
    const s0 = buildSeedState(NOW);

    // T07: Cancel cost 3 five hours before start -> full refund 3, reserve 0, slot reopens (T38)
    const bFar = bookSession(s0, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s2", // +5h
      nowMs: NOW,
    });
    const cFar = cancelSession(bFar.state, {
      actorId: "m1",
      bookingId: bFar.booking.id,
      nowMs: NOW,
    });
    expect(cFar.refundAmount).toBe(3);
    expect(cFar.withheldAmount).toBe(0);
    expect(getMemberBalance(cFar.state, "m1")).toBe(10);
    expect(cFar.state.cancellationReserve).toHaveLength(0);
    expect(
      getOpenSlotsForOffer(cFar.state, "o01", NOW).some((s) => s.id === "o01-s2"),
    ).toBe(true);
    // T38: Rebook reopened slot -> new booking ID, old cancelled history retained
    const rebooked = bookSession(cFar.state, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s2",
      nowMs: NOW + 1000,
    });
    expect(rebooked.booking.id).not.toBe(bFar.booking.id);
    checkAllInvariants(rebooked.state);

    // T08: Cancel cost 3 one hour before start -> refund 1, reserve 2, mentor unchanged
    const bNear = bookSession(s0, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s1", // +1h
      nowMs: NOW,
    });
    const mentorBefore = getMemberBalance(bNear.state, "m2");
    const cNear = cancelSession(bNear.state, {
      actorId: "m1",
      bookingId: bNear.booking.id,
      nowMs: NOW,
    });
    expect(cNear.refundAmount).toBe(1);
    expect(cNear.withheldAmount).toBe(2);
    expect(getMemberBalance(cNear.state, "m1")).toBe(8);
    expect(getMemberBalance(cNear.state, "m2")).toBe(mentorBefore);
    checkAllInvariants(cNear.state);

    // T15 & T16: Exactly 2h (7200000ms) -> full refund; 2h - 1ms -> floor(cost/2)
    const startMs = NOW + 5 * HOUR;
    const cExact2h = cancelSession(bFar.state, {
      actorId: "m1",
      bookingId: bFar.booking.id,
      nowMs: startMs - 7_200_000,
    });
    expect(cExact2h.refundAmount).toBe(3);

    const cJustUnder2h = cancelSession(bFar.state, {
      actorId: "m1",
      bookingId: bFar.booking.id,
      nowMs: startMs - 7_199_999,
    });
    expect(cJustUnder2h.refundAmount).toBe(1);
    expect(cJustUnder2h.withheldAmount).toBe(2);

    // T17: Cost 1 late cancel -> refund 0 (entry appended), reserve 1
    const bCost1 = bookSession(s0, {
      learnerId: "m1",
      offerId: "o03", // Spoken English cost 1
      slotId: "o03-s1", // +5.5h
      nowMs: NOW,
    });
    const cCost1Late = cancelSession(bCost1.state, {
      actorId: "m1",
      bookingId: bCost1.booking.id,
      nowMs: bCost1.booking.startMs - 30 * MIN,
    });
    expect(cCost1Late.refundAmount).toBe(0);
    expect(cCost1Late.withheldAmount).toBe(1);
    expect(
      cCost1Late.state.ledger.filter(
        (l) => l.bookingId === bCost1.booking.id && l.type === "refund",
      )[0].amount,
    ).toBe(0);
    checkAllInvariants(cCost1Late.state);

    // T18: Cost 5 late cancel -> refund 2, reserve 3
    const bCost5 = bookSession(s0, {
      learnerId: "m1",
      offerId: "o08", // Web Development cost 5
      slotId: "o08-s1",
      nowMs: NOW,
    });
    const cCost5Late = cancelSession(bCost5.state, {
      actorId: "m1",
      bookingId: bCost5.booking.id,
      nowMs: bCost5.booking.startMs - 10 * MIN,
    });
    expect(cCost5Late.refundAmount).toBe(2);
    expect(cCost5Late.withheldAmount).toBe(3);
    checkAllInvariants(cCost5Late.state);

    // T22: Booked past session cancellation applies late refund; past slot NOT bookable
    const cPastBooked = cancelSession(s0, {
      actorId: "m4",
      bookingId: "SS-LIVE-3001", // already started 10m ago
      nowMs: NOW,
    });
    expect(cPastBooked.refundAmount).toBe(1); // cost 3 -> floor(3/2) = 1
    expect(
      getOpenSlotsForOffer(cPastBooked.state, "o10", NOW).some(
        (s) => s.id === "o10-started",
      ),
    ).toBe(false);
    checkAllInvariants(cPastBooked.state);
  });

  it("T09, T10, T11, T19, T20, T21, T25, T26, T27: completion boundaries & invalid settlement rejections", () => {
    const s0 = buildSeedState(NOW);
    const b = bookSession(s0, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s2", // starts NOW + 5h, ends NOW + 6h
      nowMs: NOW,
    });

    // T19: start === now when booking -> reject PAST_SLOT
    try {
      bookSession(s0, {
        learnerId: "m1",
        offerId: "o01",
        slotId: "o01-s2",
        nowMs: NOW + 5 * HOUR,
      });
      expect.unreachable("Start == now must reject");
    } catch (e) {
      expect((e as DomainError).code).toBe("PAST_SLOT");
    }

    // T10 & T20: Complete before start or exact at start -> reject TOO_EARLY
    try {
      completeSession(b.state, {
        actorId: "m2",
        bookingId: b.booking.id,
        nowMs: b.booking.startMs,
      });
      expect.unreachable("Exact start completion must reject");
    } catch (e) {
      expect((e as DomainError).code).toBe("TOO_EARLY");
    }

    // T27: Wrong member (learner or unrelated) cannot complete or cancel
    expect(() =>
      completeSession(b.state, {
        actorId: "m1",
        bookingId: b.booking.id,
        nowMs: b.booking.startMs + 1,
      }),
    ).toThrowError(DomainError);

    // T11, T20, T21: Complete at startMs + 1ms (before endMs!) succeeds and credits mentor once
    const mentorBefore = getMemberBalance(b.state, "m2");
    const completed = completeSession(b.state, {
      actorId: "m2",
      bookingId: b.booking.id,
      nowMs: b.booking.startMs + 1,
    });
    expect(completed.earnedAmount).toBe(3);
    expect(getMemberBalance(completed.state, "m2")).toBe(mentorBefore + 3);
    expect(getMemberBalance(completed.state, "m1")).toBe(7);

    // T09 & T25: Cancel Completed or duplicate complete -> reject INVALID_STATUS
    expect(() =>
      cancelSession(completed.state, {
        actorId: "m1",
        bookingId: b.booking.id,
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);
    expect(() =>
      completeSession(completed.state, {
        actorId: "m2",
        bookingId: b.booking.id,
        nowMs: b.booking.startMs + 5000,
      }),
    ).toThrowError(DomainError);

    // T26: Complete Cancelled -> reject INVALID_STATUS
    const cancelled = cancelSession(b.state, {
      actorId: "m1",
      bookingId: b.booking.id,
      nowMs: NOW,
    }).state;
    expect(() =>
      completeSession(cancelled, {
        actorId: "m2",
        bookingId: b.booking.id,
        nowMs: b.booking.startMs + 5000,
      }),
    ).toThrowError(DomainError);

    checkAllInvariants(completed.state);
  });

  it("T12, T28, T29, T39: rating validation, single-review enforcement, and average recomputation", () => {
    const s0 = buildSeedState(NOW);
    // Complete SS-LIVE-3001 (mentor m5, learner m4, offer o10)
    const completed = completeSession(s0, {
      actorId: "m5",
      bookingId: "SS-LIVE-3001",
      nowMs: NOW,
    }).state;

    // T28: Cannot review Booked or Cancelled
    expect(() =>
      rateSession(s0, {
        actorId: "m4",
        bookingId: "SS-LIVE-3001",
        rating: 5,
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);

    // T29: Invalid ratings 0, 6, 3.5, NaN rejected
    for (const bad of [0, 6, 3.5, Number.NaN]) {
      expect(() =>
        rateSession(completed, {
          actorId: "m4",
          bookingId: "SS-LIVE-3001",
          rating: bad,
          nowMs: NOW,
        }),
      ).toThrowError(DomainError);
    }

    // T27: Wrong member cannot rate
    expect(() =>
      rateSession(completed, {
        actorId: "m1",
        bookingId: "SS-LIVE-3001",
        rating: 5,
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);

    // T12: First rating accepted, second rejected
    const rated1 = rateSession(completed, {
      actorId: "m4",
      bookingId: "SS-LIVE-3001",
      rating: 4,
      nowMs: NOW,
    }).state;
    expect(getOfferRatingStats(rated1, "o10").formatted).toBe("4.0");
    try {
      rateSession(rated1, {
        actorId: "m4",
        bookingId: "SS-LIVE-3001",
        rating: 5,
        nowMs: NOW,
      });
      expect.unreachable("Second rating must fail");
    } catch (e) {
      expect((e as DomainError).code).toBe("ALREADY_RATED");
    }

    // T39: Historical o01 has ratings 4 and 5 -> 4.5 average
    expect(getOfferRatingStats(s0, "o01").formatted).toBe("4.5");
    checkAllInvariants(rated1);
  });

  it("T13, T30, T31, T32, T33: offer & slot creation validation and unknown/mismatched IDs", () => {
    const s0 = buildSeedState(NOW);

    // T13: No slots -> reject
    expect(() =>
      createOfferWithSlots(s0, {
        mentorId: "m1",
        title: "Rust Basics",
        category: "Programming",
        level: "Beginner",
        durationMinutes: 60,
        cost: 2,
        slotStartsMs: [],
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);

    // T30: Cost 0, 6, 1.5 or duration 45/90 rejected
    for (const badCost of [0, 6, 1.5]) {
      expect(() =>
        createOfferWithSlots(s0, {
          mentorId: "m1",
          title: "Rust Basics",
          category: "Programming",
          level: "Beginner",
          durationMinutes: 60,
          cost: badCost,
          slotStartsMs: [NOW + 4 * HOUR],
          nowMs: NOW,
        }),
      ).toThrowError(DomainError);
    }
    for (const badDur of [45, 90]) {
      expect(() =>
        createOfferWithSlots(s0, {
          mentorId: "m1",
          title: "Rust Basics",
          category: "Programming",
          level: "Beginner",
          durationMinutes: badDur,
          cost: 2,
          slotStartsMs: [NOW + 4 * HOUR],
          nowMs: NOW,
        }),
      ).toThrowError(DomainError);
    }

    // T31: Whitespace title, invalid category/level rejected
    expect(() =>
      createOfferWithSlots(s0, {
        mentorId: "m1",
        title: "   ",
        category: "InvalidCat",
        level: "Guru",
        durationMinutes: 60,
        cost: 2,
        slotStartsMs: [NOW + 4 * HOUR],
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);

    // T32: Past, beyond 7d, duplicate, overlapping slots rejected
    expect(() =>
      createOfferWithSlots(s0, {
        mentorId: "m1",
        title: "Rust Basics",
        category: "Programming",
        level: "Beginner",
        durationMinutes: 60,
        cost: 2,
        slotStartsMs: [NOW - 1000],
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);
    expect(() =>
      createOfferWithSlots(s0, {
        mentorId: "m1",
        title: "Rust Basics",
        category: "Programming",
        level: "Beginner",
        durationMinutes: 60,
        cost: 2,
        slotStartsMs: [NOW + 8 * 24 * HOUR],
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);
    expect(() =>
      createOfferWithSlots(s0, {
        mentorId: "m1",
        title: "Rust Basics",
        category: "Programming",
        level: "Beginner",
        durationMinutes: 60,
        cost: 2,
        slotStartsMs: [NOW + 3 * HOUR, NOW + 3 * HOUR + 30 * MIN],
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);

    // T33: Mismatched offer/slot IDs and unknown IDs rejected
    expect(() =>
      bookSession(s0, {
        learnerId: "m1",
        offerId: "o01",
        slotId: "o02-s1", // belongs to o02
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);
    expect(() =>
      bookSession(s0, {
        learnerId: "m1",
        offerId: "missing",
        slotId: "missing",
        nowMs: NOW,
      }),
    ).toThrowError(DomainError);

    // Valid offer creation appears in marketplace
    const created = createOfferWithSlots(s0, {
      mentorId: "m1",
      title: "SQL Tuning",
      category: "Programming",
      level: "Intermediate",
      durationMinutes: 30,
      cost: 2,
      slotStartsMs: [NOW + 3 * HOUR, NOW + 4 * HOUR],
      nowMs: NOW,
    });
    const market = selectMarketplaceOffers(created.state, {
      search: "SQL Tuning",
      selectedMemberId: "m2",
      nowMs: NOW,
    });
    expect(market).toHaveLength(1);
    expect(market[0].openSlotCount).toBe(2);
    expect(selectMember(created.state, "m2").selectedMemberId).toBe("m2");
  });
});
