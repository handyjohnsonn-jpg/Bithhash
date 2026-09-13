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

    // Electron can expose navigator.clipboard but Chromium may deny the
    // renderer read permission. Route clipboard reads/writes through Electron's
    // native clipboard IPC instead. Existing page code can keep using the
    // standard navigator.clipboard API without changing every paste button.
    try {
      const nativeClipboard = window.bithashDesktop.clipboard;
      const desktopClipboard = Object.freeze({
        readText: () => nativeClipboard.readText(),
        writeText: text => nativeClipboard.writeText(String(text ?? ''))
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        enumerable: true,
        get: () => desktopClipboard
      });
    } catch (_) {}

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
    const providerPromises = new Map();
    const WALLETCONNECT_PROJECT_ID = '3f054c15e97b05dda5a4dcfd652bc753';
    const WALLETCONNECT_METADATA = {
      name: '₿itHash Capital',
      description: '₿itHash Capital desktop wallet connection',
      url: 'https://www.bithashcapital.live',
      icons: ['https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png']
    };

    const waitForWalletConnectSdk = async (timeoutMs = 15000) => {
      const getProviderClass = () => window.WalletConnectProvider?.EthereumProvider || window.WalletConnect?.EthereumProvider;
      let ProviderClass = getProviderClass();
      if (ProviderClass?.init) return ProviderClass;

      // The page normally loads walletconnect.bundle.js itself. In Electron,
      // preload code can run before that script has finished. Load it in the
      // page's main world when necessary and wait for its global export.
      try {
        await new Promise((resolve, reject) => {
          const existing = document.querySelector('script[data-bithash-walletconnect-loader="true"]');
          if (existing) {
            if (getProviderClass()?.init) return resolve();
            existing.addEventListener('load', resolve, { once: true });
            existing.addEventListener('error', reject, { once: true });
            return;
          }
          const script = document.createElement('script');
          script.src = '/walletconnect.bundle.js';
          script.async = false;
          script.dataset.bithashWalletconnectLoader = 'true';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Unable to load /walletconnect.bundle.js'));
          (document.head || document.documentElement).appendChild(script);
        });
      } catch (_) {}

      const started = Date.now();
      while (Date.now() - started < timeoutMs) {
        ProviderClass = getProviderClass();
        if (ProviderClass?.init) return ProviderClass;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return null;
    };

    const getPageWalletConnectProvider = async walletType => {
      const fn = window.getWalletConnectProvider;
      if (typeof fn === 'function') {
        try {
          const provider = await fn(walletType);
          if (provider) return provider;
        } catch (error) {
          console.warn('[BitHash Desktop] page WalletConnect provider failed:', error);
        }
      }

      if (providerPromises.has(walletType)) return providerPromises.get(walletType);
      const promise = (async () => {
        const EthereumProvider = await waitForWalletConnectSdk();
        if (!EthereumProvider?.init) return null;
        try {
          return await EthereumProvider.init({
            projectId: WALLETCONNECT_PROJECT_ID,
            chains: [1],
            optionalChains: [10, 56, 137, 42161, 43114, 8453],
            showQrModal: false,
            metadata: WALLETCONNECT_METADATA
          });
        } catch (error) {
          console.error('[BitHash Desktop] WalletConnect initialization failed:', error);
          return null;
        }
      })();
      providerPromises.set(walletType, promise);
      const provider = await promise;
      if (provider) providers.set(walletType, provider);
      return provider;
    };

    async function ensureConnected(walletType) {
      const provider = await getPageWalletConnectProvider(walletType);
      if (!provider) {
        throw new Error('Wallet connection could not be initialized. Please check your internet connection and try again.');
      }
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

  webFrame.executeJavaScriptInIsolatedWorld(0, [{ code }]).catch(error => {
    console.error('[BitHash Desktop] Web3 bridge installation failed:', error);
  });
};

installDesktopWeb3Bridge();
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', installDesktopWeb3Bridge, { once: true });
}
