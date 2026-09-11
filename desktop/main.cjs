const { app, BrowserWindow, shell, session } = require('electron');
const path = require('path');

const APP_NAME = '₿itHash Capital';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/dashboard.html';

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
    if (url.startsWith('https://www.bithashcapital.live/')) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.loadURL(APP_URL, {
    extraHeaders: 'Cache-Control: no-cache\\n'
  });
}

app.setName(APP_NAME);

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'geolocation' || permission === 'notifications');
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
