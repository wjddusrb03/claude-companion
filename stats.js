/**
 * Stats tracker - collects, aggregates, and persists Claude Code usage data
 */

const fs = require('fs');
const path = require('path');

let STATS_PATH = null;
let META_PATH = null;

function init(userDataPath) {
  STATS_PATH = path.join(userDataPath, 'claude-companion-stats.json');
  META_PATH = path.join(userDataPath, 'claude-companion-meta.json');
}

// ─── Date helpers ───

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function yesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ─── Stats data ───

function emptyDay() {
  return {
    sessions: 0,
    stops: 0,
    errors: 0,
    notifications: 0,
    tools: {
      edit: 0,
      write: 0,
      bash: 0,
      grep: 0,
      glob: 0,
      read: 0,
      agent: 0,
      other: 0,
    },
    // Hourly activity (24 slots - tool uses per hour)
    hourly: new Array(24).fill(0),
    // Token usage
    inputTokens: 0,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
    totalCostUSD: 0,
    model: 'unknown',
    firstEvent: null,
    lastEvent: null,
  };
}

function loadAllStats() {
  try {
    if (STATS_PATH && fs.existsSync(STATS_PATH)) {
      return JSON.parse(fs.readFileSync(STATS_PATH, 'utf-8'));
    }
  } catch (e) {
    console.error('Stats load error:', e.message);
  }
  return {};
}

function saveAllStats(data) {
  if (!STATS_PATH) return;
  try {
    const tmpPath = STATS_PATH + '.tmp';
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STATS_PATH);
  } catch (e) {
    console.error('Stats save error:', e.message);
  }
}

function loadMeta() {
  try {
    if (META_PATH && fs.existsSync(META_PATH)) {
      return JSON.parse(fs.readFileSync(META_PATH, 'utf-8'));
    }
  } catch (e) {
    console.error('Meta load error:', e.message);
  }
  return { currentStreak: 0, longestStreak: 0, lastActiveDate: null, totalSessions: 0 };
}

function saveMeta(meta) {
  if (!META_PATH) return;
  try {
    const tmpPath = META_PATH + '.tmp';
    fs.writeFileSync(tmpPath, JSON.stringify(meta, null, 2), 'utf-8');
    fs.renameSync(tmpPath, META_PATH);
  } catch (e) {
    console.error('Meta save error:', e.message);
  }
}

// ─── Event recording ───

function recordEvent(type, detail) {
  const all = loadAllStats();
  const key = todayKey();
  if (!all[key]) all[key] = emptyDay();
  const day = all[key];
  const now = new Date().toISOString();

  if (!day.firstEvent) day.firstEvent = now;
  day.lastEvent = now;

  // Ensure hourly array exists (migration for old data)
  if (!Array.isArray(day.hourly)) day.hourly = new Array(24).fill(0);

  const hour = new Date().getHours();

  switch (type) {
    case 'stop':
      day.stops++;
      day.hourly[hour]++;
      break;
    case 'error':
      day.errors++;
      break;
    case 'notification':
      day.notifications++;
      break;
    case 'session':
      day.sessions++;
      day.hourly[hour]++;
      break;
    case 'tool': {
      const tool = (detail && typeof detail === 'string' ? detail : 'other').toLowerCase();
      if (Object.prototype.hasOwnProperty.call(day.tools, tool)) {
        day.tools[tool]++;
      } else {
        day.tools.other++;
      }
      day.hourly[hour]++;
      break;
    }
    case 'usage':
      if (detail && typeof detail === 'object') {
        day.inputTokens += (detail.inputTokens || 0);
        day.outputTokens += (detail.outputTokens || 0);
        day.cacheCreateTokens += (detail.cacheCreateTokens || 0);
        day.cacheReadTokens += (detail.cacheReadTokens || 0);
        day.totalCostUSD = Math.round((day.totalCostUSD + (detail.totalCostUSD || 0)) * 10000) / 10000;
        if (detail.model && detail.model !== 'unknown') day.model = detail.model;
      }
      break;
  }

  saveAllStats(all);
  updateStreak();
  return getToday();
}

// ─── Streak calculation ───

function updateStreak() {
  const meta = loadMeta();
  const today = todayKey();

  if (meta.lastActiveDate === today) return meta;

  const yesterday = yesterdayKey();

  if (meta.lastActiveDate === yesterday) {
    meta.currentStreak++;
  } else {
    meta.currentStreak = 1;
  }

  meta.lastActiveDate = today;
  if (meta.currentStreak > meta.longestStreak) {
    meta.longestStreak = meta.currentStreak;
  }

  saveMeta(meta);
  return meta;
}

// ─── Queries ───

function getToday() {
  const all = loadAllStats();
  const key = todayKey();
  const day = all[key] || emptyDay();
  const meta = loadMeta();

  const totalTools = Object.values(day.tools).reduce((a, b) => a + b, 0);

  // Calculate active time
  let activeMinutes = 0;
  if (day.firstEvent && day.lastEvent) {
    activeMinutes = Math.max(0, Math.round((new Date(day.lastEvent) - new Date(day.firstEvent)) / 60000));
  }

  const totalTokens = (day.inputTokens || 0) + (day.outputTokens || 0) +
    (day.cacheCreateTokens || 0) + (day.cacheReadTokens || 0);

  return {
    date: key,
    sessions: day.sessions,
    stops: day.stops,
    errors: day.errors,
    notifications: day.notifications,
    tools: day.tools,
    totalTools,
    activeMinutes,
    streak: meta.currentStreak,
    longestStreak: meta.longestStreak,
    // Token usage
    inputTokens: day.inputTokens || 0,
    outputTokens: day.outputTokens || 0,
    cacheCreateTokens: day.cacheCreateTokens || 0,
    cacheReadTokens: day.cacheReadTokens || 0,
    totalTokens,
    totalCostUSD: day.totalCostUSD || 0,
    model: day.model || 'unknown',
    // Yesterday's cost for trend comparison
    yesterdayCostUSD: (all[yesterdayKey()] || emptyDay()).totalCostUSD || 0,
  };
}

function getDayDetail(dateKey) {
  const all = loadAllStats();
  const day = all[dateKey] || emptyDay();
  const totalTools = Object.values(day.tools).reduce((a, b) => a + b, 0);

  let activeMinutes = 0;
  if (day.firstEvent && day.lastEvent) {
    activeMinutes = Math.max(0, Math.round((new Date(day.lastEvent) - new Date(day.firstEvent)) / 60000));
  }

  const totalTokens = (day.inputTokens || 0) + (day.outputTokens || 0) +
    (day.cacheCreateTokens || 0) + (day.cacheReadTokens || 0);

  // Ensure hourly data exists
  const hourly = Array.isArray(day.hourly) ? day.hourly : new Array(24).fill(0);

  // Find peak hour
  let peakHour = 0;
  let peakVal = 0;
  hourly.forEach((v, i) => { if (v > peakVal) { peakVal = v; peakHour = i; } });

  // Parse date for display
  const d = new Date(dateKey + 'T12:00:00');
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return {
    date: dateKey,
    dayName: dayNames[d.getDay()],
    monthDay: `${monthNames[d.getMonth()]} ${d.getDate()}`,
    sessions: day.sessions,
    stops: day.stops,
    errors: day.errors,
    tools: day.tools,
    totalTools,
    activeMinutes,
    hourly,
    peakHour,
    peakActivity: peakVal,
    inputTokens: day.inputTokens || 0,
    outputTokens: day.outputTokens || 0,
    cacheCreateTokens: day.cacheCreateTokens || 0,
    cacheReadTokens: day.cacheReadTokens || 0,
    totalTokens,
    totalCostUSD: day.totalCostUSD || 0,
    model: day.model || 'unknown',
    isToday: dateKey === todayKey(),
  };
}

function getWeekly() {
  const all = loadAllStats();
  const days = [];
  let weeklyTotalCost = 0;
  let weeklyTotalTokens = 0;
  let weeklyTotalTools = 0;

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const day = all[key] || emptyDay();
    const totalTools = Object.values(day.tools).reduce((a, b) => a + b, 0);
    const dayCost = day.totalCostUSD || 0;
    const dayTokens = (day.inputTokens || 0) + (day.outputTokens || 0) +
      (day.cacheCreateTokens || 0) + (day.cacheReadTokens || 0);

    weeklyTotalCost += dayCost;
    weeklyTotalTokens += dayTokens;
    weeklyTotalTools += totalTools;

    days.push({
      date: key,
      dayLabel: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()],
      totalTools,
      stops: day.stops,
      cost: dayCost,
    });
  }

  return {
    days,
    weeklyTotalCost: Math.round(weeklyTotalCost * 100) / 100,
    weeklyTotalTokens,
    weeklyTotalTools,
  };
}

// ─── Cleanup old data (keep 90 days) ───

function cleanup() {
  const all = loadAllStats();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 90);
  const cutoffKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;

  let changed = false;
  for (const key of Object.keys(all)) {
    if (key < cutoffKey) {
      delete all[key];
      changed = true;
    }
  }
  if (changed) saveAllStats(all);
}

module.exports = { init, recordEvent, getToday, getWeekly, getDayDetail, cleanup, todayKey };
