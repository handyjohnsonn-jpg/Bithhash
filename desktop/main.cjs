const { app, BrowserWindow, shell, session } = require('electron');
const path = require('path');

const APP_NAME = '₿itHash Capital';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/dashboard.html';
const SITE_ORIGIN = 'https://www.bithashcapital.live';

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

  // If the site starts Google OAuth as a normal top-level redirect, keep the
  // main BitHash window in place and move the Google authentication into an
  // in-app Electron window instead of sending the user to the system browser.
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
  // Let Chromium/Electron request permissions only when the web application
  // actually asks for them. No blanket permission is granted at startup.
  // Geolocation should therefore be requested at the point where the feature
  // needs it, while notifications remain opt-in as well.
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
