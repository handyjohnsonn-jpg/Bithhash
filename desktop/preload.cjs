const { contextBridge, ipcRenderer } = require('electron');

const nativeRuntime = Object.freeze({
  appName: '₿itHash Capital',
  appVersion: '1.2.0',
  runtime: 'electron',
  platform: process.platform,
  architecture: process.arch,
  isNativeDesktop: true,
  isPackaged: process.mainModule ? process.mainModule.filename.includes('app.asar') : true,
  getDeviceSecurityId: () => ipcRenderer.invoke('bithash:get-device-security-id')
});

contextBridge.exposeInMainWorld('bithashDesktop', nativeRuntime);

// Existing PWA/native detection must treat the packaged desktop build as
// already installed so it never displays the browser install prompt inside
// the real desktop application.
contextBridge.exposeInMainWorld('Capacitor', Object.freeze({
  isNativePlatform: () => true,
  getPlatform: () => process.platform === 'darwin' ? 'ios' : 'android'
}));
