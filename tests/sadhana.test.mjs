import test from 'node:test';
import assert from 'node:assert/strict';

import { getISTDateKey, shiftDateKey, getRecentDateKeys } from '../js/timezone.js';
import { selectDailyWisdom, VERIFIED_WISDOM_LIBRARY } from '../js/wisdom.js';
import { validateSadhanaEntry, computeDailyScorePct } from '../js/sadhana-store.js';
import { verifySpreadsheetOwnership, upsertSadhanaEntry } from '../js/drive-sheets.js';
import { calculateStreak, computeWeeklyAnalytics, computeMonthlyAnalytics } from '../js/analytics.js';
import { entriesToCsv } from '../js/export.js';
import { generateCompanionFeedback } from '../js/companion.js';
import { validateQuoteInput } from '../js/admin.js';
import {
  verifyCandidateQuotation,
  categorizeQuotation,
  getNextAlternatingCategory,
} from '../js/quotation-pipeline.js';
import { AuthError } from '../js/auth.js';

test('IST timezone handles UTC midnight rollover accurately', () => {
  // 2026-12-11T19:00:00Z is 2026-12-12 00:30:00 IST (+05:30)
  const utcEvening = new Date('2026-12-11T19:00:00Z');
  assert.equal(getISTDateKey(utcEvening), '2026-12-12');

  // 2026-12-11T18:00:00Z is 2026-12-11 23:30:00 IST
  const beforeMidnightIst = new Date('2026-12-11T18:00:00Z');
  assert.equal(getISTDateKey(beforeMidnightIst), '2026-12-11');

  assert.equal(shiftDateKey('2026-12-01', -1), '2026-11-30');
  assert.deepEqual(getRecentDateKeys('2026-12-11', 3), ['2026-12-09', '2026-12-10', '2026-12-11']);
});

test('Daily Wisdom selects only VERIFIED quotes deterministically per IST date', () => {
  const mixed = [
    ...VERIFIED_WISDOM_LIBRARY,
    {
      id: 'unverified-1',
      quote: 'Should never appear in daily rotation',
      source: 'Unknown',
      theme: 'Test',
      verificationStatus: 'UNVERIFIED',
      archived: false,
    },
    {
      id: 'partial-1',
      quote: 'Should also not auto-rotate',
      source: 'Letter',
      theme: 'Test',
      verificationStatus: 'PARTIALLY_VERIFIED',
      archived: false,
    },
  ];

  const q1 = selectDailyWisdom(mixed, '2026-12-11');
  const q2 = selectDailyWisdom(mixed, '2026-12-11');
  assert.ok(q1);
  assert.equal(q1.id, q2.id);
  assert.equal(q1.verificationStatus, 'VERIFIED');

  // Scheduled date override
  const withScheduled = [
    ...mixed,
    {
      id: 'scheduled-special',
      quote: 'Special Ekadasi verified quote',
      source: 'Bhagavad-gītā As It Is, 9.26',
      theme: 'Devotion',
      verificationStatus: 'VERIFIED',
      scheduledDate: '2026-12-15',
      archived: false,
    },
  ];
  assert.equal(selectDailyWisdom(withScheduled, '2026-12-15').id, 'scheduled-special');
});

test('Sadhana validation and scoring enforce bounds and compute weighted score', () => {
  const profile = { japaTarget: 16, hearingTargetMin: 30, readingTargetMin: 30, serviceTargetMin: 60 };
  const valid = validateSadhanaEntry(
    {
      dateIst: '2026-12-11',
      japaRounds: 16,
      japaTarget: 16,
      hearingMin: 30,
      readingMin: 30,
      serviceMin: 60,
      aratiAttended: true,
      deityCompleted: true,
    },
    profile
  );
  assert.equal(valid.dailyScorePct, 100);

  assert.throws(
    () => validateSadhanaEntry({ dateIst: '11-12-2026', japaRounds: 16 }, profile),
    /YYYY-MM-DD/
  );
  assert.throws(
    () => validateSadhanaEntry({ dateIst: '2026-12-11', japaRounds: -2 }, profile),
    /between 0 and 192/
  );
});

test('Spreadsheet ownership verification blocks cross-account access (Account Isolation)', async () => {
  const originalFetch = globalThis.fetch;
  try {
    // Mock Drive API returning a file owned by Devotee A
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          id: 'sheet-devotee-a',
          name: 'SADHANA - My Devotional Journal',
          trashed: false,
          owners: [{ emailAddress: 'devoteeA@gmail.com', me: true }],
          appProperties: { sadhanaOwnerSub: 'sub-A' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    // Devotee A succeeds
    const file = await verifySpreadsheetOwnership('tok-A', 'sheet-devotee-a', {
      sub: 'sub-A',
      email: 'devoteeA@gmail.com',
    });
    assert.equal(file.id, 'sheet-devotee-a');

    // Devotee B is rejected
    await assert.rejects(
      () =>
        verifySpreadsheetOwnership('tok-B', 'sheet-devotee-a', {
          sub: 'sub-B',
          email: 'devoteeB@gmail.com',
        }),
      (err) => err instanceof AuthError && err.code === 'OWNERSHIP_MISMATCH'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('upsertSadhanaEntry prevents duplicate rows for the same date_ist and handles 401', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  try {
    globalThis.fetch = async (url, opts = {}) => {
      calls.push({ url, method: opts.method || 'GET' });
      if (url.includes('values/Daily_Sadhana!A2%3AU')) {
        return new Response(
          JSON.stringify({
            values: [['2026-12-11', '12', '16', '20']],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ updatedRows: 1 }), { status: 200 });
    };

    const res = await upsertSadhanaEntry('tok', 'sheet-1', {
      dateIst: '2026-12-11',
      japaRounds: 16,
      japaTarget: 16,
    });
    assert.equal(res.action, 'updated');
    assert.equal(res.rowNumber, 2);
    assert.equal(calls[1].method, 'PUT');

    // Test 401 token expiry
    globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: 'Invalid Credentials' } }), { status: 401 });
    await assert.rejects(
      () => upsertSadhanaEntry('expired', 'sheet-1', { dateIst: '2026-12-12', japaRounds: 4 }),
      (err) => err instanceof AuthError && err.code === 'TOKEN_EXPIRED'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Analytics streak, weekly/monthly summaries, companion & CSV export', () => {
  const profile = { japaTarget: 16, hearingTargetMin: 30, readingTargetMin: 30, serviceTargetMin: 60 };
  const entries = [
    { dateIst: '2026-12-09', japaRounds: 16, japaTarget: 16, hearingMin: 30, readingMin: 30, serviceMin: 60, aratiAttended: true, deityCompleted: true, dailyScorePct: 100 },
    { dateIst: '2026-12-10', japaRounds: 16, japaTarget: 16, hearingMin: 20, readingMin: 15, serviceMin: 30, aratiAttended: false, deityCompleted: true, dailyScorePct: 75 },
    { dateIst: '2026-12-11', japaRounds: 8, japaTarget: 16, hearingMin: 15, readingMin: 10, serviceMin: 0, aratiAttended: true, deityCompleted: false, dailyScorePct: 40 },
  ];

  assert.equal(calculateStreak(entries, '2026-12-11'), 3);
  const weekly = computeWeeklyAnalytics(entries, profile, '2026-12-11');
  assert.equal(weekly.totalRounds, 40);
  assert.equal(weekly.activeDays, 3);

  const monthly = computeMonthlyAnalytics(entries, profile, '2026-12');
  assert.equal(monthly.totalDaysLogged, 3);
  assert.equal(monthly.totalRounds, 40);

  const fb = generateCompanionFeedback(entries[2], entries, profile);
  assert.ok(fb.message.includes('8/16'));

  const csv = entriesToCsv([{ ...entries[0], readingNotes: 'Line with, comma' }]);
  assert.ok(csv.includes('"Line with, comma"'));
});

test('Admin quote validation requires quote, source, theme and valid status', () => {
  assert.throws(() => validateQuoteInput({ quote: 'Short', source: '', theme: '' }), /at least 10/);
  const ok = validateQuoteInput({
    quote: 'Chant Hare Krishna and be happy.',
    source: 'Srila Prabhupada Letter',
    theme: 'Japa',
    verificationStatus: 'VERIFIED',
  });
  assert.equal(ok.verificationStatus, 'VERIFIED');
});

test('Autonomous quotation pipeline verifies exact matches, rejects paraphrases, categorizes & alternates', () => {
  const valid = verifyCandidateQuotation({
    quote: 'Chanting Hare Krishna is the easiest and most effective way to make progress in Krishna consciousness.',
    source: 'Bhagavad-gītā As It Is, 6.47, Purport',
    sourceType: 'BOOK',
    isDirectQuote: true,
    primarySourceText: 'Chanting Hare Krishna is the easiest and most effective way to make progress in Krishna consciousness. By chanting...',
  });
  assert.equal(valid.verified, true);

  const paraphrase = verifyCandidateQuotation({
    quote: 'Chanting Hare Krishna is easy.',
    source: 'BG 6.47',
    sourceType: 'PARAPHRASE',
    isDirectQuote: false,
    primarySourceText: 'Chanting Hare Krishna is the easiest...',
  });
  assert.equal(paraphrase.verified, false);

  const mismatch = verifyCandidateQuotation({
    quote: 'Fabricated words not in the primary source text at all.',
    source: 'BG 6.47',
    sourceType: 'BOOK',
    isDirectQuote: true,
    primarySourceText: 'Chanting Hare Krishna is the easiest and most effective way...',
  });
  assert.equal(mismatch.verified, false);

  assert.equal(categorizeQuotation('One must strictly follow the regulative principles without fail.'), 'Strong');
  assert.equal(categorizeQuotation('This process of devotional service is very joyful and peaceful.'), 'Encouraging');

  assert.equal(getNextAlternatingCategory('Strong'), 'Encouraging');
  assert.equal(getNextAlternatingCategory('Encouraging'), 'Strong');
});
