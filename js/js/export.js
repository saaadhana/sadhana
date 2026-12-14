import { SADHANA_HEADERS, entryToRow } from './drive-sheets.js';

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function entriesToCsv(entries) {
  const headerLine = SADHANA_HEADERS.map(escapeCsvCell).join(',');
  const rows = (entries || []).map((e) => entryToRow(e).map(escapeCsvCell).join(','));
  return [headerLine, ...rows].join('\r\n');
}

export function triggerFileDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportSadhanaCsv(entries, filename = 'sadhana-export.csv') {
  const csv = entriesToCsv(entries);
  triggerFileDownload(filename, csv, 'text/csv;charset=utf-8;');
}

export function exportSadhanaJson(entries, profile, filename = 'sadhana-export.json') {
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'SADHANA',
    timezone: 'Asia/Kolkata',
    profile: {
      displayName: profile?.displayName || '',
      japaTarget: profile?.japaTarget || 16,
      hearingTargetMin: profile?.hearingTargetMin || 30,
      readingTargetMin: profile?.readingTargetMin || 30,
      serviceTargetMin: profile?.serviceTargetMin || 60,
    },
    entries: entries || [],
  };
  triggerFileDownload(filename, JSON.stringify(payload, null, 2), 'application/json');
}
