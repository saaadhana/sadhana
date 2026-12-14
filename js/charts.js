/**
 * Lightweight, Responsive, Zero-Dependency SVG Charts for SADHANA
 */

/**
 * Renders a 7-day bar chart (e.g., Weekly Japa Rounds or Daily Score).
 */
export function renderWeeklyBarChart(days, { valueKey = 'scorePct', maxVal = 100, unit = '%' } = {}) {
  const width = 420;
  const height = 190;
  const padLeft = 28;
  const padBottom = 28;
  const padTop = 18;
  const chartW = width - padLeft - 12;
  const chartH = height - padTop - padBottom;
  const barSlot = chartW / Math.max(1, days.length);
  const barW = Math.min(34, barSlot * 0.58);

  const safeMax = Math.max(1, maxVal, ...days.map((d) => Number(d[valueKey]) || 0));

  const bars = days
    .map((d, i) => {
      const val = Number(d[valueKey]) || 0;
      const barH = Math.round((val / safeMax) * chartH);
      const x = Math.round(padLeft + i * barSlot + (barSlot - barW) / 2);
      const y = Math.round(padTop + chartH - barH);
      const fill = i === days.length - 1 ? '#176B63' : '#83A58A';
      return `
        <g>
          <rect x="${x}" y="${padTop}" width="${barW}" height="${chartH}" rx="6" fill="#EFE7D8" opacity="0.55"/>
          <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, barH)}" rx="6" fill="${fill}">
            <title>${d.label} (${d.dateIst}): ${val}${unit}</title>
          </rect>
          <text x="${x + barW / 2}" y="${padTop + chartH + 18}" text-anchor="middle" font-size="11" fill="#53625E">${d.label}</text>
          <text x="${x + barW / 2}" y="${Math.max(12, y - 5)}" text-anchor="middle" font-size="10" font-weight="600" fill="#1F2A28">${val}</text>
        </g>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Weekly Sadhana Bar Chart">
      <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - 10}" y2="${padTop + chartH}" stroke="#DED0B8" stroke-width="1"/>
      ${bars}
    </svg>
  `;
}

/**
 * Renders a horizontal activity distribution chart for Monthly Progress.
 */
export function renderActivityDistributionChart(monthly) {
  const items = [
    { label: 'Japa (est. min)', value: monthly.totalRounds * 7, color: '#176B63' },
    { label: 'Hearing (min)', value: monthly.totalHearingMin, color: '#83A58A' },
    { label: 'Reading (min)', value: monthly.totalReadingMin, color: '#C58B35' },
    { label: 'Service (min)', value: monthly.totalServiceMin, color: '#713747' },
  ];
  const total = Math.max(1, items.reduce((s, i) => s + i.value, 0));

  return `
    <div style="width: 100%;">
      ${items
        .map((item) => {
          const pct = Math.round((item.value / total) * 100);
          return `
            <div style="margin-bottom: 12px;">
              <div style="display:flex; justify-content:space-between; font-size: 13px; margin-bottom: 4px;">
                <span style="font-weight:600; color:#1F2A28;">${item.label}</span>
                <span style="color:#53625E;">${item.value} min (${pct}%)</span>
              </div>
              <div style="height: 10px; background:#EFE7D8; border-radius:999px; overflow:hidden;">
                <div style="width:${pct}%; height:100%; background:${item.color}; border-radius:999px;"></div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}
