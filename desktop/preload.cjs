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
  openDesktopWalletFlow: (page, action, context = '') => ipcRenderer.invoke('bithash:open-desktop-wallet-flow', { page, action, context }),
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

const respond = (eventName, id, ok, value = '', error = '') => {
  try {
    document.dispatchEvent(new CustomEvent(eventName, {
      detail: { id, ok, value: value == null ? '' : String(value), error: error || '' }
    }));
  } catch (_) {}
};

document.addEventListener('bithash:clipboard-request', async event => {
  const detail = event?.detail || {};
  if (!detail.id) return;
  try {
    if (detail.operation === 'readText') {
      const value = await ipcRenderer.invoke('bithash:clipboard-read-text');
      respond('bithash:clipboard-response', detail.id, true, value, '');
      return;
    }
    if (detail.operation === 'writeText') {
      await ipcRenderer.invoke('bithash:clipboard-write-text', String(detail.value || ''));
      respond('bithash:clipboard-response', detail.id, true, '', '');
      return;
    }
    respond('bithash:clipboard-response', detail.id, false, '', 'Unsupported clipboard operation.');
  } catch (error) {
    respond('bithash:clipboard-response', detail.id, false, '', error?.message || 'Native clipboard request failed.');
  }
});

const collectDesktopWalletContext = () => {
  const fields = [];
  try {
    document.querySelectorAll('input, select, textarea').forEach(el => {
      if (fields.length >= 24 || !el.id || el.disabled) return;
      const id = String(el.id);
      if (/password|token|secret|cvv|cvc|otp|pin|card-number|card-expiry|card-cvv/i.test(id)) return;
      if (el.type === 'hidden' || el.type === 'file') return;
      const value = String(el.value ?? '');
      if (!value) return;
      fields.push({ id, value: value.slice(0, 256) });
    });
  } catch (_) {}
  try {
    const assetText = document.querySelector('.asset-name-display, #selected-asset-symbol, #asset-symbol, #withdraw-asset-symbol')?.textContent?.trim() || '';
    const walletText = document.querySelector('#evm-wallet-select, #wallet-select')?.value || '';
    return btoa(unescape(encodeURIComponent(JSON.stringify({
      page: (location.pathname.split('/').pop() || 'index.html').toLowerCase(),
      assetText: assetText.slice(0, 64),
      walletText: String(walletText).slice(0, 128),
      fields
    }))));
  } catch (_) { return ''; }
};

document.addEventListener('bithash:desktop-wallet-request', async event => {
  const detail = event?.detail || {};
  if (!detail.id) return;
  try {
    const result = await ipcRenderer.invoke('bithash:open-desktop-wallet-flow', {
      page: 'dashboard.html',
      action: String(detail.action || ''),
      context: collectDesktopWalletContext()
    });
    respond('bithash:desktop-wallet-response', detail.id, true, JSON.stringify(result), '');
  } catch (error) {
    respond('bithash:desktop-wallet-response', detail.id, false, '', error?.message || 'Unable to open browser wallet flow.');
  }
});

const installPageBridge = () => {
  const code = `(() => {
    if (window.__bithashDesktopPageBridgeInstalled) return;
    window.__bithashDesktopPageBridgeInstalled = true;

    const pending = new Map();
    let sequence = 0;

    const requestNative = (requestEvent, responseEvent, payload, timeoutMs = 3000) => new Promise((resolve, reject) => {
      const id = 'bh_' + Date.now().toString(36) + '_' + (++sequence);
      pending.set(id, { resolve, reject, responseEvent });
      document.dispatchEvent(new CustomEvent(requestEvent, { detail: { id, ...payload } }));
      setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        reject(new Error('Native BitHash request timed out.'));
      }, timeoutMs);
    });

    document.addEventListener('bithash:clipboard-response', event => {
      const detail = event?.detail || {};
      const request = pending.get(detail.id);
      if (!request || request.responseEvent !== 'bithash:clipboard-response') return;
      pending.delete(detail.id);
      detail.ok ? request.resolve(detail.value || '') : request.reject(new Error(detail.error || 'Clipboard access failed.'));
    });

    document.addEventListener('bithash:desktop-wallet-response', event => {
      const detail = event?.detail || {};
      const request = pending.get(detail.id);
      if (!request || request.responseEvent !== 'bithash:desktop-wallet-response') return;
      pending.delete(detail.id);
      if (!detail.ok) request.reject(new Error(detail.error || 'Unable to open browser wallet flow.'));
      else {
        try { request.resolve(JSON.parse(detail.value || '{}')); }
        catch (_) { request.resolve({}); }
      }
    });

    window.__bithashReadClipboardText = () => requestNative('bithash:clipboard-request', 'bithash:clipboard-response', { operation: 'readText' });
    window.__bithashWriteClipboardText = value => requestNative('bithash:clipboard-request', 'bithash:clipboard-response', { operation: 'writeText', value: String(value ?? '') });
    window.__bithashOpenDesktopWalletFlow = (page, action) => requestNative('bithash:desktop-wallet-request', 'bithash:desktop-wallet-response', { page, action }, 5000);

    try {
      if (navigator.clipboard) {
        const clipboard = navigator.clipboard;
        const originalRead = typeof clipboard.readText === 'function' ? clipboard.readText.bind(clipboard) : null;
        const originalWrite = typeof clipboard.writeText === 'function' ? clipboard.writeText.bind(clipboard) : null;
        if (originalRead) clipboard.readText = async () => {
          try { return await originalRead(); } catch (_) { return window.__bithashReadClipboardText(); }
        };
        if (originalWrite) clipboard.writeText = async value => {
          try { return await originalWrite(value); } catch (_) { return window.__bithashWriteClipboardText(value); }
        };
      }
    } catch (_) {}

    const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const pageMap = { 'deposit.html': 'deposit.html', 'withdrawal.html': 'withdrawal.html', 'dashboard.html': 'dashboard.html', 'login.html': 'login.html', 'signup.html': 'signup.html' };
    const allowedPage = pageMap[page] || 'deposit.html';

    const route = action => {
      window.__bithashOpenDesktopWalletFlow('dashboard.html', action).catch(error => {
        console.error('[BitHash Desktop] Browser wallet handoff failed:', error);
      });
    };

    const isTransactionButton = element => {
      if (!element) return false;
      const id = String(element.id || '').toLowerCase();
      if (id === 'evm-deposit-btn' || id === 'crypto-withdraw-btn') return true;
      const text = String(element.textContent || '').trim().toLowerCase();
      return /^(continue withdrawal|deposit with wallet|send transaction|submit transaction|confirm transaction)$/i.test(text);
    };

    const isWalletLinkButton = element => {
      if (!element) return false;
      const id = String(element.id || '').toLowerCase();
      if (id === 'wallet-link-btn' || id === 'modal-link-wallet-btn') return true;
      const text = String(element.textContent || '').trim().toLowerCase();
      return text.includes('link wallet') || text === 'connect wallet';
    };

    document.addEventListener('click', event => {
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
    console.error('[BitHash Desktop] Page bridge installation failed:', error);
  }
};

installPageBridge();
window.addEventListener('DOMContentLoaded', installPageBridge, { once: true });