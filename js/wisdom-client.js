import { CONFIG } from './config.js';
import { getISTDateKey } from './timezone.js';
import { VERIFIED_WISDOM_LIBRARY } from './wisdom.js';

const PRABHUPADA_DAILY_PHOTOS = [
  'assets/srila-prabhupada-featured.jpg',
];

export function selectDailyPrabhupadaPhoto(dateIst = getISTDateKey()) {
  const [y, m, d] = dateIst.split('-').map(Number);
  const dayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return PRABHUPADA_DAILY_PHOTOS[dayNumber % PRABHUPADA_DAILY_PHOTOS.length];
}

const QUOTE_CACHE_KEY = 'sadhana_daily_quote_v1';

export function getInstantDailyQuote(todayIst = getISTDateKey()) {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(QUOTE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.dateIst === todayIst && parsed.quote) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors
  }

  const [y, m, d] = todayIst.split('-').map(Number);
  const dayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  const category = dayNumber % 2 === 0 ? 'Strong' : 'Encouraging';
  const pool = VERIFIED_WISDOM_LIBRARY.filter((q) => q.verificationStatus === 'VERIFIED' && !q.archived);
  const chosen = pool[dayNumber % pool.length];

  return {
    quote: chosen.quote,
    quote_hi: chosen.quote_hi || chosen.quote,
    quote_kn: chosen.quote_kn || chosen.quote,
    source: chosen.source,
    source_hi: chosen.source_hi || chosen.source,
    source_kn: chosen.source_kn || chosen.source,
    category,
    author: chosen.author,
    dateIst: todayIst,
    fromServer: false,
  };
}

/**
 * Fetches today's server-published quotation from Google Apps Script (Asia/Kolkata).
 * All devotees receive the exact same approved, source-verified quotation for the day,
 * alternating between Strong and Encouraging.
 */
export async function fetchPublishedDailyQuote() {
  const todayIst = getISTDateKey();

  if (CONFIG.WISDOM_GAS_URL) {
    try {
      const res = await fetch(`${CONFIG.WISDOM_GAS_URL}?action=getDailyQuote`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.quote && data.verified === true) {
          const match = VERIFIED_WISDOM_LIBRARY.find((q) => q.source === data.source || q.quote === data.quote);
          const quoteObj = {
            quote: data.quote,
            quote_hi: data.quote_hi || match?.quote_hi || data.quote,
            quote_kn: data.quote_kn || match?.quote_kn || data.quote,
            source: data.source,
            source_hi: data.source_hi || match?.source_hi || data.source,
            source_kn: data.source_kn || match?.source_kn || data.source,
            category: data.category === 'Strong' ? 'Strong' : 'Encouraging',
            author: data.author || 'His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda',
            dateIst: data.dateIst || todayIst,
            fromServer: true,
          };
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem(QUOTE_CACHE_KEY, JSON.stringify(quoteObj));
            }
          } catch {
            // Ignore storage errors
          }
          return quoteObj;
        }
      }
    } catch (err) {
      console.warn('Could not reach Daily Wisdom GAS endpoint; using local verified fallback:', err.message);
    }
  }

  return getInstantDailyQuote(todayIst);
}
