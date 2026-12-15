import {
  assertInvariants,
  bookSession,
  completeSession,
  rateSession,
} from "@/lib/domain/engine";
import type {
  Member,
  Offer,
  SkillSwapState,
  Slot,
} from "@/lib/domain/types";

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const SEED_MEMBERS: Member[] = [
  { id: "m1", name: "Aanya Demo", startingCredits: 10, initials: "AD" },
  { id: "m2", name: "Kabir Demo", startingCredits: 10, initials: "KD" },
  { id: "m3", name: "Meera Demo", startingCredits: 10, initials: "MD" },
  { id: "m4", name: "Rohan Demo", startingCredits: 10, initials: "RD" },
  { id: "m5", name: "Ishita Demo", startingCredits: 10, initials: "ID" },
  { id: "m6", name: "Dev Demo", startingCredits: 10, initials: "DD" },
];

export function buildSeedState(nowMs: number = Date.now()): SkillSwapState {
  const offers: Offer[] = [
    {
      id: "o01",
      title: "Python Basics",
      mentorId: "m2",
      category: "Programming",
      level: "Beginner",
      durationMinutes: 60,
      cost: 3,
      createdAt: nowMs - 4 * DAY,
      description: "Practice Python variables, loops, functions, and debugging exercises.",
    },
    {
      id: "o02",
      title: "Figma UI Design",
      mentorId: "m3",
      category: "Design",
      level: "Beginner",
      durationMinutes: 60,
      cost: 3,
      createdAt: nowMs - 4 * DAY,
      description: "Build responsive wireframes, reusable components, and clean auto-layout frames.",
    },
    {
      id: "o03",
      title: "Spoken English",
      mentorId: "m4",
      category: "Languages",
      level: "Beginner",
      durationMinutes: 30,
      cost: 1,
      createdAt: nowMs - 3 * DAY,
      description: "Practice fluent everyday conversation and campus presentation delivery.",
    },
    {
      id: "o04",
      title: "Java OOP",
      mentorId: "m5",
      category: "Programming",
      level: "Intermediate",
      durationMinutes: 60,
      cost: 4,
      createdAt: nowMs - 3 * DAY,
      description: "Master classes, interfaces, polymorphism, and clean object modeling.",
    },
    {
      id: "o05",
      title: "Guitar Fundamentals",
      mentorId: "m6",
      category: "Music",
      level: "Beginner",
      durationMinutes: 30,
      cost: 2,
      createdAt: nowMs - 3 * DAY,
      description: "Learn essential open chords, rhythm strumming, and smooth transitions.",
    },
    {
      id: "o06",
      title: "Public Speaking",
      mentorId: "m1",
      category: "Communication",
      level: "Intermediate",
      durationMinutes: 60,
      cost: 2,
      createdAt: nowMs - 2 * DAY,
      description: "Structure persuasive talks, pace delivery, and handle audience Q&A calmly.",
    },
    {
      id: "o07",
      title: "Excel Essentials",
      mentorId: "m2",
      category: "Productivity",
      level: "Beginner",
      durationMinutes: 30,
      cost: 1,
      createdAt: nowMs - 2 * DAY,
      description: "Use lookup formulas, pivot tables, and clean data formatting fast.",
    },
    {
      id: "o08",
      title: "Web Development",
      mentorId: "m3",
      category: "Programming",
      level: "Advanced",
      durationMinutes: 60,
      cost: 5,
      createdAt: nowMs - 2 * DAY,
      description: "Deep dive into React state architecture, accessibility, and web performance.",
    },
    {
      id: "o09",
      title: "Digital Illustration",
      mentorId: "m4",
      category: "Design",
      level: "Intermediate",
      durationMinutes: 60,
      cost: 4,
      createdAt: nowMs - DAY,
      description: "Explore vector shading, color harmony, and custom campus poster layouts.",
    },
    {
      id: "o10",
      title: "Statistics Basics",
      mentorId: "m5",
      category: "Academics",
      level: "Intermediate",
      durationMinutes: 60,
      cost: 3,
      createdAt: nowMs - DAY,
      description: "Understand probability distributions, hypothesis tests, and confidence intervals.",
    },
    {
      id: "o11",
      title: "Photography",
      mentorId: "m6",
      category: "Creative",
      level: "Advanced",
      durationMinutes: 30,
      cost: 2,
      createdAt: nowMs - DAY,
      description: "Compose balanced portraits and low-light frames with natural lighting.",
    },
    {
      id: "o12",
      title: "Resume Workshop",
      mentorId: "m1",
      category: "Career",
      level: "Beginner",
      durationMinutes: 30,
      cost: 1,
      createdAt: nowMs - 12 * HOUR,
      description: "Tighten project bullets, quantify impact, and tailor your internship resume.",
    },
  ];

  const slots: Slot[] = [];
  function addSlot(id: string, offerId: string, startMs: number, durationMin: number) {
    slots.push({
      id,
      offerId,
      startMs,
      endMs: startMs + durationMin * MIN,
    });
  }

  // o01 (Python Basics, m2, 60m, cost 3) — includes far-start (+5h), near-start (+1h), and historical slots
  addSlot("o01-hist-1", "o01", nowMs - 2 * DAY, 60);
  addSlot("o01-hist-2", "o01", nowMs - 1 * DAY, 60);
  addSlot("o01-s1", "o01", nowMs + 1 * HOUR, 60); // near-start (< 2h) for late-cancel demo
  addSlot("o01-s2", "o01", nowMs + 5 * HOUR, 60); // far-start (>= 2h) for early-cancel demo
  addSlot("o01-s3", "o01", nowMs + 2 * DAY + 2 * HOUR, 60);

  // o02 (Figma UI Design, m3, 60m, cost 3) — includes overlapping +5h slot & adjacent +6h slot
  addSlot("o02-hist-1", "o02", nowMs - 2 * DAY + 3 * HOUR, 60);
  addSlot("o02-s1", "o02", nowMs + 5 * HOUR, 60); // intentionally overlaps o01-s2
  addSlot("o02-s2", "o02", nowMs + 6 * HOUR, 60); // adjacent right after o01-s2
  addSlot("o02-s3", "o02", nowMs + 3 * DAY + 4 * HOUR, 60);

  // o03 (Spoken English, m4, 30m, cost 1)
  addSlot("o03-s1", "o03", nowMs + 5 * HOUR + 30 * MIN, 30); // overlaps o01-s2
  addSlot("o03-s2", "o03", nowMs + 26 * HOUR, 30);
  addSlot("o03-s3", "o03", nowMs + 4 * DAY, 30);

  // o04 (Java OOP, m5, 60m, cost 4)
  addSlot("o04-hist-1", "o04", nowMs - 36 * HOUR, 60);
  addSlot("o04-s1", "o04", nowMs + 9 * HOUR, 60);
  addSlot("o04-s2", "o04", nowMs + 2 * DAY + 6 * HOUR, 60);

  // o05 (Guitar Fundamentals, m6, 30m, cost 2)
  addSlot("o05-s1", "o05", nowMs + 12 * HOUR, 30);
  addSlot("o05-s2", "o05", nowMs + 3 * DAY + 1 * HOUR, 30);

  // o06 (Public Speaking, m1 Aanya, 60m, cost 2)
  addSlot("o06-s1", "o06", nowMs + 14 * HOUR, 60);
  addSlot("o06-s2", "o06", nowMs + 4 * DAY + 3 * HOUR, 60);

  // o07 (Excel Essentials, m2, 30m, cost 1)
  addSlot("o07-s1", "o07", nowMs + 18 * HOUR, 30);
  addSlot("o07-s2", "o07", nowMs + 5 * DAY, 30);

  // o08 (Web Development, m3, 60m, cost 5)
  addSlot("o08-s1", "o08", nowMs + 28 * HOUR, 60);
  addSlot("o08-s2", "o08", nowMs + 5 * DAY + 4 * HOUR, 60);

  // o09 (Digital Illustration, m4, 60m, cost 4)
  addSlot("o09-s1", "o09", nowMs + 34 * HOUR, 60);
  addSlot("o09-s2", "o09", nowMs + 6 * DAY, 60);

  // o10 (Statistics Basics, m5, 60m, cost 3) — includes already-started slot (-10m) for completion demo + future slots
  addSlot("o10-started", "o10", nowMs - 10 * MIN, 60);
  addSlot("o10-s1", "o10", nowMs + 40 * HOUR, 60);
  addSlot("o10-s2", "o10", nowMs + 6 * DAY + 2 * HOUR, 60);

  // o11 (Photography, m6, 30m, cost 2) — all future slots booked by fictional peers -> Fully Booked
  addSlot("o11-s1", "o11", nowMs + 20 * HOUR, 30);
  addSlot("o11-s2", "o11", nowMs + 44 * HOUR, 30);

  // o12 (Resume Workshop, m1 Aanya, 30m, cost 1)
  addSlot("o12-s1", "o12", nowMs + 22 * HOUR, 30);
  addSlot("o12-s2", "o12", nowMs + 4 * DAY + 6 * HOUR, 30);

  let state: SkillSwapState = {
    schemaVersion: 2,
    selectedMemberId: "m1",
    members: SEED_MEMBERS.map((m) => ({ ...m })),
    offers,
    slots,
    bookings: [],
    ledger: [],
    reviews: [],
    cancellationReserve: [],
  };

  // Seed historical completed & rated sessions using the authoritative transitions (before their historical startMs)
  const h1 = bookSession(state, {
    learnerId: "m4",
    offerId: "o01",
    slotId: "o01-hist-1",
    nowMs: nowMs - 3 * DAY,
    bookingIdOverride: "SS-HIST-1001",
  });
  state = completeSession(h1.state, {
    actorId: "m2",
    bookingId: h1.booking.id,
    nowMs: nowMs - 2 * DAY + 30 * MIN,
  }).state;
  state = rateSession(state, {
    actorId: "m4",
    bookingId: h1.booking.id,
    rating: 4,
    nowMs: nowMs - 2 * DAY + 40 * MIN,
  }).state;

  const h2 = bookSession(state, {
    learnerId: "m6",
    offerId: "o01",
    slotId: "o01-hist-2",
    nowMs: nowMs - 2 * DAY,
    bookingIdOverride: "SS-HIST-1002",
  });
  state = completeSession(h2.state, {
    actorId: "m2",
    bookingId: h2.booking.id,
    nowMs: nowMs - 1 * DAY + 30 * MIN,
  }).state;
  state = rateSession(state, {
    actorId: "m6",
    bookingId: h2.booking.id,
    rating: 5,
    nowMs: nowMs - 1 * DAY + 45 * MIN,
  }).state; // o01 average = (4+5)/2 = 4.5

  const h3 = bookSession(state, {
    learnerId: "m5",
    offerId: "o02",
    slotId: "o02-hist-1",
    nowMs: nowMs - 3 * DAY,
    bookingIdOverride: "SS-HIST-1003",
  });
  state = completeSession(h3.state, {
    actorId: "m3",
    bookingId: h3.booking.id,
    nowMs: nowMs - 2 * DAY + 4 * HOUR,
  }).state;
  state = rateSession(state, {
    actorId: "m5",
    bookingId: h3.booking.id,
    rating: 5,
    nowMs: nowMs - 2 * DAY + 5 * HOUR,
  }).state; // o02 average = 5.0

  const h4 = bookSession(state, {
    learnerId: "m3",
    offerId: "o04",
    slotId: "o04-hist-1",
    nowMs: nowMs - 2 * DAY,
    bookingIdOverride: "SS-HIST-1004",
  });
  state = completeSession(h4.state, {
    actorId: "m5",
    bookingId: h4.booking.id,
    nowMs: nowMs - 35 * HOUR,
  }).state;
  state = rateSession(state, {
    actorId: "m3",
    bookingId: h4.booking.id,
    rating: 4,
    nowMs: nowMs - 34 * HOUR,
  }).state; // o04 average = 4.0

  // Occupy o11 (Photography) slots so it dynamically becomes Fully Booked
  state = bookSession(state, {
    learnerId: "m3",
    offerId: "o11",
    slotId: "o11-s1",
    nowMs: nowMs - 2 * HOUR,
    bookingIdOverride: "SS-BOOK-2001",
  }).state;
  state = bookSession(state, {
    learnerId: "m5",
    offerId: "o11",
    slotId: "o11-s2",
    nowMs: nowMs - 2 * HOUR,
    bookingIdOverride: "SS-BOOK-2002",
  }).state;

  // Already-started cost-3 Booked fixture for immediate mentor completion demo (mentor m5 Ishita, learner m4 Rohan)
  state = bookSession(state, {
    learnerId: "m4",
    offerId: "o10",
    slotId: "o10-started",
    nowMs: nowMs - 2 * HOUR,
    bookingIdOverride: "SS-LIVE-3001",
  }).state;

  // Default m1 (Aanya Demo) stays clean at 10 credits with 0 active bookings
  assertInvariants(state);
  return state;
}
