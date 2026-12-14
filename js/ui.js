import { CONFIG } from './config.js';
import { getISTDateKey, getMonthKey } from './timezone.js';
import { computeDailyScorePct } from './sadhana-store.js';
import { selectDailyWisdom, VERIFICATION_STATUSES } from './wisdom.js';
import { generateCompanionFeedback } from './companion.js';
import { calculateStreak, computeWeeklyAnalytics, computeMonthlyAnalytics } from './analytics.js';
import { renderWeeklyBarChart, renderActivityDistributionChart } from './charts.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderDashboard(state) {
  const todayIst = getISTDateKey();
  const todayEntry = state.entries.find((e) => e.dateIst === todayIst) || {
    dateIst: todayIst,
    japaRounds: 0,
    japaTarget: state.profile.japaTarget || 16,
    hearingMin: 0,
    readingMin: 0,
    serviceMin: 0,
    aratiAttended: false,
    deityCompleted: false,
    dailyScorePct: 0,
  };

  const scorePct = computeDailyScorePct(todayEntry, state.profile);
  const quote = selectDailyWisdom(state.quotes, todayIst);
  const weekly = computeWeeklyAnalytics(state.entries, state.profile, todayIst);
  const streak = calculateStreak(state.entries, todayIst);
  const companion = generateCompanionFeedback(todayEntry, state.entries, state.profile);

  const japaTarget = todayEntry.japaTarget || state.profile.japaTarget || 16;
  const hearingTarget = state.profile.hearingTargetMin || 30;
  const readingTarget = state.profile.readingTargetMin || 30;
  const serviceTarget = state.profile.serviceTargetMin || 60;
  const worshipDone = todayEntry.aratiAttended || todayEntry.deityCompleted;

  return `
    ${state.session?.isDemo ? `
      <div class="alert alert-info" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <span><strong>Local Demo Mode:</strong> Data is saved in your browser. Sign in with Google in Settings to use your own Google Sheet.</span>
        <button class="btn btn-sm btn-primary" data-action="switch-to-google">Connect Google Account</button>
      </div>
    ` : ''}

    <!-- Daily Wisdom Hero -->
    ${quote ? `
      <section class="wisdom-hero" aria-label="Daily Wisdom from Srila Prabhupada">
        <div class="wisdom-portrait">
          <img src="${escapeHtml(CONFIG.PRABHUPADA_PORTRAIT_URL)}" alt="His Divine Grace A.C. Bhaktivedanta Swami Prabhupada" />
        </div>
        <div>
          <div class="wisdom-eyebrow">Daily Wisdom from Śrīla Prabhupāda • ${escapeHtml(quote.theme)}</div>
          <blockquote class="wisdom-quote-text">“${escapeHtml(quote.quote)}”</blockquote>
          <div class="wisdom-attribution">— ${escapeHtml(quote.author)}</div>
          <div class="wisdom-source">${escapeHtml(quote.source)} · <span class="badge badge-verified">VERIFIED</span></div>
          <div style="margin-top: 14px;">
            <button class="btn btn-secondary btn-sm" data-navigate="wisdom">Read Reflection & Application →</button>
          </div>
        </div>
      </section>
    ` : ''}

    <!-- Today's Sadhana Header & Progress -->
    <section class="card" style="margin-bottom: var(--space-6);">
      <div class="card-header" style="flex-wrap: wrap;">
        <div>
          <h3 class="card-title">Today’s Sādhana</h3>
          <p class="card-subtitle">Record your devotional practices for ${escapeHtml(todayIst)} (IST)</p>
        </div>
        <div style="display:flex; align-items:center; gap: 12px; min-width: 210px;">
          <span style="font-size: var(--text-sm); font-weight: 600;">Daily Progress</span>
          <div class="progress-track" style="flex:1;">
            <div class="progress-fill" style="width: ${scorePct}%;"></div>
          </div>
          <span style="font-weight: 700; color: var(--color-peacock-dark);">${scorePct}%</span>
        </div>
      </div>

      <div class="grid-5">
        <div class="sadhana-tile" data-navigate="sadhana" data-focus-tab="japa">
          <div>
            <div class="sadhana-tile-icon">📿</div>
            <h4 class="sadhana-tile-title" style="margin-top:8px;">Japa</h4>
            <p class="sadhana-tile-sub">Hare Krishna Mahā-mantra</p>
          </div>
          <div class="sadhana-tile-stat">
            <span>${todayEntry.japaRounds} / ${japaTarget} Rounds</span>
            <span class="status-check ${todayEntry.japaRounds >= japaTarget ? 'done' : ''}">✓</span>
          </div>
        </div>

        <div class="sadhana-tile" data-navigate="sadhana" data-focus-tab="hearing">
          <div>
            <div class="sadhana-tile-icon">🎧</div>
            <h4 class="sadhana-tile-title" style="margin-top:8px;">Hearing</h4>
            <p class="sadhana-tile-sub">Śrīmad-Bhāgavatam / Lectures</p>
          </div>
          <div class="sadhana-tile-stat">
            <span>${todayEntry.hearingMin} / ${hearingTarget} Min</span>
            <span class="status-check ${todayEntry.hearingMin >= hearingTarget ? 'done' : ''}">✓</span>
          </div>
        </div>

        <div class="sadhana-tile" data-navigate="sadhana" data-focus-tab="reading">
          <div>
            <div class="sadhana-tile-icon">📖</div>
            <h4 class="sadhana-tile-title" style="margin-top:8px;">Reading</h4>
            <p class="sadhana-tile-sub">Bhagavad-gītā / Books</p>
          </div>
          <div class="sadhana-tile-stat">
            <span>${todayEntry.readingMin} / ${readingTarget} Min</span>
            <span class="status-check ${todayEntry.readingMin >= readingTarget ? 'done' : ''}">✓</span>
          </div>
        </div>

        <div class="sadhana-tile" data-navigate="sadhana" data-focus-tab="service">
          <div>
            <div class="sadhana-tile-icon">💛</div>
            <h4 class="sadhana-tile-title" style="margin-top:8px;">Service</h4>
            <p class="sadhana-tile-sub">Deity / Temple / Outreach</p>
          </div>
          <div class="sadhana-tile-stat">
            <span>${todayEntry.serviceMin} / ${serviceTarget} Min</span>
            <span class="status-check ${todayEntry.serviceMin >= serviceTarget ? 'done' : ''}">✓</span>
          </div>
        </div>

        <div class="sadhana-tile" data-navigate="sadhana" data-focus-tab="worship">
          <div>
            <div class="sadhana-tile-icon">🪔</div>
            <h4 class="sadhana-tile-title" style="margin-top:8px;">Ārati & Worship</h4>
            <p class="sadhana-tile-sub">Maṅgala / Sandhyā / Deity care</p>
          </div>
          <div class="sadhana-tile-stat">
            <span>${worshipDone ? 'Completed' : 'Log Today'}</span>
            <span class="status-check ${worshipDone ? 'done' : ''}">✓</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Bottom Row: Weekly Snapshot + Streak & Companion -->
    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">This Week at a Glance</h3>
            <p class="card-subtitle">${weekly.totalRounds} / ${weekly.targetRoundsWeek} rounds · ${weekly.activeDays}/7 active days</p>
          </div>
          <button class="btn btn-secondary btn-sm" data-navigate="progress">Details</button>
        </div>
        <div class="chart-box">
          ${renderWeeklyBarChart(weekly.days, { valueKey: 'scorePct', maxVal: 100, unit: '%' })}
        </div>
      </section>

      <div style="display:flex; flex-direction:column; gap: var(--space-5);">
        <section class="streak-card">
          <div style="font-size: 2.25rem;" aria-hidden="true">🔥</div>
          <div>
            <div style="font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; color: var(--color-text-secondary);">Your Sādhana Streak</div>
            <div class="streak-number">${streak} ${streak === 1 ? 'Day' : 'Days'}</div>
            <div style="font-size: var(--text-sm); color: var(--color-text-secondary);">Keep going with steady, peaceful practice!</div>
          </div>
        </section>

        <section class="companion-box">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
            <strong style="color: var(--color-peacock-dark); font-family: var(--font-serif); font-size: 1.2rem;">Devotional Companion</strong>
            <span class="badge badge-peacock">${escapeHtml(companion.headline)}</span>
          </div>
          <p style="margin: 0 0 8px; font-size: var(--text-sm); color: var(--color-text-primary);">${escapeHtml(companion.message)}</p>
          <div style="font-size: var(--text-xs); color: var(--color-peacock-dark); font-weight: 600;">Next gentle step: ${escapeHtml(companion.nextStep)}</div>
          <div style="font-size: 11px; color: var(--color-text-muted); margin-top: 6px;">${escapeHtml(companion.referenceNote)}</div>
        </section>
      </div>
    </div>
  `;
}

export function renderMySadhana(state) {
  const selectedDate = state.selectedSadhanaDate || getISTDateKey();
  const existing = state.entries.find((e) => e.dateIst === selectedDate);
  const entry = existing || {
    dateIst: selectedDate,
    japaRounds: 0,
    japaTarget: state.profile.japaTarget || 16,
    hearingMin: 0,
    hearingSubject: '',
    hearingNotes: '',
    readingMin: 0,
    readingBook: 'Bhagavad-gītā As It Is',
    readingChapters: '',
    readingNotes: '',
    serviceType: '',
    serviceMin: 0,
    serviceDesc: '',
    aratiAttended: false,
    aratiType: 'Maṅgala Ārati',
    aratiNotes: '',
    deityActivities: '',
    deityCompleted: false,
    deityNotes: '',
  };

  const japaPct = Math.min(100, Math.round(((entry.japaRounds || 0) / Math.max(1, entry.japaTarget || 16)) * 100));

  return `
    <div class="card" style="margin-bottom: var(--space-5);">
      <div class="card-header" style="flex-wrap: wrap;">
        <div>
          <h3 class="card-title">My Sādhana Journal</h3>
          <p class="card-subtitle">${existing ? 'Editing existing entry (duplicate-safe by IST date)' : 'Recording new entry for this IST date'}</p>
        </div>
        <div style="display:flex; align-items:center; gap: 10px;">
          <label class="form-label" for="sadhana-date-picker" style="margin:0;">Date (IST):</label>
          <input id="sadhana-date-picker" class="form-control" type="date" value="${escapeHtml(selectedDate)}" max="${escapeHtml(getISTDateKey())}" style="width:auto;" />
        </div>
      </div>

      <form id="sadhana-entry-form">
        <input type="hidden" name="dateIst" value="${escapeHtml(selectedDate)}" />

        <!-- 1. Japa -->
        <div class="card card-warm" style="margin-bottom: var(--space-4);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h4 class="card-title" style="font-size:1.15rem;">1. Japa (Chanting)</h4>
            <span class="badge badge-peacock">${japaPct}% of target</span>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="japaRounds">Rounds Completed</label>
              <div class="japa-stepper">
                <button type="button" class="stepper-btn" data-step-japa="-1" aria-label="Decrease rounds">−</button>
                <input id="japaRounds" name="japaRounds" class="form-control" type="number" min="0" max="192" value="${entry.japaRounds}" style="text-align:center; font-weight:700;" />
                <button type="button" class="stepper-btn" data-step-japa="1" aria-label="Increase rounds">+</button>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label" for="japaTarget">Target Rounds</label>
              <input id="japaTarget" name="japaTarget" class="form-control" type="number" min="1" max="192" value="${entry.japaTarget}" />
            </div>
          </div>
          <div class="progress-track">
            <div id="japa-form-progress" class="progress-fill" style="width:${japaPct}%;"></div>
          </div>
        </div>

        <!-- 2. Hearing & 3. Reading -->
        <div class="grid-2" style="margin-bottom: var(--space-4);">
          <div class="card card-warm">
            <h4 class="card-title" style="font-size:1.15rem; margin-bottom:12px;">2. Hearing (Śravaṇam)</h4>
            <div class="form-group">
              <label class="form-label" for="hearingMin">Duration (Minutes)</label>
              <input id="hearingMin" name="hearingMin" class="form-control" type="number" min="0" max="1440" value="${entry.hearingMin}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="hearingSubject">Subject or Lecture</label>
              <input id="hearingSubject" name="hearingSubject" class="form-control" type="text" value="${escapeHtml(entry.hearingSubject)}" placeholder="e.g., SB 1.2.18 by Śrīla Prabhupāda" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="hearingNotes">Optional Notes</label>
              <textarea id="hearingNotes" name="hearingNotes" class="form-control" placeholder="Key takeaway...">${escapeHtml(entry.hearingNotes)}</textarea>
            </div>
          </div>

          <div class="card card-warm">
            <h4 class="card-title" style="font-size:1.15rem; margin-bottom:12px;">3. Reading</h4>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" for="readingMin">Duration (Minutes)</label>
                <input id="readingMin" name="readingMin" class="form-control" type="number" min="0" max="1440" value="${entry.readingMin}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="readingChapters">Chapters / Sections</label>
                <input id="readingChapters" name="readingChapters" class="form-control" type="text" value="${escapeHtml(entry.readingChapters)}" placeholder="e.g., Ch. 6, Texts 40–47" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label" for="readingBook">Book Name</label>
              <input id="readingBook" name="readingBook" class="form-control" type="text" value="${escapeHtml(entry.readingBook)}" placeholder="Bhagavad-gītā As It Is" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="readingNotes">Optional Notes</label>
              <textarea id="readingNotes" name="readingNotes" class="form-control" placeholder="Reflections from reading...">${escapeHtml(entry.readingNotes)}</textarea>
            </div>
          </div>
        </div>

        <!-- 4. Service & 5. Arati / Deity Worship -->
        <div class="grid-2" style="margin-bottom: var(--space-5);">
          <div class="card card-warm">
            <h4 class="card-title" style="font-size:1.15rem; margin-bottom:12px;">4. Devotional Service</h4>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" for="serviceType">Type of Service</label>
                <input id="serviceType" name="serviceType" class="form-control" type="text" value="${escapeHtml(entry.serviceType)}" placeholder="e.g., Book distribution, Prasādam, Temple" />
              </div>
              <div class="form-group">
                <label class="form-label" for="serviceMin">Duration (Minutes)</label>
                <input id="serviceMin" name="serviceMin" class="form-control" type="number" min="0" max="1440" value="${entry.serviceMin}" />
              </div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="serviceDesc">Description</label>
              <textarea id="serviceDesc" name="serviceDesc" class="form-control" placeholder="Details of service rendered...">${escapeHtml(entry.serviceDesc)}</textarea>
            </div>
          </div>

          <div class="card card-warm">
            <h4 class="card-title" style="font-size:1.15rem; margin-bottom:12px;">5. Ārati & Deity Worship</h4>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label" style="display:flex; align-items:center; gap:8px; cursor:pointer;">
                  <input type="checkbox" name="aratiAttended" ${entry.aratiAttended ? 'checked' : ''} style="width:18px; height:18px;" />
                  Attended / Performed Ārati
                </label>
                <select name="aratiType" class="form-control" style="margin-top:6px;">
                  ${['Maṅgala Ārati', 'Guru-pūjā', 'Dhūpa Ārati', 'Sandhyā Ārati', 'Home Altar Ārati']
                    .map((t) => `<option value="${t}" ${entry.aratiType === t ? 'selected' : ''}>${t}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" style="display:flex; align-items:center; gap:8px; cursor:pointer;">
                  <input type="checkbox" name="deityCompleted" ${entry.deityCompleted ? 'checked' : ''} style="width:18px; height:18px;" />
                  Deity Worship Completed
                </label>
                <input name="deityActivities" class="form-control" style="margin-top:6px;" type="text" value="${escapeHtml(entry.deityActivities)}" placeholder="e.g., Bathing, Bhoga, Tulsi care" />
              </div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="deityNotes">Ārati / Worship Notes</label>
              <textarea id="deityNotes" name="deityNotes" class="form-control" placeholder="Optional notes...">${escapeHtml(entry.deityNotes || entry.aratiNotes)}</textarea>
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:12px;">
          <button id="btn-save-sadhana" type="submit" class="btn btn-primary">Save Sādhana Entry</button>
        </div>
      </form>
    </div>
  `;
}

export function renderProgress(state) {
  const tab = state.progressTab || 'weekly';
  const todayIst = getISTDateKey();
  const weekly = computeWeeklyAnalytics(state.entries, state.profile, todayIst);
  const monthKey = state.selectedMonthKey || getMonthKey(todayIst);
  const monthly = computeMonthlyAnalytics(state.entries, state.profile, monthKey);

  return `
    <div class="tabs" role="tablist">
      <button class="tab-btn ${tab === 'weekly' ? 'active' : ''}" data-progress-tab="weekly">Weekly Progress</button>
      <button class="tab-btn ${tab === 'monthly' ? 'active' : ''}" data-progress-tab="monthly">Monthly Progress & Export</button>
    </div>

    ${tab === 'weekly' ? `
      <div class="grid-4" style="margin-bottom: var(--space-5);">
        <div class="kpi-card">
          <div class="kpi-label">7-Day Japa Rounds</div>
          <div class="kpi-value">${weekly.totalRounds}</div>
          <div class="kpi-note">Target: ${weekly.targetRoundsWeek} rounds</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Hearing Total</div>
          <div class="kpi-value">${weekly.totalHearingMin} min</div>
          <div class="kpi-note">Avg ${(weekly.totalHearingMin / 7).toFixed(0)} min/day</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Reading Total</div>
          <div class="kpi-value">${weekly.totalReadingMin} min</div>
          <div class="kpi-note">Avg ${(weekly.totalReadingMin / 7).toFixed(0)} min/day</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Service & Worship</div>
          <div class="kpi-value">${weekly.totalServiceMin} min</div>
          <div class="kpi-note">${weekly.worshipDays}/7 days Ārati/Worship</div>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">Daily Japa Rounds (Last 7 Days)</h3>
          </div>
          <div class="chart-box">
            ${renderWeeklyBarChart(weekly.days, { valueKey: 'japaRounds', maxVal: state.profile.japaTarget || 16, unit: ' rounds' })}
          </div>
        </section>
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">Daily Consistency Score (%)</h3>
          </div>
          <div class="chart-box">
            ${renderWeeklyBarChart(weekly.days, { valueKey: 'scorePct', maxVal: 100, unit: '%' })}
          </div>
        </section>
      </div>
    ` : `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom: var(--space-4);">
        <div style="display:flex; align-items:center; gap:10px;">
          <label class="form-label" for="month-picker" style="margin:0;">Month:</label>
          <input id="month-picker" class="form-control" type="month" value="${escapeHtml(monthKey)}" style="width:auto;" />
        </div>
        <div style="display:flex; gap:10px;">
          <button class="btn btn-secondary btn-sm" data-action="export-csv">Export CSV</button>
          <button class="btn btn-primary btn-sm" data-action="export-json">Export JSON</button>
        </div>
      </div>

      <div class="grid-4" style="margin-bottom: var(--space-5);">
        <div class="kpi-card">
          <div class="kpi-label">Days Logged</div>
          <div class="kpi-value">${monthly.totalDaysLogged}</div>
          <div class="kpi-note">Avg Score: ${monthly.avgScore}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Total Japa Rounds</div>
          <div class="kpi-value">${monthly.totalRounds}</div>
          <div class="kpi-note">${monthly.roundsDelta >= 0 ? '+' : ''}${monthly.roundsDelta} vs ${monthly.prevMonthKey}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Hearing + Reading</div>
          <div class="kpi-value">${monthly.totalHearingMin + monthly.totalReadingMin} min</div>
          <div class="kpi-note">${monthly.totalHearingMin}m hear · ${monthly.totalReadingMin}m read</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Ārati & Deity Days</div>
          <div class="kpi-value">${monthly.aratiDays} / ${monthly.deityDays}</div>
          <div class="kpi-note">Ārati days / Deity days</div>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">Activity Distribution</h3>
          </div>
          ${renderActivityDistributionChart(monthly)}
        </section>
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">Recent Entries (${escapeHtml(monthKey)})</h3>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Date</th><th>Japa</th><th>Hear</th><th>Read</th><th>Score</th></tr>
              </thead>
              <tbody>
                ${monthly.entries.slice(-10).reverse().map((e) => `
                  <tr>
                    <td>${escapeHtml(e.dateIst)}</td>
                    <td>${e.japaRounds}/${e.japaTarget}</td>
                    <td>${e.hearingMin}m</td>
                    <td>${e.readingMin}m</td>
                    <td><strong>${e.dailyScorePct}%</strong></td>
                  </tr>
                `).join('') || '<tr><td colspan="5">No entries logged for this month yet.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `}
  `;
}

export function renderDailyWisdom(state) {
  const todayIst = getISTDateKey();
  const quote = selectDailyWisdom(state.quotes, todayIst);
  const allVerified = state.quotes.filter((q) => q.verificationStatus === 'VERIFIED' && !q.archived);

  return `
    ${quote ? `
      <section class="card" style="margin-bottom: var(--space-6);">
        <div class="wisdom-hero" style="box-shadow:none; border:none; padding:0; margin-bottom: var(--space-5); background:none;">
          <div class="wisdom-portrait">
            <img src="${escapeHtml(CONFIG.PRABHUPADA_PORTRAIT_URL)}" alt="His Divine Grace A.C. Bhaktivedanta Swami Prabhupada" />
          </div>
          <div>
            <div class="wisdom-eyebrow">Today’s Common Quotation (${escapeHtml(todayIst)} IST)</div>
            <blockquote class="wisdom-quote-text">“${escapeHtml(quote.quote)}”</blockquote>
            <div class="wisdom-attribution">— ${escapeHtml(quote.author)}</div>
            <div class="wisdom-source">${escapeHtml(quote.source)} · <span class="badge badge-verified">VERIFIED</span></div>
          </div>
        </div>

        <div class="grid-3">
          <div class="card card-warm">
            <h4 class="card-title" style="font-size:1.1rem; margin-bottom:6px;">Reflection</h4>
            <p style="font-size: var(--text-sm); margin:0;">${escapeHtml(quote.reflection)}</p>
          </div>
          <div class="card card-warm">
            <h4 class="card-title" style="font-size:1.1rem; margin-bottom:6px;">Practical Application</h4>
            <p style="font-size: var(--text-sm); margin:0;">${escapeHtml(quote.application)}</p>
          </div>
          <div class="card card-warm">
            <h4 class="card-title" style="font-size:1.1rem; margin-bottom:6px;">Further Reading</h4>
            <p style="font-size: var(--text-sm); margin:0;">${escapeHtml(quote.furtherReading)}</p>
          </div>
        </div>
      </section>
    ` : ''}

    <section class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Verified Śrīla Prabhupāda Archive</h3>
          <p class="card-subtitle">Only VERIFIED direct quotations enter daily rotation</p>
        </div>
      </div>
      <div style="display:flex; flex-direction:column; gap:12px;">
        ${allVerified.map((q) => `
          <div class="card card-warm" style="padding: var(--space-4);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
              <span class="badge badge-saffron">${escapeHtml(q.theme)}</span>
              <span class="badge badge-verified">${escapeHtml(q.verificationStatus)}</span>
            </div>
            <p style="font-family: var(--font-serif); font-size: 1.15rem; font-style: italic; margin: 0 0 6px;">“${escapeHtml(q.quote)}”</p>
            <div style="font-size: var(--text-xs); color: var(--color-text-secondary);">${escapeHtml(q.source)}</div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

export function renderResources() {
  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Authorized Vaiṣṇava Resources</h3>
          <p class="card-subtitle">Authentic books, lectures, and devotional study links</p>
        </div>
      </div>
      <div class="grid-3">
        <div class="card card-warm">
          <h4 class="card-title" style="font-size:1.15rem;">Vedabase</h4>
          <p style="font-size:var(--text-sm); color:var(--color-text-secondary);">Read Śrīla Prabhupāda’s Bhagavad-gītā As It Is, Śrīmad-Bhāgavatam, and Caitanya-caritāmṛta.</p>
          <a class="btn btn-secondary btn-sm" href="https://vedabase.io/en/" target="_blank" rel="noopener noreferrer">Open Vedabase ↗</a>
        </div>
        <div class="card card-warm">
          <h4 class="card-title" style="font-size:1.15rem;">PrabhupadaBooks</h4>
          <p style="font-size:var(--text-sm); color:var(--color-text-secondary);">Browse original editions, letters, and conversations for source verification.</p>
          <a class="btn btn-secondary btn-sm" href="https://prabhupadabooks.com/" target="_blank" rel="noopener noreferrer">Open Archive ↗</a>
        </div>
        <div class="card card-warm">
          <h4 class="card-title" style="font-size:1.15rem;">Audio & Kīrtana</h4>
          <p style="font-size:var(--text-sm); color:var(--color-text-secondary);">Listen to authentic Śrīla Prabhupāda lectures and morning bhajans.</p>
          <a class="btn btn-secondary btn-sm" href="https://prabhupadavani.org/" target="_blank" rel="noopener noreferrer">Open Audio ↗</a>
        </div>
      </div>
    </section>
  `;
}

export function renderSettings(state) {
  const p = state.profile;
  const sheetUrl = state.session?.spreadsheetId && !state.session?.isDemo
    ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(state.session.spreadsheetId)}/edit`
    : '';

  return `
    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">Profile & Activity Targets</h3>
        </div>
        <form id="settings-form">
          <div class="form-group">
            <label class="form-label" for="set-name">Display Name</label>
            <input id="set-name" name="displayName" class="form-control" type="text" required value="${escapeHtml(p.displayName)}" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="set-japa">Daily Japa Target (Rounds)</label>
              <input id="set-japa" name="japaTarget" class="form-control" type="number" min="1" max="192" value="${p.japaTarget}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-reading">Reading Target (Min)</label>
              <input id="set-reading" name="readingTargetMin" class="form-control" type="number" min="5" max="600" value="${p.readingTargetMin}" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="set-hearing">Hearing Target (Min)</label>
              <input id="set-hearing" name="hearingTargetMin" class="form-control" type="number" min="5" max="600" value="${p.hearingTargetMin}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-service">Service Target (Min)</label>
              <input id="set-service" name="serviceTargetMin" class="form-control" type="number" min="5" max="720" value="${p.serviceTargetMin}" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary">Save Settings</button>
        </form>
      </section>

      <div style="display:flex; flex-direction:column; gap: var(--space-5);">
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">Personal Google Sheet & Privacy</h3>
          </div>
          <p style="font-size: var(--text-sm); color: var(--color-text-secondary); margin-top:0;">
            Signed in as: <strong>${escapeHtml(state.session?.user?.email || 'Demo')}</strong>
          </p>
          ${sheetUrl ? `
            <p style="font-size: var(--text-xs); color: var(--color-text-muted); word-break: break-all;">
              Spreadsheet ID: <code>${escapeHtml(state.session.spreadsheetId)}</code>
            </p>
            <a class="btn btn-secondary btn-sm" href="${sheetUrl}" target="_blank" rel="noopener noreferrer">Open My Google Sheet ↗</a>
          ` : `
            <p style="font-size: var(--text-sm);">Currently running in Local Demo Mode.</p>
            <button class="btn btn-primary btn-sm" data-action="switch-to-google">Connect Personal Google Account</button>
          `}
        </section>

        <section class="card">
          <div class="card-header">
            <h3 class="card-title">Data Export & Account</h3>
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:10px;">
            <button class="btn btn-secondary btn-sm" data-action="export-csv">Download CSV</button>
            <button class="btn btn-secondary btn-sm" data-action="export-json">Download JSON</button>
            <button class="btn btn-danger btn-sm" data-action="sign-out">Sign Out</button>
          </div>
        </section>
      </div>
    </div>
  `;
}

export function renderAdmin(state) {
  return `
    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Add / Edit Daily Wisdom Quote</h3>
            <p class="card-subtitle">Only VERIFIED quotations enter daily rotation</p>
          </div>
        </div>
        <form id="admin-quote-form">
          <div class="form-group">
            <label class="form-label" for="aq-quote">Exact Quotation</label>
            <textarea id="aq-quote" name="quote" class="form-control" required placeholder="Exact verified words..."></textarea>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="aq-source">Primary Source Reference</label>
              <input id="aq-source" name="source" class="form-control" type="text" required placeholder="e.g., Bhagavad-gītā As It Is, 6.47, Purport" />
            </div>
            <div class="form-group">
              <label class="form-label" for="aq-theme">Theme</label>
              <input id="aq-theme" name="theme" class="form-control" type="text" required placeholder="e.g., Japa & Holy Name" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="aq-status">Verification Status</label>
              <select id="aq-status" name="verificationStatus" class="form-control">
                ${VERIFICATION_STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="aq-date">Schedule Date (IST, optional)</label>
              <input id="aq-date" name="scheduledDate" class="form-control" type="date" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="aq-reflection">Reflection</label>
            <textarea id="aq-reflection" name="reflection" class="form-control"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="aq-app">Practical Application</label>
            <textarea id="aq-app" name="application" class="form-control"></textarea>
          </div>
          <button type="submit" class="btn btn-primary">Save Quote</button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h3 class="card-title">Quote Library (${state.quotes.length})</h3>
        </div>
        <div style="display:flex; flex-direction:column; gap:10px; max-height: 540px; overflow-y:auto;">
          ${state.quotes.map((q) => `
            <div class="card card-warm" style="padding:12px;">
              <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:4px;">
                <span class="badge badge-saffron">${escapeHtml(q.theme)}</span>
                <span class="badge ${q.verificationStatus === 'VERIFIED' ? 'badge-verified' : 'badge-partial'}">${escapeHtml(q.verificationStatus)}</span>
              </div>
              <div style="font-size:13px; font-style:italic;">“${escapeHtml(q.quote)}”</div>
              <div style="font-size:11px; color:var(--color-text-muted); margin-top:4px;">${escapeHtml(q.source)} ${q.scheduledDate ? `· Scheduled: ${q.scheduledDate}` : ''}</div>
            </div>
          `).join('')}
        </div>
      </section>
    </div>
  `;
}
