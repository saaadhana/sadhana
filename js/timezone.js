/**
 * Asia/Kolkata (IST) Date & Time Utilities
 * Ensures consistent calendar-day boundaries for Daily Sadhana & Daily Wisdom
 * regardless of the user's device timezone.
 */

export const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns YYYY-MM-DD in Asia/Kolkata for a given Date (defaults to now).
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function getISTDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Returns a human-friendly IST date string like "Fri, 11 Dec 2026".
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function formatISTDisplayDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Returns the IST time-of-day greeting.
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function getISTGreeting(date = new Date()) {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TIMEZONE,
    hour: 'numeric',
    hour12: false,
  }).format(date);
  const hour = Number.parseInt(hourStr, 10);
  if (hour < 12) return 'Hare Krishna! Good Morning';
  if (hour < 17) return 'Hare Krishna! Good Afternoon';
  return 'Hare Krishna! Good Evening';
}

/**
 * Shifts a YYYY-MM-DD date key by `deltaDays` days safely in UTC calendar math.
 * @param {string} dateKey - YYYY-MM-DD
 * @param {number} deltaDays
 * @returns {string} YYYY-MM-DD
 */
export function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yyyy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Returns an array of YYYY-MM-DD keys for the last `count` days ending on `endDateKey` (inclusive).
 * @param {string} endDateKey
 * @param {number} count
 * @returns {string[]}
 */
export function getRecentDateKeys(endDateKey, count) {
  const keys = [];
  for (let i = count - 1; i >= 0; i--) {
    keys.push(shiftDateKey(endDateKey, -i));
  }
  return keys;
}

/**
 * Returns short weekday label (Mon, Tue, ...) for a YYYY-MM-DD key.
 * @param {string} dateKey
 * @returns {string}
 */
export function getWeekdayShort(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(utc);
}

/**
 * Returns YYYY-MM for a YYYY-MM-DD date key.
 * @param {string} dateKey
 * @returns {string}
 */
export function getMonthKey(dateKey) {
  return dateKey.slice(0, 7);
}
