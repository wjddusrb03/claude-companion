/**
 * Config manager for Claude Companion
 */

const fs = require('fs');
const path = require('path');

let CONFIG_PATH = null;

const DEFAULTS = {
  widgetX: -1,
  widgetY: -1,
  opacity: 0.92,
  alwaysOnTop: true,
  autoStart: false,
  firstRun: true,
  collapsed: false,
  theme: 'warm',  // 'warm' or 'dark'
  widgetScale: 'medium', // 'small', 'medium', 'large'
  dailyBudget: 0, // $ daily cost budget, 0 = off
};

function init(userDataPath) {
  CONFIG_PATH = path.join(userDataPath, 'claude-companion-config.json');
}

function validateLoaded(saved) {
  const clean = {};
  for (const key of Object.keys(DEFAULTS)) {
    if (!Object.prototype.hasOwnProperty.call(saved, key)) continue;
    const val = saved[key];
    const defType = typeof DEFAULTS[key];
    if (typeof val !== defType) continue;
    if (typeof val === 'number' && !Number.isFinite(val)) continue;
    // Range validation
    if (key === 'opacity' && (val < 0.1 || val > 1)) continue;
    if (key === 'theme' && !['warm', 'dark'].includes(val)) continue;
    if (key === 'widgetScale' && !['small', 'medium', 'large'].includes(val)) continue;
    if (key === 'dailyBudget' && (val < 0 || val > 1000)) continue;
    clean[key] = val;
  }
  return clean;
}

function load() {
  try {
    if (CONFIG_PATH && fs.existsSync(CONFIG_PATH)) {
      const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
      return { ...DEFAULTS, ...validateLoaded(JSON.parse(raw)) };
    }
  } catch (e) {
    console.error('Config load error:', e.message);
  }
  return { ...DEFAULTS };
}

function save(config) {
  if (!CONFIG_PATH) return;
  try {
    const toSave = {};
    for (const key of Object.keys(DEFAULTS)) {
      if (config[key] !== undefined && JSON.stringify(config[key]) !== JSON.stringify(DEFAULTS[key])) {
        toSave[key] = config[key];
      }
    }
    const tmpPath = CONFIG_PATH + '.tmp';
    fs.writeFileSync(tmpPath, JSON.stringify(toSave, null, 2), 'utf-8');
    fs.renameSync(tmpPath, CONFIG_PATH);
  } catch (e) {
    console.error('Config save error:', e.message);
  }
}

function update(partial) {
  const current = load();
  const updated = { ...current, ...partial };
  save(updated);
  return updated;
}

module.exports = { init, load, save, update, DEFAULTS };
