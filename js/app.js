import {
  loadSavedSession,
  saveSession,
  clearSession,
  getValidAccessToken,
  signInWithGoogle,
  AuthError,
} from './auth.js';
import {
  findPersonalSpreadsheet,
  verifySpreadsheetOwnership,
  createPersonalSpreadsheet,
  readPersonalProfile,
  writePersonalProfile,
  readAllSadhanaEntries,
} from './drive-sheets.js';
import { saveSadhanaEntry, computeDailyScorePct } from './sadhana-store.js';
import { fetchPublishedDailyQuote, selectDailyPrabhupadaPhoto } from './wisdom-client.js';
import { getISTDateKey, getMonthKey } from './timezone.js';
import { calculateStreak, computeWeeklyAnalytics, computeMonthlyAnalytics } from './analytics.js';
import { generateCompanionFeedback } from './companion.js';
import { exportSadhanaCsv, exportSadhanaJson } from './export.js';

const LOCAL_PREFIX = 'sadhana-local-v1-';

const state = {
  session: null,
  accessToken: null,
  profile: {
    displayName: 'Devotee',
    japaTarget: 16,
    hearingTargetMin: 30,
    readingTargetMin: 30,
    deityTargetMin: 20,
    serviceTargetMin: 60,
  },
  entries: [],
};

const el = (id) => document.getElementById(id);

function cacheUserData(sub, profile, entries) {
  if (!sub) return;
  try {
    localStorage.setItem(`${LOCAL_PREFIX}cache_${sub}`, JSON.stringify({ profile, entries }));
  } catch { /* ignore quota */ }
}

function loadCachedUserData(sub) {
  if (!sub) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}cache_${sub}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function loadLocalEntries() {
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}entries`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalEntries(entries) {
  localStorage.setItem(`${LOCAL_PREFIX}entries`, JSON.stringify(entries));
}

function loadLocalProfile() {
  try {
    const raw = localStorage.getItem(`${LOCAL_PREFIX}profile`);
    return raw ? { ...state.profile, ...JSON.parse(raw) } : state.profile;
  } catch {
    return state.profile;
  }
}

function saveLocalProfile(profile) {
  localStorage.setItem(`${LOCAL_PREFIX}profile`, JSON.stringify(profile));
}

function updateDateLabels() {
  const now = new Date();
  el('todayDate').textContent = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);
  el('practiceDate').textContent = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
  })
    .format(now)
    .toUpperCase();
}

function getFormValues() {
  return {
    dateIst: getISTDateKey(),
    japaRounds: Number(el('japa').value) || 0,
    japaTarget: state.profile.japaTarget || 16,
    hearingMin: Number(el('hearing').value) || 0,
    hearingSubject: el('hearingNote').value.trim(),
    readingMin: Number(el('reading').value) || 0,
    readingBook: el('readingNote').value.trim(),
    serviceMin: Number(el('service').value) || 0,
    serviceType: el('serviceNote').value.trim(),
    aratiAttended: Boolean(el('arati').checked),
    deityCompleted: Boolean(el('deity').checked),
  };
}

function setFormValues(entry) {
  if (!entry) return;
  el('japa').value = entry.japaRounds || '';
  el('hearing').value = entry.hearingMin || '';
  el('hearingNote').value = entry.hearingSubject || '';
  el('reading').value = entry.readingMin || '';
  el('readingNote').value = entry.readingBook || '';
  el('service').value = entry.serviceMin || '';
  el('serviceNote').value = entry.serviceType || '';
  el('arati').checked = Boolean(entry.aratiAttended);
  el('deity').checked = Boolean(entry.deityCompleted);
  updateLiveSummary();
}

function updateLiveSummary() {
  const v = getFormValues();
  const minutes = v.hearingMin + v.readingMin + v.serviceMin;
  const completed = [
    v.japaRounds > 0,
    v.hearingMin > 0,
    v.readingMin > 0,
    v.serviceMin > 0,
    v.aratiAttended,
    v.deityCompleted,
  ].filter(Boolean).length;

  el('summaryRounds').textContent = v.japaRounds;
  el('summaryMinutes').textContent = minutes;
  el('summaryCompleted').textContent = `${completed}/6`;

  const fb = generateCompanionFeedback(v, state.entries, state.profile);
  el('companionText').textContent = fb.message;
}

function renderProgressAndAccount() {
  const todayIst = getISTDateKey();
  const streak = calculateStreak(state.entries, todayIst);
  el('streakDays').textContent = `${streak} ${streak === 1 ? 'day' : 'days'}`;

  // Weekly bars
  const weekly = computeWeeklyAnalytics(state.entries, state.profile, todayIst);
  const barsEl = el('weeklyBars');
  const daysEl = el('weeklyDays');
  if (barsEl && daysEl) {
    barsEl.innerHTML = weekly.days
      .map((d) => `<i style="height:${Math.max(8, d.scorePct)}%" title="${d.dateIst}: ${d.japaRounds} rounds (${d.scorePct}%)"></i>`)
      .join('');
    daysEl.innerHTML = weekly.days.map((d) => `<span>${d.label.charAt(0)}</span>`).join('');
  }
  el('weeklySummaryText').textContent = `${weekly.totalRounds} Japa rounds · ${weekly.totalReadingMin + weekly.totalHearingMin} min hearing & reading · ${weekly.activeDays}/7 active days`;

  // Monthly view
  const monthly = computeMonthlyAnalytics(state.entries, state.profile, getMonthKey(todayIst));
  el('monthlyDaysCount').textContent = monthly.totalDaysLogged;
  el('monthlyTotalsText').textContent = `${monthly.totalRounds} total rounds · Avg ${monthly.avgRounds}/day · ${monthly.aratiDays} Ārati days`;

  // Recent activity
  const histEl = el('recentHistoryContainer');
  if (state.entries.length === 0) {
    histEl.innerHTML = '<p class="muted">No saved daily entries yet. Record today’s sādhana on the Dashboard.</p>';
  } else {
    const recent = [...state.entries].slice(-10).reverse();
    histEl.innerHTML = `
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead>
            <tr style="border-bottom:1px solid #e9e4d9; text-align:left; color:#77847d;">
              <th style="padding:8px 6px;">Date (IST)</th>
              <th style="padding:8px 6px;">Japa</th>
              <th style="padding:8px 6px;">Hearing</th>
              <th style="padding:8px 6px;">Reading</th>
              <th style="padding:8px 6px;">Service</th>
              <th style="padding:8px 6px;">Score</th>
            </tr>
          </thead>
          <tbody>
            ${recent
              .map(
                (e) => `
              <tr style="border-bottom:1px solid #f2ede2;">
                <td style="padding:8px 6px; white-space:nowrap;">${e.dateIst}</td>
                <td style="padding:8px 6px;">${e.japaRounds} rounds</td>
                <td style="padding:8px 6px;">${e.hearingMin} min</td>
                <td style="padding:8px 6px;">${e.readingMin} min</td>
                <td style="padding:8px 6px;">${e.serviceMin} min</td>
                <td style="padding:8px 6px; font-weight:600; color:#14594f;">${e.dailyScorePct || 0}%</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
  }

  // Sidebar & Settings account UI
  const name = state.profile.displayName || state.session?.user?.name || 'Devotee';
  el('sidebarName').textContent = name;
  el('sidebarAvatar').textContent = name.charAt(0).toUpperCase();
  el('prefName').value = name;
  el('prefJapaTarget').value = state.profile.japaTarget || 16;
  el('prefReadingTarget').value = state.profile.readingTargetMin || 30;
  el('prefHearingTarget').value = state.profile.hearingTargetMin || 30;
  el('prefDeityTarget').value = state.profile.deityTargetMin || 20;
  el('prefServiceTarget').value = state.profile.serviceTargetMin || 60;

  if (state.session && !state.session.isDemo && state.session.spreadsheetId) {
    el('sidebarMode').textContent = 'Synced';
    el('accountStatusText').textContent = `Signed in as ${state.session.user.email}. Your journal is saved in your own Google Drive.`;
    const link = el('linkPersonalSheet');
    link.href = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(state.session.spreadsheetId)}/edit`;
    link.style.display = 'inline-block';
    el('btnSignOut').style.display = 'inline-block';
    el('btnConnectGoogle').textContent = 'Switch Google account';
    el('saveMessage').textContent = 'Synced with your personal Google Sheet.';
  } else {
    el('sidebarMode').textContent = 'This device';
    el('accountStatusText').textContent = 'Not signed in. Entries are saved on this device until you connect your Google account.';
    el('linkPersonalSheet').style.display = 'none';
    el('btnSignOut').style.display = 'none';
    el('btnConnectGoogle').textContent = 'Sign in with Google';
  }
}

async function loadDailyQuote() {
  const photoEl = el('prabhupadaPhoto');
  if (photoEl) {
    photoEl.src = selectDailyPrabhupadaPhoto();
  }
  const q = await fetchPublishedDailyQuote();
  el('dailyQuote').textContent = q.quote;
  el('quoteSource').textContent = q.source;
  const typeEl = el('quoteType');
  if (typeEl) {
    typeEl.textContent = q.category.toUpperCase();
    typeEl.dataset.category = q.category.toLowerCase();
  }
}

async function connectGoogleAccount() {
  try {
    el('accountStatusText').textContent = 'Connecting to Google...';
    const { accessToken, user } = await signInWithGoogle({ prompt: 'consent' });
    state.accessToken = accessToken;

    let file = await findPersonalSpreadsheet(accessToken, user);
    if (!file) {
      // New devotee: show Onboarding screen first to collect Name & Daily Targets!
      state.session = { isDemo: false, user, spreadsheetId: null, onboarded: false };
      el('onboardName').value = user.name || '';
      el('authGate').style.display = 'none';
      el('appShell').style.display = 'none';
      el('onboardingGate').style.display = 'flex';
      return;
    }

    const spreadsheetId = file.id;
    await verifySpreadsheetOwnership(accessToken, spreadsheetId, user);

    const session = { isDemo: false, user, spreadsheetId, onboarded: true };
    saveSession(session);
    state.session = session;

    const [profile, entries] = await Promise.all([
      readPersonalProfile(accessToken, spreadsheetId),
      readAllSadhanaEntries(accessToken, spreadsheetId),
    ]);
    if (profile) state.profile = profile;
    state.entries = entries.sort((a, b) => a.dateIst.localeCompare(b.dateIst));
    cacheUserData(user.sub, state.profile, state.entries);
    if (el('reconnectBanner')) el('reconnectBanner').style.display = 'none';

    const todayEntry = state.entries.find((e) => e.dateIst === getISTDateKey());
    if (todayEntry) setFormValues(todayEntry);
    renderProgressAndAccount();
    el('saveMessage').textContent = 'Synced with your personal Google Sheet.';
  } catch (err) {
    el('accountStatusText').textContent = err.message || 'Could not connect Google account.';
  }
}

function bindEvents() {
  const navButtons = document.querySelectorAll('[data-view]');
  const views = {
    dashboard: el('dashboardView'),
    progress: el('progressView'),
    settings: el('settingsView'),
  };
  const sectionName = el('currentSection');

  navButtons.forEach((btn) =>
    btn.addEventListener('click', () => {
      const target = btn.dataset.view;
      Object.entries(views).forEach(([name, node]) => node.classList.toggle('active-view', name === target));
      document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === target));
      if (sectionName) {
        sectionName.textContent = target === 'progress' ? 'Progress & Insights' : target[0].toUpperCase() + target.slice(1);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    })
  );

  ['japa', 'hearing', 'hearingNote', 'reading', 'readingNote', 'service', 'serviceNote', 'arati', 'deity'].forEach((id) =>
    el(id).addEventListener('input', updateLiveSummary)
  );

  document.querySelectorAll('[data-japa-step]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const input = el('japa');
      const next = Math.max(0, Math.min(192, (Number(input.value) || 0) + Number(btn.dataset.japaStep)));
      input.value = next;
      updateLiveSummary();
    })
  );

  el('btnQuickSync')?.addEventListener('click', async () => {
    await connectGoogleAccount();
  });

  el('sadhanaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = el('saveSadhanaBtn');
    const msg = el('saveMessage');
    btn.disabled = true;
    msg.textContent = 'Saving...';

    try {
      const entry = getFormValues();
      if (state.session && !state.session.isDemo && state.session.spreadsheetId) {
        let token = getValidAccessToken();
        if (!token) {
          const authRes = await signInWithGoogle({ prompt: '', loginHint: state.session.user.email });
          token = authRes.accessToken;
        }
        const res = await saveSadhanaEntry({
          isDemo: false,
          accessToken: token,
          spreadsheetId: state.session.spreadsheetId,
          entry,
          profile: state.profile,
          currentEntries: state.entries,
        });
        state.entries = res.entries;
        cacheUserData(state.session.user?.sub, state.profile, state.entries);
        msg.className = 'save-message success';
        msg.textContent = `✓ Saved to your personal Google Sheet (${entry.dateIst} IST).`;
      } else {
        entry.dailyScorePct = computeDailyScorePct(entry, state.profile);
        const list = [...state.entries];
        const idx = list.findIndex((x) => x.dateIst === entry.dateIst);
        if (idx >= 0) list[idx] = entry;
        else list.push(entry);
        list.sort((a, b) => a.dateIst.localeCompare(b.dateIst));
        state.entries = list;
        saveLocalEntries(list);
        msg.textContent = `Saved in this browser (${entry.dateIst} IST). Connect Google in Settings for Drive sync.`;
      }
      renderProgressAndAccount();
    } catch (err) {
      msg.textContent = err instanceof AuthError ? err.message : `Save failed: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });

  el('btnConnectGoogle').addEventListener('click', connectGoogleAccount);
  el('btnGateSignIn')?.addEventListener('click', async () => {
    const btn = el('btnGateSignIn');
    const errEl = el('authGateError');
    if (errEl) errEl.style.display = 'none';
    btn.disabled = true;
    await connectGoogleAccount();
    btn.disabled = false;
    if (state.session && !state.session.isDemo && state.session.onboarded) {
      el('authGate').style.display = 'none';
      el('appShell').style.display = 'flex';
    } else if (!state.session && errEl) {
      errEl.textContent = el('accountStatusText').textContent;
      errEl.style.display = 'block';
    }
  });
  el('onboardingForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = el('btnCompleteOnboarding');
    const errEl = el('onboardingError');
    errEl.style.display = 'none';
    btn.disabled = true;
    btn.textContent = 'Creating your personal Google Sheet...';
    try {
      const token = getValidAccessToken() || state.accessToken;
      const profile = {
        displayName: el('onboardName').value.trim() || state.session.user.name,
        japaTarget: Math.max(1, Number(el('onboardJapa').value) || 16),
        readingTargetMin: Math.max(5, Number(el('onboardReading').value) || 30),
        hearingTargetMin: Math.max(5, Number(el('onboardHearing').value) || 30),
        deityTargetMin: Math.max(5, Number(el('onboardDeity').value) || 20),
        serviceTargetMin: Math.max(5, Number(el('onboardService').value) || 60),
      };
      const spreadsheetId = await createPersonalSpreadsheet(token, state.session.user, profile);
      const session = { isDemo: false, user: state.session.user, spreadsheetId, onboarded: true };
      saveSession(session);
      state.session = session;
      state.profile = profile;
      state.entries = [];
      cacheUserData(session.user.sub, profile, []);
      el('onboardingGate').style.display = 'none';
      el('appShell').style.display = 'flex';
      renderProgressAndAccount();
    } catch (err) {
      errEl.textContent = err.message || 'Could not save preferences.';
      errEl.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save & Enter My Sādhana →';
    }
  });
  el('btnSignOut').addEventListener('click', () => {
    clearSession();
    state.session = null;
    state.accessToken = null;
    state.entries = loadLocalEntries();
    renderProgressAndAccount();
    el('appShell').style.display = 'none';
    el('authGate').style.display = 'flex';
  });

  el('btnSaveSettings').addEventListener('click', async () => {
    const updated = {
      ...state.profile,
      displayName: el('prefName').value.trim() || 'Devotee',
      japaTarget: Math.max(1, Number(el('prefJapaTarget').value) || 16),
      readingTargetMin: Math.max(5, Number(el('prefReadingTarget').value) || 30),
      hearingTargetMin: Math.max(5, Number(el('prefHearingTarget').value) || 30),
      deityTargetMin: Math.max(5, Number(el('prefDeityTarget').value) || 20),
      serviceTargetMin: Math.max(5, Number(el('prefServiceTarget').value) || 60),
    };
    state.profile = updated;
    const statusEl = el('settingsSaveStatus');
    if (state.session && !state.session.isDemo && state.session.spreadsheetId) {
      try {
        const token = getValidAccessToken() || (await signInWithGoogle({ prompt: '', loginHint: state.session.user.email })).accessToken;
        await writePersonalProfile(token, state.session.spreadsheetId, state.session.user, updated);
        if (statusEl) statusEl.textContent = 'Preferences saved to your Google Sheet.';
      } catch (err) {
        el('accountStatusText').textContent = err.message;
      }
    } else {
      saveLocalProfile(updated);
      if (statusEl) statusEl.textContent = 'Preferences saved in this browser.';
    }
    renderProgressAndAccount();
  });

  el('btnExportCsv').addEventListener('click', () => exportSadhanaCsv(state.entries, `sadhana-${getISTDateKey()}.csv`));
  el('btnExportJson').addEventListener('click', () => exportSadhanaJson(state.entries, state.profile, `sadhana-${getISTDateKey()}.json`));
}

async function init() {
  updateDateLabels();
  bindEvents();
  await loadDailyQuote();

  const saved = loadSavedSession();
  if (saved && !saved.isDemo && saved.spreadsheetId) {
    state.session = saved;
    el('authGate').style.display = 'none';
    el('appShell').style.display = 'flex';
    const token = getValidAccessToken();
    if (token) {
      try {
        await verifySpreadsheetOwnership(token, saved.spreadsheetId, saved.user);
        const [profile, entries] = await Promise.all([
          readPersonalProfile(token, saved.spreadsheetId),
          readAllSadhanaEntries(token, saved.spreadsheetId),
        ]);
        if (profile) state.profile = profile;
        state.entries = entries.sort((a, b) => a.dateIst.localeCompare(b.dateIst));
        cacheUserData(saved.user?.sub, state.profile, state.entries);
      } catch {
        const cached = loadCachedUserData(saved.user?.sub);
        if (cached) {
          if (cached.profile) state.profile = cached.profile;
          state.entries = cached.entries || [];
        }
        if (el('reconnectBanner')) el('reconnectBanner').style.display = 'flex';
      }
    } else {
      const cached = loadCachedUserData(saved.user?.sub);
      if (cached) {
        if (cached.profile) state.profile = cached.profile;
        state.entries = cached.entries || [];
      }
      if (el('reconnectBanner')) el('reconnectBanner').style.display = 'flex';
    }
  } else {
    el('appShell').style.display = 'none';
    el('authGate').style.display = 'flex';
  }

  const todayEntry = state.entries.find((e) => e.dateIst === getISTDateKey());
  if (todayEntry) setFormValues(todayEntry);
  updateLiveSummary();
  renderProgressAndAccount();
}

init();
