const { app, BrowserWindow, shell, session, dialog } = require('electron');
const path = require('path');

const APP_NAME = '₿itHash Capital';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/dashboard.html';
const SITE_ORIGIN = 'https://www.bithashcapital.live';
const permissionDecisions = new Map();

function isGoogleAuthUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.hostname === 'accounts.google.com' || url.hostname.endsWith('.google.com');
  } catch (_) {
    return false;
  }
}

function openGoogleAuthWindow(parent, authUrl) {
  const authWindow = new BrowserWindow({
    width: 520,
    height: 760,
    minWidth: 420,
    minHeight: 620,
    parent,
    modal: false,
    title: `Google — ${APP_NAME}`,
    autoHideMenuBar: true,
    backgroundColor: '#080B0F',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false
    }
  });

  const finishAuth = (url) => {
    try {
      const parsed = new URL(url);
      if (parsed.origin === SITE_ORIGIN) {
        authWindow.close();
        parent.loadURL(APP_URL, { extraHeaders: 'Cache-Control: no-cache\\n' });
      }
    } catch (_) {
      // Ignore malformed navigation URLs.
    }
  };

  authWindow.webContents.on('will-redirect', (event, url) => {
    if (url.startsWith(SITE_ORIGIN)) {
      event.preventDefault();
      finishAuth(url);
    }
  });

  authWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(SITE_ORIGIN)) {
      event.preventDefault();
      finishAuth(url);
    }
  });

  authWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleAuthUrl(url)) {
      authWindow.loadURL(url);
      return { action: 'deny' };
    }
    if (url.startsWith(SITE_ORIGIN)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });

  authWindow.loadURL(authUrl, { extraHeaders: 'Cache-Control: no-cache\\n' });
  authWindow.once('ready-to-show', () => authWindow.show());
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

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleAuthUrl(url)) {
      openGoogleAuthWindow(win, url);
      return { action: 'deny' };
    }
    if (url.startsWith(SITE_ORIGIN)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Keep Google authentication inside the packaged desktop app even when
  // the website starts OAuth as a normal top-level redirect.
  win.webContents.on('will-redirect', (event, url) => {
    if (isGoogleAuthUrl(url)) {
      event.preventDefault();
      openGoogleAuthWindow(win, url);
    }
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isGoogleAuthUrl(url)) {
      event.preventDefault();
      openGoogleAuthWindow(win, url);
    }
  });

  win.loadURL(APP_URL, {
    extraHeaders: 'Cache-Control: no-cache\\n'
  });
}

app.setName(APP_NAME);
app.setAppUserModelId('live.bithashcapital.app');

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler(async (_webContents, permission, callback) => {
    const supported = permission === 'geolocation' || permission === 'notifications';
    if (!supported) {
      callback(false);
      return;
    }

    if (permissionDecisions.has(permission)) {
      callback(permissionDecisions.get(permission));
      return;
    }

    const result = await dialog.showMessageBox({
      type: 'question',
      buttons: ['Allow', 'Not now'],
      defaultId: 0,
      cancelId: 1,
      title: APP_NAME,
      message: permission === 'geolocation'
        ? `${APP_NAME} is requesting your location for a security or location-aware feature.`
        : `${APP_NAME} is requesting permission to show security and account notifications.`,
      detail: 'You can deny this request if you do not want to share this permission.'
    });

    const allowed = result.response === 0;
    permissionDecisions.set(permission, allowed);
    callback(allowed);
  });

  // Device fingerprinting itself does not require a special operating-system
  // permission. The app only requests geolocation when a feature actually
  // needs it, and the user is asked before access is granted.
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
