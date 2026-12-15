export const PARTICIPANT = {
  NAME: process.env.NEXT_PUBLIC_DEVELOPER_NAME?.trim() || "Harsh Vardhan",
  ROLL_NUMBER: process.env.NEXT_PUBLIC_ROLL_NUMBER?.trim() || "2601030051",
} as const;

export const POLICY = {
  STARTING_CREDITS: 10,
  MAX_ACTIVE_LEARNER_BOOKINGS: 3,
  DURATIONS_MINUTES: [30, 60] as const,
  COST_MIN: 1,
  COST_MAX: 5,
  SLOT_HORIZON_DAYS: 7,
  SLOT_CAPACITY: 1,
  REFUND_THRESHOLD_MS: 7_200_000, // 2 hours
  RATING_MIN: 1,
  RATING_MAX: 5,
  TITLE_MIN: 3,
  TITLE_MAX: 80,
} as const;

export type AllowedDuration = (typeof POLICY.DURATIONS_MINUTES)[number];

export const OFFER_LEVELS = ["Beginner", "Intermediate", "Advanced"] as const;
export type OfferLevel = (typeof OFFER_LEVELS)[number];

export const OFFER_CATEGORIES = [
  "Programming",
  "Design",
  "Languages",
  "Music",
  "Communication",
  "Productivity",
  "Academics",
  "Creative",
  "Career",
  "Other",
] as const;
export type OfferCategory = (typeof OFFER_CATEGORIES)[number];

export function computeRefundAmount(
  cost: number,
  startMs: number,
  nowMs: number,
): { refundAmount: number; withheldAmount: number; isFullRefund: boolean } {
  const remainingMs = startMs - nowMs;
  const isFullRefund = remainingMs >= POLICY.REFUND_THRESHOLD_MS;
  const refundAmount = isFullRefund ? cost : Math.floor(cost / 2);
  return {
    refundAmount,
    withheldAmount: cost - refundAmount,
    isFullRefund,
  };
}
