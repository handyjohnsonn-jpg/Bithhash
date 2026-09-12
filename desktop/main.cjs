const { app, BrowserWindow, shell, session, dialog, ipcMain, clipboard } = require('electron');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const { spawn } = require('child_process');

const APP_NAME = '₿itHash Capital';
const APP_ID = 'live.bithashcapital.app';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/';
const UPDATE_API = 'https://bithash-backend-hz1a.onrender.com/api/app-update';
const SITE_ORIGINS = new Set(['https://www.bithashcapital.live', 'https://bithashcapital.live']);
const permissionDecisions = new Map();
const BRAND_ICON = path.join(__dirname, '..', 'resources', 'bithash-logo.png');
const GOOGLE_HOSTS = new Set(['accounts.google.com', 'accounts.googleusercontent.com', 'oauth2.googleapis.com', 'www.google.com', 'google.com', 'gsi.google.com', 'apis.google.com', 'clients6.google.com', 'content.googleapis.com']);

function isTrustedSiteUrl(rawUrl) {
  try { const url = new URL(rawUrl); return url.protocol === 'https:' && SITE_ORIGINS.has(url.origin); } catch (_) { return false; }
}
function isGoogleAuthUrl(rawUrl) {
  try { const url = new URL(rawUrl); return url.protocol === 'https:' && (GOOGLE_HOSTS.has(url.hostname) || url.hostname.endsWith('.google.com') || url.hostname.endsWith('.googleusercontent.com')); } catch (_) { return false; }
}
function isAllowedRendererUrl(rawUrl) { return isTrustedSiteUrl(rawUrl) || isGoogleAuthUrl(rawUrl); }
function isTrustedSender(event) { return Boolean(event.senderFrame && isTrustedSiteUrl(event.senderFrame.url)); }
function compareVersions(a, b) {
  const left = String(a).replace(/^v/i, '').split('.').map(n => Number.parseInt(n, 10) || 0);
  const right = String(b).replace(/^v/i, '').split('.').map(n => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) { if ((left[i] || 0) !== (right[i] || 0)) return (left[i] || 0) - (right[i] || 0); }
  return 0;
}

function getDeviceSecurityId() {
  const file = path.join(app.getPath('userData'), 'device-security-id');
  try { if (fs.existsSync(file)) { const value = fs.readFileSync(file, 'utf8').trim(); if (/^[a-f0-9-]{36}$/i.test(value)) return value; } } catch (_) {}
  const value = crypto.randomUUID();
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value, { encoding: 'utf8', mode: 0o600 }); } catch (_) {}
  return value;
}
const DEVICE_SECURITY_ID = getDeviceSecurityId();

ipcMain.handle('bithash:get-device-security-id', event => { if (isTrustedSender(event)) return DEVICE_SECURITY_ID; throw new Error('Unauthorized renderer'); });
ipcMain.handle('bithash:get-app-info', event => { if (!isTrustedSender(event)) throw new Error('Unauthorized renderer'); return Object.freeze({ name: APP_NAME, id: APP_ID, version: APP_VERSION, platform: process.platform, architecture: process.arch }); });
ipcMain.handle('bithash:clipboard-read', event => { if (!isTrustedSender(event)) throw new Error('Unauthorized renderer'); return clipboard.readText(); });
ipcMain.handle('bithash:clipboard-write', (event, text) => { if (!isTrustedSender(event)) throw new Error('Unauthorized renderer'); if (typeof text !== 'string') throw new TypeError('Clipboard text must be a string'); clipboard.writeText(text); return true; });

function getPermissionDescription(permission) {
  switch (permission) {
    case 'geolocation': case 'geolocation-approximate': return { message: `${APP_NAME} wants to use your location for account security and location-aware features.`, detail: 'Location access is requested only when the service needs it. You can deny access and continue using the app.' };
    case 'notifications': return { message: `${APP_NAME} wants to show desktop security and account notifications.`, detail: 'Notifications may alert you about important account activity and security events.' };
    case 'media': return { message: `${APP_NAME} is requesting camera or microphone access.`, detail: 'Approve this only when you are actively using a feature that requires camera or microphone access.' };
    default: return { message: `${APP_NAME} is requesting additional device access.`, detail: 'Only access required by an active feature should be granted.' };
  }
}
function googleWindowOptions() {
  return { width: 520, height: 760, minWidth: 420, minHeight: 620, title: `Google Sign-In — ${APP_NAME}`, icon: fs.existsSync(BRAND_ICON) ? BRAND_ICON : undefined, autoHideMenuBar: true, backgroundColor: '#080B0F', resizable: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, devTools: false } };
}
function configureSecureWindow(webContents) {
  webContents.setWindowOpenHandler(({ url }) => {
    if (isGoogleAuthUrl(url)) return { action: 'allow', overrideBrowserWindowOptions: googleWindowOptions() };
    if (isTrustedSiteUrl(url)) return { action: 'allow' };
    shell.openExternal(url); return { action: 'deny' };
  });
  webContents.on('did-create-window', popupWindow => {
    popupWindow.setTitle(`Google Sign-In — ${APP_NAME}`);
    if (fs.existsSync(BRAND_ICON)) popupWindow.setIcon(BRAND_ICON);
    popupWindow.setMenuBarVisibility(false); popupWindow.setBackgroundColor('#080B0F');
    popupWindow.webContents.setWindowOpenHandler(({ url }) => { if (isGoogleAuthUrl(url) || isTrustedSiteUrl(url)) return { action: 'allow' }; shell.openExternal(url); return { action: 'deny' }; });
    popupWindow.webContents.on('will-navigate', (event, url) => { if (!isAllowedRendererUrl(url)) event.preventDefault(); });
    popupWindow.webContents.on('will-redirect', (event, url) => { if (!isAllowedRendererUrl(url)) event.preventDefault(); });
    popupWindow.once('ready-to-show', () => popupWindow.show());
  });
}
function installClipboardFallback(win) {
  win.webContents.executeJavaScript(`(() => { try { const native = window.bithashDesktop; if (!native || !native.readClipboard || !native.writeClipboard) return; Object.defineProperty(navigator, 'clipboard', { configurable: true, enumerable: true, value: Object.freeze({ readText: () => native.readClipboard(), writeText: text => native.writeClipboard(String(text)) }) }); } catch (_) {} })();`, true).catch(() => {});
}
function createWindow() {
  const win = new BrowserWindow({ width: 1440, height: 920, minWidth: 1024, minHeight: 700, backgroundColor: '#080B0F', title: `${APP_NAME} ${APP_VERSION}`, icon: fs.existsSync(BRAND_ICON) ? BRAND_ICON : undefined, autoHideMenuBar: true, show: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, devTools: false, spellcheck: false } });
  configureSecureWindow(win.webContents);
  win.webContents.on('will-navigate', (event, url) => { if (!isAllowedRendererUrl(url)) { event.preventDefault(); shell.openExternal(url); } });
  win.webContents.on('will-redirect', (event, url) => { if (!isAllowedRendererUrl(url)) { event.preventDefault(); shell.openExternal(url); } });
  win.webContents.on('did-finish-load', () => installClipboardFallback(win));
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => { if (validatedURL && isTrustedSiteUrl(validatedURL)) console.error(`[${APP_NAME}] Renderer load failed: ${errorCode} ${errorDescription}`); });
  win.once('ready-to-show', () => win.show());
  win.loadURL(APP_URL, { extraHeaders: 'Cache-Control: no-cache\n' });
  return win;
}
function httpsJson(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { Accept: 'application/json', 'User-Agent': `${APP_NAME}/${APP_VERSION}` } }, response => { let body = ''; response.setEncoding('utf8'); response.on('data', chunk => { body += chunk; }); response.on('end', () => { if (response.statusCode !== 200) return reject(new Error(`Update server returned ${response.statusCode}`)); try { resolve(JSON.parse(body)); } catch (_) { reject(new Error('Invalid update response')); } }); });
    request.setTimeout(15000, () => request.destroy(new Error('Update check timed out'))); request.on('error', reject);
  });
}
async function checkForAppUpdate() {
  if (!app.isPackaged) return;
  try {
    const info = await httpsJson(UPDATE_API);
    if (!info || typeof info.version !== 'string' || compareVersions(info.version, APP_VERSION) <= 0) return;
    const choice = await dialog.showMessageBox({ type: 'info', buttons: ['Update now', 'Later'], defaultId: 0, cancelId: 1, title: `${APP_NAME} update`, message: `Version ${info.version} is available.`, detail: 'A newer version of BitHash Capital is ready. Keep this computer connected to the internet while the update is downloaded.' });
    if (choice.response !== 0) return;
    const platform = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : null;
    const downloadUrl = platform ? info.downloads?.[platform] : null;
    if (!downloadUrl) throw new Error('No update package is available for this platform.');
    const tmp = path.join(app.getPath('temp'), `BitHash-Capital-update-${info.version}-${platform}${platform === 'windows' ? '.exe' : '.dmg'}`);
    await downloadFile(downloadUrl, tmp);
    if (platform === 'windows') { spawn(tmp, [], { detached: true, stdio: 'ignore', windowsHide: false }).unref(); app.quit(); }
    else { shell.openPath(tmp).catch(() => {}); await dialog.showMessageBox({ type: 'info', buttons: ['OK'], title: `${APP_NAME} update`, message: 'The update disk image has been opened.', detail: 'Install the new BitHash Capital app from the opened disk image, then replace the old app when macOS asks.' }); }
  } catch (error) { console.warn(`[${APP_NAME}] update check skipped: ${error.message}`); }
}
function downloadFile(url, destination, redirects = 0) {
  if (redirects > 5) return Promise.reject(new Error('Too many redirects'));
  return new Promise((resolve, reject) => {
    const request = https.get(url, { headers: { 'User-Agent': `${APP_NAME}/${APP_VERSION}` } }, response => {
      if ([301,302,303,307,308].includes(response.statusCode) && response.headers.location) { response.resume(); return resolve(downloadFile(new URL(response.headers.location, url).toString(), destination, redirects + 1)); }
      if (response.statusCode !== 200) { response.resume(); return reject(new Error(`Download failed with HTTP ${response.statusCode}`)); }
      const output = fs.createWriteStream(destination); response.pipe(output); output.on('finish', () => output.close(resolve)); output.on('error', reject); response.on('error', reject);
    });
    request.setTimeout(120000, () => request.destroy(new Error('Update download timed out'))); request.on('error', reject);
  });
}

app.setName(APP_NAME); app.setAppUserModelId(APP_ID); app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: APP_VERSION, version: APP_VERSION, copyright: `Copyright © 2026 ${APP_NAME} Team` });
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) app.quit(); else {
  app.on('second-instance', () => { const existing = BrowserWindow.getAllWindows()[0]; if (!existing) return; if (existing.isMinimized()) existing.restore(); existing.show(); existing.focus(); });
  app.whenReady().then(() => {
    const trustedOrigins = SITE_ORIGINS; const ses = session.defaultSession; const supportedPermissions = new Set(['geolocation','geolocation-approximate','notifications','media']);
    ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => trustedOrigins.has(requestingOrigin) && supportedPermissions.has(permission) && permissionDecisions.get(permission) === true);
    ses.setPermissionRequestHandler(async (webContents, permission, callback) => {
      let requestingOrigin = ''; try { requestingOrigin = new URL(webContents?.getURL() || '').origin; } catch (_) {}
      if (!trustedOrigins.has(requestingOrigin) || !supportedPermissions.has(permission)) { callback(false); return; }
      if (permissionDecisions.has(permission)) { callback(permissionDecisions.get(permission)); return; }
      const copy = getPermissionDescription(permission); const result = await dialog.showMessageBox({ type:'question', buttons:['Allow','Not now'], defaultId:0, cancelId:1, title:APP_NAME, message:copy.message, detail:copy.detail });
      const allowed = result.response === 0; permissionDecisions.set(permission, allowed); callback(allowed);
    });
    createWindow();
    if (process.platform === 'darwin') app.dock?.setIcon(BRAND_ICON);
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
    setTimeout(checkForAppUpdate, 5000);
    setInterval(checkForAppUpdate, 15 * 60 * 1000);
  });
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
