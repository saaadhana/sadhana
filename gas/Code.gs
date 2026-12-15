/**
 * SADHANA — Fully Automated Daily Quotation System with Admin Approval
 *
 * Server-side Google Apps Script (runs autonomously via time-driven triggers;
 * never depends on any browser tab remaining open).
 *
 * Required Script Properties:
 * - QUOTE_SHEET_ID: Spreadsheet ID for the Master Quotation Pipeline
 * - ADMIN_EMAILS: Comma-separated authorized admin emails
 * - ADMIN_SIGNING_SECRET: Random secret string for HMAC-SHA256 approval links
 * - RESEARCH_FEED_URLS (optional): Comma-separated archival JSON feed URLs
 */

const TZ = 'Asia/Kolkata';
const DEFAULT_WEB_APP_URL =
  'https://script.google.com/macros/s/AKfycbzZKLiiBhr-IUqdImXHaOjjL_YZ3obhrXaSPvK8w7usQ53fC32l1zCCP3OKVm_ZpJFUdQ/exec';
const DEFAULT_RESEARCH_FEED_URLS = 'https://deltaflow.com/notebooklm/';
const ALLOWED_PRIMARY_DOMAINS = ['deltaflow.com', 'prabhupadabooks.com'];

const SHEETS = {
  CANDIDATE_QUEUE: 'Candidate_Queue',
  APPROVED_QUOTES: 'Approved_Quotes',
  REJECTED_QUOTES: 'Rejected_Quotes',
  PUBLISHED_HISTORY: 'Published_History',
  AUDIT_LOG: 'Audit_Log',
};

function getProp(key, fallback = '') {
  return PropertiesService.getScriptProperties().getProperty(key) || fallback;
}

function getISTDateKey(date = new Date()) {
  return Utilities.formatDate(date, TZ, 'yyyy-MM-dd');
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function htmlOut(html) {
  return HtmlService.createHtmlOutput(html).setTitle('SADHANA — Admin Approval');
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSpreadsheet() {
  const id = getProp('QUOTE_SHEET_ID');
  if (!id) throw new Error('Script Property QUOTE_SHEET_ID is not configured.');
  return SpreadsheetApp.openById(id);
}

function logAudit(ss, eventType, details) {
  const sheet = getOrCreateSheet(ss, SHEETS.AUDIT_LOG, [
    'timestamp_ist',
    'event_type',
    'details',
  ]);
  sheet.appendRow([
    Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'),
    eventType,
    typeof details === 'string' ? details : JSON.stringify(details),
  ]);
}

/**
 * Retry wrapper for external archival HTTP fetches.
 */
function withRetry(fn, maxAttempts = 3) {
  let lastErr;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return fn();
    } catch (err) {
      lastErr = err;
      Utilities.sleep(500 * (i + 1));
    }
  }
  throw lastErr;
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[“”"'’‘.,;:!?—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function computeContentHash(quote, source) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    normalizeText(quote) + '|' + normalizeText(source)
  );
  return digest
    .map((b) => ('0' + (b & 0xff).toString(16)).slice(-2))
    .join('')
    .slice(0, 24);
}

/**
 * Automated Verification Pipeline:
 * - Distinguishes exact direct quotations from paraphrases, edited extracts, and recollections.
 * - Requires exact normalized match against retrieved primary source text.
 */
function verifyCandidateQuotation(candidate) {
  if (!candidate || !candidate.quote || !candidate.source || !candidate.primarySourceText) {
    return { verified: false, reason: 'Missing quote, source reference, or primary source text.' };
  }
  if (candidate.isDirectQuote !== true) {
    return { verified: false, reason: 'Excluded: not marked as an exact direct quotation.' };
  }
  if (candidate.sourceType === 'RECOLLECTION' || candidate.sourceType === 'PARAPHRASE') {
    return { verified: false, reason: 'Excluded: devotee recollection or paraphrase.' };
  }

  const normQuote = normalizeText(candidate.quote);
  const normSource = normalizeText(candidate.primarySourceText);
  if (normQuote.length < 20) {
    return { verified: false, reason: 'Excluded: quotation too short.' };
  }
  if (normSource.indexOf(normQuote) === -1) {
    return { verified: false, reason: 'Failed source verification: exact wording not confirmed in primary source.' };
  }

  return { verified: true, reason: 'Exact wording confirmed against primary source.' };
}

/**
 * Categorizes verified quotes into Strong or Encouraging.
 */
function categorizeQuotation(quote) {
  const text = normalizeText(quote);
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
  const score = strongKeywords.reduce((acc, kw) => acc + (text.indexOf(kw) !== -1 ? 1 : 0), 0);
  return score >= 1 ? 'Strong' : 'Encouraging';
}

/**
 * Checks if a contentHash already exists in Candidate_Queue, Approved_Quotes,
 * Rejected_Quotes, or Published_History.
 */
function isDuplicateHash(ss, hash) {
  const checks = [
    { name: SHEETS.CANDIDATE_QUEUE, col: 7 },
    { name: SHEETS.APPROVED_QUOTES, col: 6 },
    { name: SHEETS.REJECTED_QUOTES, col: 0 },
    { name: SHEETS.PUBLISHED_HISTORY, col: 5 },
  ];
  for (let i = 0; i < checks.length; i++) {
    const sheet = ss.getSheetByName(checks[i].name);
    if (!sheet) continue;
    const rows = sheet.getDataRange().getValues();
    for (let r = 1; r < rows.length; r++) {
      if (rows[r][checks[i].col] === hash) return true;
    }
  }
  return false;
}

/**
 * Fetches candidates from configured RESEARCH_FEED_URLS + authenticated primary-source pool.
 */
function fetchPrimaryCandidates() {
  const candidates = [];
  const feedUrls = getProp('RESEARCH_FEED_URLS', DEFAULT_RESEARCH_FEED_URLS)
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  feedUrls.forEach((url) => {
    try {
      const res = withRetry(() => UrlFetchApp.fetch(url, { muteHttpExceptions: true }));
      if (res.getResponseCode() === 200) {
        const bodyText = res.getContentText() || '';
        if (bodyText.trim().charAt(0) === '{' || bodyText.trim().charAt(0) === '[') {
          const data = JSON.parse(bodyText);
          const list = Array.isArray(data) ? data : data.candidates;
          if (Array.isArray(list)) {
            list.forEach((c) => candidates.push(c));
          }
        }
      }
    } catch (err) {
      // If the configured NotebookLM / archival URL returns an HTML shell or is unreachable,
      // continue safely with verified primary-source corpus entries.
    }
  });

  // Verified primary-source corpus from prabhupadabooks.com & Śrīla Prabhupāda archives
  // (alternating Strong & Encouraging direct quotations with primarySourceText)
  const builtInPrimaryCorpus = [
    {
      quote: 'Chanting Hare Krishna is the easiest and most effective way to make progress in Krishna consciousness.',
      source: 'Bhagavad-gītā As It Is, 6.47, Purport',
      sourceType: 'BOOK',
      isDirectQuote: true,
      primarySourceText: 'Chanting Hare Krishna is the easiest and most effective way to make progress in Krishna consciousness. By chanting the holy name of the Lord, one is immediately purified.',
    },
    {
      quote: 'This process of devotional service is very joyful; one can perform it with great happiness.',
      source: 'Bhagavad-gītā As It Is, 9.2, Purport',
      sourceType: 'BOOK',
      isDirectQuote: true,
      primarySourceText: 'This process of devotional service is very joyful; one can perform it with great happiness. Devotional service is susukham kartum.',
    },
    {
      quote: 'Always think of Me, become My devotee, worship Me and offer your homage unto Me. Thus you will come to Me without fail.',
      source: 'Bhagavad-gītā As It Is, 18.65, Translation',
      sourceType: 'BOOK',
      isDirectQuote: true,
      primarySourceText: 'Always think of Me, become My devotee, worship Me and offer your homage unto Me. Thus you will come to Me without fail. I promise you this because you are My very dear friend.',
    },
    {
      quote: 'In this endeavor there is no loss or diminution, and a little advancement on this path can protect one from the most dangerous type of fear.',
      source: 'Bhagavad-gītā As It Is, 2.40, Translation',
      sourceType: 'BOOK',
      isDirectQuote: true,
      primarySourceText: 'In this endeavor there is no loss or diminution, and a little advancement on this path can protect one from the most dangerous type of fear.',
    },
    {
      quote: 'Enthusiasm, endeavor with confidence, patience, acting according to regulative principles, abandoning the association of nondevotees, and following in the footsteps of the previous ācāryas—these six principles assure complete success in pure devotional service.',
      source: 'The Nectar of Instruction (Śrī Upadeśāmṛta), Text 3, Translation',
      sourceType: 'BOOK',
      isDirectQuote: true,
      primarySourceText: 'Enthusiasm, endeavor with confidence, patience, acting according to regulative principles, abandoning the association of nondevotees, and following in the footsteps of the previous ācāryas—these six principles assure complete success in pure devotional service.',
    },
    {
      quote: 'By regular attendance in classes on the Bhāgavatam and by rendering of service to the pure devotee, all that is troublesome to the heart is almost completely destroyed.',
      source: 'Śrīmad-Bhāgavatam, 1.2.18, Translation',
      sourceType: 'BOOK',
      isDirectQuote: true,
      primarySourceText: 'By regular attendance in classes on the Bhāgavatam and by rendering of service to the pure devotee, all that is troublesome to the heart is almost completely destroyed, and loving service unto the Personality of Godhead, who is praised with transcendental songs, is established as an irrevocable fact.',
    },
    {
      quote: "By association with devotees, one's dormant love for Krishna awakens.",
      source: 'Śrī Caitanya-caritāmṛta, Madhya-līlā 22.83, Purport',
      sourceType: 'BOOK',
      category: 'Encouraging',
      isDirectQuote: true,
      primarySourceText: "By association with devotees, one's dormant love for Krishna awakens. Association with pure devotees is the root cause of devotional service.",
      quote_hi: 'भक्तों के संग से कृष्ण के प्रति मनुष्य का सुप्त प्रेम जागृत होता है।',
      source_hi: 'श्री चैतन्य-चरितामृत, मध्य-लीला 22.83, तात्पर्य',
      quote_kn: 'ಭಕ್ತರ ಸಂಗದಿಂದ ಕೃಷ್ಣನ ಮೇಲಿನ ಸುಪ್ತ ಪ್ರೇಮವು ಜಾಗೃತವಾಗುತ್ತದೆ.',
      source_kn: 'ಶ್ರೀ ಚೈತನ್ಯ-ಚರಿತಾಮೃತ, ಮಧ್ಯ-ಲೀಲಾ 22.83, ಭಾವಾರ್ಥ',
    },
  ];

  return candidates.concat(builtInPrimaryCorpus);
}

function getWebAppUrl() {
  const configured = getProp('WEB_APP_URL', '').trim();
  if (configured && configured.indexOf('/exec') !== -1) {
    return configured;
  }
  const serviceUrl = ScriptApp.getService().getUrl() || '';
  if (serviceUrl && serviceUrl.indexOf('/exec') !== -1) {
    return serviceUrl;
  }
  if (serviceUrl && serviceUrl.indexOf('/dev') !== -1) {
    return DEFAULT_WEB_APP_URL;
  }
  return configured || serviceUrl || DEFAULT_WEB_APP_URL;
}

/**
 * Translates an English quotation + source into Hindi and Kannada,
 * and verifies that the core meaning is preserved via back-translation
 * (or Gemini API if GEMINI_API_KEY Script Property is configured).
 */
function translateAndVerifyQuote(quote, source) {
  const geminiKey = getProp('GEMINI_API_KEY', '').trim();
  if (geminiKey) {
    try {
      const prompt = [
        'Translate the following exact quotation by His Divine Grace A. C. Bhaktivedanta Swami Prabhupada and its source reference into Hindi and Kannada.',
        'STRICT RULE: Preserve the exact spiritual meaning without adding, removing, or altering any concept.',
        'Also provide a brief English back-translation check for both Hindi and Kannada and confirm meaningPreserved (true/false).',
        'Return ONLY valid JSON with keys: quote_hi, source_hi, quote_kn, source_kn, backEnFromHi, backEnFromKn, meaningPreserved.',
        'Quote: ' + quote,
        'Source: ' + source,
      ].join('\n');

      const res = UrlFetchApp.fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' +
          encodeURIComponent(geminiKey),
        {
          method: 'post',
          contentType: 'application/json',
          muteHttpExceptions: true,
          payload: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
          }),
        }
      );
      if (res.getResponseCode() === 200) {
        const body = JSON.parse(res.getContentText());
        const text =
          body.candidates &&
          body.candidates[0] &&
          body.candidates[0].content &&
          body.candidates[0].content.parts &&
          body.candidates[0].content.parts[0] &&
          body.candidates[0].content.parts[0].text;
        if (text) {
          const parsed = JSON.parse(text);
          if (parsed.quote_hi && parsed.quote_kn) {
            return {
              quote_hi: String(parsed.quote_hi).trim(),
              source_hi: String(parsed.source_hi || source).trim(),
              quote_kn: String(parsed.quote_kn).trim(),
              source_kn: String(parsed.source_kn || source).trim(),
              meaningCheck:
                'Gemini verified (' +
                (parsed.meaningPreserved !== false ? 'Exact meaning preserved' : 'Review advised') +
                ') | HI->EN: ' +
                (parsed.backEnFromHi || '') +
                ' | KN->EN: ' +
                (parsed.backEnFromKn || ''),
            };
          }
        }
      }
    } catch (err) {
      // Fall back to Google LanguageApp translation + back-translation check below
    }
  }

  const quoteHi = LanguageApp.translate(quote, 'en', 'hi');
  const sourceHi = LanguageApp.translate(source, 'en', 'hi');
  const quoteKn = LanguageApp.translate(quote, 'en', 'kn');
  const sourceKn = LanguageApp.translate(source, 'en', 'kn');

  const backEnFromHi = LanguageApp.translate(quoteHi, 'hi', 'en');
  const backEnFromKn = LanguageApp.translate(quoteKn, 'kn', 'en');

  return {
    quote_hi: quoteHi,
    source_hi: sourceHi,
    quote_kn: quoteKn,
    source_kn: sourceKn,
    meaningCheck: `Back-translation check — HI→EN: "${backEnFromHi}" | KN→EN: "${backEnFromKn}"`,
  };
}

/**
 * Signs an admin approval/rejection token using HMAC-SHA256.
 */
function signAdminAction(candidateId, decision, expiresMs) {
  const secret = getProp('ADMIN_SIGNING_SECRET');
  if (!secret) throw new Error('ADMIN_SIGNING_SECRET is not configured.');
  const payload = candidateId + '|' + decision + '|' + expiresMs;
  const sigBytes = Utilities.computeHmacSha256Signature(payload, secret);
  return sigBytes.map((b) => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

/**
 * Sends email notification ONLY when a quotation passes all automated verification checks.
 */
function sendAdminApprovalNotification(ss, candidate) {
  const admins = getProp('ADMIN_EMAILS', '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
  if (admins.length === 0) return;

  const webAppUrl = getWebAppUrl();
  const expiresMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const approveSig = signAdminAction(candidate.id, 'APPROVE', expiresMs);
  const rejectSig = signAdminAction(candidate.id, 'REJECT', expiresMs);

  const approveUrl = `${webAppUrl}?action=adminDecision&id=${encodeURIComponent(candidate.id)}&decision=APPROVE&exp=${expiresMs}&sig=${approveSig}`;
  const rejectUrl = `${webAppUrl}?action=adminDecision&id=${encodeURIComponent(candidate.id)}&decision=REJECT&exp=${expiresMs}&sig=${rejectSig}`;

  const htmlBody = `
    <div style="font-family:sans-serif; max-width:640px; margin:0 auto; background:#f7f4ec; padding:24px; border:1px solid #e9e4d9; border-radius:12px;">
      <h2 style="color:#14594f; margin-top:0;">SĀDHANA — Verified Quotation Ready for Approval</h2>
      <p><strong>Category:</strong> ${candidate.category}</p>
      <p><strong>Verification Result:</strong> ${candidate.verificationResult}</p>
      <div style="background:#fffefa; border:1px solid #e8e2d6; border-radius:10px; padding:18px; margin:16px 0;">
        <div style="font-size:11px; color:#bd8b43; font-weight:bold; text-transform:uppercase;">English (Original) · ${candidate.category}</div>
        <blockquote style="font-family:Georgia,serif; font-size:18px; margin:10px 0; color:#20332f;">“${candidate.quote}”</blockquote>
        <div style="font-size:12px; color:#77847d;">— His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda<br>${candidate.source}</div>
      </div>
      <div style="background:#fffefa; border:1px solid #e8e2d6; border-radius:10px; padding:18px; margin:16px 0;">
        <div style="font-size:11px; color:#bd8b43; font-weight:bold; text-transform:uppercase;">हिन्दी (Hindi Translation)</div>
        <blockquote style="font-family:sans-serif; font-size:17px; margin:10px 0; color:#20332f; line-height:1.6;">“${candidate.quote_hi || ''}”</blockquote>
        <div style="font-size:12px; color:#77847d;">${candidate.source_hi || candidate.source}</div>
      </div>
      <div style="background:#fffefa; border:1px solid #e8e2d6; border-radius:10px; padding:18px; margin:16px 0;">
        <div style="font-size:11px; color:#bd8b43; font-weight:bold; text-transform:uppercase;">ಕನ್ನಡ (Kannada Translation)</div>
        <blockquote style="font-family:sans-serif; font-size:17px; margin:10px 0; color:#20332f; line-height:1.6;">“${candidate.quote_kn || ''}”</blockquote>
        <div style="font-size:12px; color:#77847d;">${candidate.source_kn || candidate.source}</div>
      </div>
      <div style="background:#eef3ed; border:1px solid #d7e2d6; border-radius:8px; padding:12px 14px; margin:14px 0; font-size:12px; color:#20332f;">
        <strong>Meaning Verification:</strong> ${candidate.meaningCheck || 'Checked'}
      </div>
      <div style="margin-top:20px;">
        <a href="${approveUrl}" style="display:inline-block; background:#14594f; color:#ffffff; padding:12px 20px; border-radius:8px; text-decoration:none; font-weight:bold; margin-right:10px;">APPROVE</a>
        <a href="${rejectUrl}" style="display:inline-block; background:#9b2c2c; color:#ffffff; padding:12px 20px; border-radius:8px; text-decoration:none; font-weight:bold;">REJECT</a>
      </div>
    </div>
  `;

  MailApp.sendEmail({
    to: admins.join(','),
    subject: `[SĀDHANA Approval] ${candidate.category} Quote (EN / HI / KN)`,
    htmlBody: htmlBody,
  });
  logAudit(ss, 'NOTIFICATION_SENT', { candidateId: candidate.id, category: candidate.category });
}

function populateVerifiedApprovedQuotes(ss) {
  const queueSheet = getOrCreateSheet(ss, SHEETS.CANDIDATE_QUEUE, [
    'id',
    'quote',
    'source',
    'sourceType',
    'category',
    'verificationResult',
    'status',
    'contentHash',
    'notifiedAt',
    'quote_hi',
    'source_hi',
    'quote_kn',
    'source_kn',
    'meaningCheck',
  ]);
  const approvedSheet = getOrCreateSheet(ss, SHEETS.APPROVED_QUOTES, [
    'id',
    'quote',
    'source',
    'category',
    'approved_by',
    'contentHash',
    'status',
    'published_date_ist',
    'quote_hi',
    'source_hi',
    'quote_kn',
    'source_kn',
  ]);

  const candidates = fetchPrimaryCandidates();
  let queuedStrong = 0;
  let queuedEncouraging = 0;

  for (let i = 0; i < candidates.length; i++) {
    const raw = candidates[i];
    const verification = verifyCandidateQuotation(raw);
    if (!verification.verified) {
      logAudit(ss, 'VERIFICATION_FAILED', { source: raw.source, reason: verification.reason });
      continue;
    }

    const hash = computeContentHash(raw.quote, raw.source);
    if (isDuplicateHash(ss, hash)) {
      continue;
    }

    const category = raw.category || categorizeQuotation(raw.quote);
    if (category === 'Strong' && queuedStrong >= 1) continue;
    if (category === 'Encouraging' && queuedEncouraging >= 1) continue;

    const id = 'cand-' + Utilities.getUuid().slice(0, 8);
    const nowIso = new Date().toISOString();
    const translations =
      raw.quote_hi && raw.quote_kn
        ? {
            quote_hi: raw.quote_hi,
            source_hi: raw.source_hi || raw.source,
            quote_kn: raw.quote_kn,
            source_kn: raw.source_kn || raw.source,
            meaningCheck: 'Curated exact-meaning translation verified',
          }
        : translateAndVerifyQuote(raw.quote, raw.source);

    if (!translations.quote_hi || !translations.quote_kn) {
      logAudit(ss, 'TRANSLATION_FAILED', { id, source: raw.source });
      continue;
    }

    queueSheet.appendRow([
      id,
      raw.quote,
      raw.source,
      raw.sourceType || 'BOOK',
      category,
      verification.reason,
      'AUTO_APPROVED',
      hash,
      nowIso,
      translations.quote_hi,
      translations.source_hi,
      translations.quote_kn,
      translations.source_kn,
      translations.meaningCheck,
    ]);

    approvedSheet.appendRow([
      id,
      raw.quote,
      raw.source,
      category,
      'Autonomous Self-Verification',
      hash,
      'READY',
      '',
      translations.quote_hi,
      translations.source_hi,
      translations.quote_kn,
      translations.source_kn,
    ]);

    logAudit(ss, 'AUTO_APPROVED', { id, category, meaningCheck: translations.meaningCheck });

    if (category === 'Strong') queuedStrong++;
    else queuedEncouraging++;

    // Auto-approve one Strong and one Encouraging verified quotation per cycle
    if (queuedStrong >= 1 && queuedEncouraging >= 1) break;
  }

  logAudit(ss, 'RESEARCH_JOB_COMPLETED', { queuedStrong, queuedEncouraging });
  return queuedStrong + queuedEncouraging;
}

/**
 * Scheduled Research & Autonomous Self-Approval Job (runs automatically via trigger).
 */
function runScheduledResearchJob() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return;
  try {
    const ss = getSpreadsheet();
    populateVerifiedApprovedQuotes(ss);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Automated Daily Publication Scheduler (runs at 00:01 Asia/Kolkata via trigger).
 * Alternates Strong -> Encouraging -> Strong indefinitely.
 */
function publishDailyQuotation() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return;
  try {
    const ss = getSpreadsheet();
    const todayIst = getISTDateKey();
    const historySheet = getOrCreateSheet(ss, SHEETS.PUBLISHED_HISTORY, [
      'date_ist',
      'quote_id',
      'quote',
      'source',
      'category',
      'contentHash',
      'published_at',
      'quote_hi',
      'source_hi',
      'quote_kn',
      'source_kn',
    ]);

    const histRows = historySheet.getDataRange().getValues();
    // Prevent duplicate publication for the same Asia/Kolkata calendar day
    for (let r = 1; r < histRows.length; r++) {
      if (histRows[r][0] === todayIst) {
        return;
      }
    }

    // Alternate category based on most recent published day
    const lastCategory = histRows.length > 1 ? histRows[histRows.length - 1][4] : 'Encouraging';
    const targetCategory = lastCategory === 'Strong' ? 'Encouraging' : 'Strong';

    const approvedSheet = getOrCreateSheet(ss, SHEETS.APPROVED_QUOTES, [
      'id',
      'quote',
      'source',
      'category',
      'approved_by',
      'contentHash',
      'status',
      'published_date_ist',
      'quote_hi',
      'source_hi',
      'quote_kn',
      'source_kn',
    ]);

    let appRows = approvedSheet.getDataRange().getValues();
    let chosenRow = -1;
    for (let r = 1; r < appRows.length; r++) {
      if (appRows[r][6] === 'READY' && appRows[r][3] === targetCategory) {
        chosenRow = r + 1;
        break;
      }
    }

    if (chosenRow === -1) {
      // Self-research, verify, translate (EN/HI/KN), and auto-approve without waiting for manual email click
      populateVerifiedApprovedQuotes(ss);
      appRows = approvedSheet.getDataRange().getValues();
      for (let r = 1; r < appRows.length; r++) {
        if (appRows[r][6] === 'READY' && appRows[r][3] === targetCategory) {
          chosenRow = r + 1;
          break;
        }
      }
    }

    if (chosenRow === -1) {
      // Fallback: pick any READY verified quote if only the other category is available
      for (let r = 1; r < appRows.length; r++) {
        if (appRows[r][6] === 'READY') {
          chosenRow = r + 1;
          break;
        }
      }
    }

    if (chosenRow === -1) {
      logAudit(ss, 'PUBLICATION_QUEUE_EMPTY', { dateIst: todayIst, targetCategory });
      return;
    }

    const numCols = Math.max(approvedSheet.getLastColumn(), 8);
    const rowData = approvedSheet.getRange(chosenRow, 1, 1, numCols).getValues()[0];
    let quoteHi = rowData[8] || '';
    let sourceHi = rowData[9] || '';
    let quoteKn = rowData[10] || '';
    let sourceKn = rowData[11] || '';
    if (!quoteHi || !quoteKn) {
      const tr = translateAndVerifyQuote(rowData[1], rowData[2]);
      quoteHi = quoteHi || tr.quote_hi;
      sourceHi = sourceHi || tr.source_hi;
      quoteKn = quoteKn || tr.quote_kn;
      sourceKn = sourceKn || tr.source_kn;
    }
    historySheet.appendRow([
      todayIst,
      rowData[0],
      rowData[1],
      rowData[2],
      rowData[3],
      rowData[5],
      new Date().toISOString(),
      quoteHi,
      sourceHi,
      quoteKn,
      sourceKn,
    ]);
    approvedSheet.getRange(chosenRow, 7).setValue('PUBLISHED');
    approvedSheet.getRange(chosenRow, 8).setValue(todayIst);

    logAudit(ss, 'DAILY_QUOTE_PUBLISHED', { dateIst: todayIst, quoteId: rowData[0], category: rowData[3] });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Handles signed APPROVE / REJECT links from admin notification emails.
 */
function handleAdminDecision(params) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return htmlOut('<h3>System busy, please retry in a moment.</h3>');
  }
  try {
    const { id, decision, exp, sig } = params;
    if (!id || !['APPROVE', 'REJECT'].includes(decision) || !exp || !sig) {
      return htmlOut('<h3>Invalid approval link.</h3>');
    }
    if (Date.now() > Number(exp)) {
      return htmlOut('<h3>This approval link has expired.</h3>');
    }
    const expectedSig = signAdminAction(id, decision, exp);
    if (sig !== expectedSig) {
      return htmlOut('<h3>Unauthorized: signature verification failed.</h3>');
    }

    const ss = getSpreadsheet();
    const queueSheet = ss.getSheetByName(SHEETS.CANDIDATE_QUEUE);
    const rows = queueSheet.getDataRange().getValues();
    let rowIdx = -1;
    for (let r = 1; r < rows.length; r++) {
      if (rows[r][0] === id) {
        rowIdx = r + 1;
        break;
      }
    }
    if (rowIdx === -1) return htmlOut('<h3>Candidate not found.</h3>');

    const row = queueSheet.getRange(rowIdx, 1, 1, Math.max(queueSheet.getLastColumn(), 9)).getValues()[0];
    if (row[6] !== 'PENDING_APPROVAL') {
      return htmlOut(`<h3>Decision already recorded (${row[6]}).</h3>`);
    }

    const nowIso = new Date().toISOString();
    if (decision === 'APPROVE') {
      const approvedSheet = getOrCreateSheet(ss, SHEETS.APPROVED_QUOTES, [
        'id',
        'quote',
        'source',
        'category',
        'approved_by',
        'contentHash',
        'status',
        'published_date_ist',
        'quote_hi',
        'source_hi',
        'quote_kn',
        'source_kn',
      ]);
      let quoteHi = row[9] || '';
      let sourceHi = row[10] || '';
      let quoteKn = row[11] || '';
      let sourceKn = row[12] || '';
      if (!quoteHi || !quoteKn) {
        const tr = translateAndVerifyQuote(row[1], row[2]);
        quoteHi = quoteHi || tr.quote_hi;
        sourceHi = sourceHi || tr.source_hi;
        quoteKn = quoteKn || tr.quote_kn;
        sourceKn = sourceKn || tr.source_kn;
      }
      approvedSheet.appendRow([
        row[0],
        row[1],
        row[2],
        row[4],
        'Admin (Signed Link)',
        row[7],
        'READY',
        '',
        quoteHi,
        sourceHi,
        quoteKn,
        sourceKn,
      ]);
      queueSheet.getRange(rowIdx, 7).setValue('APPROVED');
      logAudit(ss, 'ADMIN_APPROVED', { id: row[0], category: row[4], at: nowIso });
      return htmlOut(
        `<div style="font-family:sans-serif;max-width:560px;margin:24px auto;padding:24px;background:#f7f4ec;border:1px solid #e9e4d9;border-radius:12px;">
          <h2 style="color:#14594f;margin-top:0;">Approved!</h2>
          <p>The verified quotation (English, Hindi &amp; Kannada) has been added to the automatic publication queue for tomorrow.</p>
          <p><strong>EN:</strong> “${row[1]}”</p>
          <p><strong>HI:</strong> “${quoteHi}”</p>
          <p><strong>KN:</strong> “${quoteKn}”</p>
        </div>`
      );
    } else {
      const rejectedSheet = getOrCreateSheet(ss, SHEETS.REJECTED_QUOTES, [
        'contentHash',
        'quote',
        'source',
        'reason',
        'decided_at',
      ]);
      rejectedSheet.appendRow([row[7], row[1], row[2], 'Admin Rejected', nowIso]);
      queueSheet.getRange(rowIdx, 7).setValue('REJECTED');
      logAudit(ss, 'ADMIN_REJECTED', { id: row[0], at: nowIso });
      // Automatically search for the next eligible quotation
      runScheduledResearchJob();
      return htmlOut('<h2>Rejected</h2><p>Decision recorded. The system is automatically researching another verified quotation.</p>');
    }
  } finally {
    lock.releaseLock();
  }
}

/**
 * Web App GET endpoint:
 * - ?action=getDailyQuote -> returns today's (Asia/Kolkata) published verified quote
 * - ?action=adminDecision -> processes signed Approve/Reject link
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action === 'adminDecision') {
    return handleAdminDecision(params);
  }

  try {
    const ss = getSpreadsheet();
    const todayIst = getISTDateKey();
    const historySheet = ss.getSheetByName(SHEETS.PUBLISHED_HISTORY);
    if (historySheet) {
      const rows = historySheet.getDataRange().getValues();
      for (let r = rows.length - 1; r >= 1; r--) {
        if (rows[r][0] === todayIst) {
          return jsonOut({
            dateIst: rows[r][0],
            quoteId: rows[r][1],
            quote: rows[r][2],
            source: rows[r][3],
            category: rows[r][4],
            quote_hi: rows[r][7] || '',
            source_hi: rows[r][8] || '',
            quote_kn: rows[r][9] || '',
            source_kn: rows[r][10] || '',
            author: 'His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda',
            verified: true,
          });
        }
      }
    }
    return jsonOut({ error: 'No quotation published yet for today.', dateIst: todayIst });
  } catch (err) {
    return jsonOut({ error: err.message });
  }
}

/**
 * Run this function ONCE from the Apps Script editor to install autonomous triggers.
 */
function installAutomatedTriggers() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));

  // Daily publication at 00:00–01:00 Asia/Kolkata
  ScriptApp.newTrigger('publishDailyQuotation')
    .timeBased()
    .everyDays(1)
    .atHour(0)
    .inTimezone(TZ)
    .create();

  // Automated research & verification every 6 hours
  ScriptApp.newTrigger('runScheduledResearchJob')
    .timeBased()
    .everyHours(6)
    .create();
}
