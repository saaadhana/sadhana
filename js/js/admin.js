import { CONFIG } from './config.js';
import { VERIFICATION_STATUSES } from './wisdom.js';

/**
 * Validates a Daily Wisdom quote record before submission.
 */
export function validateQuoteInput(raw) {
  const errors = [];
  const quote = String(raw.quote || '').trim();
  const source = String(raw.source || '').trim();
  const theme = String(raw.theme || '').trim();
  const verificationStatus = String(raw.verificationStatus || 'UNVERIFIED').trim();

  if (!quote || quote.length < 10) {
    errors.push('Quotation text must be at least 10 characters.');
  }
  if (!source) {
    errors.push('Source reference is required (never invent references).');
  }
  if (!theme) {
    errors.push('Theme is required.');
  }
  if (!VERIFICATION_STATUSES.includes(verificationStatus)) {
    errors.push(`Invalid verification status: ${verificationStatus}`);
  }
  if (raw.scheduledDate && !/^\d{4}-\d{2}-\d{2}$/.test(raw.scheduledDate)) {
    errors.push('Scheduled date must be YYYY-MM-DD (IST).');
  }
  if (errors.length) {
    throw new Error(errors.join(' '));
  }

  return {
    id: raw.id || `sp-${Date.now()}`,
    quote,
    author: String(raw.author || 'His Divine Grace A.C. Bhaktivedanta Swami Prabhupada').trim(),
    source,
    theme,
    verificationStatus,
    reflection: String(raw.reflection || '').trim(),
    application: String(raw.application || '').trim(),
    furtherReading: String(raw.furtherReading || '').trim(),
    scheduledDate: String(raw.scheduledDate || '').trim(),
    archived: Boolean(raw.archived),
  };
}

/**
 * Sends an admin action to the Google Apps Script Web App if configured,
 * or updates the in-memory list for local review.
 */
export async function saveQuoteAdminAction(quoteInput, { accessToken, quotes }) {
  const validated = validateQuoteInput(quoteInput);

  if (CONFIG.WISDOM_GAS_URL && accessToken) {
    const res = await fetch(CONFIG.WISDOM_GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'upsertQuote',
        accessToken,
        quote: validated,
      }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      throw new Error(data.error || 'Failed to save quote to Google Apps Script.');
    }
  }

  const next = [...quotes];
  const idx = next.findIndex((q) => q.id === validated.id);
  if (idx >= 0) next[idx] = validated;
  else next.unshift(validated);
  return next;
}
