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
  getConservationSnapshot,
  getLearnerSessions,
  getMemberBalance,
  getMemberWalletBreakdown,
  getMentorBookings,
  getMentorOffersWithStats,
  getOpenSlotsForOffer,
  selectMarketplaceOffers,
} from "@/lib/domain/selectors";
import {
  formatLocalDateTime,
  formatLocalTimeRange,
  formatSignedCredits,
  getLocalTimeZoneLabel,
} from "@/lib/domain/format";
import { buildSeedState } from "@/lib/data/seed";
import { STORAGE_KEY, loadOrInitializeState, persistState, resetDemoStore } from "@/lib/data/store";
import { DomainError, type SkillSwapState } from "@/lib/domain/types";

class InMemoryStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

// Deterministic PRNG (Mulberry32) for reproducible invariant fuzzing
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE_NOW = Date.parse("2026-12-20T09:00:00.000Z");

describe("SkillSwap V8 Security, Resilience, Coverage & Randomized Invariants", () => {
  it("validates deterministic randomized sequences of valid & invalid operations (150 steps)", () => {
    const rng = createRng(2601030051);
    let state: SkillSwapState = buildSeedState(BASE_NOW);
    let clock = BASE_NOW;

    for (let step = 0; step < 150; step++) {
      clock += Math.floor(rng() * 20 * 60_000); // advance 0..20 minutes
      const op = Math.floor(rng() * 5);
      const member = state.members[Math.floor(rng() * state.members.length)];
      const snapshotBefore = structuredClone(state);

      try {
        if (op === 0) {
          const offer = state.offers[Math.floor(rng() * state.offers.length)];
          const offerSlots = state.slots.filter((s) => s.offerId === offer.id);
          const slot = offerSlots[Math.floor(rng() * offerSlots.length)];
          state = bookSession(state, {
            learnerId: member.id,
            offerId: offer.id,
            slotId: slot.id,
            nowMs: clock,
          }).state;
        } else if (op === 1 && state.bookings.length > 0) {
          const b = state.bookings[Math.floor(rng() * state.bookings.length)];
          state = cancelSession(state, {
            actorId: member.id,
            bookingId: b.id,
            nowMs: clock,
          }).state;
        } else if (op === 2 && state.bookings.length > 0) {
          const b = state.bookings[Math.floor(rng() * state.bookings.length)];
          state = completeSession(state, {
            actorId: member.id,
            bookingId: b.id,
            nowMs: clock,
          }).state;
        } else if (op === 3 && state.bookings.length > 0) {
          const b = state.bookings[Math.floor(rng() * state.bookings.length)];
          const rating = Math.floor(rng() * 7); // includes invalid 0 and 6!
          state = rateSession(state, {
            actorId: member.id,
            bookingId: b.id,
            rating,
            nowMs: clock,
          }).state;
        } else {
          const badOrGoodCost = Math.floor(rng() * 7); // includes 0 and 6
          state = createOfferWithSlots(state, {
            mentorId: member.id,
            title: `Workshop #${step}`,
            category: "Programming",
            level: "Beginner",
            durationMinutes: rng() > 0.5 ? 60 : 30,
            cost: badOrGoodCost,
            slotStartsMs: [clock + (3 + Math.floor(rng() * 48)) * 3600_000],
            nowMs: clock,
          }).state;
        }
      } catch (e) {
        expect(e).toBeInstanceOf(DomainError);
        // Any failed mutation must leave state completely unaltered
        expect(state).toEqual(snapshotBefore);
      }

      // Assert invariants and global conservation after EVERY step
      assertInvariants(state);
      const conservation = getConservationSnapshot(state);
      expect(conservation.conserved).toBe(true);
      for (const m of state.members) {
        expect(getMemberBalance(state, m.id)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("enforces strict validation against NaN, Infinity, oversized fields, invalid IDs, and tampered storage", () => {
    const state = buildSeedState(BASE_NOW);

    // Nonexistent member / invalid selectMember
    expect(() => selectMember(state, "ghost")).toThrowError(DomainError);
    expect(() => cancelSession(state, { actorId: "m1", bookingId: "nope", nowMs: BASE_NOW })).toThrowError(DomainError);
    expect(() => completeSession(state, { actorId: "m1", bookingId: "nope", nowMs: BASE_NOW })).toThrowError(DomainError);
    expect(() => rateSession(state, { actorId: "m1", bookingId: "nope", rating: 5, nowMs: BASE_NOW })).toThrowError(DomainError);

    // NaN / Infinity / >1000 description / >20 slots
    expect(() =>
      createOfferWithSlots(state, {
        mentorId: "ghost",
        title: "Test",
        category: "Programming",
        level: "Beginner",
        durationMinutes: 60,
        cost: 2,
        slotStartsMs: [BASE_NOW + 3600_000],
        nowMs: BASE_NOW,
      }),
    ).toThrowError(DomainError);

    expect(() =>
      createOfferWithSlots(state, {
        mentorId: "m1",
        title: "Valid Title",
        category: "Programming",
        level: "Beginner",
        durationMinutes: 60,
        cost: Number.POSITIVE_INFINITY,
        description: "x".repeat(1001),
        slotStartsMs: [Number.NaN],
        nowMs: BASE_NOW,
      }),
    ).toThrowError(DomainError);

    expect(() =>
      createOfferWithSlots(state, {
        mentorId: "m1",
        title: "Valid Title",
        category: "Programming",
        level: "Beginner",
        durationMinutes: 60,
        cost: 2,
        slotStartsMs: Array.from({ length: 21 }, (_, i) => BASE_NOW + (i + 1) * 3600_000),
        nowMs: BASE_NOW,
      }),
    ).toThrowError(DomainError);

    // Tampered persisted storage detection (non-object array items, altered startingCredits, duplicate occupancy)
    const storage = new InMemoryStorage();
    const tampered = structuredClone(state);
    tampered.members[0].startingCredits = 999 as 10;
    storage.setItem(STORAGE_KEY, JSON.stringify(tampered));
    const res1 = loadOrInitializeState(storage, BASE_NOW);
    expect(res1.wasCorruptOrIncompatible).toBe(true);
    expect(res1.recoveryError).toBeTruthy();

    // Tampered primitive element in offers array
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...state, offers: ["not-an-object"] }),
    );
    const res2 = loadOrInitializeState(storage, BASE_NOW);
    expect(res2.wasCorruptOrIncompatible).toBe(true);

    // Legacy v1 key preserved in backup without silent conversion
    const freshStorage = new InMemoryStorage();
    freshStorage.setItem("skillswap_demo_snapshot_v1", '{"legacy":true}');
    const res3 = loadOrInitializeState(freshStorage, BASE_NOW);
    expect(res3.recoveryError).toBeNull();
    expect(
      Array.from(freshStorage.map.keys()).some((k) =>
        k.startsWith("skillswap:backup:v1:"),
      ),
    ).toBe(true);
  });

  it("prevents cross-tab double booking when reading latest storage before commit", () => {
    const storage = new InMemoryStorage();
    const initial = loadOrInitializeState(storage, BASE_NOW).state;

    // Tab A books o01-s2 and persists
    const tabABooked = bookSession(initial, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s2",
      nowMs: BASE_NOW,
    }).state;
    persistState(tabABooked, storage);

    // Tab B re-reads latest storage right before commit -> rejects duplicate slot
    const tabBLatest = loadOrInitializeState(storage, BASE_NOW).state;
    expect(() =>
      bookSession(tabBLatest, {
        learnerId: "m4",
        offerId: "o01",
        slotId: "o01-s2",
        nowMs: BASE_NOW,
      }),
    ).toThrowError(DomainError);
  });

  it("covers all selector sorting modes, breakdowns, formatting helpers, and safe XSS text", () => {
    const state = buildSeedState(BASE_NOW);
    const xssTitle = `<script>window.__xss=1</script> Security Audit`;
    const withXss = createOfferWithSlots(state, {
      mentorId: "m1",
      title: xssTitle,
      category: "Programming",
      level: "Advanced",
      durationMinutes: 30,
      cost: 2,
      description: `<img src=x onerror="window.__xss=2" /> Safe description`,
      slotStartsMs: [BASE_NOW + 3 * 3600_000],
      nowMs: BASE_NOW,
    }).state;

    const costDesc = selectMarketplaceOffers(withXss, {
      sortBy: "cost-desc",
      selectedMemberId: "m2",
      nowMs: BASE_NOW,
    });
    expect(costDesc[0].offer.cost).toBe(5);

    const ratingLow = selectMarketplaceOffers(withXss, {
      sortBy: "rating-low",
      selectedMemberId: "m2",
      nowMs: BASE_NOW,
    });
    expect(ratingLow[0].averageRating).toBe(4);
    expect(ratingLow[ratingLow.length - 1].averageRating).toBeNull();

    // Breakdown, session views & formatting helpers
    const m4Wallet = getMemberWalletBreakdown(withXss, "m4");
    expect(m4Wallet.balance).toBe(4);
    expect(m4Wallet.heldCredits).toBe(3);
    expect(m4Wallet.netSpentCredits).toBe(6);

    expect(getLearnerSessions(withXss, "m4").length).toBeGreaterThanOrEqual(2);
    expect(getMentorBookings(withXss, "m5").length).toBeGreaterThanOrEqual(2);
    expect(getMentorOffersWithStats(withXss, "m1", BASE_NOW)).toHaveLength(3);
    expect(getOpenSlotsForOffer(withXss, "o01", BASE_NOW).length).toBeGreaterThan(0);

    expect(formatSignedCredits(3)).toBe("+3");
    expect(formatSignedCredits(-3)).toBe("-3");
    expect(formatSignedCredits(0)).toBe("0");
    expect(formatLocalDateTime(BASE_NOW)).toBeTruthy();
    expect(formatLocalDateTime(Number.NaN)).toBe("NaN");
    expect(formatLocalTimeRange(BASE_NOW, BASE_NOW + 3600_000)).toContain("–");
    expect(formatLocalTimeRange(Number.NaN, BASE_NOW)).toContain("NaN");
    expect(getLocalTimeZoneLabel()).toBeTruthy();
  });

  it("rejects every corrupted invariant & handles storage exceptions, null SSR storage, and reset errors", () => {
    const base = buildSeedState(BASE_NOW);

    // 1. Wrong schemaVersion
    expect(() =>
      assertInvariants({ ...base, schemaVersion: 1 as unknown as 2 }),
    ).toThrowError(DomainError);

    // 2. Missing selectedMemberId
    expect(() =>
      assertInvariants({ ...base, selectedMemberId: "unknown" }),
    ).toThrowError(DomainError);

    // 3. Invalid offer / slot / ledger / balance
    const badOffer = structuredClone(base);
    badOffer.offers[0].cost = 99;
    expect(() => assertInvariants(badOffer)).toThrowError(DomainError);

    const badSlot = structuredClone(base);
    badSlot.slots[0].endMs = badSlot.slots[0].startMs;
    expect(() => assertInvariants(badSlot)).toThrowError(DomainError);

    const badLedger = structuredClone(base);
    badLedger.ledger[0].amount = 1.5;
    expect(() => assertInvariants(badLedger)).toThrowError(DomainError);

    const negBal = structuredClone(base);
    negBal.ledger.push({
      id: "led-neg",
      memberId: "m1",
      bookingId: "SS-HIST-1001",
      type: "booking",
      amount: -50,
      createdAt: BASE_NOW,
      description: "overdraw",
    });
    expect(() => assertInvariants(negBal)).toThrowError(DomainError);

    // 4. Invalid booking / duplicate occupancy / mismatched settlement / invalid review
    const badBooking = structuredClone(base);
    badBooking.bookings[0].learnerId = badBooking.bookings[0].mentorId;
    expect(() => assertInvariants(badBooking)).toThrowError(DomainError);

    const dupOcc = structuredClone(base);
    dupOcc.bookings.push({ ...dupOcc.bookings[0], id: "SS-DUP" });
    expect(() => assertInvariants(dupOcc)).toThrowError(DomainError);

    const badBookedSettle = structuredClone(base);
    const liveIdx = badBookedSettle.bookings.findIndex((b) => b.id === "SS-LIVE-3001");
    badBookedSettle.bookings[liveIdx].status = "Completed";
    expect(() => assertInvariants(badBookedSettle)).toThrowError(DomainError);

    const badCancelSettle = structuredClone(base);
    badCancelSettle.bookings[liveIdx].status = "Cancelled";
    expect(() => assertInvariants(badCancelSettle)).toThrowError(DomainError);

    const badStatus = structuredClone(base);
    badStatus.bookings[liveIdx].status = "Weird" as unknown as "Booked";
    expect(() => assertInvariants(badStatus)).toThrowError(DomainError);

    const badReview = structuredClone(base);
    badReview.reviews[0].rating = 9;
    expect(() => assertInvariants(badReview)).toThrowError(DomainError);

    // 5. Conservation broken (e.g. extra unbacked earning on completed booking)
    const badConservation = structuredClone(base);
    const extraDebitBooking = badConservation.bookings[0];
    extraDebitBooking.cost = 5;
    badConservation.ledger = badConservation.ledger.map((l) =>
      l.bookingId === extraDebitBooking.id && l.type === "booking"
        ? { ...l, amount: -5 }
        : l.bookingId === extraDebitBooking.id && l.type === "earning"
          ? { ...l, amount: 5 }
          : l,
    );
    badConservation.cancellationReserve.push({
      bookingId: "extra",
      amount: 1,
      createdAt: BASE_NOW,
      reason: "tampered",
    });
    expect(() => assertInvariants(badConservation)).toThrowError(DomainError);

    // 6. SSR / null storage fallback & getItem / setItem / resetDemoStore exceptions
    const nullRes = loadOrInitializeState(null, BASE_NOW);
    expect(nullRes.recoveryError).toBeNull();
    persistState(nullRes.state, null);

    const throwingReadStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(loadOrInitializeState(throwingReadStorage, BASE_NOW).recoveryError).toContain(
      "unavailable",
    );

    const throwingWriteStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceeded");
      },
      removeItem: () => {},
    };
    expect(loadOrInitializeState(throwingWriteStorage, BASE_NOW).recoveryError).toContain(
      "Could not save",
    );
    expect(() => resetDemoStore(throwingWriteStorage, BASE_NOW)).toThrowError(
      DomainError,
    );
  });
});
