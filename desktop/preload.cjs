const { contextBridge, ipcRenderer, webFrame } = require('electron');

const nativeRuntime = Object.freeze({
  appName: '₿itHash Capital',
  appVersion: '1.3.4',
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

const installDesktopWeb3Bridge = () => {
  const code = `(() => {
    if (!window.bithashDesktop?.isNativeDesktop || window.__bithashDesktopWeb3Installed) return;
    window.__bithashDesktopWeb3Installed = true;

    try {
      const nativeClipboard = window.bithashDesktop.clipboard;
      const existingClipboard = navigator.clipboard || {};
      const clipboardFacade = {
        readText: () => nativeClipboard.readText(),
        writeText: text => nativeClipboard.writeText(String(text)),
        read: typeof existingClipboard.read === 'function' ? existingClipboard.read.bind(existingClipboard) : undefined,
        write: typeof existingClipboard.write === 'function' ? existingClipboard.write.bind(existingClipboard) : undefined
      };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        enumerable: true,
        get: () => clipboardFacade
      });
    } catch (_) {}

    const hideNativeDownloadControls = () => {
      try {
        const candidates = document.querySelectorAll('a,button,[role="button"]');
        for (const element of candidates) {
          const text = (element.textContent || '').replace(/\\s+/g, ' ').trim().toLowerCase();
          const href = (element.getAttribute('href') || '').toLowerCase();
          if (text === 'download app' || text.includes('download app') || href.includes('/downloads/')) {
            element.style.setProperty('display', 'none', 'important');
            element.setAttribute('aria-hidden', 'true');
          }
        }
      } catch (_) {}
    };
    hideNativeDownloadControls();
    if (document.documentElement) new MutationObserver(hideNativeDownloadControls).observe(document.documentElement, { childList: true, subtree: true });

    const wallets = [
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
    const getPageWalletConnectProvider = walletType => {
      const fn = window.getWalletConnectProvider;
      return typeof fn === 'function' ? fn(walletType) : Promise.resolve(null);
    };

    async function ensureConnected(walletType) {
      const provider = await getPageWalletConnectProvider(walletType);
      if (!provider) throw new Error('WalletConnect is unavailable in the desktop app.');
      if (provider.session) return provider;

      let uriHandled = false;
      let resolveUri;
      let rejectUri;
      const uriPromise = new Promise((resolve, reject) => { resolveUri = resolve; rejectUri = reject; });
      const onUri = async uri => {
        if (!uri || uriHandled) return;
        uriHandled = true;
        try {
          const buildLink = deepLinks[walletType];
          if (!buildLink) throw new Error('Unsupported desktop wallet: ' + walletType);
          await window.bithashDesktop.openWeb3Link(buildLink(uri));
          resolveUri(uri);
        } catch (error) {
          rejectUri(error);
        }
      };

      provider.on?.('display_uri', onUri);
      try {
        const connection = provider.connect();
        await Promise.race([
          uriPromise,
          new Promise((_, reject) => setTimeout(() => reject(new Error('Wallet approval timed out. Please approve the connection in your wallet.')), 120000))
        ]);
        await connection;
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
          const target = await ensureConnected(walletType);
          return target.request(args);
        },
        on: (event, handler) => {
          getPageWalletConnectProvider(walletType).then(p => p?.on?.(event, handler)).catch(() => {});
          return provider;
        },
        once: (event, handler) => {
          getPageWalletConnectProvider(walletType).then(p => p?.once?.(event, handler)).catch(() => {});
          return provider;
        },
        off: (event, handler) => {
          getPageWalletConnectProvider(walletType).then(p => p?.off?.(event, handler)).catch(() => {});
          return provider;
        }
      };
      providers.set(walletType, provider);
      return provider;
    }

    const defaultDesktopEthereum = makeProvider('metamask');
    try {
      if (!window.ethereum) {
        Object.defineProperty(window, 'ethereum', {
          configurable: true,
          enumerable: true,
          get: () => defaultDesktopEthereum
        });
      }
    } catch (_) {}

    function announceProviders() {
      for (const wallet of wallets) {
        window.dispatchEvent(new CustomEvent('eip6963:announceProvider', {
          detail: {
            info: {
              uuid: 'bithash-desktop-' + wallet.type,
              name: wallet.name,
              icon: wallet.icon,
              rdns: wallet.rdns
            },
            provider: makeProvider(wallet.type)
          }
        }));
      }
    }

    window.addEventListener('eip6963:requestProvider', announceProviders);
    announceProviders();
    let attempts = 0;
    const retry = setInterval(() => {
      announceProviders();
      if (++attempts >= 20) clearInterval(retry);
    }, 500);
  })();`;

  webFrame.executeJavaScriptInIsolatedWorld(0, [{ code }]).catch(() => {});
};

installDesktopWeb3Bridge();
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', installDesktopWeb3Bridge, { once: true });
}
