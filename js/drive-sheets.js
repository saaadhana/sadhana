import { CONFIG } from './config.js';
import { AuthError } from './auth.js';

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

export const PROFILE_HEADERS = [
  'display_name',
  'email',
  'google_sub',
  'timezone',
  'japa_target',
  'hearing_target_min',
  'reading_target_min',
  'service_target_min',
  'created_at',
  'updated_at',
  'deity_target_min',
];

export const SADHANA_HEADERS = [
  'date_ist',
  'japa_rounds',
  'japa_target',
  'hearing_min',
  'hearing_subject',
  'hearing_notes',
  'reading_min',
  'reading_book',
  'reading_chapters',
  'reading_notes',
  'service_type',
  'service_min',
  'service_desc',
  'arati_attended',
  'arati_type',
  'arati_notes',
  'deity_activities',
  'deity_completed',
  'deity_notes',
  'daily_score_pct',
  'updated_at',
];

/**
 * Authenticated JSON fetch helper (never uses no-cors).
 */
async function googleFetch(url, accessToken, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new AuthError('Your Google session expired. Please reconnect your Google account.', 'TOKEN_EXPIRED');
  }

  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    const msg = json?.error?.message || `Google API error (${res.status})`;
    throw new Error(msg);
  }
  return json;
}

/**
 * Searches the devotee's own Google Drive (within drive.file scope) for their
 * personal SADHANA spreadsheet.
 */
export async function findPersonalSpreadsheet(accessToken, user) {
  const titleEscaped = CONFIG.PERSONAL_SHEET_TITLE.replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `name='${titleEscaped}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`
  );
  const fields = encodeURIComponent('files(id,name,owners(emailAddress,me),appProperties)');
  const data = await googleFetch(`${DRIVE_API}?q=${q}&fields=${fields}&spaces=drive`, accessToken);

  const files = data.files || [];
  // Verify ownership isolation: match appProperties.sadhanaOwnerSub or owner.me
  const owned = files.find((f) => {
    if (f.appProperties?.sadhanaOwnerSub) {
      return f.appProperties.sadhanaOwnerSub === user.sub;
    }
    return Array.isArray(f.owners) && f.owners.some((o) => o.me || o.emailAddress === user.email);
  });

  return owned || null;
}

/**
 * Verifies that a spreadsheetId belongs to the currently authenticated devotee.
 */
export async function verifySpreadsheetOwnership(accessToken, spreadsheetId, user) {
  const fields = encodeURIComponent('id,name,trashed,owners(emailAddress,me),appProperties');
  const file = await googleFetch(`${DRIVE_API}/${encodeURIComponent(spreadsheetId)}?fields=${fields}`, accessToken);
  if (file.trashed) {
    throw new Error('Your personal SADHANA spreadsheet is in the Google Drive Trash.');
  }
  const subMatches = !file.appProperties?.sadhanaOwnerSub || file.appProperties.sadhanaOwnerSub === user.sub;
  const ownerMatches = Array.isArray(file.owners) && file.owners.some((o) => o.me || o.emailAddress === user.email);
  if (!subMatches || !ownerMatches) {
    throw new AuthError('Spreadsheet ownership verification failed for this Google account.', 'OWNERSHIP_MISMATCH');
  }
  return file;
}

/**
 * Creates a brand-new personal SADHANA Google Sheet in the devotee's own Drive
 * and initializes headers + profile.
 */
export async function createPersonalSpreadsheet(accessToken, user, profile) {
  const created = await googleFetch(SHEETS_API, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: CONFIG.PERSONAL_SHEET_TITLE,
        timeZone: CONFIG.TIMEZONE,
      },
      sheets: [
        { properties: { title: 'Profile_Settings', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'Daily_Sadhana', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'App_Metadata', gridProperties: { frozenRowCount: 1 } } },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;

  // Tag Drive file with owner sub for strict account isolation
  await googleFetch(`${DRIVE_API}/${encodeURIComponent(spreadsheetId)}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({
      appProperties: {
        sadhanaApp: 'sadhana-v1',
        sadhanaOwnerSub: user.sub,
      },
    }),
  });

  const now = new Date().toISOString();
  const profileRow = [
    profile.displayName || user.name,
    user.email,
    user.sub,
    CONFIG.TIMEZONE,
    String(profile.japaTarget ?? 16),
    String(profile.hearingTargetMin ?? 30),
    String(profile.readingTargetMin ?? 30),
    String(profile.serviceTargetMin ?? 60),
    now,
    now,
    String(profile.deityTargetMin ?? 20),
  ];

  // Batch write initial headers and profile row
  await googleFetch(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: 'Profile_Settings!A1:K2', values: [PROFILE_HEADERS, profileRow] },
        { range: 'Daily_Sadhana!A1:U1', values: [SADHANA_HEADERS] },
        {
          range: 'App_Metadata!A1:B3',
          values: [
            ['key', 'value'],
            ['schema_version', '1.0.0'],
            ['app_id', 'sadhana-v1'],
          ],
        },
      ],
    }),
  });

  return spreadsheetId;
}

/**
 * Reads Profile_Settings from the devotee's personal Google Sheet.
 */
export async function readPersonalProfile(accessToken, spreadsheetId) {
  const res = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent('Profile_Settings!A2:K2')}`,
    accessToken
  );
  const row = res.values?.[0];
  if (!row) return null;
  return {
    displayName: row[0] || '',
    email: row[1] || '',
    googleSub: row[2] || '',
    timezone: row[3] || CONFIG.TIMEZONE,
    japaTarget: Number(row[4]) || 16,
    hearingTargetMin: Number(row[5]) || 30,
    readingTargetMin: Number(row[6]) || 30,
    serviceTargetMin: Number(row[7]) || 60,
    createdAt: row[8] || '',
    updatedAt: row[9] || '',
    deityTargetMin: Number(row[10]) || 20,
  };
}

/**
 * Updates Profile_Settings in the devotee's personal Google Sheet.
 */
export async function writePersonalProfile(accessToken, spreadsheetId, user, profile) {
  const now = new Date().toISOString();
  const row = [
    profile.displayName || user.name,
    user.email,
    user.sub,
    CONFIG.TIMEZONE,
    String(profile.japaTarget ?? 16),
    String(profile.hearingTargetMin ?? 30),
    String(profile.readingTargetMin ?? 30),
    String(profile.serviceTargetMin ?? 60),
    profile.createdAt || now,
    now,
    String(profile.deityTargetMin ?? 20),
  ];
  await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent('Profile_Settings!A2:K2')}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [row] }),
    }
  );
}

/**
 * Reads all Daily_Sadhana entries from the devotee's personal Google Sheet.
 */
export async function readAllSadhanaEntries(accessToken, spreadsheetId) {
  const res = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent('Daily_Sadhana!A2:U')}`,
    accessToken
  );
  const rows = res.values || [];
  return rows
    .filter((r) => r[0])
    .map((r, idx) => ({
      _rowNumber: idx + 2,
      dateIst: r[0],
      japaRounds: Number(r[1]) || 0,
      japaTarget: Number(r[2]) || 16,
      hearingMin: Number(r[3]) || 0,
      hearingSubject: r[4] || '',
      hearingNotes: r[5] || '',
      readingMin: Number(r[6]) || 0,
      readingBook: r[7] || '',
      readingChapters: r[8] || '',
      readingNotes: r[9] || '',
      serviceType: r[10] || '',
      serviceMin: Number(r[11]) || 0,
      serviceDesc: r[12] || '',
      aratiAttended: r[13] === 'true' || r[13] === 'TRUE' || r[13] === 'Yes',
      aratiType: r[14] || '',
      aratiNotes: r[15] || '',
      deityActivities: r[16] || '',
      deityCompleted: r[17] === 'true' || r[17] === 'TRUE' || r[17] === 'Yes',
      deityNotes: r[18] || '',
      dailyScorePct: Number(r[19]) || 0,
      updatedAt: r[20] || '',
    }));
}

/**
 * Converts a normalized entry object to a 21-column row array.
 */
export function entryToRow(entry) {
  return [
    entry.dateIst,
    String(entry.japaRounds ?? 0),
    String(entry.japaTarget ?? 16),
    String(entry.hearingMin ?? 0),
    entry.hearingSubject || '',
    entry.hearingNotes || '',
    String(entry.readingMin ?? 0),
    entry.readingBook || '',
    entry.readingChapters || '',
    entry.readingNotes || '',
    entry.serviceType || '',
    String(entry.serviceMin ?? 0),
    entry.serviceDesc || '',
    entry.aratiAttended ? 'TRUE' : 'FALSE',
    entry.aratiType || '',
    entry.aratiNotes || '',
    entry.deityActivities || '',
    entry.deityCompleted ? 'TRUE' : 'FALSE',
    entry.deityNotes || '',
    String(entry.dailyScorePct ?? 0),
    entry.updatedAt || new Date().toISOString(),
  ];
}

/**
 * Upserts a Daily_Sadhana entry with duplicate-entry protection by `date_ist`.
 * If a row for `entry.dateIst` already exists, updates it in-place; otherwise appends.
 */
export async function upsertSadhanaEntry(accessToken, spreadsheetId, entry) {
  const existing = await readAllSadhanaEntries(accessToken, spreadsheetId);
  const match = existing.find((e) => e.dateIst === entry.dateIst);
  const rowValues = [entryToRow({ ...entry, updatedAt: new Date().toISOString() })];

  if (match) {
    const range = `Daily_Sadhana!A${match._rowNumber}:U${match._rowNumber}`;
    await googleFetch(
      `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: rowValues }),
      }
    );
    return { action: 'updated', rowNumber: match._rowNumber };
  }

  await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent('Daily_Sadhana!A:U')}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: rowValues }),
    }
  );
  return { action: 'appended' };
}
