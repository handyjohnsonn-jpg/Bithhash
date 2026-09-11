const { app, BrowserWindow, shell, session, dialog } = require('electron');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const APP_NAME = '₿itHash Capital';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/dashboard.html';
const SITE_ORIGIN = 'https://www.bithashcapital.live';
const GOOGLE_HOSTS = new Set(['accounts.google.com', 'accounts.googleusercontent.com', 'www.google.com', 'google.com']);
const permissionDecisions = new Map();

function isTrustedSiteUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.origin === SITE_ORIGIN;
  } catch (_) {
    return false;
  }
}

function isGoogleAuthUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && (GOOGLE_HOSTS.has(url.hostname) || url.hostname.endsWith('.google.com'));
  } catch (_) {
    return false;
  }
}

function getDeviceSecurityId() {
  const file = path.join(app.getPath('userData'), 'device-security-id');
  try {
    if (fs.existsSync(file)) {
      const value = fs.readFileSync(file, 'utf8').trim();
      if (/^[a-f0-9-]{36}$/i.test(value)) return value;
    }
  } catch (_) {
    // Generate a fresh ID if the existing value cannot be read.
  }

  const value = crypto.randomUUID();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value, { encoding: 'utf8', mode: 0o600 });
  } catch (_) {
    // The app can still operate without persistence; the ID will be regenerated.
  }
  return value;
}

const DEVICE_SECURITY_ID = getDeviceSecurityId();

function getPermissionDescription(permission) {
  switch (permission) {
    case 'geolocation':
    case 'geolocation-approximate':
      return {
        message: `${APP_NAME} wants to use your location for account security and location-aware features.`,
        detail: 'Location access is only granted after your approval. You can deny it and continue using the app.'
      };
    case 'notifications':
      return {
        message: `${APP_NAME} wants to show desktop security and account notifications.`,
        detail: 'Notifications can help alert you about account activity and security events.'
      };
    case 'media':
      return {
        message: `${APP_NAME} is requesting camera or microphone access.`,
        detail: 'Only approve this when a feature you are actively using requires camera or microphone access.'
      };
    default:
      return {
        message: `${APP_NAME} is requesting additional device access.`,
        detail: 'Only access required by an active feature should be granted.'
      };
  }
}

function attachSecurePopupHandlers(parentWindow, popupWindow) {
  popupWindow.setTitle(`Google Sign-In — ${APP_NAME}`);
  popupWindow.setMenuBarVisibility(false);
  popupWindow.setBackgroundColor('#080B0F');

  popupWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleAuthUrl(url) || isTrustedSiteUrl(url)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });

  popupWindow.webContents.on('will-navigate', (event, url) => {
    if (isGoogleAuthUrl(url) || isTrustedSiteUrl(url)) return;
    event.preventDefault();
    shell.openExternal(url);
  });

  popupWindow.on('closed', () => {
    if (!parentWindow.isDestroyed()) parentWindow.focus();
  });
}

function configureGooglePopupWindow(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleAuthUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 760,
          minWidth: 420,
          minHeight: 620,
          parent: win,
          modal: false,
          show: false,
          title: `Google Sign-In — ${APP_NAME}`,
          autoHideMenuBar: true,
          backgroundColor: '#080B0F',
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            devTools: false
          }
        }
      };
    }

    if (isTrustedSiteUrl(url)) return { action: 'allow' };

    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.webContents.on('did-create-window', (popupWindow) => {
    attachSecurePopupHandlers(win, popupWindow);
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
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false
    }
  });

  win.once('ready-to-show', () => win.show());
  configureGooglePopupWindow(win);

  // Fallback for legacy OAuth implementations that navigate the main window.
  // The production login/signup pages use Google's popup UX, so normal Google
  // popup windows stay fully inside this Electron application.
  win.webContents.on('will-redirect', (event, url) => {
    if (isGoogleAuthUrl(url)) {
      event.preventDefault();
      const authWindow = new BrowserWindow({
        width: 520,
        height: 760,
        minWidth: 420,
        minHeight: 620,
        parent: win,
        title: `Google Sign-In — ${APP_NAME}`,
        autoHideMenuBar: true,
        backgroundColor: '#080B0F',
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          devTools: false
        }
      });
      attachSecurePopupHandlers(win, authWindow);
      authWindow.loadURL(url, { extraHeaders: 'Cache-Control: no-cache\n' });
      authWindow.once('ready-to-show', () => authWindow.show());
    }
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isGoogleAuthUrl(url)) {
      event.preventDefault();
      const authWindow = new BrowserWindow({
        width: 520,
        height: 760,
        minWidth: 420,
        minHeight: 620,
        parent: win,
        title: `Google Sign-In — ${APP_NAME}`,
        autoHideMenuBar: true,
        backgroundColor: '#080B0F',
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          devTools: false
        }
      });
      attachSecurePopupHandlers(win, authWindow);
      authWindow.loadURL(url, { extraHeaders: 'Cache-Control: no-cache\n' });
      authWindow.once('ready-to-show', () => authWindow.show());
    }
  });

  win.loadURL(APP_URL, {
    extraHeaders: 'Cache-Control: no-cache\n'
  });

  return win;
}

app.setName(APP_NAME);
app.setAppUserModelId('live.bithashcapital.app');
app.setAboutPanelOptions({
  applicationName: APP_NAME,
  applicationVersion: APP_VERSION,
  version: APP_VERSION,
  copyright: `Copyright © 2026 ${APP_NAME} Team`
});

app.whenReady().then(() => {
  const trustedOrigin = new URL(SITE_ORIGIN).origin;
  const ses = session.defaultSession;

  // Deny permissions by default. Only the BitHash Capital website can request
  // supported permissions, and the user explicitly approves each permission.
  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    if (requestingOrigin !== trustedOrigin) return false;
    if (!['geolocation', 'geolocation-approximate', 'notifications', 'media'].includes(permission)) return false;
    return permissionDecisions.get(permission) === true;
  });

  ses.setPermissionRequestHandler(async (webContents, permission, callback) => {
    let requestingOrigin = '';
    try {
      requestingOrigin = new URL(webContents?.getURL() || '').origin;
    } catch (_) {
      requestingOrigin = '';
    }

    if (requestingOrigin !== trustedOrigin) {
      callback(false);
      return;
    }

    const supported = ['geolocation', 'geolocation-approximate', 'notifications', 'media'].includes(permission);
    if (!supported) {
      callback(false);
      return;
    }

    if (permissionDecisions.has(permission)) {
      callback(permissionDecisions.get(permission));
      return;
    }

    const copy = getPermissionDescription(permission);
    const result = await dialog.showMessageBox({
      type: 'question',
      buttons: ['Allow', 'Not now'],
      defaultId: 0,
      cancelId: 1,
      title: APP_NAME,
      message: copy.message,
      detail: copy.detail
    });

    const allowed = result.response === 0;
    permissionDecisions.set(permission, allowed);
    callback(allowed);
  });

  // Device fingerprinting does not have a generic OS permission. Instead, the
  // native shell exposes a random, per-installation security ID through the
  // isolated preload. It is not derived from hardware serials or invasive
  // fingerprinting signals.
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
