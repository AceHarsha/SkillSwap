import type {
  Booking,
  Member,
  Offer,
  Review,
  SkillSwapState,
  Slot,
} from "./types";

export function getMemberById(
  state: SkillSwapState,
  memberId: string,
): Member | undefined {
  return state.members.find((m) => m.id === memberId);
}

export function getMemberBalance(state: SkillSwapState, memberId: string): number {
  const member = getMemberById(state, memberId);
  const start = member ? member.startingCredits : 10;
  const delta = state.ledger
    .filter((entry) => entry.memberId === memberId)
    .reduce((sum, entry) => sum + entry.amount, 0);
  return start + delta;
}

export function getMemberWalletBreakdown(state: SkillSwapState, memberId: string) {
  const entries = state.ledger.filter((e) => e.memberId === memberId);
  const ledgerSum = entries.reduce((sum, e) => sum + e.amount, 0);
  const balance = 10 + ledgerSum;
  const heldCredits = state.bookings
    .filter((b) => b.learnerId === memberId && b.status === "Booked")
    .reduce((sum, b) => sum + b.cost, 0);
  const earnedCredits = entries
    .filter((e) => e.type === "earning")
    .reduce((sum, e) => sum + e.amount, 0);
  const bookedTotal = entries
    .filter((e) => e.type === "booking")
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const refundedTotal = entries
    .filter((e) => e.type === "refund")
    .reduce((sum, e) => sum + e.amount, 0);

  return {
    startingCredits: 10,
    ledgerSum,
    balance,
    heldCredits,
    earnedCredits,
    netSpentCredits: Math.max(0, bookedTotal - refundedTotal),
    entriesNewestFirst: entries
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)),
  };
}

export function isSlotOccupied(state: SkillSwapState, slotId: string): boolean {
  return state.bookings.some(
    (b) =>
      b.slotId === slotId && (b.status === "Booked" || b.status === "Completed"),
  );
}

export function getOpenSlotsForOffer(
  state: SkillSwapState,
  offerId: string,
  nowMs: number,
): Slot[] {
  return state.slots
    .filter(
      (s) =>
        s.offerId === offerId &&
        s.startMs > nowMs &&
        !isSlotOccupied(state, s.id),
    )
    .slice()
    .sort((a, b) => a.startMs - b.startMs);
}

export function getOfferRatingStats(
  state: SkillSwapState,
  offerId: string,
): { average: number | null; count: number; formatted: string } {
  const offerReviews = state.reviews.filter((r) => r.offerId === offerId);
  if (offerReviews.length === 0) {
    return { average: null, count: 0, formatted: "Not rated yet" };
  }
  const sum = offerReviews.reduce((acc, r) => acc + r.rating, 0);
  const average = sum / offerReviews.length;
  return {
    average,
    count: offerReviews.length,
    formatted: average.toFixed(1),
  };
}

export type MarketplaceSort =
  | "cost-asc"
  | "cost-desc"
  | "rating-high"
  | "rating-low";

export interface OfferCardView {
  offer: Offer;
  mentorName: string;
  mentorInitials: string;
  openSlots: Slot[];
  openSlotCount: number;
  isFullyBooked: boolean;
  isOwnOffer: boolean;
  averageRating: number | null;
  ratingCount: number;
  ratingFormatted: string;
}

export interface MarketplaceFilterOptions {
  search?: string;
  category?: string;
  level?: string;
  sortBy?: MarketplaceSort;
  selectedMemberId: string;
  nowMs: number;
}

export function selectMarketplaceOffers(
  state: SkillSwapState,
  opts: MarketplaceFilterOptions,
): OfferCardView[] {
  const memberMap = new Map<string, Member>();
  for (const m of state.members) memberMap.set(m.id, m);

  const search = (opts.search ?? "").trim().toLowerCase();
  const category = opts.category && opts.category !== "All" ? opts.category : null;
  const level = opts.level && opts.level !== "All" ? opts.level : null;
  const sortBy: MarketplaceSort = opts.sortBy ?? "cost-asc";

  let items: OfferCardView[] = state.offers.map((offer) => {
    const mentor = memberMap.get(offer.mentorId);
    const openSlots = getOpenSlotsForOffer(state, offer.id, opts.nowMs);
    const rating = getOfferRatingStats(state, offer.id);
    return {
      offer,
      mentorName: mentor?.name ?? "Demo Mentor",
      mentorInitials: mentor?.initials ?? "DM",
      openSlots,
      openSlotCount: openSlots.length,
      isFullyBooked: openSlots.length === 0,
      isOwnOffer: offer.mentorId === opts.selectedMemberId,
      averageRating: rating.average,
      ratingCount: rating.count,
      ratingFormatted: rating.formatted,
    };
  });

  if (search.length > 0) {
    items = items.filter(
      (item) =>
        item.offer.title.toLowerCase().includes(search) ||
        item.mentorName.toLowerCase().includes(search),
    );
  }
  if (category) {
    items = items.filter((item) => item.offer.category === category);
  }
  if (level) {
    items = items.filter((item) => item.offer.level === level);
  }

  items.sort((a, b) => {
    if (sortBy === "cost-asc") {
      if (a.offer.cost !== b.offer.cost) return a.offer.cost - b.offer.cost;
    } else if (sortBy === "cost-desc") {
      if (a.offer.cost !== b.offer.cost) return b.offer.cost - a.offer.cost;
    } else if (sortBy === "rating-high") {
      if (a.averageRating === null && b.averageRating !== null) return 1;
      if (a.averageRating !== null && b.averageRating === null) return -1;
      if (
        a.averageRating !== null &&
        b.averageRating !== null &&
        a.averageRating !== b.averageRating
      ) {
        return b.averageRating - a.averageRating;
      }
    } else if (sortBy === "rating-low") {
      // Unrated always last for rating sorts
      if (a.averageRating === null && b.averageRating !== null) return 1;
      if (a.averageRating !== null && b.averageRating === null) return -1;
      if (
        a.averageRating !== null &&
        b.averageRating !== null &&
        a.averageRating !== b.averageRating
      ) {
        return a.averageRating - b.averageRating;
      }
    }
    const titleCmp = a.offer.title.localeCompare(b.offer.title);
    if (titleCmp !== 0) return titleCmp;
    return a.offer.id.localeCompare(b.offer.id);
  });

  return items;
}

export function getActiveLearnerBookingCount(
  state: SkillSwapState,
  learnerId: string,
): number {
  return state.bookings.filter(
    (b) => b.learnerId === learnerId && b.status === "Booked",
  ).length;
}

export function getLearnerSessions(
  state: SkillSwapState,
  learnerId: string,
): Array<{
  booking: Booking;
  mentorName: string;
  review: Review | null;
  reserveAmount: number;
}> {
  const memberMap = new Map(state.members.map((m) => [m.id, m.name]));
  const reviewMap = new Map(state.reviews.map((r) => [r.bookingId, r]));
  const reserveMap = new Map(
    state.cancellationReserve.map((r) => [r.bookingId, r.amount]),
  );

  return state.bookings
    .filter((b) => b.learnerId === learnerId)
    .slice()
    .sort((a, b) => a.startMs - b.startMs)
    .map((booking) => ({
      booking,
      mentorName: memberMap.get(booking.mentorId) ?? "Mentor",
      review: reviewMap.get(booking.id) ?? null,
      reserveAmount: reserveMap.get(booking.id) ?? 0,
    }));
}

export function getMentorBookings(
  state: SkillSwapState,
  mentorId: string,
): Array<{ booking: Booking; learnerName: string }> {
  const memberMap = new Map(state.members.map((m) => [m.id, m.name]));
  return state.bookings
    .filter((b) => b.mentorId === mentorId)
    .slice()
    .sort((a, b) => a.startMs - b.startMs)
    .map((booking) => ({
      booking,
      learnerName: memberMap.get(booking.learnerId) ?? "Learner",
    }));
}

export function getMentorOffersWithStats(
  state: SkillSwapState,
  mentorId: string,
  nowMs: number,
) {
  return state.offers
    .filter((o) => o.mentorId === mentorId)
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt || a.title.localeCompare(b.title))
    .map((offer) => {
      const slots = state.slots
        .filter((s) => s.offerId === offer.id)
        .slice()
        .sort((a, b) => a.startMs - b.startMs);
      const openSlots = getOpenSlotsForOffer(state, offer.id, nowMs);
      const rating = getOfferRatingStats(state, offer.id);
      return {
        offer,
        slots,
        openSlots,
        rating,
      };
    });
}

export function getConservationSnapshot(state: SkillSwapState) {
  const ledgerByMember = new Map<string, number>();
  for (const entry of state.ledger) {
    ledgerByMember.set(
      entry.memberId,
      (ledgerByMember.get(entry.memberId) ?? 0) + entry.amount,
    );
  }
  const totalStarting = state.members.reduce((sum, m) => sum + m.startingCredits, 0);
  const sumMemberBalances = state.members.reduce(
    (sum, m) => sum + m.startingCredits + (ledgerByMember.get(m.id) ?? 0),
    0,
  );
  const reservedInBooked = state.bookings
    .filter((b) => b.status === "Booked")
    .reduce((sum, b) => sum + b.cost, 0);
  const systemReserve = state.cancellationReserve.reduce(
    (sum, r) => sum + r.amount,
    0,
  );
  return {
    totalStarting,
    sumMemberBalances,
    reservedInBooked,
    systemReserve,
    totalAccounted: sumMemberBalances + reservedInBooked + systemReserve,
    conserved:
      sumMemberBalances + reservedInBooked + systemReserve === totalStarting,
  };
}

export function getMemberName(state: SkillSwapState, memberId: string): string {
  return getMemberById(state, memberId)?.name ?? "Member";
}
