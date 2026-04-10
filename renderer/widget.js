const { ipcRenderer } = require('electron');

const widget = document.getElementById('widget');
const statsBody = document.getElementById('statsBody');
const mascotCanvas = document.getElementById('mascot-canvas');
const mascotCtx = mascotCanvas.getContext('2d');

let currentStats = null;
let currentConfig = null;
let prevTotalTools = 0;
let isCollapsed = false;
let settingsPanelActive = false;

// ─── Mascot mood ───

function getMood(stats) {
  if (!stats) return 'idle';
  const mins = stats.activeMinutes || 0;
  if (mins === 0) return 'sleepy';
  if (stats.totalTools > 50) return 'excited';
  if (stats.totalTools > 10) return 'happy';
  return 'idle';
}

function renderMascot(mood) {
  window.ClaudePixel.render(mascotCtx, mood || 'idle');
}

// ─── Date formatting ───

function formatDate() {
  const d = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                   'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

function formatTime(minutes) {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// ─── Update UI ───

function updateStats(data) {
  if (!data || !data.today || !data.weekly || !data.config) return;
  const { today, weekly, config } = data;
  currentStats = today;
  currentConfig = config;

  // weekly is now { days, weeklyTotalCost, weeklyTotalTokens, weeklyTotalTools }
  const weeklyDays = weekly.days || weekly; // backward compat

  // Theme
  widget.classList.remove('theme-warm', 'theme-dark');
  widget.classList.add('theme-' + (config.theme || 'warm'));

  // Scale
  widget.classList.remove('scale-small', 'scale-medium', 'scale-large');
  widget.classList.add('scale-' + (config.widgetScale || 'medium'));

  // Collapsed
  isCollapsed = config.collapsed || false;
  statsBody.classList.toggle('collapsed', isCollapsed);
  document.getElementById('btnCollapse').innerHTML = isCollapsed ? '&#9660;' : '&#9650;';

  // Header
  document.getElementById('headerDate').textContent = formatDate();
  const streakEl = document.getElementById('headerStreak');
  if (today.streak > 0) {
    streakEl.innerHTML = `&#128293; ${today.streak} day streak`;
    if (today.streak >= today.longestStreak && today.streak > 1) {
      streakEl.innerHTML += ' &#127942;';
    }
  } else {
    streakEl.textContent = 'Start your streak today!';
  }

  // Stat cards
  document.getElementById('statResponses').textContent = today.stops;
  document.getElementById('statTools').textContent = today.totalTools;
  document.getElementById('statEdits').textContent = (today.tools.edit || 0) + (today.tools.write || 0);
  document.getElementById('statTime').textContent = formatTime(today.activeMinutes || 0);

  // Pulse animation on change
  if (today.totalTools !== prevTotalTools && prevTotalTools > 0) {
    widget.classList.remove('pulse');
    void widget.offsetWidth;
    widget.classList.add('pulse');

    mascotCanvas.classList.remove('mascot-bounce');
    void mascotCanvas.offsetWidth;
    mascotCanvas.classList.add('mascot-bounce');
  }
  prevTotalTools = today.totalTools;

  // Mascot mood
  renderMascot(getMood(today));

  // Token usage + cost trend + budget
  renderTokenUsage(today, config);

  // Tool bars
  renderToolBars(today.tools);

  // Weekly summary + chart
  renderWeeklySummary(weekly);
  renderWeeklyChart(weeklyDays);
}

// ─── Token Usage ───

function formatTokens(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

function formatCost(usd) {
  if (usd >= 1) return '$' + usd.toFixed(2);
  if (usd >= 0.01) return '$' + usd.toFixed(3);
  if (usd > 0) return '$' + usd.toFixed(4);
  return '$0.00';
}

function renderTokenUsage(today, config) {
  const input = today.inputTokens || 0;
  const output = today.outputTokens || 0;
  const cache = (today.cacheCreateTokens || 0) + (today.cacheReadTokens || 0);
  const total = input + output + cache;

  // Usage bar
  if (total > 0) {
    document.getElementById('barInput').style.width = ((input / total) * 100) + '%';
    document.getElementById('barOutput').style.width = ((output / total) * 100) + '%';
    document.getElementById('barCache').style.width = ((cache / total) * 100) + '%';
  } else {
    document.getElementById('barInput').style.width = '0%';
    document.getElementById('barOutput').style.width = '0%';
    document.getElementById('barCache').style.width = '0%';
  }

  // Total tokens
  document.getElementById('usageTotal').textContent = formatTokens(total);

  // Cost
  document.getElementById('costValue').textContent = formatCost(today.totalCostUSD || 0);

  // Model
  const modelRow = document.getElementById('modelRow');
  const model = today.model || 'unknown';
  if (model !== 'unknown') {
    // Clean up model name for display
    let displayModel = model
      .replace('claude-', '')
      .replace(/-\d{8}$/, '')
      .replace(/-/g, ' ');
    displayModel = displayModel.charAt(0).toUpperCase() + displayModel.slice(1);
    modelRow.textContent = displayModel;
  } else {
    modelRow.textContent = total > 0 ? 'Unknown model' : 'No usage data yet';
  }

  // Cost trend vs yesterday
  const trendEl = document.getElementById('costTrend');
  const todayCost = today.totalCostUSD || 0;
  const yesterdayCost = today.yesterdayCostUSD || 0;
  if (todayCost > 0 && yesterdayCost > 0) {
    const diff = todayCost - yesterdayCost;
    if (diff > 0.01) {
      trendEl.className = 'cost-trend trend-up';
      trendEl.textContent = '\u2191';
    } else if (diff < -0.01) {
      trendEl.className = 'cost-trend trend-down';
      trendEl.textContent = '\u2193';
    } else {
      trendEl.className = 'cost-trend';
      trendEl.textContent = '';
    }
  } else {
    trendEl.className = 'cost-trend';
    trendEl.textContent = '';
  }

  // Daily budget bar
  const budgetSection = document.getElementById('budgetSection');
  const budget = (config && config.dailyBudget) || 0;
  if (budget > 0) {
    budgetSection.style.display = '';
    const progress = Math.min(1, todayCost / budget);
    const fill = document.getElementById('budgetFill');
    fill.style.width = (progress * 100) + '%';
    fill.className = 'budget-bar-fill ' +
      (progress < 0.6 ? 'budget-green' : progress < 0.85 ? 'budget-yellow' : 'budget-red');
    document.getElementById('budgetLabel').textContent =
      formatCost(todayCost) + ' / ' + formatCost(budget);
  } else {
    budgetSection.style.display = 'none';
  }
}

// ─── Tool Breakdown Bars ───

const TOOL_CONFIG = [
  { key: 'edit',  label: 'Edit',   barClass: 'bar-edit' },
  { key: 'bash',  label: 'Bash',   barClass: 'bar-bash' },
  { key: 'read',  label: 'Read',   barClass: 'bar-read' },
  { key: 'write', label: 'Write',  barClass: 'bar-write' },
  { key: 'grep',  label: 'Search', barClass: 'bar-search', mergeKeys: ['grep', 'glob'] },
  { key: 'agent', label: 'Agent',  barClass: 'bar-agent' },
];

function renderToolBars(tools) {
  const container = document.getElementById('toolBars');
  container.innerHTML = '';

  // Calculate values
  const values = TOOL_CONFIG.map(t => {
    let count;
    if (t.mergeKeys) {
      count = t.mergeKeys.reduce((sum, k) => sum + (tools[k] || 0), 0);
    } else {
      count = tools[t.key] || 0;
    }
    return { ...t, count };
  });

  const max = Math.max(1, ...values.map(v => v.count));

  values.forEach(v => {
    if (v.count === 0 && max > 0) return; // Hide zero tools

    const row = document.createElement('div');
    row.className = 'tool-row';

    const label = document.createElement('span');
    label.className = 'tool-label';
    label.textContent = v.label;

    const barBg = document.createElement('div');
    barBg.className = 'tool-bar-bg';

    const barFill = document.createElement('div');
    barFill.className = 'tool-bar-fill ' + v.barClass;
    barFill.style.width = Math.round((v.count / max) * 100) + '%';

    const count = document.createElement('span');
    count.className = 'tool-count';
    count.textContent = v.count;

    barBg.appendChild(barFill);
    row.appendChild(label);
    row.appendChild(barBg);
    row.appendChild(count);
    container.appendChild(row);
  });

  // If no tools used yet
  if (values.every(v => v.count === 0)) {
    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:11px; opacity:0.4; text-align:center; padding:8px 0;';
    hint.textContent = 'No tool usage yet today';
    container.appendChild(hint);
  }
}

// ─── Weekly Summary ───

function renderWeeklySummary(weekly) {
  const container = document.getElementById('weeklySummary');
  if (!weekly || !weekly.weeklyTotalCost) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML =
    `<span class="weekly-summary-item"><span class="weekly-summary-val">${formatCost(weekly.weeklyTotalCost)}</span> <span class="weekly-summary-lbl">cost</span></span>` +
    `<span class="weekly-summary-item"><span class="weekly-summary-val">${formatTokens(weekly.weeklyTotalTokens)}</span> <span class="weekly-summary-lbl">tokens</span></span>` +
    `<span class="weekly-summary-item"><span class="weekly-summary-val">${weekly.weeklyTotalTools}</span> <span class="weekly-summary-lbl">tools</span></span>`;
}

// ─── Weekly Chart ───

function renderWeeklyChart(weekly) {
  const container = document.getElementById('weeklyChart');
  container.innerHTML = '';

  if (!weekly || weekly.length === 0) return;

  const max = Math.max(1, ...weekly.map(d => d.totalTools || 0));
  const todayIdx = weekly.length - 1;

  lastWeeklyData = weekly;

  weekly.forEach((day, i) => {
    const group = document.createElement('div');
    group.className = 'weekly-bar-group';

    const bar = document.createElement('div');
    bar.className = 'weekly-bar' + (i === todayIdx ? ' today' : '');
    const h = Math.max(2, Math.round((day.totalTools / max) * 40));
    bar.style.height = h + 'px';

    const label = document.createElement('div');
    label.className = 'weekly-label' + (i === todayIdx ? ' today' : '');
    label.textContent = day.dayLabel;

    // Click to show day detail
    group.onclick = () => showDayDetail(day.date);

    group.appendChild(bar);
    group.appendChild(label);
    container.appendChild(group);
  });
}

// ─── Settings Panel ───

function showSettings() {
  settingsPanelActive = true;
  document.getElementById('statsBody').style.display = 'none';
  document.getElementById('dayDetailPanel').style.display = 'none';
  const panel = document.getElementById('settingsPanel');
  panel.style.display = '';

  // Populate controls from current config
  const cfg = currentConfig || {};
  const opSlider = document.getElementById('settingOpacity');
  opSlider.value = Math.round((cfg.opacity || 0.92) * 100);
  document.getElementById('settingOpacityVal').textContent = opSlider.value + '%';

  document.getElementById('settingOnTop').checked = cfg.alwaysOnTop !== false;

  const budgetInput = document.getElementById('settingBudget');
  budgetInput.value = (cfg.dailyBudget || 0) > 0 ? cfg.dailyBudget : '';

  // Theme buttons
  document.getElementById('themeWarm').classList.toggle('active', cfg.theme !== 'dark');
  document.getElementById('themeDark').classList.toggle('active', cfg.theme === 'dark');

  // Scale buttons
  const scale = cfg.widgetScale || 'medium';
  document.getElementById('scaleSmall').classList.toggle('active', scale === 'small');
  document.getElementById('scaleMedium').classList.toggle('active', scale === 'medium');
  document.getElementById('scaleLarge').classList.toggle('active', scale === 'large');
}

function hideSettings() {
  settingsPanelActive = false;
  document.getElementById('settingsPanel').style.display = 'none';
  document.getElementById('statsBody').style.display = '';
  // Request fresh stats so scale/theme changes are applied
  ipcRenderer.send('request-stats');
}

// ─── Copy Stats ───

function copyTodayStats() {
  if (!currentStats) return;
  const s = currentStats;
  const model = (s.model || 'unknown').replace('claude-', '').replace(/-\d{8}$/, '').replace(/-/g, ' ');
  const lines = [
    `Claude Companion - ${s.date}`,
    `Responses: ${s.stops} | Tools: ${s.totalTools} | Edits: ${(s.tools.edit || 0) + (s.tools.write || 0)}`,
    `Active: ${formatTime(s.activeMinutes || 0)} | Cost: ${formatCost(s.totalCostUSD || 0)}`,
    `Tokens: ${formatTokens(s.totalTokens)} (In: ${formatTokens(s.inputTokens)}, Out: ${formatTokens(s.outputTokens)}, Cache: ${formatTokens((s.cacheCreateTokens || 0) + (s.cacheReadTokens || 0))})`,
    `Model: ${model} | Streak: ${s.streak} days`,
  ];
  navigator.clipboard.writeText(lines.join('\n')).then(() => {
    const btn = document.getElementById('btnCopy');
    btn.classList.add('copied');
    btn.innerHTML = '&#10003;';
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.innerHTML = '&#128203;';
    }, 1500);
  });
}

// ─── Day Detail View ───

let detailViewActive = false;
let lastWeeklyData = null;

function showDayDetail(dateKey) {
  ipcRenderer.send('get-day-detail', dateKey);
  detailViewActive = true;
}

function hideDayDetail() {
  detailViewActive = false;
  document.getElementById('dayDetailPanel').style.display = 'none';
  document.getElementById('statsBody').style.display = '';
  // Restore widget height
  ipcRenderer.send('set-widget-height', getHeightForScale());
}

function getHeightForScale(extra) {
  const scale = (currentConfig && currentConfig.widgetScale) || 'medium';
  const base = { small: 520, medium: 620, large: 740 }[scale] || 620;
  return base + (extra || 0);
}

ipcRenderer.on('day-detail', (event, detail) => {
  renderDayDetail(detail);
});

function renderDayDetail(d) {
  // Hide main stats, show detail panel
  document.getElementById('statsBody').style.display = 'none';
  const panel = document.getElementById('dayDetailPanel');
  panel.style.display = '';

  // Request taller window for detail view
  ipcRenderer.send('set-widget-height', getHeightForScale(60));

  // Header
  document.getElementById('detailDate').textContent = d.monthDay;
  document.getElementById('detailDay').textContent = d.isToday ? 'Today' : d.dayName;

  // Stats row
  document.getElementById('detailResponses').textContent = d.stops;
  document.getElementById('detailTools').textContent = d.totalTools;
  document.getElementById('detailTime').textContent = formatTime(d.activeMinutes || 0);
  document.getElementById('detailCost').textContent = formatCost(d.totalCostUSD || 0);

  // Hourly chart
  renderHourlyChart(d.hourly, d.peakHour);

  // Peak info
  const peakEl = document.getElementById('peakInfo');
  if (d.peakActivity > 0) {
    const h = d.peakHour;
    const label = h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
    peakEl.textContent = `Peak: ${label} (${d.peakActivity} events)`;
  } else {
    peakEl.textContent = 'No activity this day';
  }

  // Tool bars in detail view
  renderDetailToolBars(d.tools);

  // Token details
  renderTokenDetailGrid(d);
}

function renderHourlyChart(hourly, peakHour) {
  const container = document.getElementById('hourlyChart');
  container.innerHTML = '';

  const max = Math.max(1, ...hourly);

  for (let h = 0; h < 24; h++) {
    const group = document.createElement('div');
    group.className = 'hourly-bar-group';

    const bar = document.createElement('div');
    const val = hourly[h] || 0;
    const isPeak = h === peakHour && val > 0;
    bar.className = 'hourly-bar' + (isPeak ? ' peak' : '') + (val === 0 ? ' empty' : '');
    const height = val > 0 ? Math.max(3, Math.round((val / max) * 40)) : 2;
    bar.style.height = height + 'px';

    // Tooltip
    bar.title = `${h}:00 - ${val} events`;

    group.appendChild(bar);

    // Show hour labels at key positions
    if (h % 6 === 0) {
      const label = document.createElement('div');
      label.className = 'hourly-label show';
      label.textContent = h === 0 ? '0' : h === 6 ? '6' : h === 12 ? '12' : '18';
      group.appendChild(label);
    }

    container.appendChild(group);
  }
}

function renderDetailToolBars(tools) {
  const container = document.getElementById('detailToolBars');
  container.innerHTML = '';

  const values = TOOL_CONFIG.map(t => {
    let count;
    if (t.mergeKeys) {
      count = t.mergeKeys.reduce((sum, k) => sum + (tools[k] || 0), 0);
    } else {
      count = tools[t.key] || 0;
    }
    return { ...t, count };
  });

  const max = Math.max(1, ...values.map(v => v.count));

  values.forEach(v => {
    if (v.count === 0 && max > 0) return;

    const row = document.createElement('div');
    row.className = 'tool-row';

    const label = document.createElement('span');
    label.className = 'tool-label';
    label.textContent = v.label;

    const barBg = document.createElement('div');
    barBg.className = 'tool-bar-bg';

    const barFill = document.createElement('div');
    barFill.className = 'tool-bar-fill ' + v.barClass;
    barFill.style.width = Math.round((v.count / max) * 100) + '%';

    const count = document.createElement('span');
    count.className = 'tool-count';
    count.textContent = v.count;

    barBg.appendChild(barFill);
    row.appendChild(label);
    row.appendChild(barBg);
    row.appendChild(count);
    container.appendChild(row);
  });

  if (values.every(v => v.count === 0)) {
    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:11px; opacity:0.4; text-align:center; padding:8px 0;';
    hint.textContent = 'No tool usage this day';
    container.appendChild(hint);
  }
}

function renderTokenDetailGrid(d) {
  const grid = document.getElementById('tokenDetailGrid');
  grid.innerHTML = '';

  const items = [
    { label: 'Input', value: formatTokens(d.inputTokens) },
    { label: 'Output', value: formatTokens(d.outputTokens) },
    { label: 'Cache Write', value: formatTokens(d.cacheCreateTokens) },
    { label: 'Cache Read', value: formatTokens(d.cacheReadTokens) },
    { label: 'Total', value: formatTokens(d.totalTokens) },
    { label: 'Model', value: d.model !== 'unknown' ?
      d.model.replace('claude-', '').replace(/-\d{8}$/, '').replace(/-/g, ' ') : '-' },
  ];

  items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'token-detail-item';

    const lbl = document.createElement('span');
    lbl.className = 'token-detail-label';
    lbl.textContent = item.label;

    const val = document.createElement('span');
    val.className = 'token-detail-val';
    val.textContent = item.value;

    el.appendChild(lbl);
    el.appendChild(val);
    grid.appendChild(el);
  });
}

// ─── Tray icon generation ───

function generateTrayIcon() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const ctx = c.getContext('2d');
  const B = 2, OX = 2;
  function f(bx, by, bw, bh, color) {
    ctx.fillStyle = color;
    ctx.fillRect(OX + bx * B, by * B, bw * B, bh * B);
  }
  const C = '#C67B5C', E = '#1E1E1E';
  f(0, 0, 2, 2, C); f(12, 0, 2, 2, C);
  f(0, 2, 14, 10, C);
  f(0, 12, 2, 4, C); f(3, 12, 3, 4, C); f(8, 12, 3, 4, C); f(12, 12, 2, 4, C);
  f(3, 4, 1, 1, E); f(4, 5, 1, 1, E); f(3, 6, 1, 1, E);
  f(11, 4, 1, 1, E); f(10, 5, 1, 1, E); f(11, 6, 1, 1, E);
  ipcRenderer.send('tray-icon-ready', c.toDataURL('image/png'));
}

// ─── Button handlers ───

document.getElementById('btnClose').onclick = () => {
  window.close();
};

document.getElementById('btnCollapse').onclick = () => {
  ipcRenderer.send('toggle-collapsed');
};

document.getElementById('btnTheme').onclick = () => {
  ipcRenderer.send('toggle-theme');
};

document.getElementById('btnBack').onclick = () => {
  hideDayDetail();
};

document.getElementById('btnSettings').onclick = () => {
  if (settingsPanelActive) {
    hideSettings();
  } else {
    showSettings();
  }
};

document.getElementById('btnSettingsBack').onclick = () => {
  hideSettings();
};

document.getElementById('btnCopy').onclick = () => {
  copyTodayStats();
};

// Settings controls
document.getElementById('settingOpacity').addEventListener('input', (e) => {
  const val = parseInt(e.target.value) / 100;
  document.getElementById('settingOpacityVal').textContent = e.target.value + '%';
  ipcRenderer.send('set-opacity', val);
});

document.getElementById('settingOnTop').addEventListener('change', (e) => {
  ipcRenderer.send('set-always-on-top', e.target.checked);
});

document.getElementById('settingBudget').addEventListener('change', (e) => {
  const val = parseFloat(e.target.value) || 0;
  ipcRenderer.send('set-daily-budget', val);
});

document.getElementById('themeWarm').onclick = () => {
  ipcRenderer.send('set-theme', 'warm');
  document.getElementById('themeWarm').classList.add('active');
  document.getElementById('themeDark').classList.remove('active');
};

document.getElementById('themeDark').onclick = () => {
  ipcRenderer.send('set-theme', 'dark');
  document.getElementById('themeDark').classList.add('active');
  document.getElementById('themeWarm').classList.remove('active');
};

// Scale buttons
['scaleSmall', 'scaleMedium', 'scaleLarge'].forEach(id => {
  document.getElementById(id).onclick = () => {
    const scale = document.getElementById(id).dataset.scale;
    ipcRenderer.send('set-widget-scale', scale);
    document.querySelectorAll('.scale-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    // Close settings after scale change since window resizes
    setTimeout(() => hideSettings(), 300);
  };
});

// ─── IPC ───

ipcRenderer.on('stats-update', (event, data) => {
  // Don't overwrite while viewing detail or settings
  if (!detailViewActive && !settingsPanelActive) {
    updateStats(data);
  }
});

// ─── Init ───

renderMascot('sleepy');
generateTrayIcon();
console.log('Claude Companion widget ready.');
