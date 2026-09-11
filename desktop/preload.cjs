const { contextBridge, ipcRenderer } = require('electron');

const nativeRuntime = Object.freeze({
  appName: '₿itHash Capital',
  appVersion: process.env.BITHASH_APP_VERSION || '1.3.0',
  runtime: 'electron',
  platform: process.platform,
  architecture: process.arch,
  isNativeDesktop: true,
  isPackaged: process.mainModule ? process.mainModule.filename.includes('app.asar') : true,
  getDeviceSecurityId: () => ipcRenderer.invoke('bithash:get-device-security-id'),
  getAppInfo: () => ipcRenderer.invoke('bithash:get-app-info')
});

contextBridge.exposeInMainWorld('bithashDesktop', nativeRuntime);

contextBridge.exposeInMainWorld('Capacitor', Object.freeze({
  isNativePlatform: () => true,
  getPlatform: () => process.platform === 'darwin' ? 'macos' : 'windows'
}));
