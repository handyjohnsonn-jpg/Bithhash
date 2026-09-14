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
  openDesktopWalletFlow: (page, action) => ipcRenderer.invoke('bithash:open-desktop-wallet-flow', { page, action }),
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
// the isolated world. The DOM-event transport gives trusted BitHash page code
// a narrow native clipboard bridge without exposing ipcRenderer to the page.
const clipboardEventResponse = (id, ok, value, error) => {
  try {
    document.dispatchEvent(new CustomEvent('bithash:clipboard-response', {
      detail: { id, ok, value: value == null ? '' : String(value), error: error || '' }
    }));
  } catch (_) {}
};

document.addEventListener('bithash:clipboard-request', async event => {
  const detail = event?.detail || {};
  const id = detail.id;
  if (!id) return;

  try {
    if (detail.operation === 'readText') {
      const value = await ipcRenderer.invoke('bithash:clipboard-read-text');
      clipboardEventResponse(id, true, value, '');
      return;
    }
    if (detail.operation === 'writeText') {
      await ipcRenderer.invoke('bithash:clipboard-write-text', String(detail.value || ''));
      clipboardEventResponse(id, true, '', '');
      return;
    }
    clipboardEventResponse(id, false, '', 'Unsupported clipboard operation.');
  } catch (error) {
    clipboardEventResponse(id, false, '', error?.message || 'Native clipboard request failed.');
  }
});

// Expose a tiny page-world clipboard API. The production web bridge uses this
// when Chromium rejects navigator.clipboard.readText/writeText inside Electron.
const installClipboardPageBridge = () => {
  const code = `(() => {
    if (window.__bithashDesktopClipboardInstalled) return;
    window.__bithashDesktopClipboardInstalled = true;

    const pending = new Map();
    let sequence = 0;

    document.addEventListener('bithash:clipboard-response', event => {
      const detail = event?.detail || {};
      const request = pending.get(detail.id);
      if (!request) return;
      pending.delete(detail.id);
      if (detail.ok) request.resolve(detail.value || '');
      else request.reject(new Error(detail.error || 'Native clipboard request failed.'));
    });

    const nativeClipboardRead = () => new Promise((resolve, reject) => {
      const id = 'clip_' + Date.now().toString(36) + '_' + (++sequence);
      pending.set(id, { resolve, reject });
      document.dispatchEvent(new CustomEvent('bithash:clipboard-request', {
        detail: { id, operation: 'readText' }
      }));
      setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        reject(new Error('Native clipboard request timed out.'));
      }, 2500);
    });

    const nativeClipboardWrite = value => new Promise((resolve, reject) => {
      const id = 'clip_' + Date.now().toString(36) + '_' + (++sequence);
      pending.set(id, { resolve, reject });
      document.dispatchEvent(new CustomEvent('bithash:clipboard-request', {
        detail: { id, operation: 'writeText', value: String(value ?? '') }
      }));
      setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        reject(new Error('Native clipboard request timed out.'));
      }, 2500);
    });

    window.__bithashReadClipboardText = nativeClipboardRead;
    window.__bithashWriteClipboardText = nativeClipboardWrite;

    try {
      if (navigator.clipboard) {
        const clipboard = navigator.clipboard;
        const originalRead = typeof clipboard.readText === 'function' ? clipboard.readText.bind(clipboard) : null;
        const originalWrite = typeof clipboard.writeText === 'function' ? clipboard.writeText.bind(clipboard) : null;
        if (originalRead) clipboard.readText = async () => {
          try { return await originalRead(); } catch (_) { return nativeClipboardRead(); }
        };
        if (originalWrite) clipboard.writeText = async value => {
          try { return await originalWrite(value); } catch (_) { return nativeClipboardWrite(value); }
        };
      }
    } catch (_) {}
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

// Page-world desktop wallet routing. The actual implementation is also
// shipped by the production web build, but this small runtime hook lets the
// native desktop app route wallet actions before the site's normal handlers run.
const installDesktopWalletRouter = () => {
  const code = `(() => {
    if (window.__bithashDesktopWalletRouterInstalled) return;
    window.__bithashDesktopWalletRouterInstalled = true;

    const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const pageMap = {
      'deposit.html': 'deposit.html',
      'withdrawal.html': 'withdrawal.html',
      'login.html': 'login.html',
      'signup.html': 'signup.html'
    };
    const allowedPage = pageMap[page] || 'deposit.html';

    const route = action => {
      try {
        const api = window.bithashDesktop;
        if (api?.openDesktopWalletFlow) {
          api.openDesktopWalletFlow(allowedPage, action).catch(error => {
            console.error('[BitHash Desktop] Unable to open browser wallet flow:', error);
          });
          return true;
        }
      } catch (error) {
        console.error('[BitHash Desktop] Wallet handoff failed:', error);
      }
      return false;
    };

    const isTransactionButton = element => {
      if (!element) return false;
      const id = String(element.id || '').toLowerCase();
      if (id === 'evm-deposit-btn' || id === 'crypto-withdraw-btn') return true;
      const text = String(element.textContent || '').trim().toLowerCase();
      return /^(send|submit|confirm|continue) (transaction|withdrawal|deposit)$/i.test(text) ||
        /^(continue withdrawal|deposit with wallet|send|submit transaction)$/i.test(text);
    };

    const isWalletLinkButton = element => {
      if (!element) return false;
      const id = String(element.id || '').toLowerCase();
      if (id === 'wallet-link-btn' || id === 'modal-link-wallet-btn') return true;
      const text = String(element.textContent || '').trim().toLowerCase();
      return text.includes('link wallet') || text === 'connect wallet';
    };

    document.addEventListener('click', event => {
      if (!window.bithashDesktop?.isNativeDesktop) return;
      const element = event.target?.closest?.('button,a,[role="button"]');
      if (!element) return;

      if (isTransactionButton(element)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        route('transaction');
        return;
      }

      if (isWalletLinkButton(element)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        route('connect');
      }
    }, true);
  })();`;

  try {
    const script = document.createElement('script');
    script.textContent = code;
    (document.documentElement || document.head || document.body).appendChild(script);
    script.remove();
  } catch (error) {
    console.error('[BitHash Desktop] Wallet router installation failed:', error);
  }
};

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

installClipboardPageBridge();
installDesktopWalletRouter();
installDesktopWeb3Bridge();
window.addEventListener('DOMContentLoaded', () => {
  installClipboardPageBridge();
  installDesktopWalletRouter();
  installDesktopWeb3Bridge();
}, { once: true });
