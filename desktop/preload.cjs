const { contextBridge, ipcRenderer } = require('electron');

const nativeRuntime = Object.freeze({
  appName: '₿itHash Capital',
  appVersion: '1.3.0',
  runtime: 'electron',
  platform: process.platform,
  architecture: process.arch,
  isNativeDesktop: true,
  isPackaged: process.mainModule ? process.mainModule.filename.includes('app.asar') : true,
  homePage: '/index.html',
  getDeviceSecurityId: () => ipcRenderer.invoke('bithash:get-device-security-id'),
  getAppInfo: () => ipcRenderer.invoke('bithash:get-app-info'),
  showNotification: () => ipcRenderer.invoke('bithash:show-notification'),
  getAuthSession: () => ipcRenderer.invoke('bithash:get-auth-session'),
  saveAuthSession: token => ipcRenderer.invoke('bithash:save-auth-session', token),
  clearAuthSession: () => ipcRenderer.invoke('bithash:clear-auth-session')
});

contextBridge.exposeInMainWorld('bithashDesktop', nativeRuntime);

// Packaged desktop builds are already installed applications. Keep the website's
// PWA/mobile install UI disabled inside the real Windows/macOS application.
contextBridge.exposeInMainWorld('Capacitor', Object.freeze({
  isNativePlatform: () => true,
  getPlatform: () => process.platform === 'darwin' ? 'macos' : 'windows'
}));
