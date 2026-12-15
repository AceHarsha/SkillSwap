# SkillSwap — Peer Skill Exchange & Time-Credit Platform

**Developed by Harsh Vardhan | Roll Number: 2601030051**

Teach what you know. Learn what you need. Exchange time, not money.

## Overview

SkillSwap is a responsive Next.js (App Router + TypeScript) + Tailwind CSS web application featuring a **Soft Glass 3D** UI layer (light glassmorphism, tactile neumorphism controls, and the interactive `SkillExchangeOrbit` CSS/SVG hero). It runs publicly with **no sign-in required** and persists state in browser `localStorage` under `skillswap:v2`.

## Five Core Modules

1. **Skill Marketplace** (`/marketplace`): 12+ fictional peer offers (`o01`–`o12`) with category icon tiles, level (`Beginner | Intermediate | Advanced`), duration (`30` or `60` min), integer cost (`1–5` credits), average rating (`Not rated yet` or 1-decimal average), and dynamic open slot counts (`Fully Booked` when 0). Combined search (title or mentor), category & level filters, and deterministic cost/rating sorting.
2. **Credit Wallet** (`/wallet`): Every member starts with `10` credits. Balance is always derived from `10 + sum(ledger entries)`. Displays held credits, earned credits, net learning spend, platform conservation formula, CSV export, and newest-first transaction ledger.
3. **Session Booking** (`/book/[skillId]`): Displays offer summary, open slots across the next 7 days, projected balance, and confirmation dialog with unique booking ID (`SS-XXXXXXXX`). Enforces all five booking blocks centrally (insufficient credits, unavailable/past slot, 3 active learner booking cap, overlapping learner/mentor intervals, and self-booking).
4. **My Sessions** (`/sessions`): Lists bookings by ID, skill, mentor/learner, time, credits, and status (`Booked`, `Completed`, `Cancelled`) with status filters. Learner cancellation applies the 2-hour rule (`>= 2h`: full refund; `< 2h`: `Math.floor(cost / 2)` refund). Completed sessions accept one integer `1–5` star rating from the learner and update the offer's average rating.
5. **Mentor Desk** (`/mentor`): Create new skill offers (title, category, level, `30/60` duration, `1–5` integer cost, and future slots within 7 days) with field-specific validation. Displays mentor's offers and bookings sorted ascending by start time, allowing completion strictly after `startMs`.

## Accounting & Implementation Choices

- **Credit Conservation**: `sum(member balances) + sum(Booked costs) + sum(cancellationReserve) = 10 * members.length`.
- **Late-Cancellation Remainder (Implementation Interpretation)**: When a learner cancels inside 2 hours (`remainingMs < 7200000`), the learner receives `Math.floor(cost / 2)` and the withheld remainder (`cost - refund`) is recorded in a non-spendable **system cancellation reserve** (`cancellationReserve`) linked to the booking rather than awarding unearned credits to mentors.
- **Persistence**: Single versioned snapshot (`skillswap:v2`) in browser `localStorage`, synced across tabs via `storage` events. Corrupt/incompatible storage is backed up under `skillswap:backup:*` without silently overwriting recoverable data.

## Judge Demo Walkthrough & Seed Fixtures

Use the persistent **Demo Member** selector in the navbar:

- **`m1` Aanya Demo (10 cr, clean slate)**:
  - Book `o01` (*Python Basics*, cost 3) slot `+5h` -> balance becomes `7` (`-3` ledger entry).
  - Try booking `o02` (*Figma UI Design*) slot `+5h` -> blocked (`TIME_CONFLICT`).
  - Cancel `+5h` booking -> full `+3` refund, slot reopens. Book `+1h` slot on `o01` and cancel -> `+1` refund, `+2` system reserve.
  - Try booking `o06` (*Public Speaking*) -> blocked (`SELF_BOOKING`).
  - Try booking `o11` (*Photography*) -> `Fully Booked` (occupied by fictional peers `m3` & `m5`).
- **`m4` Rohan Demo (4 cr)**:
  - Try booking `o08` (*Web Development*, cost 5) -> blocked (`INSUFFICIENT_CREDITS`).
- **`m5` Ishita Demo**:
  - Open **Mentor Desk** -> see pre-started cost-3 booking `SS-LIVE-3001` (*Statistics Basics*, started 10 min ago) -> click **Mark Completed** -> `+3` cr earned.
  - Switch back to **`m4` Rohan Demo** -> open **My Sessions** -> rate `SS-LIVE-3001` (`1–5` stars) -> average rating updates; second rating is blocked.

## Run Locally & Test

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
npm run dev
```
