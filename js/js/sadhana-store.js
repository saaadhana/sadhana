import { getISTDateKey, getRecentDateKeys } from './timezone.js';
import { upsertSadhanaEntry, readAllSadhanaEntries } from './drive-sheets.js';

const DEMO_DATA_KEY = 'sadhana_demo_entries_v1';
const DEMO_PROFILE_KEY = 'sadhana_demo_profile_v1';

/**
 * Computes daily Sadhana completion percentage (0-100) across the 5 core pillars:
 * Japa (35%), Hearing (20%), Reading (20%), Service (15%), Arati/Deity Worship (10%).
 */
export function computeDailyScorePct(entry, profile) {
  const japaTarget = Math.max(1, Number(entry.japaTarget ?? profile?.japaTarget ?? 16));
  const hearingTarget = Math.max(1, Number(profile?.hearingTargetMin ?? 30));
  const readingTarget = Math.max(1, Number(profile?.readingTargetMin ?? 30));
  const serviceTarget = Math.max(1, Number(profile?.serviceTargetMin ?? 60));

  const japaRatio = Math.min(1, Math.max(0, Number(entry.japaRounds || 0) / japaTarget));
  const hearingRatio = Math.min(1, Math.max(0, Number(entry.hearingMin || 0) / hearingTarget));
  const readingRatio = Math.min(1, Math.max(0, Number(entry.readingMin || 0) / readingTarget));
  const serviceRatio = Math.min(1, Math.max(0, Number(entry.serviceMin || 0) / serviceTarget));

  let worshipRatio = 0;
  if (entry.aratiAttended && entry.deityCompleted) worshipRatio = 1;
  else if (entry.aratiAttended || entry.deityCompleted) worshipRatio = 0.6;

  const weighted =
    japaRatio * 35 +
    hearingRatio * 20 +
    readingRatio * 20 +
    serviceRatio * 15 +
    worshipRatio * 10;

  return Math.round(weighted);
}

/**
 * Validates and sanitizes a Sadhana entry before saving.
 */
export function validateSadhanaEntry(raw, profile) {
  const errors = [];
  const dateIst = String(raw.dateIst || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIst)) {
    errors.push('Date must be in YYYY-MM-DD format (IST).');
  }

  const japaRounds = Number(raw.japaRounds ?? 0);
  if (Number.isNaN(japaRounds) || japaRounds < 0 || japaRounds > 192) {
    errors.push('Japa rounds must be between 0 and 192.');
  }

  const japaTarget = Number(raw.japaTarget ?? profile?.japaTarget ?? 16);
  if (Number.isNaN(japaTarget) || japaTarget < 1 || japaTarget > 192) {
    errors.push('Target rounds must be between 1 and 192.');
  }

  const hearingMin = Number(raw.hearingMin ?? 0);
  const readingMin = Number(raw.readingMin ?? 0);
  const serviceMin = Number(raw.serviceMin ?? 0);
  if ([hearingMin, readingMin, serviceMin].some((n) => Number.isNaN(n) || n < 0 || n > 1440)) {
    errors.push('Durations must be between 0 and 1440 minutes.');
  }

  if (errors.length > 0) {
    const err = new Error(errors.join(' '));
    err.validationErrors = errors;
    throw err;
  }

  const normalized = {
    dateIst,
    japaRounds,
    japaTarget,
    hearingMin,
    hearingSubject: String(raw.hearingSubject || '').trim().slice(0, 200),
    hearingNotes: String(raw.hearingNotes || '').trim().slice(0, 1000),
    readingMin,
    readingBook: String(raw.readingBook || '').trim().slice(0, 150),
    readingChapters: String(raw.readingChapters || '').trim().slice(0, 150),
    readingNotes: String(raw.readingNotes || '').trim().slice(0, 1000),
    serviceType: String(raw.serviceType || '').trim().slice(0, 120),
    serviceMin,
    serviceDesc: String(raw.serviceDesc || '').trim().slice(0, 1000),
    aratiAttended: Boolean(raw.aratiAttended),
    aratiType: String(raw.aratiType || '').trim().slice(0, 100),
    aratiNotes: String(raw.aratiNotes || '').trim().slice(0, 500),
    deityActivities: String(raw.deityActivities || '').trim().slice(0, 200),
    deityCompleted: Boolean(raw.deityCompleted),
    deityNotes: String(raw.deityNotes || '').trim().slice(0, 500),
    updatedAt: new Date().toISOString(),
  };

  normalized.dailyScorePct = computeDailyScorePct(normalized, profile);
  return normalized;
}

export function createEmptyEntry(dateIst, profile) {
  return {
    dateIst,
    japaRounds: 0,
    japaTarget: profile?.japaTarget ?? 16,
    hearingMin: 0,
    hearingSubject: '',
    hearingNotes: '',
    readingMin: 0,
    readingBook: 'Bhagavad-gītā As It Is',
    readingChapters: '',
    readingNotes: '',
    serviceType: '',
    serviceMin: 0,
    serviceDesc: '',
    aratiAttended: false,
    aratiType: 'Maṅgala Ārati',
    aratiNotes: '',
    deityActivities: '',
    deityCompleted: false,
    deityNotes: '',
    dailyScorePct: 0,
    updatedAt: '',
  };
}

/**
 * Generates realistic demo entries for the past 14 days so charts & analytics work offline.
 */
export function seedDemoEntries(profile) {
  const today = getISTDateKey();
  const keys = getRecentDateKeys(today, 14);
  const sampleBooks = ['Bhagavad-gītā As It Is', 'Śrīmad-Bhāgavatam', 'Caitanya-caritāmṛta'];
  const entries = keys.map((dateIst, idx) => {
    const isToday = idx === keys.length - 1;
    const rounds = isToday ? 16 : [16, 16, 14, 16, 16, 12, 16, 16, 16, 15, 16, 16, 16, 16][idx] ?? 16;
    const hearing = isToday ? 30 : 20 + ((idx * 10) % 25);
    const reading = isToday ? 20 : 15 + ((idx * 5) % 25);
    const service = isToday ? 60 : 30 + ((idx * 15) % 45);
    const raw = {
      dateIst,
      japaRounds: rounds,
      japaTarget: profile?.japaTarget ?? 16,
      hearingMin: hearing,
      hearingSubject: 'Śrīmad-Bhāgavatam Class',
      hearingNotes: '',
      readingMin: reading,
      readingBook: sampleBooks[idx % sampleBooks.length],
      readingChapters: `Ch. ${(idx % 12) + 1}`,
      readingNotes: '',
      serviceType: 'Deity / Temple / Outreach',
      serviceMin: service,
      serviceDesc: 'Daily devotional service',
      aratiAttended: idx % 5 !== 0,
      aratiType: 'Maṅgala Ārati',
      aratiNotes: '',
      deityActivities: 'Tulsi & altar care',
      deityCompleted: idx % 4 !== 0,
      deityNotes: '',
    };
    raw.dailyScorePct = computeDailyScorePct(raw, profile);
    raw.updatedAt = new Date().toISOString();
    return raw;
  });
  localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(entries));
  return entries;
}

export function loadDemoProfile() {
  try {
    const raw = localStorage.getItem(DEMO_PROFILE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return {
    displayName: 'Narayana Das',
    email: 'demo@sadhana.local',
    timezone: 'Asia/Kolkata',
    japaTarget: 16,
    hearingTargetMin: 30,
    readingTargetMin: 30,
    serviceTargetMin: 60,
  };
}

export function saveDemoProfile(profile) {
  localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(profile));
}

export function loadDemoEntries(profile) {
  try {
    const raw = localStorage.getItem(DEMO_DATA_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return seedDemoEntries(profile);
}

/**
 * Saves an entry either to Demo localStorage or the devotee's personal Google Sheet.
 */
export async function saveSadhanaEntry({ isDemo, accessToken, spreadsheetId, entry, profile, currentEntries }) {
  const validated = validateSadhanaEntry(entry, profile);

  if (isDemo) {
    const list = [...currentEntries];
    const idx = list.findIndex((e) => e.dateIst === validated.dateIst);
    if (idx >= 0) list[idx] = validated;
    else list.push(validated);
    list.sort((a, b) => a.dateIst.localeCompare(b.dateIst));
    localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(list));
    return { entries: list, savedEntry: validated, action: idx >= 0 ? 'updated' : 'appended' };
  }

  const res = await upsertSadhanaEntry(accessToken, spreadsheetId, validated);
  const refreshed = await readAllSadhanaEntries(accessToken, spreadsheetId);
  refreshed.sort((a, b) => a.dateIst.localeCompare(b.dateIst));
  return { entries: refreshed, savedEntry: validated, action: res.action };
}
