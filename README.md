# SkillSwap — Peer Skill Exchange & Time-Credit Platform

**Developed by Harsh Vardhan | Roll Number: 2601030051**

Teach what you know. Learn what you need. Exchange time, not money.

## Project Overview

SkillSwap is a responsive Next.js (App Router + TypeScript) + Tailwind CSS peer-to-peer learning platform featuring a **Soft Glass 3D** design system (light glassmorphism, tactile neumorphism controls, and the interactive `SkillExchangeOrbit` CSS/SVG hero). The application opens publicly with **no login or API keys required**, lets evaluators switch freely between 6 predefined fictional demo members, and persists every mutation in browser `localStorage`.

## Five Mandatory Modules

1. **Skill Marketplace (`/marketplace`)**: Displays 12+ seeded skill offers (`o01`–`o12`) with title, mentor name, category icon tile, level (`Beginner`, `Intermediate`, `Advanced`), duration (`30` or `60` minutes), integer credit cost (`1`–`5`), derived average rating (`Not rated yet` or 1-decimal average), and dynamic open slot counts (`Fully Booked` when 0). Supports combined search (case-insensitive trimmed title or mentor), category & level filters, and deterministic sorting by cost or rating.
2. **Credit Wallet (`/wallet`)**: Tracks each member's integer credit balance (`10 + sum(ledger entries)`), held credits in active `Booked` sessions, teaching earnings, net learning spend, system-wide credit conservation bar, CSV export, and newest-first transaction ledger.
3. **Session Booking (`/book/[skillId]`)**: Presents offer details, future open slots over the next 7 days, projected balance preview, and confirmation dialog returning a unique `SS-XXXXXXXX` booking ID. Centrally enforces all five official booking guards (insufficient credits, unavailable/past slot, 3 active learner booking cap, overlapping intervals, and self-booking) plus mentor overlap protection.
4. **My Sessions (`/sessions`)**: Lists bookings with ID, skill, mentor/learner, date/time, credits, and status (`Booked`, `Completed`, `Cancelled`) with status filters. Supports learner cancellation using the 2-hour rule (`>= 2h`: 100% refund; `< 2h`: `Math.floor(cost / 2)` refund) and single integer `1–5` star ratings on `Completed` sessions.
5. **Mentor Desk (`/mentor`)**: Enables any selected member to publish new offers (`30/60` min, `1–5` integer credits, future slots within 7 days) with field-level validation, inspect chronologically sorted bookings on their offers, and mark `Booked` sessions `Completed` strictly after start time.

## Technology Stack

- **Framework**: Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript `5.8.3`
- **Styling & Icons**: Tailwind CSS `4.3.5` + CSS custom properties (`app/globals.css`), `lucide-react`
- **Persistence**: Browser `localStorage` under versioned key `skillswap:v2`
- **Testing**: Vitest `5.1.2` (domain & store unit/integration tests) + Playwright `1.66.0` (managed Chromium E2E, persistence & responsive tests)

## LocalStorage Architecture

- Single authoritative client state (`SkillSwapState`, `schemaVersion: 2`) managed via [store.ts](file:///Users/jaya/Documents/Skills_Swap/lib/data/store.ts) and [SkillSwapProvider.tsx](file:///Users/jaya/Documents/Skills_Swap/components/SkillSwapProvider.tsx).
- Hydrates client-side before rendering user data so SSR/hydration never overwrites persisted storage.
- Every state transition re-reads the latest `localStorage` snapshot, validates invariants via `assertInvariants()`, and writes atomically (`persistState`) before updating React state or displaying success feedback.
- Storage write failures throw `STORAGE_ERROR` without mutating UI state. Corrupt or incompatible v1 snapshots are backed up under `skillswap:backup:*` with an explicit recovery banner.
- Cross-tab updates synchronize via `window` `storage` events; `Reset` requires explicit confirmation.

## Core Algorithms & Formulas

- **Booking Validation (`bookSession`)**: Verifies valid member/offer/slot reference -> blocks self-booking (`mentorId === learnerId`) -> requires `slot.startMs > nowMs` and slot unoccupied by `Booked`/`Completed` -> requires `balance >= offer.cost` -> requires active `Booked` learner count `< 3` -> blocks `[start, end)` overlap (`startA < endB && startB < endA`, adjacent allowed) across active `Booked` sessions for learner and mentor -> creates immutable booking snapshot & `-cost` `booking` ledger entry.
- **Credit Accounting Formula**: `balance(member) = 10 + sum(member.ledger.amount)`. Global conservation: `sum(member balances) + sum(Booked costs) + sum(cancellationReserve) === 10 * members.length`.
- **Refund Calculation (`computeRefundAmount`)**: `remainingMs = startMs - nowMs`. If `remainingMs >= 7_200_000` (2 hours), `refund = cost` (`withheld = 0`). Otherwise, `refund = Math.floor(cost / 2)` and `withheld = cost - refund` enters the non-spendable system `cancellationReserve` (mentors earn credits strictly on completion).
- **Session Lifecycle**: `Booked` -> `Cancelled` (by owning learner while `Booked`) or `Booked` -> `Completed` (by owning mentor strictly when `nowMs > startMs`). `Completed` and `Cancelled` are terminal.
- **Review Calculation**: One integer `1–5` rating per `Completed` booking by its owning learner; offer average = `sum(ratings) / count` (formatted to 1 decimal, full precision used in sorting).

## Setup & Deployment Instructions

Works out of the box with **no `.env.local`**, **no login**, and **no database credentials**:

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run dev
```

For permanent Vercel deployment from your authenticated CLI or GitHub repository (`https://github.com/AceHarsha/SkillSwap`):

```bash
npx vercel login
npx vercel --prod
```

## Known Limitations

- **Browser-Local Scope**: `localStorage` persistence (`skillswap:v2`) is scoped to the same browser profile and origin and persists across refreshes and browser restarts, but does not sync across separate devices or incognito windows.
- **Late-Cancellation Reserve**: Because the official brief requires credits never to be lost while awarding mentor earnings only upon completion, the withheld remainder (`cost - Math.floor(cost / 2)`) is tracked in a non-spendable system `cancellationReserve` linked to the booking.
