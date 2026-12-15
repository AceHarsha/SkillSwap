# SkillSwap Submission Summary

- **Participant**: Harsh Vardhan
- **Roll Number**: `2601030051`
- **Repository**: https://github.com/AceHarsha/SkillSwap
- **Live URL (verified HTTP 200 without sign-in)**: https://instant-dune-nvkll2r.tmp.now *(temporary 60-minute deployment — claim in Vercel or run `npx vercel login && npx vercel --prod` for a permanent `.vercel.app` domain)*

## Completed Features

- **Landing Page (`/`)**: Displays `Developed by Harsh Vardhan | Roll Number: 2601030051` above the fold on mobile (`360px`) and desktop (`1440px`), Soft Glass 3D `SkillExchangeOrbit` hero, direct CTAs (`Explore Skills`, `Become a Mentor`), and rules summary with no login barrier.
- **Skill Marketplace (`/marketplace`)**: 12 seeded offers (`o01`–`o12`), combined search (title/mentor), category & level filters, deterministic cost/rating sorting, dynamic `openSlotCount`, `Fully Booked` badge, and `Your offer` self-booking guard.
- **Credit Wallet (`/wallet`)**: `10 + sum(ledger)` balance reconciliation, held/earned/net-spend cards, system conservation formula bar, newest-first transaction ledger, and CSV export.
- **Session Booking (`/book/[skillId]`)**: 7-day future slot picker, projected balance preview, confirmation modal returning unique `SS-XXXXXXXX` booking ID, and all validation guards enforced centrally.
- **My Sessions (`/sessions`)**: Learning & Teaching tabs, status filters (`All`, `Booked`, `Completed`, `Cancelled`), 2-hour cancellation refund preview & reserve tracking, and single 1–5 star rating per completed session.
- **Mentor Desk (`/mentor`)**: Offer creation form with multi-slot builder and field-level validation, mentor offer list, earnings panel, and after-start completion workflow.

## AI Tools Used

- **ChatGPT**: Specification structuring and rubric checklist prompt drafting.
- **Google Antigravity**: Full-stack TypeScript implementation, Soft Glass 3D visual system, automated test suite, and deployment verification.

## Known Limitations & Assumptions

- **Browser-Local Persistence**: Uses versioned browser `localStorage` (`skillswap:v2`), so state persists across refreshes and syncs across tabs in the same browser, but is not shared across separate devices or incognito sessions.
- **Late-Cancellation Reserve Interpretation**: Withheld credits from `< 2h` cancellations (`cost - Math.floor(cost / 2)`) are recorded in a non-spendable system `cancellationReserve` entry linked to the booking so credits remain globally conserved without awarding unearned mentor income.
