(() => {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const desktopFlow = params.get('desktop') === '1';
  const desktopAction = params.get('desktop_action') || '';
  const desktopReturn = params.get('desktop_return') || '';
  const desktopState = params.get('desktop_state') || '';

  const validReturn = /^bithash:\/\/wallet-return$/i.test(desktopReturn);

  function nativeClipboardRead() {
    if (typeof window.__bithashReadClipboardText === 'function') {
      return window.__bithashReadClipboardText();
    }
    return Promise.reject(new Error('Native clipboard bridge unavailable.'));
  }

  function nativeClipboardWrite(value) {
    if (typeof window.__bithashWriteClipboardText === 'function') {
      return window.__bithashWriteClipboardText(value);
    }
    return Promise.reject(new Error('Native clipboard bridge unavailable.'));
  }

  // Browser/Electron clipboard reads can be denied even on HTTPS because the
  // API requires a permitted user activation. Keep the normal Clipboard API,
  // but transparently fall back to Electron's native clipboard bridge.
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

  if (!desktopFlow || !validReturn || !desktopState || !desktopAction) return;

  let returned = false;
  const returnToDesktop = (status, reason = '') => {
    if (returned) return;
    returned = true;
    const url = new URL(desktopReturn);
    url.searchParams.set('state', desktopState);
    url.searchParams.set('status', status);
    url.searchParams.set('action', desktopAction);
    if (reason) url.searchParams.set('reason', String(reason).slice(0, 180));
    window.location.replace(url.toString());
  };

  const successPattern = /(wallet\s+linked|linked\s+successfully|transaction\s+(submitted|confirmed|complete|completed)|deposit\s+(submitted|complete|completed|successful)|withdrawal\s+(submitted|complete|completed|successful)|successfully\s+(sent|submitted|completed|connected))/i;
  const cancelPattern = /(rejected\s+by\s+user|user\s+(rejected|denied|cancelled|canceled)|connection\s+(rejected|cancelled|canceled)|transaction\s+(rejected|cancelled|canceled)|cancelled|canceled|declined)/i;
  const failurePattern = /(failed|failure|unable\s+to\s+connect|could\s+not\s+connect|error\s+occurred)/i;

  function inspectText(text) {
    const value = String(text || '').trim();
    if (!value || returned) return;
    if (successPattern.test(value)) returnToDesktop('success', value);
    else if (cancelPattern.test(value)) returnToDesktop('cancelled', value);
    else if (failurePattern.test(value)) returnToDesktop('failed', value);
  }

  function wrapNotificationFunction() {
    if (typeof window.showNotification !== 'function' || window.showNotification.__bithashDesktopWrapped) return;
    const original = window.showNotification;
    const wrapped = function(type, title, message, ...rest) {
      try { inspectText([type, title, message].join(' ')); } catch (_) {}
      return original.call(this, type, title, message, ...rest);
    };
    wrapped.__bithashDesktopWrapped = true;
    window.showNotification = wrapped;
  }

  function inspectWalletLinkState() {
    if (desktopAction !== 'connect' || returned) return;
    const linkedButton = document.querySelector('.premium-link-wallet-btn.linked, #wallet-link-btn.linked');
    const linkedCard = document.getElementById('selected-wallet-card');
    if (linkedButton || (linkedCard && getComputedStyle(linkedCard).display !== 'none')) {
      returnToDesktop('success', 'wallet linked');
    }
  }

  function observePage() {
    wrapNotificationFunction();
    inspectWalletLinkState();
    inspectText(document.querySelector('#notification-center')?.innerText || '');
  }

  const observer = new MutationObserver(() => {
    observePage();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  const notificationPoll = setInterval(() => {
    if (returned) {
      clearInterval(notificationPoll);
      observer.disconnect();
      return;
    }
    observePage();
  }, 350);

  window.addEventListener('beforeunload', () => {
    clearInterval(notificationPoll);
    observer.disconnect();
  }, { once: true });

  // On a browser handoff for linking a wallet, open the site's normal wallet
  // selector automatically. The user still chooses the wallet and approves it.
  if (desktopAction === 'connect') {
    const open = () => {
      try {
        if (typeof window.openLinkWalletModal === 'function') window.openLinkWalletModal();
        else document.querySelector('#wallet-link-btn, .wallet-link-btn')?.click();
      } catch (_) {}
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(open, 250), { once: true });
    else setTimeout(open, 250);
  }
})();
