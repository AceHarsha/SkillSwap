# SkillSwap — Peer Skill Exchange & Time-Credit Platform

**Developed by Harsh Vardhan | Roll Number: 2601030051**

**Exchange Knowledge · Learn Together**

## Project Overview

SkillSwap is a responsive Next.js (App Router + TypeScript) + Tailwind CSS peer-to-peer skill exchange platform built with a **Soft Glass 3D** design system (light glassmorphism, selective neumorphism controls, and the interactive `SkillExchangeOrbit` centerpiece featuring the official SkillSwap symbol). It opens publicly with **no sign-in or backend credentials required**, lets evaluators switch freely between 6 fictional demo members, and persists state in browser `localStorage`.

## Five Mandatory Modules

1. **Skill Marketplace (`/marketplace`)**: 12+ seeded fictional offers (`o01`–`o12`) with title, mentor name, category icon tile, level (`Beginner | Intermediate | Advanced`), duration (`30` or `60` min), integer credit cost (`1`–`5`), derived average rating (`Not rated yet` or 1-decimal), and dynamic open slot count (`Fully Booked` when 0). Combined case-insensitive trimmed search (title or mentor), category & level filters, and deterministic cost/rating sorting.
2. **Credit Wallet (`/wallet`)**: Every new member starts with `10` credits. Balance is strictly derived via `10 + sum(ledger entries)`. Displays held credits, teaching earnings, net learning spend, platform conservation formula, CSV export, and newest-first transaction ledger.
3. **Session Booking (`/book/[skillId]`)**: Displays offer summary, open slots across the next 7 days, projected balance, and confirmation dialog returning a unique `SS-XXXXXXXX` booking ID. Centrally enforces all five official booking guards plus mentor overlap protection.
4. **My Sessions (`/sessions`)**: Displays bookings by ID, skill, mentor/learner, date/time, credits, and status (`Booked`, `Completed`, `Cancelled`) with status filters. Supports learner cancellation using the 2-hour rule and single integer `1–5` star ratings on `Completed` sessions.
5. **Mentor Desk (`/mentor`)**: Allows any selected member to publish offers (`30/60` min, `1–5` integer credits, future slots within 7 days) with field-level validation, view sorted mentor bookings, and mark `Booked` sessions `Completed` strictly after start time.

## Technology Stack & Architecture

- **Framework**: Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript `5.8.3`
- **Styling & Icons**: Tailwind CSS `4.3.5` + CSS custom properties (`app/globals.css`), `lucide-react`
- **Brand Assets**: `public/brand/` (`skillswap-symbol.webp`, `skillswap-full.webp`, `skillswap-original.webp`, `skillswap-symbol-flat.svg`, `skillswap-horizontal.svg`, `skillswap-social-preview.png`, `apple-touch-icon.png`, `favicon.ico`)
- **Security Headers**: `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` in [next.config.ts](file:///Users/jaya/Documents/Skills_Swap/next.config.ts)
- **Persistence**: Single versioned `localStorage` snapshot (`skillswap:v2`) with schema + invariant validation on load/save, corrupt-data backup (`skillswap:backup:*`), cross-tab `storage` sync, and pre-commit storage re-read.
- **Testing**: Vitest `5.1.2` (`@vitest/coverage-v8`) + Playwright `1.66.0` (`@axe-core/playwright`)

## Core Business Formulas

- **Wallet Formula**: `balance(member) = 10 + sum(member.ledger.amount)`
- **Conservation Invariant**: `sum(member balances) + sum(Booked costs) + sum(cancellationReserve) === 10 * members.length`
- **Refund Rule**: `remainingMs = startMs - nowMs`. If `remainingMs >= 7_200_000` (2h), `refund = cost`; otherwise `refund = Math.floor(cost / 2)` and `cost - refund` enters the non-spendable system `cancellationReserve` (mentors earn strictly upon completion).
- **Completion & Rating**: Mentor marks `Booked` -> `Completed` strictly when `nowMs > startMs`; learner submits one integer `1–5` rating per `Completed` booking.

## Setup, Testing & Deployment

```bash
npm install
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run test:e2e
npm audit
```

Deploy permanently to Vercel from the repository (`https://github.com/AceHarsha/SkillSwap`):

```bash
npx vercel login
npx vercel --prod
```

## Known Limitations

- **Browser-Local Persistence**: `localStorage` persistence (`skillswap:v2`) is scoped to the same browser profile and website origin and does not sync across separate devices.
- **Late-Cancellation Reserve**: Withheld credits from `< 2h` cancellations (`cost - Math.floor(cost / 2)`) are recorded in a non-spendable system `cancellationReserve` so credits remain globally conserved without awarding unearned mentor income.
