import { getISTDateKey, getRecentDateKeys, getWeekdayShort, getMonthKey, shiftDateKey } from './timezone.js';

/**
 * Calculates current consecutive Sadhana streak (days with >= 1 round or >= 15 min reading/hearing).
 */
export function calculateStreak(entries, todayIst = getISTDateKey()) {
  const byDate = new Map((entries || []).map((e) => [e.dateIst, e]));
  const isPracticed = (e) =>
    e && ((e.japaRounds || 0) > 0 || (e.readingMin || 0) >= 10 || (e.hearingMin || 0) >= 10);

  let streak = 0;
  // If today hasn't been logged yet, allow streak to count from yesterday
  let cursor = isPracticed(byDate.get(todayIst)) ? todayIst : shiftDateKey(todayIst, -1);

  for (let i = 0; i < 3650; i++) {
    const entry = byDate.get(cursor);
    if (!isPracticed(entry)) break;
    streak++;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

function getWeekDateKeysMonToSun(dateIst) {
  const [y, m, d] = dateIst.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const monday = shiftDateKey(dateIst, mondayOffset);
  return Array.from({ length: 7 }, (_, i) => shiftDateKey(monday, i));
}

/**
 * Computes Monday–Sunday weekly analytics for the week containing `endDateIst`.
 */
export function computeWeeklyAnalytics(entries, profile, endDateIst = getISTDateKey()) {
  const keys = getWeekDateKeysMonToSun(endDateIst);
  const byDate = new Map((entries || []).map((e) => [e.dateIst, e]));

  const days = keys.map((dateIst) => {
    const e = byDate.get(dateIst);
    return {
      dateIst,
      label: getWeekdayShort(dateIst),
      japaRounds: e?.japaRounds || 0,
      readingMin: e?.readingMin || 0,
      hearingMin: e?.hearingMin || 0,
      serviceMin: e?.serviceMin || 0,
      aratiMin: e?.aratiMin || 0,
      deityMin: e?.deityMin || 0,
      worshipDone: Boolean(e?.aratiAttended || e?.deityCompleted || e?.aratiMin > 0 || e?.deityMin > 0),
      scorePct: e?.dailyScorePct || 0,
    };
  });

  const totalRounds = days.reduce((s, d) => s + d.japaRounds, 0);
  const totalReadingMin = days.reduce((s, d) => s + d.readingMin, 0);
  const totalHearingMin = days.reduce((s, d) => s + d.hearingMin, 0);
  const totalServiceMin = days.reduce((s, d) => s + d.serviceMin, 0);
  const totalAratiMin = days.reduce((s, d) => s + d.aratiMin, 0);
  const totalDeityMin = days.reduce((s, d) => s + d.deityMin, 0);
  const worshipDays = days.filter((d) => d.worshipDone).length;
  const activeDays = days.filter(
    (d) => d.japaRounds > 0 || d.readingMin > 0 || d.hearingMin > 0 || d.serviceMin > 0 || d.aratiMin > 0 || d.deityMin > 0
  ).length;
  const avgScore = Math.round(days.reduce((s, d) => s + d.scorePct, 0) / 7);
  const targetRoundsWeek = (profile?.japaTarget || 16) * 7;

  return {
    days,
    totalRounds,
    targetRoundsWeek,
    totalReadingMin,
    totalHearingMin,
    totalServiceMin,
    totalAratiMin,
    totalDeityMin,
    worshipDays,
    activeDays,
    avgScore,
  };
}

/**
 * Computes monthly analytics for `monthKey` (YYYY-MM).
 */
export function computeMonthlyAnalytics(entries, profile, monthKey = getMonthKey(getISTDateKey())) {
  const monthEntries = (entries || []).filter((e) => e.dateIst?.startsWith(monthKey));
  const totalDaysLogged = monthEntries.length;
  const totalRounds = monthEntries.reduce((s, e) => s + (e.japaRounds || 0), 0);
  const totalReadingMin = monthEntries.reduce((s, e) => s + (e.readingMin || 0), 0);
  const totalHearingMin = monthEntries.reduce((s, e) => s + (e.hearingMin || 0), 0);
  const totalServiceMin = monthEntries.reduce((s, e) => s + (e.serviceMin || 0), 0);
  const totalAratiMin = monthEntries.reduce((s, e) => s + (e.aratiMin || 0), 0);
  const totalDeityMin = monthEntries.reduce((s, e) => s + (e.deityMin || 0), 0);
  const aratiDays = monthEntries.filter((e) => e.aratiAttended || e.aratiMin > 0).length;
  const deityDays = monthEntries.filter((e) => e.deityCompleted || e.deityMin > 0).length;
  const avgRounds = totalDaysLogged ? (totalRounds / totalDaysLogged).toFixed(1) : '0.0';
  const avgScore = totalDaysLogged
    ? Math.round(monthEntries.reduce((s, e) => s + (e.dailyScorePct || 0), 0) / totalDaysLogged)
    : 0;

  // Previous month comparison
  const [y, m] = monthKey.split('-').map(Number);
  const prevDate = new Date(Date.UTC(y, m - 2, 1));
  const prevMonthKey = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const prevEntries = (entries || []).filter((e) => e.dateIst?.startsWith(prevMonthKey));
  const prevRounds = prevEntries.reduce((s, e) => s + (e.japaRounds || 0), 0);

  return {
    monthKey,
    totalDaysLogged,
    totalRounds,
    avgRounds,
    totalReadingMin,
    totalHearingMin,
    totalServiceMin,
    totalAratiMin,
    totalDeityMin,
    aratiDays,
    deityDays,
    avgScore,
    prevMonthKey,
    prevRounds,
    roundsDelta: totalRounds - prevRounds,
    entries: monthEntries,
  };
}
