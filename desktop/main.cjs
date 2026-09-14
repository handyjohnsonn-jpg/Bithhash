const { app, BrowserWindow, shell, session, dialog, ipcMain, clipboard, nativeImage } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

// Do not spoof Chrome's user-agent in Electron. Google Identity Services can
// generate an invalid popup/storage-relay request when Electron identifies as
// a different Chrome version than the embedded Chromium runtime.
app.commandLine.appendSwitch('disable-features', 'FedCm');

const APP_NAME = '₿itHash Capital';
const APP_ID = 'live.bithashcapital.app';
const APP_VERSION = app.getVersion();
const APP_URL = 'https://www.bithashcapital.live/';
const UPDATE_FEED = 'https://media.bithashcapital.live/apps/latest';
const SITE_ORIGINS = new Set(['https://www.bithashcapital.live', 'https://bithashcapital.live']);
const DESKTOP_PROTOCOL = 'bithash';
const BRAND_ICON = path.join(__dirname, '..', 'resources', 'bithash-logo.png');
const GOOGLE_HOSTS = new Set(['accounts.google.com', 'accounts.googleusercontent.com', 'oauth2.googleapis.com', 'www.google.com', 'google.com']);
const WEB3_HOSTS = new Set(['metamask.app.link', 'link.trustwallet.com', 'phantom.app', 'rainbow.me', 'walletconnect.com', 'app.walletconnect.com', 'reown.com']);
const WEB3_PROTOCOLS = new Set(['wc:', 'ethereum:', 'solana:', 'aptos:', 'sui:', 'bitcoin:', 'bithash:']);
const DESKTOP_WALLET_PAGES = new Set(['dashboard.html', 'deposit.html', 'withdrawal.html', 'login.html', 'signup.html']);
const DESKTOP_WALLET_ACTIONS = new Set(['connect', 'transaction']);
const permissionDecisions = new Map();
const pendingDesktopWalletFlows = new Map();
let mainWindow = null;

function parseUrl(rawUrl) { try { return new URL(rawUrl); } catch (_) { return null; } }
function isTrustedSiteUrl(rawUrl) { const url = parseUrl(rawUrl); return Boolean(url && url.protocol === 'https:' && SITE_ORIGINS.has(url.origin)); }
function isGoogleAuthUrl(rawUrl) { const url = parseUrl(rawUrl); return Boolean(url && url.protocol === 'https:' && (GOOGLE_HOSTS.has(url.hostname) || url.hostname.endsWith('.google.com') || url.hostname.endsWith('.googleusercontent.com'))); }
function isWeb3ExternalUrl(rawUrl) { const url = parseUrl(rawUrl); if (!url) return false; if (WEB3_PROTOCOLS.has(url.protocol.toLowerCase())) return true; return url.protocol === 'https:' && WEB3_HOSTS.has(url.hostname.toLowerCase()); }
function isAllowedRendererUrl(rawUrl) { return isTrustedSiteUrl(rawUrl) || isGoogleAuthUrl(rawUrl); }
function isTrustedSender(event) { return Boolean(event.senderFrame && isTrustedSiteUrl(event.senderFrame.url)); }
function getDeviceSecurityId() {
  const file = path.join(app.getPath('userData'), 'device-security-id');
  try { if (fs.existsSync(file)) { const value = fs.readFileSync(file, 'utf8').trim(); if (/^[a-f0-9-]{36}$/i.test(value)) return value; } } catch (_) {}
  const value = crypto.randomUUID();
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value, { encoding: 'utf8', mode: 0o600 }); } catch (_) {}
  return value;
}
function registerDesktopProtocol() { if (process.defaultApp) { if (process.argv.length >= 2) app.setAsDefaultProtocolClient(DESKTOP_PROTOCOL, process.execPath, [path.resolve(process.argv[1])]); } else app.setAsDefaultProtocolClient(DESKTOP_PROTOCOL); }
function extractDesktopProtocolUrl(argv = []) { return argv.find(value => typeof value === 'string' && value.toLowerCase().startsWith(`${DESKTOP_PROTOCOL}://`)) || null; }
function decodeDesktopContext(context) {
  try { return JSON.parse(decodeURIComponent(escape(Buffer.from(context, 'base64').toString('utf8')))); } catch (_) { return {}; }
}
function handleDesktopWalletReturn(rawUrl) {
  const url = parseUrl(rawUrl);
  if (!url || url.protocol !== `${DESKTOP_PROTOCOL}:` || url.hostname !== 'wallet-return') return false;
  const state = url.searchParams.get('state') || '';
  const status = url.searchParams.get('status') || 'cancelled';
  const flow = pendingDesktopWalletFlows.get(state);
  if (!flow) { console.warn(`[${APP_NAME}] Ignoring unknown desktop wallet callback.`); return false; }
  pendingDesktopWalletFlows.delete(state);
  if (!mainWindow || mainWindow.isDestroyed()) return true;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  const returnPage = flow.returnPage || 'dashboard.html';
  const returnUrl = new URL(returnPage, APP_URL);
  returnUrl.searchParams.set('desktop_return_status', status);
  returnUrl.searchParams.set('desktop_return_action', flow.action);
  if (url.searchParams.get('reason')) returnUrl.searchParams.set('desktop_return_reason', url.searchParams.get('reason'));
  mainWindow.loadURL(returnUrl.toString(), { extraHeaders: 'Cache-Control: no-cache\n' });
  console.log(`[${APP_NAME}] Desktop wallet flow returned: ${flow.action}/${flow.page} -> ${returnPage} (${status})`);
  return true;
}
const DEVICE_SECURITY_ID = getDeviceSecurityId();
registerDesktopProtocol();
ipcMain.handle('bithash:get-device-security-id', event => { if (isTrustedSender(event)) return DEVICE_SECURITY_ID; throw new Error('Unauthorized renderer'); });
ipcMain.handle('bithash:get-app-info', event => { if (!isTrustedSender(event)) throw new Error('Unauthorized renderer'); return Object.freeze({ name: APP_NAME, id: APP_ID, version: APP_VERSION, platform: process.platform, architecture: process.arch }); });
ipcMain.handle('bithash:open-web3-link', async (event, rawUrl) => { if (!isTrustedSender(event)) throw new Error('Unauthorized renderer'); if (typeof rawUrl !== 'string' || rawUrl.length > 8192 || !isWeb3ExternalUrl(rawUrl)) throw new Error('Blocked Web3 external URL'); await shell.openExternal(rawUrl); return true; });
ipcMain.handle('bithash:open-desktop-wallet-flow', async (event, payload = {}) => {
  if (!isTrustedSender(event)) throw new Error('Unauthorized renderer');
  const page = typeof payload.page === 'string' ? payload.page.replace(/^\/+/, '') : '';
  const action = typeof payload.action === 'string' ? payload.action : '';
  const context = typeof payload.context === 'string' ? payload.context.slice(0, 12000) : '';
  if (!DESKTOP_WALLET_PAGES.has(page) || !DESKTOP_WALLET_ACTIONS.has(action)) throw new Error('Invalid desktop wallet flow');
  const state = crypto.randomBytes(32).toString('base64url');
  const decodedContext = decodeDesktopContext(context);
  const sourcePage = /^(deposit|withdrawal|dashboard)\.html$/i.test(decodedContext.page || '') ? String(decodedContext.page).toLowerCase() : 'dashboard.html';
  pendingDesktopWalletFlows.set(state, { page, action, context, returnPage: sourcePage, createdAt: Date.now() });
  setTimeout(() => pendingDesktopWalletFlows.delete(state), 30 * 60 * 1000);
  const websiteUrl = new URL(page, APP_URL);
  websiteUrl.searchParams.set('desktop', '1');
  websiteUrl.searchParams.set('desktop_action', action);
  websiteUrl.searchParams.set('desktop_return', `${DESKTOP_PROTOCOL}://wallet-return`);
  websiteUrl.searchParams.set('desktop_state', state);
  if (context) websiteUrl.searchParams.set('desktop_context', context);
  websiteUrl.searchParams.set('desktop_source_page', 'dashboard.html');
  await shell.openExternal(websiteUrl.toString());
  return { state, url: websiteUrl.toString(), returnPage: sourcePage };
});
ipcMain.handle('bithash:clipboard-read-text', event => { if (!isTrustedSender(event)) throw new Error('Unauthorized renderer'); return clipboard.readText(); });
ipcMain.handle('bithash:clipboard-write-text', (event, text) => { if (!isTrustedSender(event)) throw new Error('Unauthorized renderer'); if (typeof text !== 'string') throw new TypeError('Clipboard text must be a string'); clipboard.writeText(text); return true; });
function getPermissionDescription(permission) {
  switch (permission) {
    case 'geolocation': case 'geolocation-approximate': return { message: `${APP_NAME} wants to use your location for account security and location-aware features.`, detail: 'Location access is requested only when the service needs it. You can deny access and continue using the app.' };
    case 'notifications': return { message: `${APP_NAME} wants to show desktop security and account notifications.`, detail: 'Notifications may alert you about important account activity and security events.' };
    case 'media': return { message: `${APP_NAME} is requesting camera or microphone access.`, detail: 'Approve this only when you are actively using a feature that requires camera or microphone access.' };
    default: return { message: `${APP_NAME} is requesting additional device access.`, detail: 'Only access required by an active feature should be granted.' };
  }
}
function applyBranding(window) { if (!fs.existsSync(BRAND_ICON)) return; const icon = nativeImage.createFromPath(BRAND_ICON); if (icon.isEmpty()) return; window.setIcon(icon); if (process.platform === 'darwin' && app.dock) app.dock.setIcon(icon); }
function configurePopupSecurity(popupWindow) {
  popupWindow.setTitle(`Google Sign-In — ${APP_NAME}`); applyBranding(popupWindow); popupWindow.setMenuBarVisibility(false); popupWindow.setBackgroundColor('#080B0F');
  popupWindow.webContents.setWindowOpenHandler(({ url }) => { if (isGoogleAuthUrl(url) || isTrustedSiteUrl(url)) return { action: 'allow', outlivesOpener: true }; if (isWeb3ExternalUrl(url)) { setImmediate(() => shell.openExternal(url)); return { action: 'deny' }; } return { action: 'deny' }; });
  popupWindow.webContents.on('will-navigate', (event, url) => { if (isAllowedRendererUrl(url)) return; if (isWeb3ExternalUrl(url)) { event.preventDefault(); shell.openExternal(url); return; } event.preventDefault(); setImmediate(() => { if (!popupWindow.isDestroyed()) popupWindow.close(); }); });
  popupWindow.webContents.on('will-redirect', (event, url) => { if (isAllowedRendererUrl(url)) return; if (isWeb3ExternalUrl(url)) { event.preventDefault(); shell.openExternal(url); return; } event.preventDefault(); setImmediate(() => { if (!popupWindow.isDestroyed()) popupWindow.close(); }); });
  popupWindow.once('ready-to-show', () => popupWindow.show());
}
function configureSecureWindow(webContents) {
  webContents.setWindowOpenHandler(({ url }) => { if (isGoogleAuthUrl(url)) return { action: 'allow', outlivesOpener: true }; if (isWeb3ExternalUrl(url)) { setImmediate(() => shell.openExternal(url)); return { action: 'deny' }; } if (isTrustedSiteUrl(url)) return { action: 'allow' }; shell.openExternal(url); return { action: 'deny' }; });
  webContents.on('did-create-window', popupWindow => configurePopupSecurity(popupWindow));
}
function createWindow() {
  const win = new BrowserWindow({ width: 1440, height: 920, minWidth: 1024, minHeight: 700, backgroundColor: '#080B0F', title: `${APP_NAME} ${APP_VERSION}`, icon: fs.existsSync(BRAND_ICON) ? BRAND_ICON : undefined, autoHideMenuBar: true, show: false, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, devTools: false, spellcheck: false } });
  applyBranding(win); mainWindow = win; configureSecureWindow(win.webContents);
  win.webContents.on('will-navigate', (event, url) => { if (isAllowedRendererUrl(url)) return; event.preventDefault(); shell.openExternal(url); });
  win.webContents.on('will-redirect', (event, url) => { if (!isAllowedRendererUrl(url)) { event.preventDefault(); shell.openExternal(url); } });
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => { if (validatedURL && isTrustedSiteUrl(validatedURL)) console.error(`[${APP_NAME}] Renderer load failed: ${errorCode} ${errorDescription}`); });
  win.once('closed', () => { if (mainWindow === win) mainWindow = null; }); win.once('ready-to-show', () => win.show()); win.loadURL(APP_URL, { extraHeaders: 'Cache-Control: no-cache\n' }); return win;
}
function configureAutoUpdater() {
  if (!app.isPackaged) return;
  autoUpdater.setFeedURL({ provider: 'generic', url: UPDATE_FEED }); autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true; autoUpdater.logger = console;
  autoUpdater.on('checking-for-update', () => console.log(`[${APP_NAME}] Checking for updates from ${UPDATE_FEED}`)); autoUpdater.on('update-available', info => console.log(`[${APP_NAME}] Update available: ${info.version}`)); autoUpdater.on('update-not-available', info => console.log(`[${APP_NAME}] Up to date: ${info.version}`)); autoUpdater.on('download-progress', progress => console.log(`[${APP_NAME}] Update download ${Math.round(progress.percent)}%`));
  autoUpdater.on('update-downloaded', async info => { if (!mainWindow || mainWindow.isDestroyed()) { autoUpdater.quitAndInstall({ isSilent: true, isForceRunAfter: true }); return; } const result = await dialog.showMessageBox(mainWindow, { type: 'info', buttons: ['Restart and Update', 'Later'], defaultId: 0, cancelId: 1, title: `${APP_NAME} Update Ready`, message: `${APP_NAME} ${info.version} is ready to install.`, detail: 'The update was downloaded automatically. Restart now to install it, or choose Later; it will be installed automatically on the next normal app launch.' }); if (result.response === 0) autoUpdater.quitAndInstall({ isSilent: false, isForceRunAfter: true }); });
  autoUpdater.on('error', error => console.error(`[${APP_NAME}] Auto-update error:`, error)); const check = () => autoUpdater.checkForUpdates().catch(error => console.warn(`[${APP_NAME}] Update check skipped:`, error?.message || error)); setTimeout(check, 5000); setInterval(check, 30 * 60 * 1000);
}
app.setName(APP_NAME); app.setAppUserModelId(APP_ID); app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: APP_VERSION, version: APP_VERSION, copyright: `Copyright © 2026 ${APP_NAME} Team` });
const initialDesktopProtocolUrl = extractDesktopProtocolUrl(process.argv); const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) app.quit(); else {
  app.on('second-instance', (_event, commandLine) => { const deepLink = extractDesktopProtocolUrl(commandLine); if (deepLink) handleDesktopWalletReturn(deepLink); const existing = BrowserWindow.getAllWindows()[0]; if (!existing) return; if (existing.isMinimized()) existing.restore(); existing.show(); existing.focus(); });
  app.on('open-url', (event, url) => { event.preventDefault(); handleDesktopWalletReturn(url); });
  app.whenReady().then(() => {
    const trustedOrigins = SITE_ORIGINS; const ses = session.defaultSession;
    const supportedPermissions = new Set(['geolocation', 'geolocation-approximate', 'notifications', 'media']);
    ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => trustedOrigins.has(requestingOrigin) && supportedPermissions.has(permission) && permissionDecisions.get(permission) === true);
    ses.setPermissionRequestHandler(async (webContents, permission, callback) => { let requestingOrigin = ''; try { requestingOrigin = new URL(webContents?.getURL() || '').origin; } catch (_) {} if (!trustedOrigins.has(requestingOrigin) || !supportedPermissions.has(permission)) { callback(false); return; } if (permissionDecisions.has(permission)) { callback(permissionDecisions.get(permission)); return; } const copy = getPermissionDescription(permission); const result = await dialog.showMessageBox({ type: 'question', buttons: ['Allow', 'Not now'], defaultId: 0, cancelId: 1, title: APP_NAME, message: copy.message, detail: copy.detail }); const allowed = result.response === 0; permissionDecisions.set(permission, allowed); callback(allowed); });
    createWindow(); configureAutoUpdater(); if (initialDesktopProtocolUrl) setImmediate(() => handleDesktopWalletReturn(initialDesktopProtocolUrl)); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
