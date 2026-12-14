# Testing Guide

## Automated Tests (Node.js)
Run the unit and integration test suite from inside `sadhana/`:

```bash
node --test tests/sadhana.test.mjs
```

### What Is Tested
- **IST (`Asia/Kolkata`) Date Boundaries:** `getISTDateKey`, `shiftDateKey`, `getRecentDateKeys`, `getISTGreeting`.
- **Daily Wisdom Selection:** Deterministic same-day selection across users, `VERIFIED`-only filtering, scheduled-date override.
- **Validation & Scoring:** Input bounds, sanitization, `computeDailyScorePct`.
- **Duplicate-Entry Protection & Account Isolation:** Mocked `fetch` tests verifying `upsertSadhanaEntry` updates existing `date_ist` rows in-place and `verifySpreadsheetOwnership` rejects mismatched `google_sub` owners.
- **Analytics & Export:** Streak calculation, weekly/monthly totals, CSV escaping.

## Manual Responsive & OAuth Checklist
- Test at `375px` (iPhone), `412px` (Android), `768px` (Tablet), and `1280px+` (Desktop) for zero horizontal overflow.
- Test Google Sign-In, first-time sheet creation, returning-user reconnect, and Sign Out.
