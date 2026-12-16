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
import { fetchPublishedDailyQuote, getInstantDailyQuote, selectDailyPrabhupadaPhoto } from './wisdom-client.js';
import { getISTDateKey, getMonthKey } from './timezone.js';
import { calculateStreak, computeWeeklyAnalytics, computeMonthlyAnalytics } from './analytics.js';
import { generateCompanionFeedback } from './companion.js';
import { exportSadhanaCsv, exportSadhanaJson } from './export.js';
import { getSavedLanguage, setSavedLanguage, applyLanguage } from './i18n.js';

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
  const aratiMin = Number(el('arati').value) || 0;
  const deityMin = Number(el('deity').value) || 0;
  return {
    dateIst: getISTDateKey(),
    japaRounds: Number(el('japa').value) || 0,
    japaTarget: state.profile.japaTarget || 16,
    hearingMin: Number(el('hearing').value) || 0,
    hearingSubject: el('hearingNote')?.value.trim() || '',
    readingMin: Number(el('reading').value) || 0,
    readingBook: el('readingNote')?.value.trim() || '',
    serviceMin: Number(el('service').value) || 0,
    serviceType: el('serviceNote')?.value.trim() || '',
    aratiMin,
    aratiAttended: aratiMin > 0,
    aratiNotes: aratiMin > 0 ? `${aratiMin} min` : '',
    deityMin,
    deityCompleted: deityMin > 0,
    deityNotes: deityMin > 0 ? `${deityMin} min` : '',
  };
}

function setFormValues(entry) {
  if (!entry) return;
  el('japa').value = entry.japaRounds || '';
  el('hearing').value = entry.hearingMin || '';
  if (el('hearingNote')) el('hearingNote').value = entry.hearingSubject || '';
  el('reading').value = entry.readingMin || '';
  if (el('readingNote')) el('readingNote').value = entry.readingBook || '';
  el('service').value = entry.serviceMin || '';
  if (el('serviceNote')) el('serviceNote').value = entry.serviceType || '';
  const parsedArati = entry.aratiMin ?? (parseInt(entry.aratiNotes, 10) || '');
  const parsedDeity = entry.deityMin ?? (parseInt(entry.deityNotes, 10) || '');
  el('arati').value = parsedArati;
  el('deity').value = parsedDeity;
  updateLiveSummary();
}

function updateLiveSummary() {
  const v = getFormValues();
  const minutes = v.hearingMin + v.readingMin + v.serviceMin + v.aratiMin + v.deityMin;
  const completed = [
    v.japaRounds > 0,
    v.hearingMin > 0,
    v.readingMin > 0,
    v.serviceMin > 0,
    v.aratiMin > 0,
    v.deityMin > 0,
  ].filter(Boolean).length;

  el('summaryRounds').textContent = v.japaRounds;
  el('summaryMinutes').textContent = minutes;
  el('summaryCompleted').textContent = `${completed}/6`;

  const fb = generateCompanionFeedback(v, state.entries, state.profile, getSavedLanguage());
  el('companionText').textContent = fb.message;
}

function formatAvgDuration(min) {
  const m = Math.round(Number(min) || 0);
  if (m < 60) return `${m} min/day`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem}m/day` : `${h}h/day`;
}

function formatDayDuration(min) {
  const m = Math.round(Number(min) || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem}m` : `${h}h`;
}

let selectedWeeklyDateIst = null;

function renderSelectedWeeklyDay(days, dateIst) {
  const detailEl = el('weeklySelectedDayCard');
  if (!detailEl || !days.length) return;
  const day = days.find((d) => d.dateIst === dateIst) || days[days.length - 1];
  selectedWeeklyDateIst = day.dateIst;
  detailEl.innerHTML = `
    <div class="weekly-detail-head">
      <strong>${day.label} · ${day.dateIst}</strong>
    </div>
    <div class="weekly-detail-grid">
      <div class="weekly-detail-tile"><strong>${day.japaRounds} rounds</strong><span>Chanting</span></div>
      <div class="weekly-detail-tile"><strong>${formatDayDuration(day.hearingMin)}</strong><span>Hearing</span></div>
      <div class="weekly-detail-tile"><strong>${formatDayDuration(day.readingMin)}</strong><span>Reading</span></div>
      <div class="weekly-detail-tile"><strong>${formatDayDuration(day.serviceMin)}</strong><span>Service</span></div>
      <div class="weekly-detail-tile"><strong>${formatDayDuration(day.aratiMin)}</strong><span>Saṅkīrtana</span></div>
      <div class="weekly-detail-tile"><strong>${formatDayDuration(day.deityMin)}</strong><span>Deity Worship</span></div>
    </div>
  `;
}

function renderProgressAndAccount() {
  const todayIst = getISTDateKey();
  const streak = calculateStreak(state.entries, todayIst);
  el('streakDays').textContent = `${streak} ${streak === 1 ? 'day' : 'days'}`;

  // Screen-time-style interactive 7-day stacked weekly overview
  const weekly = computeWeeklyAnalytics(state.entries, state.profile, todayIst);
  const stackedEl = el('weeklyStackedChart');
  const legendEl = el('weeklyLegend');
  const avgEl = el('weeklyAveragesRow');

  const activities = [
    { key: 'japa', label: 'Chanting', color: '#14594f', getMin: (d) => d.japaRounds * 7 },
    { key: 'hearing', label: 'Hearing', color: '#5d8f7b', getMin: (d) => d.hearingMin },
    { key: 'reading', label: 'Reading', color: '#c58b35', getMin: (d) => d.readingMin },
    { key: 'service', label: 'Service', color: '#7b4b5a', getMin: (d) => d.serviceMin },
    { key: 'sankirtan', label: 'Saṅkīrtana', color: '#d97742', getMin: (d) => d.aratiMin },
    { key: 'deity', label: 'Deity Worship', color: '#4a6fa5', getMin: (d) => d.deityMin },
  ];

  if (stackedEl) {
    const activeDate = selectedWeeklyDateIst && weekly.days.some((d) => d.dateIst === selectedWeeklyDateIst)
      ? selectedWeeklyDateIst
      : (weekly.days.some((d) => d.dateIst === todayIst) ? todayIst : weekly.days[0]?.dateIst);

    const maxTotalMin = Math.max(
      60,
      ...weekly.days.map((d) => activities.reduce((sum, a) => sum + a.getMin(d), 0))
    );

    stackedEl.innerHTML = weekly.days
      .map((d) => {
        const totalMin = activities.reduce((sum, a) => sum + a.getMin(d), 0);
        const segs = activities
          .map((a) => {
            const val = a.getMin(d);
            if (!val) return '';
            const pct = Math.max(4, Math.round((val / maxTotalMin) * 100));
            return `<span class="weekly-seg" style="height:${pct}%;background:${a.color};" title="${a.label}: ${a.key === 'japa' ? d.japaRounds + ' rounds' : val + ' min'}"></span>`;
          })
          .join('');
        const isActive = d.dateIst === activeDate;
        return `
          <button type="button" class="weekly-day-col${isActive ? ' active' : ''}" data-week-date="${d.dateIst}">
            <div class="weekly-bar-track">${segs}</div>
            <span class="weekly-day-label">${d.label}</span>
          </button>
        `;
      })
      .join('');

    stackedEl.querySelectorAll('[data-week-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.getAttribute('data-week-date');
        stackedEl.querySelectorAll('.weekly-day-col').forEach((c) => c.classList.remove('active'));
        btn.classList.add('active');
        renderSelectedWeeklyDay(weekly.days, picked);
      });
    });

    renderSelectedWeeklyDay(weekly.days, activeDate);
  }

  if (legendEl) {
    legendEl.innerHTML = activities
      .map((a) => `<span class="weekly-legend-item"><i class="weekly-legend-dot" style="background:${a.color};"></i>${a.label}</span>`)
      .join('');
  }

  if (avgEl) {
    const wDays = Math.max(1, weekly.activeDays || 7);
    avgEl.innerHTML = `
      <span><b>Weekly Averages:</b></span>
      <span>Chanting: <b>${(weekly.totalRounds / wDays).toFixed(1)}/day</b></span>
      <span>Hearing: <b>${formatAvgDuration(weekly.totalHearingMin / wDays)}</b></span>
      <span>Reading: <b>${formatAvgDuration(weekly.totalReadingMin / wDays)}</b></span>
      <span>Service: <b>${formatAvgDuration(weekly.totalServiceMin / wDays)}</b></span>
      <span>Saṅkīrtana: <b>${formatAvgDuration(weekly.totalAratiMin / wDays)}</b></span>
      <span>Deity Worship: <b>${formatAvgDuration(weekly.totalDeityMin / wDays)}</b></span>
    `;
  }

  // Monthly Sādhana Report (days logged + daily averages across all 6 practices)
  const monthly = computeMonthlyAnalytics(state.entries, state.profile, getMonthKey(todayIst));
  const days = Math.max(1, monthly.totalDaysLogged);
  const avgHear = monthly.totalDaysLogged ? monthly.totalHearingMin / days : 0;
  const avgRead = monthly.totalDaysLogged ? monthly.totalReadingMin / days : 0;
  const avgServ = monthly.totalDaysLogged ? monthly.totalServiceMin / days : 0;
  const avgSankirtan = monthly.totalDaysLogged ? monthly.totalAratiMin / days : 0;
  const avgDeity = monthly.totalDaysLogged ? monthly.totalDeityMin / days : 0;
  if (el('mDaysLogged')) el('mDaysLogged').textContent = monthly.totalDaysLogged;
  if (el('mTotalRounds')) el('mTotalRounds').textContent = `${monthly.avgRounds} / day`;
  if (el('mHearingMin')) el('mHearingMin').textContent = formatAvgDuration(avgHear);
  if (el('mReadingMin')) el('mReadingMin').textContent = formatAvgDuration(avgRead);
  if (el('mServiceMin')) el('mServiceMin').textContent = formatAvgDuration(avgServ);
  if (el('mSankirtanMin')) el('mSankirtanMin').textContent = formatAvgDuration(avgSankirtan);
  if (el('mDeityMin')) el('mDeityMin').textContent = formatAvgDuration(avgDeity);

  // Recent activity (last 7 days / 1 week only)
  const histEl = el('recentHistoryContainer');
  if (state.entries.length === 0) {
    histEl.innerHTML = '<p class="muted">No saved daily entries yet. Record today’s sādhana on the Dashboard.</p>';
  } else {
    const recent = [...state.entries].slice(-7).reverse();
    histEl.innerHTML = `
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead>
            <tr style="border-bottom:1px solid #e9e4d9; text-align:left; color:#77847d;">
              <th style="padding:8px 6px;">Date (IST)</th>
              <th style="padding:8px 6px;">Chanting</th>
              <th style="padding:8px 6px;">Hearing</th>
              <th style="padding:8px 6px;">Reading</th>
              <th style="padding:8px 6px;">Service</th>
              <th style="padding:8px 6px;">Saṅkīrtana</th>
              <th style="padding:8px 6px;">Deity</th>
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
                <td style="padding:8px 6px;">${e.aratiMin || 0} min</td>
                <td style="padding:8px 6px;">${e.deityMin || 0} min</td>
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
    el('accountStatusText').textContent = state.session.user.email;
    const link = el('linkPersonalSheet');
    link.href = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(state.session.spreadsheetId)}/edit`;
    link.style.display = 'inline-block';
    el('btnSignOut').style.display = 'inline-block';
    el('btnConnectGoogle').textContent = 'Switch Google account';
    el('saveMessage').textContent = '';
  } else {
    el('accountStatusText').textContent = '';
    el('linkPersonalSheet').style.display = 'none';
    el('btnSignOut').style.display = 'none';
    el('btnConnectGoogle').textContent = 'Sign in with Google';
  }
}

let cachedDailyQuote = null;

function renderLocalizedQuote() {
  if (!cachedDailyQuote) return;
  const lang = getSavedLanguage();
  el('dailyQuote').textContent =
    lang === 'hi'
      ? cachedDailyQuote.quote_hi || cachedDailyQuote.quote
      : lang === 'kn'
        ? cachedDailyQuote.quote_kn || cachedDailyQuote.quote
        : cachedDailyQuote.quote;
  el('quoteSource').textContent =
    lang === 'hi'
      ? cachedDailyQuote.source_hi || cachedDailyQuote.source
      : lang === 'kn'
        ? cachedDailyQuote.source_kn || cachedDailyQuote.source
        : cachedDailyQuote.source;
}

function renderInstantDailyQuote() {
  const photoEl = el('prabhupadaPhoto');
  if (photoEl) {
    photoEl.src = selectDailyPrabhupadaPhoto();
  }
  cachedDailyQuote = getInstantDailyQuote();
  renderLocalizedQuote();
}

async function loadDailyQuote() {
  renderInstantDailyQuote();
  cachedDailyQuote = await fetchPublishedDailyQuote();
  renderLocalizedQuote();
  const typeEl = el('quoteType');
  if (typeEl) {
    typeEl.textContent = cachedDailyQuote.category.toUpperCase();
    typeEl.dataset.category = cachedDailyQuote.category.toLowerCase();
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
      saveSession(state.session);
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

  el('menuToggleBtn')?.addEventListener('click', () => {
    if (window.innerWidth <= 700) {
      el('appSidebar')?.classList.toggle('mobile-open');
      el('sidebarBackdrop')?.classList.toggle('open');
    } else {
      el('appShell')?.classList.toggle('sidebar-collapsed');
    }
  });
  el('sidebarBackdrop')?.addEventListener('click', () => {
    el('appSidebar')?.classList.remove('mobile-open');
    el('sidebarBackdrop')?.classList.remove('open');
  });

  navButtons.forEach((btn) =>
    btn.addEventListener('click', () => {
      const target = btn.dataset.view;
      Object.entries(views).forEach(([name, node]) => node.classList.toggle('active-view', name === target));
      document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === target));
      el('appSidebar')?.classList.remove('mobile-open');
      el('sidebarBackdrop')?.classList.remove('open');
      if (sectionName) {
        sectionName.textContent = target === 'progress' ? 'Progress & Insights' : target[0].toUpperCase() + target.slice(1);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    })
  );

  ['japa', 'hearing', 'reading', 'service', 'arati', 'deity'].forEach((id) =>
    el(id)?.addEventListener('input', updateLiveSummary)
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

  document.querySelectorAll('[data-progress-mode]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const mode = btn.dataset.progressMode;
      document.querySelectorAll('[data-progress-mode]').forEach((b) => b.classList.toggle('active', b.dataset.progressMode === mode));
      if (el('weeklyPanel')) el('weeklyPanel').style.display = mode === 'weekly' ? 'block' : 'none';
      if (el('monthlyPanel')) el('monthlyPanel').style.display = mode === 'monthly' ? 'block' : 'none';
    })
  );

  document.querySelectorAll('[data-lang-btn]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const lang = setSavedLanguage(btn.dataset.langBtn);
      applyLanguage(lang);
      renderLocalizedQuote();
      updateLiveSummary();
    })
  );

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

  el('btnExportCsv')?.addEventListener('click', () => exportSadhanaCsv(state.entries, `sadhana-${getISTDateKey()}.csv`));
  el('btnExportJson')?.addEventListener('click', () => exportSadhanaJson(state.entries, state.profile, `sadhana-${getISTDateKey()}.json`));
}

async function init() {
  applyLanguage(getSavedLanguage());
  updateDateLabels();
  renderInstantDailyQuote();
  bindEvents();

  const params = new URLSearchParams(window.location.search);
  if (params.get('reset') === '1') {
    localStorage.removeItem('sadhana-local-v1-entries');
    localStorage.removeItem('sadhana-local-v1-profile');
  }
  const previewMode = params.get('preview');
  const saved = loadSavedSession();

  // Immediately show the right screen synchronously BEFORE awaiting network calls (prevents login screen flash!)
  if (previewMode === 'onboarding') {
    el('authGate').style.display = 'none';
    el('appShell').style.display = 'none';
    el('onboardingGate').style.display = 'flex';
  } else if (previewMode === '1' || previewMode === 'settings') {
    state.profile = loadLocalProfile();
    state.entries = loadLocalEntries();
    if (previewMode === 'settings') {
      state.session = {
        isDemo: false,
        user: { sub: 'preview', email: 'devotee@gmail.com', name: state.profile.displayName || 'Devotee' },
        spreadsheetId: '1NkGwRreP2m45fagQK2o8D9JZr3dmNjXm8sdY02aMKvM',
        onboarded: true,
      };
    }
    el('authGate').style.display = 'none';
    el('onboardingGate').style.display = 'none';
    el('appShell').style.display = 'flex';
    if (previewMode === 'settings') {
      document.querySelectorAll('.view').forEach((v) => v.classList.remove('active-view'));
      el('settingsView')?.classList.add('active-view');
      document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === 'settings'));
    }
  } else if (saved && !saved.isDemo && !saved.spreadsheetId) {
    state.session = saved;
    el('authGate').style.display = 'none';
    el('appShell').style.display = 'none';
    el('onboardingGate').style.display = 'flex';
  } else if (saved && !saved.isDemo && saved.spreadsheetId) {
    state.session = saved;
    el('authGate').style.display = 'none';
    el('onboardingGate').style.display = 'none';
    el('appShell').style.display = 'flex';
    const cached = loadCachedUserData(saved.user?.sub);
    if (cached) {
      if (cached.profile) state.profile = cached.profile;
      state.entries = cached.entries || [];
    }
  } else {
    document.documentElement.classList.remove('has-session');
    el('appShell').style.display = 'none';
    el('authGate').style.display = 'flex';
  }

  const todayEntry = state.entries.find((e) => e.dateIst === getISTDateKey());
  if (todayEntry) setFormValues(todayEntry);
  updateLiveSummary();
  renderProgressAndAccount();

  // Fetch daily quote and sync personal Google Sheet in background without blocking first paint
  loadDailyQuote();

  if (saved && !saved.isDemo && saved.spreadsheetId && previewMode !== '1' && previewMode !== 'settings' && previewMode !== 'onboarding') {
    let token = getValidAccessToken();
    if (!token && saved.user?.email && window.google?.accounts?.oauth2) {
      try {
        const silent = await signInWithGoogle({ prompt: '', loginHint: saved.user.email });
        token = silent.accessToken;
      } catch {
        // Silent refresh not available without user interaction; fall back to cached data + reconnect banner
      }
    }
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
        const refreshedToday = state.entries.find((e) => e.dateIst === getISTDateKey());
        if (refreshedToday) setFormValues(refreshedToday);
        updateLiveSummary();
        renderProgressAndAccount();
      } catch {
        if (el('reconnectBanner')) el('reconnectBanner').style.display = 'flex';
      }
    } else {
      if (el('reconnectBanner')) el('reconnectBanner').style.display = 'flex';
    }
  }
}

init();
