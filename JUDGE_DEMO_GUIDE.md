# SkillSwap Judge Demo Guide

Use this 3-minute walkthrough to demonstrate every official requirement live without sign-in.

## Why LocalStorage Satisfies Persistence

The official SkillSwap brief specifies that a backend is optional and browser `localStorage` is sufficient. SkillSwap stores one versioned snapshot (`skillswap:v2`) in `localStorage` so balances, bookings, ledger entries, reviews, and custom offers survive page refreshes and browser restarts within the same browser profile and website origin (not synchronized across separate devices).

## Step-by-Step Reproducible Demo

1. **Member Selection (Landing `/` & Navbar)**
   - Confirm **`Developed by Harsh Vardhan | Roll Number: 2601030051`** is visible above the fold.
   - Verify the navbar Demo Member selector defaults to **`Aanya Demo (10 cr)`**.

2. **Successful 3-Credit Booking & Wallet Update (`/marketplace` -> `/book/o01` -> `/wallet`)**
   - Browse `/marketplace` (12+ offers, search, category pills, level dropdown, sort dropdown, `Photography` marked `Fully Booked`, `Public Speaking` marked `Your offer`).
   - Open **Python Basics** (`o01`, cost `3 cr`), select the **+5h slot** (`2nd` slot), click **Review & Confirm Booking** -> **Confirm Booking**.
   - Note the unique **`SS-XXXXXXXX`** booking ID.
   - Open `/wallet`: balance is **`7 credits`**, reconciliation shows **`10 + (-3) = 7 cr`**, and the `-3 cr` booking entry appears in the ledger.

3. **Invalid Booking Rejections**
   - **Overlap**: Visit `/book/o02` (*Figma UI Design*, first slot also `+5h`) and confirm -> rejected (`This session overlaps another booking`).
   - **Self-booking**: Visit `/book/o06` (*Public Speaking*, owned by Aanya) -> blocked (`You cannot book your own offer`).
   - **Fully Booked**: Visit `/book/o11` (*Photography*) -> `Fully Booked`, CTA disabled.
   - **Insufficient Credits**: Switch Demo Member to **`Rohan Demo (4 cr)`**, visit `/book/o08` (*Web Development*, cost `5 cr`), confirm -> rejected (`Not enough credits`).
   - **3-Booking Cap**: As Aanya, holding 3 active `Booked` sessions rejects a 4th booking (`You already have 3 active bookings`).

4. **Early Cancellation & Rounded-Down Late Cancellation (`/sessions`)**
   - As **`Aanya Demo`**, open `/sessions` and cancel the `+5h` *Python Basics* booking -> **100% Early** (`+3 cr` refund; wallet returns to `10 cr`; slot reopens).
   - Book the **`+1h` slot** on *Python Basics* (`o01`, cost `3 cr`), then cancel it -> **50% Floored Late** (`+1 cr` refunded, `2 cr` recorded in non-spendable system cancellation reserve; wallet becomes `8 cr`).

5. **Mentor Completion & Earnings (`/mentor`)**
   - Switch Demo Member to **`Ishita Demo`**.
   - Open `/mentor`, locate the already-started cost-3 booking **`SS-LIVE-3001`** (*Statistics Basics*), click **Mark Completed** -> **Complete & Earn Credits**.
   - Ishita's wallet and Teaching Earned immediately increase by **`+3 cr`**.

6. **One-Time Rating (`/sessions`)**
   - Switch Demo Member to **`Rohan Demo`**, open `/sessions`, select 5 stars on **`SS-LIVE-3001`**, and click **Submit Rating (5/5)**.
   - Rating saves (`Saved review (5/5)`), rating buttons lock, and *Statistics Basics* shows **`5.0 (1)`** in `/marketplace`.

7. **Custom Offer & Page Refresh Persistence**
   - In `/mentor`, publish a new offer with a future slot -> verify it appears in `/marketplace`.
   - Refresh the browser (`Cmd+R` / `F5`) across `/wallet`, `/sessions`, and `/marketplace`: all balances, bookings, ratings, and offers remain intact.
   - Click **Reset** in the navbar to restore clean demo fixtures before finishing.
