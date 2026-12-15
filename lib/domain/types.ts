import type { AllowedDuration, OfferCategory, OfferLevel } from "./policy";

export type BookingStatus = "Booked" | "Completed" | "Cancelled";

export type LedgerEntryType = "booking" | "refund" | "earning";

export interface Member {
  id: string;
  name: string;
  startingCredits: 10;
  initials: string;
}

export interface Offer {
  id: string;
  mentorId: string;
  title: string;
  category: OfferCategory;
  level: OfferLevel;
  durationMinutes: AllowedDuration;
  cost: number; // integer 1..5
  createdAt: number; // epoch ms
  description?: string;
}

export interface Slot {
  id: string;
  offerId: string;
  startMs: number;
  endMs: number;
}

export interface Booking {
  id: string; // e.g. SS-<UUID>
  learnerId: string;
  mentorId: string;
  offerId: string;
  slotId: string;
  skillTitle: string;
  startMs: number;
  endMs: number;
  cost: number;
  status: BookingStatus;
  createdAt: number;
  completedAt: number | null;
  cancelledAt: number | null;
  refundAmount: number | null;
}

export interface LedgerEntry {
  id: string;
  memberId: string;
  bookingId: string;
  type: LedgerEntryType;
  amount: number; // negative cost, non-negative refund (incl 0), positive earning
  createdAt: number;
  description: string;
}

export interface Review {
  id: string;
  bookingId: string;
  offerId: string;
  learnerId: string;
  rating: number; // integer 1..5
  createdAt: number;
}

export interface ReserveEntry {
  bookingId: string;
  amount: number;
  createdAt: number;
  reason: string;
}

export interface SkillSwapState {
  schemaVersion: 2;
  selectedMemberId: string;
  members: Member[];
  offers: Offer[];
  slots: Slot[];
  bookings: Booking[];
  ledger: LedgerEntry[];
  reviews: Review[];
  cancellationReserve: ReserveEntry[];
}

export type ErrorCode =
  | "SELF_BOOKING"
  | "SLOT_UNAVAILABLE"
  | "PAST_SLOT"
  | "INSUFFICIENT_CREDITS"
  | "BOOKING_LIMIT"
  | "TIME_CONFLICT"
  | "INVALID_STATUS"
  | "TOO_EARLY"
  | "ALREADY_RATED"
  | "INVALID_RATING"
  | "UNAUTHORIZED"
  | "INVALID_OFFER"
  | "STORAGE_ERROR";

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  SELF_BOOKING: "You cannot book your own offer.",
  SLOT_UNAVAILABLE: "This slot is no longer available. Choose another slot.",
  PAST_SLOT: "This slot is in the past. Choose a future slot.",
  INSUFFICIENT_CREDITS: "Not enough credits. Choose a lower-cost session.",
  BOOKING_LIMIT: "You already have 3 active bookings. Complete or cancel one first.",
  TIME_CONFLICT: "This session overlaps another booking. Choose a different time.",
  INVALID_STATUS: "This action is only available for the required session status.",
  TOO_EARLY: "You can complete this session only after its start time.",
  ALREADY_RATED: "You have already rated this session.",
  INVALID_RATING: "Choose a whole-number rating from 1 to 5.",
  UNAUTHORIZED: "Switch to the member who owns this action.",
  INVALID_OFFER: "Correct the highlighted fields and add at least one valid time slot.",
  STORAGE_ERROR: "Your change could not be saved. No changes were applied.",
};

export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    code: ErrorCode,
    customMessage?: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(customMessage ?? ERROR_MESSAGES[code]);
    this.name = "DomainError";
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}
