const { contextBridge, ipcRenderer, webFrame } = require('electron');

const nativeRuntime = Object.freeze({
  appName: '₿itHash Capital',
  appVersion: '1.3.1',
  runtime: 'electron',
  platform: process.platform,
  architecture: process.arch,
  isNativeDesktop: true,
  isWindows: process.platform === 'win32',
  isMacOS: process.platform === 'darwin',
  isPackaged: process.mainModule ? process.mainModule.filename.includes('app.asar') : true,
  getDeviceSecurityId: () => ipcRenderer.invoke('bithash:get-device-security-id'),
  getAppInfo: () => ipcRenderer.invoke('bithash:get-app-info'),
  openWeb3Link: url => ipcRenderer.invoke('bithash:open-web3-link', url),
  clipboard: Object.freeze({
    readText: () => ipcRenderer.invoke('bithash:clipboard-read-text'),
    writeText: text => ipcRenderer.invoke('bithash:clipboard-write-text', text)
  })
});

contextBridge.exposeInMainWorld('bithashDesktop', nativeRuntime);

contextBridge.exposeInMainWorld('Capacitor', Object.freeze({
  isNativePlatform: () => true,
  getPlatform: () => process.platform === 'darwin' ? 'macos' : 'windows'
}));

// The web UI intentionally keeps its normal EIP-6963/injected-wallet path.
// Electron cannot host Chrome extensions, so on Windows/macOS the desktop
// runtime supplies a WalletConnect-backed EIP-1193 provider only when an
// injected extension is absent. The existing deposit/linking code therefore
// stays unchanged and receives a normal provider object.
const installDesktopWeb3Bridge = () => {
  const code = `(() => {
    if (!window.bithashDesktop?.isNativeDesktop || window.__bithashDesktopWeb3Installed) return;
    window.__bithashDesktopWeb3Installed = true;

    const walletByRdns = {
      'io.metamask': 'metamask',
      'com.trustwallet.app': 'trust',
      'app.phantom': 'phantom',
      'me.rainbow': 'rainbow'
    };

    const providers = new Map();

    const openWalletUri = async (walletType, uri) => {
      if (!uri) throw new Error('WalletConnect did not provide a connection URI.');
      const encoded = encodeURIComponent(uri);
      const links = {
        metamask: 'https://metamask.app.link/wc?uri=' + encoded,
        trust: 'https://link.trustwallet.com/wc?uri=' + encoded,
        phantom: 'https://phantom.app/ul/browse/connect?uri=' + encoded,
        rainbow: 'https://rainbow.me/wc?uri=' + encoded
      };
      const link = links[walletType] || 'https://walletconnect.com/wc?uri=' + encoded;
      await window.bithashDesktop.openWeb3Link(link);
    };

    const ensureSession = async walletType => {
      const getProvider = window.getWalletConnectProvider;
      if (typeof getProvider !== 'function') throw new Error('WalletConnect is unavailable.');
      let provider = await getProvider(walletType);
      if (!provider) throw new Error('Unable to initialize ' + walletType + '.');
      if (provider.session) return provider;

      let uri = null;
      let resolveUri;
      const uriPromise = new Promise(resolve => { resolveUri = resolve; });
      const onUri = value => { uri = value; resolveUri(value); };
      provider.once?.('display_uri', onUri);
      try {
        const connectPromise = provider.connect();
        await Promise.race([
          uriPromise,
          new Promise((_, reject) => setTimeout(() => reject(new Error('Wallet connection timed out.')), 15000))
        ]);
        await openWalletUri(walletType, uri);
        await connectPromise;
        return provider;
      } finally {
        provider.off?.('display_uri', onUri);
      }
    };

    const makeProvider = walletType => {
      if (providers.has(walletType)) return providers.get(walletType);
      const provider = {
        __bithashDesktopWallet: true,
        __walletType: walletType,
        isMetaMask: walletType === 'metamask',
        isTrust: walletType === 'trust',
        isTrustWallet: walletType === 'trust',
        isPhantom: walletType === 'phantom',
        isRainbow: walletType === 'rainbow',
        request: async args => {
          let target = await window.getWalletConnectProvider(walletType);
          if (!target) throw new Error('Unable to initialize ' + walletType + '.');
          const method = args?.method;
          if (!target.session && ['eth_requestAccounts','eth_sendTransaction','personal_sign','eth_signTypedData','eth_signTypedData_v4'].includes(method)) {
            target = await ensureSession(walletType);
          }
          return target.request(args);
        },
        on: (event, handler) => { window.getWalletConnectProvider(walletType).then(p => p?.on?.(event, handler)); return provider; },
        once: (event, handler) => { window.getWalletConnectProvider(walletType).then(p => p?.once?.(event, handler)); return provider; },
        off: (event, handler) => { window.getWalletConnectProvider(walletType).then(p => p?.off?.(event, handler)); return provider; }
      };
      providers.set(walletType, provider);
      return provider;
    };

    const original = window.getProviderByRDNS;
    window.getProviderByRDNS = function(targetRdns) {
      const existing = typeof original === 'function' ? original(targetRdns) : null;
      if (existing) return existing;
      const walletType = walletByRdns[targetRdns];
      if (!walletType) return null;
      return { provider: makeProvider(walletType), info: { rdns: targetRdns, name: walletType } };
    };
  })();`;

  webFrame.executeJavaScriptInIsolatedWorld(0, [{ code }]).catch(() => {});
};

if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', installDesktopWeb3Bridge, { once: true });
}
