/**
 * Pure, testable Quotation Verification, Categorization, and Rotation Logic
 * (Mirrors the server-side pipeline in gas/Code.gs)
 */

export function normalizeQuoteText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[“”"'’‘.,;:!?—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function verifyCandidateQuotation(candidate) {
  if (!candidate || !candidate.quote || !candidate.source || !candidate.primarySourceText) {
    return { verified: false, reason: 'Missing quote, source reference, or primary source text.' };
  }
  if (candidate.isDirectQuote !== true) {
    return { verified: false, reason: 'Excluded: not marked as an exact direct quotation.' };
  }
  if (candidate.sourceType === 'RECOLLECTION' || candidate.sourceType === 'PARAPHRASE') {
    return { verified: false, reason: 'Excluded: devotee recollection or paraphrase.' };
  }

  const normQuote = normalizeQuoteText(candidate.quote);
  const normSource = normalizeQuoteText(candidate.primarySourceText);
  if (normQuote.length < 20) {
    return { verified: false, reason: 'Excluded: quotation too short.' };
  }
  if (!normSource.includes(normQuote)) {
    return { verified: false, reason: 'Failed source verification: exact wording not confirmed in primary source.' };
  }
  return { verified: true, reason: 'Exact wording confirmed against primary source.' };
}

export function categorizeQuotation(quote) {
  const text = normalizeQuoteText(quote);
  const strongKeywords = [
    'must',
    'never',
    'strictly',
    'regulative',
    'duty',
    'discipline',
    'abandon',
    'without fail',
    'attentive',
    'determine',
    'serious',
  ];
  const score = strongKeywords.reduce((acc, kw) => acc + (text.includes(kw) ? 1 : 0), 0);
  return score >= 1 ? 'Strong' : 'Encouraging';
}

export function getNextAlternatingCategory(lastPublishedCategory) {
  return lastPublishedCategory === 'Strong' ? 'Encouraging' : 'Strong';
}
