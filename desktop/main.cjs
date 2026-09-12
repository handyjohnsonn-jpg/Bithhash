const { app, BrowserWindow, shell, session, dialog, ipcMain, clipboard, nativeImage } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const APP_NAME = '₿itHash Capital';
const APP_ID = 'live.bithashcapital.app';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/';
const UPDATE_FEED = 'https://media.bithashcapital.live/apps/latest';
const SITE_ORIGINS = new Set(['https://www.bithashcapital.live', 'https://bithashcapital.live']);
const BRAND_ICON = path.join(__dirname, '..', 'resources', 'bithash-logo.png');
const GOOGLE_HOSTS = new Set([
  'accounts.google.com',
  'accounts.googleusercontent.com',
  'oauth2.googleapis.com',
  'www.google.com',
  'google.com'
]);
const permissionDecisions = new Map();
let mainWindow = null;

function isTrustedSiteUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && SITE_ORIGINS.has(url.origin);
  } catch (_) { return false; }
}

function isGoogleAuthUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && (
      GOOGLE_HOSTS.has(url.hostname) ||
      url.hostname.endsWith('.google.com') ||
      url.hostname.endsWith('.googleusercontent.com')
    );
  } catch (_) { return false; }
}

function isAllowedRendererUrl(rawUrl) {
  return isTrustedSiteUrl(rawUrl) || isGoogleAuthUrl(rawUrl);
}

function isTrustedSender(event) {
  return Boolean(event.senderFrame && isTrustedSiteUrl(event.senderFrame.url));
}

function getDeviceSecurityId() {
  const file = path.join(app.getPath('userData'), 'device-security-id');
  try {
    if (fs.existsSync(file)) {
      const value = fs.readFileSync(file, 'utf8').trim();
      if (/^[a-f0-9-]{36}$/i.test(value)) return value;
    }
  } catch (_) {}
  const value = crypto.randomUUID();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value, { encoding: 'utf8', mode: 0o600 });
  } catch (_) {}
  return value;
}

const DEVICE_SECURITY_ID = getDeviceSecurityId();

ipcMain.handle('bithash:get-device-security-id', event => {
  if (isTrustedSender(event)) return DEVICE_SECURITY_ID;
  throw new Error('Unauthorized renderer');
});

ipcMain.handle('bithash:get-app-info', event => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  return Object.freeze({
    name: APP_NAME,
    id: APP_ID,
    version: APP_VERSION,
    platform: process.platform,
    architecture: process.arch
  });
});

// Electron 40+ keeps clipboard access in the main process. Expose only the
// minimum text operations through the trusted-site preload bridge.
ipcMain.handle('bithash:clipboard-read-text', event => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  return clipboard.readText();
});

ipcMain.handle('bithash:clipboard-write-text', (event, text) => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  if (typeof text !== 'string') throw new TypeError('Clipboard text must be a string');
  clipboard.writeText(text);
  return true;
});

function getPermissionDescription(permission) {
  switch (permission) {
    case 'geolocation':
    case 'geolocation-approximate':
      return { message: `${APP_NAME} wants to use your location for account security and location-aware features.`, detail: 'Location access is requested only when the service needs it. You can deny access and continue using the app.' };
    case 'notifications':
      return { message: `${APP_NAME} wants to show desktop security and account notifications.`, detail: 'Notifications may alert you about important account activity and security events.' };
    case 'media':
      return { message: `${APP_NAME} is requesting camera or microphone access.`, detail: 'Approve this only when you are actively using a feature that requires camera or microphone access.' };
    default:
      return { message: `${APP_NAME} is requesting additional device access.`, detail: 'Only access required by an active feature should be granted.' };
  }
}

function applyBranding(window) {
  if (!fs.existsSync(BRAND_ICON)) return;
  const icon = nativeImage.createFromPath(BRAND_ICON);
  if (icon.isEmpty()) return;
  window.setIcon(icon);
  if (process.platform === 'darwin' && app.dock) app.dock.setIcon(icon);
}

function googleWindowOptions() {
  return {
    width: 520,
    height: 760,
    minWidth: 420,
    minHeight: 620,
    title: `Google Sign-In — ${APP_NAME}`,
    icon: fs.existsSync(BRAND_ICON) ? BRAND_ICON : undefined,
    autoHideMenuBar: true,
    backgroundColor: '#080B0F',
    resizable: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: false
    }
  };
}

function configureSecureWindow(webContents) {
  webContents.setWindowOpenHandler(({ url }) => {
    // Keep Google Identity Services and its OAuth popups inside Electron.
    if (isGoogleAuthUrl(url)) return { action: 'allow', overrideBrowserWindowOptions: googleWindowOptions() };
    if (isTrustedSiteUrl(url)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });

  webContents.on('did-create-window', popupWindow => {
    popupWindow.setTitle(`Google Sign-In — ${APP_NAME}`);
    applyBranding(popupWindow);
    popupWindow.setMenuBarVisibility(false);
    popupWindow.setBackgroundColor('#080B0F');
    popupWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (isGoogleAuthUrl(url) || isTrustedSiteUrl(url)) return { action: 'allow' };
      shell.openExternal(url);
      return { action: 'deny' };
    });
    popupWindow.webContents.on('will-navigate', (event, url) => {
      if (isAllowedRendererUrl(url)) return;
      event.preventDefault();
      shell.openExternal(url);
    });
    popupWindow.webContents.on('will-redirect', (event, url) => {
      if (isAllowedRendererUrl(url)) return;
      event.preventDefault();
      shell.openExternal(url);
    });
    popupWindow.once('ready-to-show', () => popupWindow.show());
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#080B0F',
    title: `${APP_NAME} ${APP_VERSION}`,
    icon: fs.existsSync(BRAND_ICON) ? BRAND_ICON : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: false,
      spellcheck: false
    }
  });

  applyBranding(win);
  mainWindow = win;
  configureSecureWindow(win.webContents);
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedRendererUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
  win.webContents.on('will-redirect', (event, url) => {
    if (!isAllowedRendererUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (validatedURL && isTrustedSiteUrl(validatedURL)) console.error(`[${APP_NAME}] Renderer load failed: ${errorCode} ${errorDescription}`);
  });
  win.once('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL(APP_URL, { extraHeaders: 'Cache-Control: no-cache\n' });
  return win;
}

function configureAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.setFeedURL({ provider: 'generic', url: UPDATE_FEED });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = console;

  autoUpdater.on('checking-for-update', () => console.log(`[${APP_NAME}] Checking for updates from ${UPDATE_FEED}`));
  autoUpdater.on('update-available', info => {
    console.log(`[${APP_NAME}] Update available: ${info.version}`);
  });
  autoUpdater.on('update-not-available', info => {
    console.log(`[${APP_NAME}] Up to date: ${info.version}`);
  });
  autoUpdater.on('download-progress', progress => {
    console.log(`[${APP_NAME}] Update download ${Math.round(progress.percent)}%`);
  });
  autoUpdater.on('update-downloaded', async info => {
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      buttons: ['Restart and Update', 'Later'],
      defaultId: 0,
      cancelId: 1,
      title: `${APP_NAME} Update Ready`,
      message: `${APP_NAME} ${info.version} is ready to install.`,
      detail: 'The update has been downloaded and verified. Restart the application now to finish the update, or install it automatically the next time the app closes.'
    });
    if (result.response === 0) autoUpdater.quitAndInstall(false, true);
  });
  autoUpdater.on('error', error => console.error(`[${APP_NAME}] Auto-update error:`, error));

  // Check shortly after launch, then periodically while online. Failed checks
  // are non-fatal so the desktop app remains fully usable offline.
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 5000);
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 30 * 60 * 1000);
}

app.setName(APP_NAME);
app.setAppUserModelId(APP_ID);
app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: APP_VERSION, version: APP_VERSION, copyright: `Copyright © 2026 ${APP_NAME} Team` });

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) app.quit();
else {
  app.on('second-instance', () => {
    const existing = BrowserWindow.getAllWindows()[0];
    if (!existing) return;
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
  });

  app.whenReady().then(() => {
    const trustedOrigins = SITE_ORIGINS;
    const ses = session.defaultSession;
    const supportedPermissions = new Set(['geolocation', 'geolocation-approximate', 'notifications', 'media']);
    ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => trustedOrigins.has(requestingOrigin) && supportedPermissions.has(permission) && permissionDecisions.get(permission) === true);
    ses.setPermissionRequestHandler(async (webContents, permission, callback) => {
      let requestingOrigin = '';
      try { requestingOrigin = new URL(webContents?.getURL() || '').origin; } catch (_) {}
      if (!trustedOrigins.has(requestingOrigin) || !supportedPermissions.has(permission)) { callback(false); return; }
      if (permissionDecisions.has(permission)) { callback(permissionDecisions.get(permission)); return; }
      const copy = getPermissionDescription(permission);
      const result = await dialog.showMessageBox({ type: 'question', buttons: ['Allow', 'Not now'], defaultId: 0, cancelId: 1, title: APP_NAME, message: copy.message, detail: copy.detail });
      const allowed = result.response === 0;
      permissionDecisions.set(permission, allowed);
      callback(allowed);
    });
    createWindow();
    configureAutoUpdater();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
