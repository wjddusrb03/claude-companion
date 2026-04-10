const { app, BrowserWindow, Tray, Menu, screen, nativeImage, ipcMain, dialog } = require('electron');
const http = require('http');
const path = require('path');
const config = require('./config');
const stats = require('./stats');

let widgetWindow = null;
let tray = null;
let httpServer = null;
let currentConfig = {};
let refreshTimer = null;
let lastStatsHash = '';

const PORT = 9878;
const MAX_BODY = 4096;

const SCALE_SIZES = {
  small:  { width: 260, height: 520 },
  medium: { width: 320, height: 620 },
  large:  { width: 400, height: 740 },
};

function getWidgetSize() {
  const scale = currentConfig.widgetScale || 'medium';
  return SCALE_SIZES[scale] || SCALE_SIZES.medium;
}

// ─── Widget Window ───

function createWidget() {
  const display = screen.getPrimaryDisplay();
  const { width: sw, height: sh } = display.workAreaSize;
  const { x: wx, y: wy } = display.workArea;
  const size = getWidgetSize();

  let x = currentConfig.widgetX;
  let y = currentConfig.widgetY;
  if (x === -1 || y === -1) {
    x = wx + sw - size.width - 20;
    y = wy + 60;
  }

  widgetWindow = new BrowserWindow({
    x, y,
    width: size.width,
    height: size.height,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: currentConfig.alwaysOnTop,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      defaultEncoding: 'UTF-8',
    },
  });

  widgetWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  widgetWindow.setAlwaysOnTop(currentConfig.alwaysOnTop, 'floating');
  widgetWindow.setOpacity(currentConfig.opacity || 0.92);
  widgetWindow.showInactive();

  widgetWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      widgetWindow.hide();
    }
  });

  widgetWindow.on('moved', () => {
    if (!widgetWindow) return;
    const [wx, wy] = widgetWindow.getPosition();
    currentConfig = config.update({ widgetX: wx, widgetY: wy });
  });

  widgetWindow.webContents.on('did-finish-load', () => {
    sendStats();
    if (currentConfig.firstRun) {
      currentConfig = config.update({ firstRun: false });
    }
  });
}

// ─── Send stats to renderer ───

function sendStats() {
  if (!widgetWindow || widgetWindow.isDestroyed()) return;
  const today = stats.getToday();
  const weekly = stats.getWeekly();
  widgetWindow.webContents.send('stats-update', { today, weekly, config: currentConfig });
}

// Refresh stats every 30 seconds, but only if data changed
function startRefreshTimer() {
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    const today = stats.getToday();
    const hash = `${today.totalTools}-${today.stops}-${today.totalCostUSD}-${today.model}`;
    if (hash !== lastStatsHash) {
      lastStatsHash = hash;
      sendStats();
    }
  }, 30000);
}

// ─── IPC Handlers ───

ipcMain.on('request-stats', () => {
  sendStats();
});

ipcMain.on('widget-drag-end', (event, pos) => {
  if (pos) currentConfig = config.update({ widgetX: pos.x, widgetY: pos.y });
});

ipcMain.on('toggle-collapsed', () => {
  currentConfig = config.update({ collapsed: !currentConfig.collapsed });
  if (widgetWindow) {
    const size = getWidgetSize();
    const h = currentConfig.collapsed ? 100 : size.height;
    widgetWindow.setSize(size.width, h);
  }
  sendStats();
});

ipcMain.on('toggle-theme', () => {
  const newTheme = currentConfig.theme === 'warm' ? 'dark' : 'warm';
  currentConfig = config.update({ theme: newTheme });
  sendStats();
});

ipcMain.on('set-theme', (event, theme) => {
  if (theme === 'warm' || theme === 'dark') {
    currentConfig = config.update({ theme });
    sendStats();
  }
});

ipcMain.on('set-opacity', (event, val) => {
  if (typeof val === 'number' && Number.isFinite(val)) {
    const clamped = Math.max(0.3, Math.min(1, val));
    currentConfig = config.update({ opacity: clamped });
    if (widgetWindow) widgetWindow.setOpacity(clamped);
  }
});

ipcMain.on('set-always-on-top', (event, val) => {
  if (typeof val === 'boolean') {
    currentConfig = config.update({ alwaysOnTop: val });
    if (widgetWindow) widgetWindow.setAlwaysOnTop(val, 'floating');
    if (tray) tray.setContextMenu(buildTrayMenu());
  }
});

ipcMain.on('set-widget-scale', (event, scale) => {
  if (['small', 'medium', 'large'].includes(scale)) {
    currentConfig = config.update({ widgetScale: scale });
    if (widgetWindow) {
      const size = SCALE_SIZES[scale];
      widgetWindow.setSize(size.width, size.height);
    }
    sendStats();
  }
});

ipcMain.on('set-daily-budget', (event, val) => {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 1000) {
    currentConfig = config.update({ dailyBudget: val });
    sendStats();
  }
});

ipcMain.on('set-widget-height', (event, height) => {
  if (widgetWindow && typeof height === 'number' && Number.isFinite(height)) {
    const size = getWidgetSize();
    const h = Math.min(900, Math.max(100, height));
    widgetWindow.setSize(size.width, h);
  }
});

ipcMain.on('get-day-detail', (event, dateKey) => {
  if (typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    const detail = stats.getDayDetail(dateKey);
    event.reply('day-detail', detail);
  }
});

ipcMain.on('tray-icon-ready', (event, dataURL) => {
  if (tray && dataURL) {
    try { tray.setImage(nativeImage.createFromDataURL(dataURL)); } catch (e) {}
  }
});

// ─── System Tray ───

function createTray() {
  const placeholder = nativeImage.createFromBuffer(
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAADklEQVQ4T2NkoBAwMtQHABY4AkFqVLblAAAAAElFTkSuQmCC', 'base64')
  );
  tray = new Tray(placeholder);
  tray.setToolTip('Claude Companion');
  tray.setContextMenu(buildTrayMenu());
  tray.on('click', () => {
    if (widgetWindow) {
      widgetWindow.isVisible() ? widgetWindow.hide() : widgetWindow.show();
    }
  });
}

function buildTrayMenu() {
  const today = stats.getToday();
  return Menu.buildFromTemplate([
    { label: `Today: ${today.totalTools} tools, ${today.stops} responses`, enabled: false },
    { label: `Streak: ${today.streak} days`, enabled: false },
    { type: 'separator' },
    { label: 'Show/Hide Widget', click: () => {
      if (widgetWindow) widgetWindow.isVisible() ? widgetWindow.hide() : widgetWindow.show();
    }},
    { label: `Always on Top${currentConfig.alwaysOnTop ? '  [ON]' : ''}`, click: () => {
      currentConfig = config.update({ alwaysOnTop: !currentConfig.alwaysOnTop });
      if (widgetWindow) widgetWindow.setAlwaysOnTop(currentConfig.alwaysOnTop, 'floating');
      if (tray) tray.setContextMenu(buildTrayMenu());
    }},
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]);
}

// ─── HTTP Server ───

function readBody(req, res, callback) {
  const chunks = [];
  let size = 0;
  let destroyed = false;
  req.on('error', () => {});
  req.on('data', (c) => {
    size += c.length;
    if (size > MAX_BODY && !destroyed) {
      destroyed = true;
      res.writeHead(413); res.end('Payload too large');
      req.destroy();
    }
    if (!destroyed) chunks.push(c);
  });
  req.on('end', () => {
    if (destroyed) return;
    callback(Buffer.concat(chunks).toString('utf-8'));
  });
}

function startHttpServer() {
  httpServer = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }

    const json = (data) => {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };

    if (req.method === 'POST' && req.url === '/event') {
      readBody(req, res, (body) => {
        try {
          const d = JSON.parse(body);
          const type = d.type || 'stop';
          const detail = d.detail || null;
          const result = stats.recordEvent(type, detail);
          sendStats();
          if (tray) tray.setContextMenu(buildTrayMenu());
          json({ success: true, stats: result });
        } catch (e) {
          json({ success: false, error: 'Invalid JSON' });
        }
      });
    } else if (req.method === 'GET' && req.url === '/stats') {
      json(stats.getToday());
    } else if (req.method === 'GET' && req.url === '/weekly') {
      json(stats.getWeekly());
    } else if (req.method === 'GET' && req.url === '/health') {
      json({ status: 'ok', version: '1.0.0', userData: app.getPath('userData') });
    } else {
      res.writeHead(404); res.end('Not Found');
    }
  });

  httpServer.listen(PORT, '127.0.0.1', () => {
    console.log(`Claude Companion listening on http://127.0.0.1:${PORT}`);
  });

  httpServer.on('error', (err) => {
    console.error('Server error:', err.message);
    if (err.code === 'EADDRINUSE') {
      dialog.showErrorBox(
        'Claude Companion - Port Conflict',
        `Port ${PORT} is already in use.\nAnother instance may be running.`
      );
    }
  });
}

// ─── App Lifecycle ───

app.on('window-all-closed', () => {});

app.whenReady().then(() => {
  config.init(app.getPath('userData'));
  stats.init(app.getPath('userData'));
  currentConfig = config.load();

  stats.cleanup(); // Remove old data
  createWidget();
  createTray();
  startHttpServer();
  startRefreshTimer();

  console.log('Claude Companion ready.');
});

app.on('before-quit', () => {
  clearInterval(refreshTimer);
  if (httpServer) httpServer.close();
  if (tray) { tray.destroy(); tray = null; }
});
