# SkillSwap V8.0 Security Report

## 1. Threat Model & Trust Boundaries
- **Intentional Client-Side Demo Scope**: Per the official hackathon specification, SkillSwap uses fictional predefined members (`m1`–`m6`) and browser `localStorage` (`skillswap:v2`) with no authentication barrier, backend database, or real financial transactions. Accordingly, client-side storage does not provide tamper-proof server enforcement or cross-device security boundaries.
- **No Secrets Stored**: Zero API keys, database URLs, service-role keys, passwords, or private student records exist in source code, bundle, or `localStorage`.

## 2. Input Validation & State Integrity
- **Domain-Boundary Validation** (`lib/domain/engine.ts`): Every mutation validates member/offer/slot/booking existence, integer credit ranges (`1–5`), allowed durations (`30 | 60`), trimmed non-empty titles (`3–80` chars), description length (`<= 1000` chars), integer ratings (`1–5`), non-past/7-day slot bounds, finite numbers (`Number.isFinite` / `Number.isInteger`), and terminal state locks (`Completed` / `Cancelled`).
- **Persisted Schema & Invariant Hardening** (`lib/data/store.ts`, `lib/domain/engine.ts`): `isValidStateShape` and `assertInvariants` validate schema version, array element object types, member `startingCredits === 10`, unique IDs, non-negative balances, slot occupancy uniqueness, ledger cardinality per booking, and global credit conservation on every load and save.
- **Corrupt Storage & Quota Protection**: Invalid JSON or tampered snapshots are backed up under `skillswap:backup:*` without silently discarding recoverable data, and storage write exceptions throw `STORAGE_ERROR` before UI commits.

## 3. XSS, Unsafe Execution & HTTP Security Headers
- **XSS Audit**: Zero occurrences of `dangerouslySetInnerHTML`, `eval`, `new Function`, or `javascript:` URLs across `app/`, `components/`, `lib/`, and `tests/`. Verified via both Vitest and Playwright E2E that `<script>window.__xss=1</script>` in a created skill title renders as literal text with `window.__xss === undefined`.
- **HTTP Security Headers** (`next.config.ts`): Configured and verified via Playwright response headers:
  - `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

## 4. Dependency Audit
- Executed `npm audit` after removing unused `@supabase/ssr` and `@supabase/supabase-js`: **`found 0 vulnerabilities`**.
