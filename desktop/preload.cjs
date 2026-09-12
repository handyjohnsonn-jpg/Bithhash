const { contextBridge, ipcRenderer } = require('electron');

const nativeRuntime = Object.freeze({
  appName: '₿itHash Capital',
  appVersion: '1.3.0',
  runtime: 'electron',
  platform: process.platform,
  architecture: process.arch,
  isNativeDesktop: true,
  isPackaged: process.mainModule ? process.mainModule.filename.includes('app.asar') : true,
  getDeviceSecurityId: () => ipcRenderer.invoke('bithash:get-device-security-id'),
  getAppInfo: () => ipcRenderer.invoke('bithash:get-app-info'),
  readClipboard: () => ipcRenderer.invoke('bithash:clipboard-read'),
  writeClipboard: text => ipcRenderer.invoke('bithash:clipboard-write', String(text))
});

contextBridge.exposeInMainWorld('bithashDesktop', nativeRuntime);
contextBridge.exposeInMainWorld('Capacitor', Object.freeze({
  isNativePlatform: () => true,
  getPlatform: () => process.platform === 'darwin' ? 'macos' : 'windows'
}));
