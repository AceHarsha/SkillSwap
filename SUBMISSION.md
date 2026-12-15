# SkillSwap Submission Summary

- **Project Name**: SkillSwap — Peer Skill Exchange & Time-Credit Platform
- **Developer**: Harsh Vardhan
- **Roll Number**: `2601030051`
- **Source Code Repository**: https://github.com/AceHarsha/SkillSwap (`main` branch)
- **Temporary Public Preview URL (checked HTTP 200 without sign-in)**: https://instant-dune-nvkll2r.tmp.now *(60-minute temporary deployment; requires `npx vercel login && npx vercel --prod` or importing `AceHarsha/SkillSwap` in Vercel Dashboard for a permanent `.vercel.app` domain)*

## Completed Features

- **Landing Page (`/`)**: Displays `Developed by Harsh Vardhan | Roll Number: 2601030051` above the fold across mobile (`360px`) and desktop (`1440px`), Soft Glass 3D `SkillExchangeOrbit` hero sculpture, unobstructed `Explore Skills` & `Become a Mentor` CTAs, and zero login barrier.
- **Skill Marketplace (`/marketplace`)**: 12 seeded fictional offers (`o01`–`o12`), combined trimmed case-insensitive search (title or mentor), category pills, level filter, deterministic cost/rating sorting, dynamic `openSlotCount`, `Fully Booked` badge, and `Your offer` self-booking guard.
- **Credit Wallet (`/wallet`)**: `10 + sum(ledger)` live reconciliation, held/earned/net-spend cards, system credit conservation status, newest-first transaction ledger, and CSV export.
- **Session Booking (`/book/[skillId]`)**: 7-day future slot picker, projected balance preview, confirmation modal with focus restoration returning unique `SS-XXXXXXXX` booking ID, and all validation guards enforced centrally.
- **My Sessions (`/sessions`)**: Learning & Teaching tabs, status filters (`All`, `Booked`, `Completed`, `Cancelled`), live 2-hour cancellation refund preview & reserve tracking, and single integer `1–5` star rating per `Completed` session.
- **Mentor Desk (`/mentor`)**: Offer creation form (`30/60` min, `1–5` integer cost, 7-day slot builder with duplicate/overlap validation), mentor offers overview, chronological mentor bookings, and after-start completion workflow.

## AI Tools Used

- **ChatGPT**: Specification structuring and rubric checklist prompt drafting.
- **Google Antigravity**: Implementation, Soft Glass 3D visual upgrade, automated Vitest & Playwright Chromium verification, and repository preparation.

## Known Issues & Limitations

- **Permanent Vercel Hosting**: Local Vercel CLI is logged out and the Vercel MCP token lacks `create_project` permissions (`403 forbidden`), so automated deployment produced a temporary `.tmp.now` preview rather than a permanent `.vercel.app` production domain. Importing `https://github.com/AceHarsha/SkillSwap` in Vercel (or running `npx vercel login && npx vercel --prod`) completes permanent production deployment.
- **Browser-Local Persistence**: State is persisted per browser profile and origin in `localStorage` (`skillswap:v2`) and is not synchronized across devices.
- **Late-Cancellation Reserve Policy**: Withheld credits (`cost - Math.floor(cost / 2)`) from `< 2h` cancellations are placed in a non-spendable system `cancellationReserve` so total credits stay conserved without crediting mentors for cancelled sessions.

## Actual Verification Results

- `npm run lint`: **PASS** (0 errors, 0 warnings)
- `npm run typecheck`: **PASS** (0 TypeScript errors)
- `npm test`: **PASS** (`14/14` Vitest unit & visual-token tests in `tests/v3_domain.test.ts` and `tests/v3_store_and_visual.test.ts`)
- `npm run build`: **PASS** (Next.js `16.5.1` production build succeeded cleanly)
- `npm run test:e2e`: **PASS** (`4/4` Playwright Chromium specs in `tests/e2e/skillswap.spec.ts` covering `P01–P12`, `B01–B06`, `T40–T56`, 6 viewport widths `360px`–`1920px`, persistent browser restart, 5x refresh, reduced motion, and keyboard dialog focus restoration)
