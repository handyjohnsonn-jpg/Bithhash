const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('bithashDesktop', Object.freeze({
  appName: '₿itHash Capital',
  appVersion: '1.2.0',
  runtime: 'electron',
  platform: process.platform,
  isNativeDesktop: true
}));
