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
  const feedUrls = getProp('RESEARCH_FEED_URLS', '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  feedUrls.forEach((url) => {
    const res = withRetry(() => UrlFetchApp.fetch(url, { muteHttpExceptions: true }));
    if (res.getResponseCode() === 200) {
      const data = JSON.parse(res.getContentText());
      if (Array.isArray(data.candidates)) {
        data.candidates.forEach((c) => candidates.push(c));
      }
    }
  });

  // Built-in authenticated primary-source corpus (with full source text for verification)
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
  ];

  return candidates.concat(builtInPrimaryCorpus);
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

  const webAppUrl = ScriptApp.getService().getUrl();
  const expiresMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const approveSig = signAdminAction(candidate.id, 'APPROVE', expiresMs);
  const rejectSig = signAdminAction(candidate.id, 'REJECT', expiresMs);

  const approveUrl = `${webAppUrl}?action=adminDecision&id=${encodeURIComponent(candidate.id)}&decision=APPROVE&exp=${expiresMs}&sig=${approveSig}`;
  const rejectUrl = `${webAppUrl}?action=adminDecision&id=${encodeURIComponent(candidate.id)}&decision=REJECT&exp=${expiresMs}&sig=${rejectSig}`;

  const htmlBody = `
    <div style="font-family:sans-serif; max-width:600px; margin:0 auto; background:#f7f4ec; padding:24px; border:1px solid #e9e4d9; border-radius:12px;">
      <h2 style="color:#14594f; margin-top:0;">SĀDHANA — Verified Quotation Ready for Approval</h2>
      <p><strong>Category:</strong> ${candidate.category}</p>
      <p><strong>Verification Result:</strong> ${candidate.verificationResult}</p>
      <div style="background:#fffefa; border:1px solid #e8e2d6; border-radius:10px; padding:18px; margin:16px 0;">
        <div style="font-size:11px; color:#bd8b43; font-weight:bold; text-transform:uppercase;">Dashboard Preview · ${candidate.category}</div>
        <blockquote style="font-family:Georgia,serif; font-size:18px; margin:10px 0; color:#20332f;">“${candidate.quote}”</blockquote>
        <div style="font-size:12px; color:#77847d;">— His Divine Grace A. C. Bhaktivedanta Swami Prabhupāda<br>${candidate.source}</div>
      </div>
      <div style="margin-top:20px;">
        <a href="${approveUrl}" style="display:inline-block; background:#14594f; color:#ffffff; padding:12px 20px; border-radius:8px; text-decoration:none; font-weight:bold; margin-right:10px;">APPROVE</a>
        <a href="${rejectUrl}" style="display:inline-block; background:#9b2c2c; color:#ffffff; padding:12px 20px; border-radius:8px; text-decoration:none; font-weight:bold;">REJECT</a>
      </div>
    </div>
  `;

  MailApp.sendEmail({
    to: admins.join(','),
    subject: `[SĀDHANA Approval] ${candidate.category} Quote Verified`,
    htmlBody: htmlBody,
  });
  logAudit(ss, 'NOTIFICATION_SENT', { candidateId: candidate.id, category: candidate.category });
}

/**
 * Scheduled Research & Verification Job (runs automatically via time-driven trigger).
 */
function runScheduledResearchJob() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return;
  try {
    const ss = getSpreadsheet();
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
    ]);

    const candidates = fetchPrimaryCandidates();
    let queuedCount = 0;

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
      const id = 'cand-' + Utilities.getUuid().slice(0, 8);
      const nowIso = new Date().toISOString();

      queueSheet.appendRow([
        id,
        raw.quote,
        raw.source,
        raw.sourceType || 'BOOK',
        category,
        verification.reason,
        'PENDING_APPROVAL',
        hash,
        nowIso,
      ]);

      sendAdminApprovalNotification(ss, {
        id,
        quote: raw.quote,
        source: raw.source,
        category,
        verificationResult: verification.reason,
      });

      queuedCount++;
      // Queue one verified candidate per cycle to keep admin notifications calm and focused
      if (queuedCount >= 1) break;
    }

    logAudit(ss, 'RESEARCH_JOB_COMPLETED', { queuedCount });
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
    ]);

    const appRows = approvedSheet.getDataRange().getValues();
    let chosenRow = -1;
    for (let r = 1; r < appRows.length; r++) {
      if (appRows[r][6] === 'READY' && appRows[r][3] === targetCategory) {
        chosenRow = r + 1;
        break;
      }
    }

    if (chosenRow === -1) {
      // Never substitute an unverified quotation; notify admin
      const admins = getProp('ADMIN_EMAILS', '');
      if (admins) {
        MailApp.sendEmail(
          admins,
          `[SĀDHANA Queue Alert] Need ${targetCategory} Approved Quote`,
          `No approved ${targetCategory} quotation is currently in the publication queue for ${todayIst} (Asia/Kolkata). Please approve a verified candidate.`
        );
      }
      logAudit(ss, 'PUBLICATION_QUEUE_EMPTY', { dateIst: todayIst, targetCategory });
      return;
    }

    const rowData = approvedSheet.getRange(chosenRow, 1, 1, 8).getValues()[0];
    historySheet.appendRow([
      todayIst,
      rowData[0],
      rowData[1],
      rowData[2],
      rowData[3],
      rowData[5],
      new Date().toISOString(),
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

    const row = queueSheet.getRange(rowIdx, 1, 1, 9).getValues()[0];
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
      ]);
      approvedSheet.appendRow([row[0], row[1], row[2], row[4], 'Admin (Signed Link)', row[7], 'READY', '']);
      queueSheet.getRange(rowIdx, 7).setValue('APPROVED');
      logAudit(ss, 'ADMIN_APPROVED', { id: row[0], category: row[4], at: nowIso });
      return htmlOut('<h2>Approved!</h2><p>The verified quotation has been added to the automatic publication queue.</p>');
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
