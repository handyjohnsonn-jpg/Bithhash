const { contextBridge, ipcRenderer } = require('electron');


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

// Page scripts run in Electron's main world, while contextBridge APIs live in
// the isolated world. The DOM-event transport below gives trusted BitHash page
// code a narrow clipboard bridge without exposing ipcRenderer to the page.
const clipboardEventResponse = (id, ok, value, error) => {
  try {
    document.dispatchEvent(new CustomEvent('bithash:clipboard-response', {
      detail: { id, ok, value: value == null ? '' : String(value), error: error || '' }
    }));
  } catch (_) {}
};

document.addEventListener('bithash:clipboard-request', event => {
  const detail = event?.detail || {};
  const id = detail.id;
  if (!id) return;

  try {
    if (detail.operation === 'readText') {
      clipboardEventResponse(id, true, require('electron').clipboard.readText(), '');
      return;
    }
    if (detail.operation === 'writeText') {
      require('electron').clipboard.writeText(String(detail.value || ''));
      clipboardEventResponse(id, true, '', '');
      return;
    }
    clipboardEventResponse(id, false, '', 'Unsupported clipboard operation.');
  } catch (error) {
    clipboardEventResponse(id, false, '', error?.message || 'Native clipboard request failed.');
  }
});

// Make the native clipboard bridge available to page-world code. This is used
// by OTP paste/copy controls when Chromium's navigator.clipboard API is not
// exposed by the current Electron page/permission context.
const installDesktopClipboardBridge = () => {
  const code = `(() => {
    if (window.__bithashDesktopClipboardInstalled) return;
    window.__bithashDesktopClipboardInstalled = true;

    const pending = new Map();
    let sequence = 0;

    const requestNativeClipboard = (operation, value) => new Promise((resolve, reject) => {
      const id = 'clip_' + Date.now().toString(36) + '_' + (++sequence);
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Native clipboard request timed out.'));
      }, 5000);
      pending.set(id, { resolve, reject, timeout });
      document.dispatchEvent(new CustomEvent('bithash:clipboard-request', {
        detail: { id, operation, value: value == null ? '' : String(value) }
      }));
    });

    const onResponse = event => {
      const detail = event?.detail || {};
      const entry = pending.get(detail.id);
      if (!entry) return;
      pending.delete(detail.id);
      clearTimeout(entry.timeout);
      if (detail.ok) entry.resolve(detail.value || '');
      else entry.reject(new Error(detail.error || 'Native clipboard request failed.'));
    };
    document.addEventListener('bithash:clipboard-response', onResponse);

    const nativeClipboard = {
      readText: () => requestNativeClipboard('readText'),
      writeText: text => requestNativeClipboard('writeText', text).then(() => undefined)
    };

    try {
      const current = navigator.clipboard;
      Object.defineProperty(navigator, 'bithashClipboard', {
        configurable: true,
        enumerable: false,
        value: nativeClipboard
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        enumerable: true,
        get: () => current && typeof current.readText === 'function'
          ? {
              readText: async () => {
                try { return await current.readText(); }
                catch (_) { return nativeClipboard.readText(); }
              },
              writeText: async text => {
                try { return await current.writeText(text); }
                catch (_) { return nativeClipboard.writeText(text); }
              }
            }
          : nativeClipboard
      });
    } catch (_) {
      try {
        Object.defineProperty(navigator, 'bithashClipboard', {
          configurable: true,
          value: nativeClipboard
        });
      } catch (_) {}
    }
  })();`;

  try {
    const script = document.createElement('script');
    script.textContent = code;
    (document.documentElement || document.head || document.body).appendChild(script);
    script.remove();
  } catch (error) {
    console.error('[BitHash Desktop] Clipboard bridge installation failed:', error);
  }
};

installDesktopClipboardBridge();
window.addEventListener('DOMContentLoaded', installDesktopClipboardBridge, { once: true });

// IMPORTANT: page JavaScript runs in Electron's main world, while contextBridge
// APIs live in the isolated world. The old implementation injected its Web3
// bridge into the main world and then tried to read window.bithashDesktop,
// which is not exposed there. That made every desktop WalletConnect provider
// disappear and produced the generic "Unable to initialize WalletConnect..."
// error. The page-world bridge below is intentionally independent of the
// contextBridge object. External wallet URLs are opened by normal anchor
// navigation and are intercepted by desktop/main.cjs -> shell.openExternal().
const installDesktopWeb3Bridge = () => {
  const code = `(() => {
    if (window.__bithashDesktopWeb3Installed) return;
    window.__bithashDesktopWeb3Installed = true;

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

    const waitForWalletConnectSdk = async (timeoutMs = 20000) => {
      const getProviderClass = () => window.WalletConnectProvider?.EthereumProvider || window.WalletConnect?.EthereumProvider;
      let ProviderClass = getProviderClass();
      if (ProviderClass?.init) return ProviderClass;

      try {
        let script = document.querySelector('script[data-bithash-walletconnect-loader="true"]');
        if (!script) {
          script = document.createElement('script');
          script.src = new URL('/walletconnect.bundle.js', window.location.origin).href;
          script.async = false;
          script.dataset.bithashWalletconnectLoader = 'true';
          (document.head || document.documentElement).appendChild(script);
        }
        await new Promise((resolve, reject) => {
          if (getProviderClass()?.init) return resolve();
          script.addEventListener('load', resolve, { once: true });
          script.addEventListener('error', () => reject(new Error('Unable to load WalletConnect bundle')), { once: true });
        });
      } catch (error) {
        console.warn('[BitHash Desktop] WalletConnect bundle load failed:', error);
      }

      const started = Date.now();
      while (Date.now() - started < timeoutMs) {
        ProviderClass = getProviderClass();
        if (ProviderClass?.init) return ProviderClass;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return null;
    };

    const openExternalWalletLink = url => new Promise((resolve, reject) => {
      try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.target = '_self';
        anchor.rel = 'noreferrer noopener';
        anchor.style.display = 'none';
        document.documentElement.appendChild(anchor);
        anchor.click();
        anchor.remove();
        resolve(true);
      } catch (error) {
        reject(error);
      }
    });

    const getPageWalletConnectProvider = async walletType => {
      const fn = window.getWalletConnectProvider;
      if (typeof fn === 'function') {
        try {
          const provider = await fn(walletType);
          if (provider) {
            providers.set(walletType, provider);
            return provider;
          }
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
          await openExternalWalletLink(buildLink(uri));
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

  try {
    const script = document.createElement('script');
    script.textContent = code;
    (document.documentElement || document.head || document.body).appendChild(script);
    script.remove();
  } catch (error) {
    console.error('[BitHash Desktop] Web3 bridge installation failed:', error);
  }
};

installDesktopWeb3Bridge();
window.addEventListener('DOMContentLoaded', installDesktopWeb3Bridge, { once: true });
