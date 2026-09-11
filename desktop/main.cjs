const { app, BrowserWindow, shell, session, dialog, ipcMain } = require('electron');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const APP_NAME = '₿itHash Capital';
const APP_ID = 'live.bithashcapital.app';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/dashboard.html';
const SITE_ORIGIN = 'https://www.bithashcapital.live';
const GOOGLE_HOSTS = new Set([
  'accounts.google.com',
  'accounts.googleusercontent.com',
  'oauth2.googleapis.com',
  'www.google.com',
  'google.com'
]);
const permissionDecisions = new Map();

function isTrustedSiteUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && url.origin === SITE_ORIGIN;
  } catch (_) {
    return false;
  }
}

function isGoogleAuthUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:') return false;
    return GOOGLE_HOSTS.has(url.hostname)
      || url.hostname.endsWith('.google.com')
      || url.hostname.endsWith('.googleusercontent.com');
  } catch (_) {
    return false;
  }
}

function isAllowedRendererUrl(rawUrl) {
  return isTrustedSiteUrl(rawUrl) || isGoogleAuthUrl(rawUrl);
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

ipcMain.handle('bithash:get-device-security-id', (event) => {
  if (!event.senderFrame || event.senderFrame.url.startsWith(SITE_ORIGIN)) {
    return DEVICE_SECURITY_ID;
  }
  throw new Error('Unauthorized renderer');
});

ipcMain.handle('bithash:get-app-info', (event) => {
  if (!event.senderFrame || !event.senderFrame.url.startsWith(SITE_ORIGIN)) {
    throw new Error('Unauthorized renderer');
  }
  return Object.freeze({
    name: APP_NAME,
    id: APP_ID,
    version: APP_VERSION,
    platform: process.platform,
    architecture: process.arch
  });
});

function getPermissionDescription(permission) {
  switch (permission) {
    case 'geolocation':
    case 'geolocation-approximate':
      return {
        message: `${APP_NAME} wants to use your location for account security and location-aware features.`,
        detail: 'Location access is requested only when the service needs it. You can deny access and continue using the app.'
      };
    case 'notifications':
      return {
        message: `${APP_NAME} wants to show desktop security and account notifications.`,
        detail: 'Notifications may alert you about important account activity and security events.'
      };
    case 'media':
      return {
        message: `${APP_NAME} is requesting camera or microphone access.`,
        detail: 'Approve this only when you are actively using a feature that requires camera or microphone access.'
      };
    default:
      return {
        message: `${APP_NAME} is requesting additional device access.`,
        detail: 'Only access required by an active feature should be granted.'
      };
  }
}

function configureSecureWindow(webContents) {
  webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleAuthUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 760,
          minWidth: 420,
          minHeight: 620,
          title: `Google Sign-In — ${APP_NAME}`,
          autoHideMenuBar: true,
          backgroundColor: '#080B0F',
          resizable: true,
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

  webContents.on('did-create-window', (popupWindow) => {
    popupWindow.setTitle(`Google Sign-In — ${APP_NAME}`);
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
      webSecurity: true,
      devTools: false,
      spellcheck: false
    }
  });

  configureSecureWindow(win.webContents);

  win.webContents.on('will-navigate', (event, url) => {
    if (isAllowedRendererUrl(url)) return;
    event.preventDefault();
    shell.openExternal(url);
  });

  win.webContents.on('will-redirect', (event, url) => {
    if (isAllowedRendererUrl(url)) return;
    event.preventDefault();
    shell.openExternal(url);
  });

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    if (validatedURL && validatedURL.startsWith(SITE_ORIGIN)) {
      console.error(`[${APP_NAME}] Renderer load failed: ${errorCode} ${errorDescription}`);
    }
  });

  win.once('ready-to-show', () => win.show());
  win.loadURL(APP_URL, { extraHeaders: 'Cache-Control: no-cache\n' });
  return win;
}

app.setName(APP_NAME);
app.setAppUserModelId(APP_ID);
app.setAppUserModelId(APP_ID);
app.setAboutPanelOptions({
  applicationName: APP_NAME,
  applicationVersion: APP_VERSION,
  version: APP_VERSION,
  copyright: `Copyright © 2026 ${APP_NAME} Team`
});

// Prevent multiple desktop instances from competing for authentication/session state.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const existing = BrowserWindow.getAllWindows()[0];
    if (!existing) return;
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
  });

  app.whenReady().then(() => {
    const trustedOrigin = new URL(SITE_ORIGIN).origin;
    const ses = session.defaultSession;
    const supportedPermissions = new Set(['geolocation', 'geolocation-approximate', 'notifications', 'media']);

    ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
      if (requestingOrigin !== trustedOrigin) return false;
      if (!supportedPermissions.has(permission)) return false;
      return permissionDecisions.get(permission) === true;
    });

    ses.setPermissionRequestHandler(async (webContents, permission, callback) => {
      let requestingOrigin = '';
      try {
        requestingOrigin = new URL(webContents?.getURL() || '').origin;
      } catch (_) {}

      if (requestingOrigin !== trustedOrigin || !supportedPermissions.has(permission)) {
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

    // Device fingerprinting has no generic OS permission. We deliberately use
    // a random per-installation security identifier instead of collecting
    // hardware serial numbers. The backend can combine this identifier with
    // server-side risk signals without creating an invasive hardware fingerprint.
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
