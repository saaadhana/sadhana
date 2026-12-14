import { CONFIG } from './config.js';
import { getISTDateKey } from './timezone.js';
import { VERIFIED_WISDOM_LIBRARY } from './wisdom.js';

const PRABHUPADA_DAILY_PHOTOS = [
  'assets/srila-prabhupada.jpg',
  'assets/prabhupada-2.jpg',
  'assets/prabhupada-3.jpg',
  'assets/prabhupada-4.jpg',
  'assets/prabhupada-5.jpg',
  'assets/prabhupada-6.jpg',
];

export function selectDailyPrabhupadaPhoto(dateIst = getISTDateKey()) {
  const [y, m, d] = dateIst.split('-').map(Number);
  const dayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return PRABHUPADA_DAILY_PHOTOS[dayNumber % PRABHUPADA_DAILY_PHOTOS.length];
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
          return {
            quote: data.quote,
            source: data.source,
            category: data.category === 'Strong' ? 'Strong' : 'Encouraging',
            author: data.author || 'His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda',
            dateIst: data.dateIst || todayIst,
            fromServer: true,
          };
        }
      }
    } catch (err) {
      console.warn('Could not reach Daily Wisdom GAS endpoint; using local verified fallback:', err.message);
    }
  }

  // Deterministic Asia/Kolkata fallback using verified library + alternating Strong/Encouraging
  const [y, m, d] = todayIst.split('-').map(Number);
  const dayNumber = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  const category = dayNumber % 2 === 0 ? 'Strong' : 'Encouraging';
  const pool = VERIFIED_WISDOM_LIBRARY.filter((q) => q.verificationStatus === 'VERIFIED' && !q.archived);
  const chosen = pool[dayNumber % pool.length];

  return {
    quote: chosen.quote,
    source: chosen.source,
    category,
    author: chosen.author,
    dateIst: todayIst,
    fromServer: false,
  };
}
