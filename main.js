'use strict';
// Yugure main process: the wallpaper window, the settings window, the menu bar icon,
// settings, the music permission and self-updates.
const { app, BrowserWindow, Tray, Menu, nativeImage, screen, powerMonitor, ipcMain, session, desktopCapturer, systemPreferences, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// System-audio loopback for screen capture on macOS (14.2+ uses the Core Audio tap).
app.commandLine.appendSwitch('enable-features', 'MacLoopbackAudioForScreenShare,MacSckSystemAudioLoopbackOverride,MacCatapLoopbackAudioForScreenShare');

if (!app.requestSingleInstanceLock()) { app.quit(); return; }

const CODE_DIR = global.YUGURE_CODE_DIR || __dirname; // set by boot.js when running an update
const codeVersion = () => { try { return JSON.parse(fs.readFileSync(path.join(CODE_DIR, 'package.json'), 'utf8')).version; } catch { return app.getVersion(); } };
const newer = (a, b) => { const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); return false; };
let win = null, prefs = null, tray = null, settings, cursorTimer = null, lastCursor = '', musicStatus = 'off', demoDance = false, firstRun = false;
const lock = { screen: false, sleep: false };
const DEFAULTS = { bloomMode: 'time', skyMode: 'time', weatherMode: 'auto', battery: 'onBattery', paused: false, openAtLogin: false, music: null, musicDenied: false };
const CHOICES = { bloomMode: ['time', 'always', 'demo'], skyMode: ['time', 'sunset', 'demo'], weatherMode: ['auto', 'clear', 'rain', 'snow'], battery: ['onBattery', 'always', 'never'] };
const TOGGLES = ['music', 'paused', 'openAtLogin'];
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  let s; try { s = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { s = { ...DEFAULTS }; firstRun = true; }
  if (s.music === null) s.music = app.isPackaged; // in development, don't trigger the macOS prompt by surprise
  return s;
}
function saveSettings() {
  try { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); }
  catch (e) { console.error('could not save settings', e); }
}

const alive = w => !!(w && !w.isDestroyed());
function logLine(msg) {
  try { fs.appendFileSync(path.join(app.getPath('userData'), 'cpu.log'), `${new Date().toISOString()} ${msg}\n`); } catch { /* never break the app */ }
}
const saverOn = () => settings.battery === 'always' || (settings.battery === 'onBattery' && powerMonitor.isOnBatteryPower());
const isPaused = () => !!(lock.screen || lock.sleep || settings.paused);
function screenAccess() { try { return systemPreferences.getMediaAccessStatus('screen'); } catch { return 'unknown'; } }
// The "screen" status doesn't cover the audio-only permission newer macOS asks for, so we
// don't gate on it: the page simply tries, and a real "no" from the user is remembered.
function musicAllowed() {
  if (screenAccess() === 'granted') settings.musicDenied = false;
  return !settings.musicDenied;
}
const shownMusicStatus = () => !settings.music ? 'off' : (!musicAllowed() ? 'denied' : musicStatus);
const rendererSettings = () => ({
  bloomMode: settings.bloomMode, skyMode: settings.skyMode, weatherMode: settings.weatherMode, saver: saverOn(),
  paused: isPaused(), demoDance, music: settings.music, musicAllowed: musicAllowed(),
});
const allSettings = () => ({ ...settings, demoDance, musicStatus: shownMusicStatus(), version: codeVersion(), packaged: app.isPackaged });

function push() {
  if (alive(win)) win.webContents.send('settings', rendererSettings());
  if (alive(prefs)) prefs.webContents.send('settings:all', allSettings());
  if (isPaused()) stopCursor(); else startCursor();
}

// The wallpaper ignores the mouse, so the main process tells the page where the cursor is,
// a few times a second and only when it has moved.
function startCursor() {
  if (cursorTimer) return;
  cursorTimer = setInterval(() => {
    if (!alive(win)) return;
    const p = screen.getCursorScreenPoint(), b = win.getBounds(), key = p.x + ',' + p.y;
    if (key === lastCursor) return;
    lastCursor = key;
    win.webContents.send('cursor', { x: (p.x - b.x) / b.width, y: (p.y - b.y) / b.height });
  }, 120);
}
function stopCursor() { clearInterval(cursorTimer); cursorTimer = null; }

function createWallpaper() {
  const b = screen.getPrimaryDisplay().bounds;
  win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    type: 'desktop', // wallpaper level: under every window and under the desktop icons
    frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, focusable: false, hasShadow: false, skipTaskbar: true,
    enableLargerThanScreen: true, show: false, backgroundColor: '#e89a86',
    webPreferences: { preload: path.join(CODE_DIR, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.setIgnoreMouseEvents(true);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.loadFile(path.join(CODE_DIR, 'index.html'));
  win.once('ready-to-show', () => { win.setBounds(screen.getPrimaryDisplay().bounds); win.showInactive(); });
  // Watchdog: if the page crashes or hangs, reload it.
  win.webContents.on('render-process-gone', () => setTimeout(() => alive(win) && win.reload(), 1000));
  win.on('unresponsive', () => setTimeout(() => alive(win) && win.reload(), 1000));
  win.webContents.on('did-finish-load', () => {
    push();
    // Tell boot.js this version started fine.
    if (global.YUGURE_BOOT_MARKER) try { fs.writeFileSync(global.YUGURE_BOOT_MARKER, JSON.stringify({ trying: codeVersion(), ok: true })); } catch { /* ignore */ }
  });
}

// The settings window: opens when Yugure is opened from Launchpad/Applications while it's
// running, from the menu bar icon, and once on the very first run.
function openSettings() {
  if (alive(prefs)) { prefs.show(); prefs.focus(); app.focus({ steal: true }); return; }
  prefs = new BrowserWindow({
    width: 440, height: 680, resizable: false, maximizable: false, fullscreenable: false, title: 'Yugure',
    titleBarStyle: 'hiddenInset', backgroundColor: '#231a33', show: false,
    webPreferences: { preload: path.join(CODE_DIR, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  prefs.loadFile(path.join(CODE_DIR, 'settings.html'));
  prefs.once('ready-to-show', () => { prefs.show(); prefs.focus(); app.focus({ steal: true }); });
  prefs.on('closed', () => { prefs = null; });
}

// ---------- updates without reinstalling ----------
// Every 5 minutes, look at the project folder (Documents/Yugure). If its package.json has a
// higher version, copy the code files into userData/code and relaunch. The app bundle and its
// signature never change, so macOS keeps the music permission.
const SOURCE_DIR = () => path.join(app.getPath('documents'), 'Yugure');
const KEY_FILES = ['package.json', 'main.js', 'preload.js', 'index.html', 'index.js', 'scene.js', 'music.js', 'settings.html', 'settings.js'];
function checkForUpdate() {
  if (!app.isPackaged) return;
  try {
    const src = JSON.parse(fs.readFileSync(path.join(SOURCE_DIR(), 'package.json'), 'utf8'));
    if (src.name !== 'yugure' || !newer(src.version, codeVersion())) return;
    const userData = app.getPath('userData'), tmp = path.join(userData, 'code-tmp'), dest = path.join(userData, 'code');
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    for (const f of fs.readdirSync(SOURCE_DIR())) {
      if (f.startsWith('.') || !/\.(js|html|json|png)$/.test(f) || /draft|^test\.html$|package-lock/.test(f)) continue;
      const p = path.join(SOURCE_DIR(), f); if (fs.statSync(p).isFile()) fs.copyFileSync(p, path.join(tmp, f));
    }
    if (!KEY_FILES.every(f => fs.existsSync(path.join(tmp, f)))) { fs.rmSync(tmp, { recursive: true, force: true }); return; }
    fs.rmSync(dest, { recursive: true, force: true }); fs.renameSync(tmp, dest);
    logLine(`updating to ${src.version}`);
    app.relaunch(); app.exit(0);
  } catch (e) { console.error('update check failed', e); }
}

// Screen & System Audio Recording: answer the page's request with the system sound.
function setupCapture() {
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
    if (!musicAllowed()) { cb({}); return; }
    // Without screen access, try sound only (works with macOS's audio-only permission).
    if (screenAccess() !== 'granted') { try { cb({ audio: 'loopback' }); } catch (e) { logLine(`audio-only answer failed: ${e.message}`); cb({}); } return; }
    desktopCapturer.getSources({ types: ['screen'] })
      .then(sources => sources.length ? cb({ video: sources[0], audio: 'loopback' }) : cb({}))
      .catch(() => cb({}));
  }, { useSystemPicker: false });
}

// A small pixel sakura flower for the menu bar (template image, so macOS tints it).
function trayIcon() {
  const S = 32, buf = Buffer.alloc(S * S * 4), c = S / 2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + Math.PI / 2;
    const petal = Math.abs(Math.cos(a * 2.5)), edge = 5 + 9 * Math.pow(petal, 0.7);
    const notch = petal > 0.97 && r > edge - 3;
    const on = (r < edge && !notch && !(r > 2 && r < 3.6)) || r < 1.6;
    const i = (y * S + x) * 4;
    buf[i] = 0; buf[i + 1] = 0; buf[i + 2] = 0; buf[i + 3] = on ? 255 : 0;
  }
  const img = nativeImage.createFromBitmap(buf, { width: S, height: S, scaleFactor: 2 });
  img.setTemplateImage(true);
  return img;
}

function set(key, value) {
  if (key === 'openAtLogin' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!value });
  if (key === 'music' && value) settings.musicDenied = false;
  settings[key] = value; saveSettings(); push(); buildMenu();
}
function setDemo(on) { demoDance = !!on; push(); buildMenu(); }
const MUSIC_LABEL = { listening: '🎵 تسمع موسيقاك الحين', quiet: '🎵 تنتظر موسيقى', off: '🎵 السماع مقفل', denied: '🎵 ما فيه صلاحية للصوت', error: '🎵 ما قدرت تسمع الصوت' };

function buildMenu() {
  if (!tray) return;
  const radio = (label, key, value) => ({ label, type: 'radio', checked: settings[key] === value, click: () => set(key, value) });
  const status = shownMusicStatus();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Yugure ${codeVersion()}`, enabled: false },
    { label: 'الإعدادات…', click: openSettings },
    { type: 'separator' },
    { label: MUSIC_LABEL[status] || MUSIC_LABEL.off, enabled: false },
    ...(status === 'denied' ? [{ label: 'افتحي إعدادات الصلاحية…', click: openPrivacy }] : []),
    { label: 'ترقص على موسيقاي', type: 'checkbox', checked: !!settings.music, click: m => set('music', m.checked) },
    { label: 'رقصة تجريبية (بدون موسيقى)', type: 'checkbox', checked: demoDance, click: m => setDemo(m.checked) },
    { type: 'separator' },
    { label: 'السما', submenu: [radio('تتبع الوقت', 'skyMode', 'time'), radio('غروب دايمًا', 'skyMode', 'sunset'), radio('عرض سريع (يوم كامل في دقيقتين)', 'skyMode', 'demo')] },
    { label: 'الساكورا', submenu: [radio('تتبع الوقت', 'bloomMode', 'time'), radio('مزهرة دايمًا', 'bloomMode', 'always'), radio('عرض سريع', 'bloomMode', 'demo')] },
    { label: 'الطقس', submenu: [radio('تلقائي (مطر خفيف أحيانًا)', 'weatherMode', 'auto'), radio('صافي دايمًا', 'weatherMode', 'clear'), radio('مطر', 'weatherMode', 'rain'), radio('ثلج', 'weatherMode', 'snow')] },
    { type: 'separator' },
    { label: 'إيقاف الحركة مؤقتًا', type: 'checkbox', checked: settings.paused, click: m => set('paused', m.checked) },
    { type: 'separator' },
    { label: 'إنهاء Yugure', click: () => app.quit() },
  ]));
}
const openPrivacy = () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');

// Light CPU log (one line a minute) so we can check the battery cost.
function startCpuLog() {
  setInterval(() => {
    try {
      const file = path.join(app.getPath('userData'), 'cpu.log');
      if (fs.existsSync(file) && fs.statSync(file).size > 200000) fs.writeFileSync(file, '');
      const cpu = app.getAppMetrics().reduce((s, m) => s + (m.cpu ? m.cpu.percentCPUUsage : 0), 0);
      logLine(`cpu=${cpu.toFixed(1)}% paused=${isPaused()} saver=${saverOn()} music=${musicStatus}`);
    } catch { /* logging must never break the app */ }
  }, 60000);
}

app.whenReady().then(() => {
  if (app.dock) app.dock.hide();
  Menu.setApplicationMenu(null);
  settings = loadSettings();
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!settings.openAtLogin });

  ipcMain.handle('settings:get', () => rendererSettings());
  ipcMain.handle('settings:all', () => allSettings());
  ipcMain.on('settings:set', (_e, key, value) => {
    if (CHOICES[key]) { if (CHOICES[key].includes(value)) set(key, value); }
    else if (TOGGLES.includes(key)) set(key, !!value);
  });
  ipcMain.on('settings:demo', (_e, on) => setDemo(on));
  ipcMain.on('settings:privacy', openPrivacy);
  ipcMain.on('app:quit', () => app.quit());
  ipcMain.on('music:status', (_e, raw) => {
    const [s, detail] = String(raw).split(':');
    if (detail) logLine(`music error detail: ${detail}`);
    if (s === 'denied') { settings.musicDenied = true; saveSettings(); } // asked once; don't ask again
    if (s !== musicStatus) logLine(`music: ${s} (screen access: ${screenAccess()})`);
    musicStatus = s; buildMenu(); push();
  });

  setupCapture();
  logLine(`start ${codeVersion()} music=${settings.music} screen access=${screenAccess()} allowed=${musicAllowed()}`);
  tray = new Tray(trayIcon());
  tray.setToolTip('Yugure');
  tray.on('mouse-down', buildMenu); // refresh the permission status when the menu opens
  buildMenu();
  createWallpaper();
  startCpuLog();
  setInterval(checkForUpdate, 5 * 60 * 1000);
  if (firstRun) setTimeout(openSettings, 1500);

  // Sleep completely when the screen is locked or the Mac sleeps.
  powerMonitor.on('lock-screen', () => { lock.screen = true; push(); });
  powerMonitor.on('unlock-screen', () => { lock.screen = false; push(); });
  powerMonitor.on('suspend', () => { lock.sleep = true; push(); });
  powerMonitor.on('resume', () => { lock.sleep = false; push(); });
  powerMonitor.on('on-battery', push);
  powerMonitor.on('on-ac', push);

  // If the screen size changes, resize and redraw at the new size.
  const refit = () => { if (alive(win)) { win.setBounds(screen.getPrimaryDisplay().bounds); win.reload(); } };
  screen.on('display-metrics-changed', refit);
  screen.on('display-added', refit);
  screen.on('display-removed', refit);
});

// Opening Yugure again (Launchpad, Applications, Spotlight) shows the settings.
app.on('second-instance', () => app.isReady() && openSettings());
app.on('activate', () => app.isReady() && openSettings());
app.on('window-all-closed', e => e.preventDefault());
