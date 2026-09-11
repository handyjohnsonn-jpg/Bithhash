const { app, BrowserWindow, shell, session, dialog, ipcMain, Notification, safeStorage } = require('electron');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const APP_NAME = '₿itHash Capital';
const APP_ID = 'live.bithashcapital.app';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/index.html';
const SITE_ORIGINS = new Set(['https://www.bithashcapital.live', 'https://bithashcapital.live']);
const BRAND_ICON = path.join(__dirname, '..', 'resources', 'bithash-logo.png');
const GOOGLE_HOSTS = new Set(['accounts.google.com', 'accounts.googleusercontent.com', 'oauth2.googleapis.com', 'www.google.com', 'google.com']);
const AUTH_STORE_FILE = path.join(app.getPath('userData'), 'auth-session.bin');
const permissionDecisions = new Map();
const rendererRecovery = new WeakMap();

function isTrustedSiteUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && SITE_ORIGINS.has(url.origin);
  } catch (_) { return false; }
}

function isGoogleAuthUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && (GOOGLE_HOSTS.has(url.hostname) || url.hostname.endsWith('.google.com') || url.hostname.endsWith('.googleusercontent.com'));
  } catch (_) { return false; }
}

function isAllowedRendererUrl(rawUrl) { return isTrustedSiteUrl(rawUrl) || isGoogleAuthUrl(rawUrl); }

function isTrustedSender(event) {
  return Boolean(event.senderFrame && isTrustedSiteUrl(event.senderFrame.url));
}

function openExternalSafe(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:' && url.protocol !== 'mailto:') return false;
    shell.openExternal(url.toString());
    return true;
  } catch (_) { return false; }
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

function validateAuthToken(token) {
  if (typeof token !== 'string') return '';
  const value = token.trim();
  // The backend owns JWT validation. Here we only reject malformed/oversized IPC input.
  if (!value || value.length > 16384 || /[\u0000-\u001f\u007f]/.test(value)) return '';
  return value;
}

function writeEncryptedAuthToken(token) {
  const value = validateAuthToken(token);
  if (!value) {
    try { if (fs.existsSync(AUTH_STORE_FILE)) fs.rmSync(AUTH_STORE_FILE, { force: true }); } catch (_) {}
    return false;
  }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('OS secure storage is unavailable');
  const encrypted = safeStorage.encryptString(value);
  fs.mkdirSync(path.dirname(AUTH_STORE_FILE), { recursive: true });
  fs.writeFileSync(AUTH_STORE_FILE, encrypted, { mode: 0o600 });
  return true;
}

function readEncryptedAuthToken() {
  try {
    if (!safeStorage.isEncryptionAvailable() || !fs.existsSync(AUTH_STORE_FILE)) return '';
    const encrypted = fs.readFileSync(AUTH_STORE_FILE);
    return validateAuthToken(safeStorage.decryptString(encrypted));
  } catch (_) {
    return '';
  }
}

function clearEncryptedAuthToken() {
  try { fs.rmSync(AUTH_STORE_FILE, { force: true }); } catch (_) {}
}

ipcMain.handle('bithash:get-device-security-id', event => {
  if (isTrustedSender(event)) return DEVICE_SECURITY_ID;
  throw new Error('Unauthorized renderer');
});

ipcMain.handle('bithash:get-app-info', event => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  return Object.freeze({ name: APP_NAME, id: APP_ID, version: APP_VERSION, platform: process.platform, architecture: process.arch, home: APP_URL });
});

ipcMain.handle('bithash:get-auth-session', event => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  return Object.freeze({ token: readEncryptedAuthToken() });
});

ipcMain.handle('bithash:save-auth-session', (event, token) => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  const value = validateAuthToken(token);
  if (!value) {
    clearEncryptedAuthToken();
    return false;
  }
  try {
    writeEncryptedAuthToken(value);
    return true;
  } catch (error) {
    console.error(`[${APP_NAME}] Secure auth storage failed:`, error.message);
    return false;
  }
});

ipcMain.handle('bithash:clear-auth-session', event => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  clearEncryptedAuthToken();
  return true;
});

ipcMain.handle('bithash:show-notification', event => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  if (!Notification.isSupported()) return false;
  const notification = new Notification({
    title: APP_NAME,
    body: 'You have a new account notification.',
    icon: fs.existsSync(BRAND_ICON) ? BRAND_ICON : undefined,
    silent: false
  });
  notification.show();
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
      devTools: false,
      partition: 'persist:bithash-auth'
    }
  };
}

function configureSecureWindow(webContents) {
  webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleAuthUrl(url)) return { action: 'allow', overrideBrowserWindowOptions: googleWindowOptions() };
    if (isTrustedSiteUrl(url)) return { action: 'allow' };
    openExternalSafe(url);
    return { action: 'deny' };
  });

  webContents.on('did-create-window', popupWindow => {
    popupWindow.setTitle(`Google Sign-In — ${APP_NAME}`);
    if (fs.existsSync(BRAND_ICON)) popupWindow.setIcon(BRAND_ICON);
    popupWindow.setMenuBarVisibility(false);
    popupWindow.setBackgroundColor('#080B0F');
    popupWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (isGoogleAuthUrl(url) || isTrustedSiteUrl(url)) return { action: 'allow' };
      openExternalSafe(url);
      return { action: 'deny' };
    });
    popupWindow.webContents.on('will-navigate', (event, url) => {
      if (isAllowedRendererUrl(url)) return;
      event.preventDefault();
      openExternalSafe(url);
    });
    popupWindow.webContents.on('will-redirect', (event, url) => {
      if (isAllowedRendererUrl(url)) return;
      event.preventDefault();
      openExternalSafe(url);
    });
    popupWindow.once('ready-to-show', () => popupWindow.show());
  });
}

function scheduleRendererRecovery(win) {
  const state = rendererRecovery.get(win) || { attempts: 0, timer: null };
  if (state.timer) return;
  state.attempts += 1;
  const delay = Math.min(15000, 500 * (2 ** Math.min(state.attempts - 1, 5)));
  state.timer = setTimeout(() => {
    state.timer = null;
    if (win.isDestroyed()) return;
    win.loadURL(APP_URL, { extraHeaders: 'Cache-Control: no-cache\n' }).catch(() => scheduleRendererRecovery(win));
  }, delay);
  rendererRecovery.set(win, state);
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
      spellcheck: false,
      partition: 'persist:bithash-auth'
    }
  });

  rendererRecovery.set(win, { attempts: 0, timer: null });
  configureSecureWindow(win.webContents);
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedRendererUrl(url)) {
      event.preventDefault();
      openExternalSafe(url);
    }
  });
  win.webContents.on('will-redirect', (event, url) => {
    if (!isAllowedRendererUrl(url)) {
      event.preventDefault();
      openExternalSafe(url);
    }
  });
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (validatedURL && isTrustedSiteUrl(validatedURL)) {
      console.error(`[${APP_NAME}] Renderer load failed: ${errorCode} ${errorDescription}`);
      scheduleRendererRecovery(win);
    }
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[${APP_NAME}] Renderer exited: ${details.reason}`);
    scheduleRendererRecovery(win);
  });
  win.webContents.on('unresponsive', () => console.warn(`[${APP_NAME}] Renderer became unresponsive.`));
  win.webContents.on('responsive', () => {
    const state = rendererRecovery.get(win);
    if (state) state.attempts = 0;
  });
  win.webContents.once('did-finish-load', () => {
    const state = rendererRecovery.get(win);
    if (state) state.attempts = 0;
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL(APP_URL, { extraHeaders: 'Cache-Control: no-cache\n' });
  return win;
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
    const ses = session.fromPartition('persist:bithash-auth');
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
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
