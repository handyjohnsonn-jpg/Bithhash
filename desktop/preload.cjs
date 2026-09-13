const { contextBridge, ipcRenderer, webFrame } = require('electron');

const nativeRuntime = Object.freeze({
  appName: '₿itHash Capital',
  appVersion: '1.3.3',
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

// The web application already contains the complete WalletConnect provider
// implementation. The desktop runtime only supplies the missing transport:
// when no browser extension exists, announce EIP-6963 providers that delegate
// requests to the page's existing WalletConnect provider and open the wallet's
// approval deep link. This leaves the normal browser extension path untouched.
const installDesktopWeb3Bridge = () => {
  const code = `(() => {
    if (!window.bithashDesktop?.isNativeDesktop || window.__bithashDesktopWeb3Installed) return;
    window.__bithashDesktopWeb3Installed = true;

    const walletDefinitions = [
      { rdns: 'io.metamask', name: 'MetaMask', type: 'metamask', icon: 'https://metamask.io/images/metamask-fox.svg' },
      { rdns: 'com.trustwallet.app', name: 'Trust Wallet', type: 'trust', icon: 'https://trustwallet.com/assets/images/favicon.png' },
      { rdns: 'app.phantom', name: 'Phantom', type: 'phantom', icon: 'https://phantom.app/img/phantom-logo.png' },
      { rdns: 'me.rainbow', name: 'Rainbow', type: 'rainbow', icon: 'https://rainbow.me/favicon.ico' }
    ];

    const deepLinks = {
      metamask: uri => 'https://metamask.app.link/wc?uri=' + encodeURIComponent(uri),
      trust: uri => 'https://link.trustwallet.com/wc?uri=' + encodeURIComponent(uri),
      phantom: uri => 'https://phantom.app/ul/browse/connect?uri=' + encodeURIComponent(uri),
      rainbow: uri => 'https://rainbow.me/wc?uri=' + encodeURIComponent(uri)
    };

    const providers = new Map();
    const originalGetWalletConnectProvider = () => window.getWalletConnectProvider;

    async function connectWallet(walletType) {
      const getProvider = originalGetWalletConnectProvider();
      if (typeof getProvider !== 'function') {
        throw new Error('WalletConnect is unavailable in the desktop app.');
      }
      const provider = await getProvider(walletType);
      if (!provider) throw new Error('Unable to initialize ' + walletType + '.');
      if (provider.session) return provider;

      let opened = false;
      let resolveUri;
      let rejectUri;
      const uriPromise = new Promise((resolve, reject) => { resolveUri = resolve; rejectUri = reject; });
      const onUri = async uri => {
        if (!uri || opened) return;
        opened = true;
        try {
          const builder = deepLinks[walletType];
          if (!builder) throw new Error('Unsupported desktop wallet: ' + walletType);
          await window.bithashDesktop.openWeb3Link(builder(uri));
          resolveUri(uri);
        } catch (error) {
          rejectUri(error);
        }
      };

      provider.on?.('display_uri', onUri);
      try {
        const connectPromise = provider.connect();
        // Some WalletConnect versions emit display_uri synchronously and
        // others asynchronously. Give the event enough time for the OS to
        // hand the URI to the selected wallet, then wait for approval.
        await Promise.race([
          uriPromise,
          new Promise((_, reject) => setTimeout(() => reject(new Error('Wallet approval timed out. Please approve the connection in your wallet.')), 120000))
        ]);
        await connectPromise;
        return provider;
      } finally {
        provider.off?.('display_uri', onUri);
      }
    }

    function makeProvider(walletType) {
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
          const method = args?.method;
          const target = await connectWallet(walletType);
          return target.request(args);
        },
        on: (event, handler) => {
          originalGetWalletConnectProvider()?.then?.(p => p?.on?.(event, handler));
          return provider;
        },
        once: (event, handler) => {
          originalGetWalletConnectProvider()?.then?.(p => p?.once?.(event, handler));
          return provider;
        },
        off: (event, handler) => {
          originalGetWalletConnectProvider()?.then?.(p => p?.off?.(event, handler));
          return provider;
        }
      };
      providers.set(walletType, provider);
      return provider;
    }

    function announceProviders() {
      for (const wallet of walletDefinitions) {
        const provider = makeProvider(wallet.type);
        window.dispatchEvent(new CustomEvent('eip6963:announceProvider', {
          detail: { info: { uuid: 'bithash-desktop-' + wallet.type, name: wallet.name, icon: wallet.icon, rdns: wallet.rdns }, provider }
        }));
      }
    }

    // EIP-6963 discovery is event based. Announce repeatedly during startup so
    // the fallback also works when the page's listener is registered later.
    window.addEventListener('eip6963:requestProvider', announceProviders);
    announceProviders();
    let attempts = 0;
    const timer = setInterval(() => {
      announceProviders();
      if (++attempts >= 20) clearInterval(timer);
    }, 500);
  })();`;

  webFrame.executeJavaScriptInIsolatedWorld(0, [{ code }]).catch(() => {});
};

// Preload runs before page JavaScript. Install immediately, then retry after
// DOMContentLoaded for pages that replace globals during startup.
installDesktopWeb3Bridge();
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', installDesktopWeb3Bridge, { once: true });
}
