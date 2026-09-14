(() => {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const desktopFlow = params.get('desktop') === '1';
  const desktopAction = params.get('desktop_action') || '';
  const desktopReturn = params.get('desktop_return') || '';
  const desktopState = params.get('desktop_state') || '';
  const desktopSourcePage = params.get('desktop_source_page') || '';
  const desktopContextRaw = params.get('desktop_context') || '';
  const HANDOFF_KEY = 'bithash.desktop.wallet.handoff.v2';
  const SOURCE_PAGES = new Set(['deposit.html', 'withdrawal.html', 'dashboard.html']);

  function nativeClipboardRead() {
    if (typeof window.__bithashReadClipboardText === 'function') return window.__bithashReadClipboardText();
    return Promise.reject(new Error('Native clipboard bridge unavailable.'));
  }
  function nativeClipboardWrite(value) {
    if (typeof window.__bithashWriteClipboardText === 'function') return window.__bithashWriteClipboardText(value);
    return Promise.reject(new Error('Native clipboard bridge unavailable.'));
  }

  try {
    if (navigator.clipboard) {
      const clipboard = navigator.clipboard;
      const originalRead = typeof clipboard.readText === 'function' ? clipboard.readText.bind(clipboard) : null;
      const originalWrite = typeof clipboard.writeText === 'function' ? clipboard.writeText.bind(clipboard) : null;
      if (originalRead) clipboard.readText = async () => { try { return await originalRead(); } catch (_) { return nativeClipboardRead(); } };
      if (originalWrite) clipboard.writeText = async value => { try { return await originalWrite(value); } catch (_) { return nativeClipboardWrite(value); } };
    }
  } catch (_) {}

  if (!desktopFlow || !desktopState || !desktopAction) return;

  const saveHandoff = () => {
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({
        state: desktopState,
        action: desktopAction,
        returnUrl: desktopReturn,
        sourcePage: SOURCE_PAGES.has(desktopSourcePage) ? desktopSourcePage : 'dashboard.html',
        context: desktopContextRaw.slice(0, 12000),
        createdAt: Date.now()
      }));
    } catch (_) {}
  };
  const readHandoff = () => {
    try {
      const value = JSON.parse(sessionStorage.getItem(HANDOFF_KEY) || 'null');
      if (!value || Date.now() - Number(value.createdAt || 0) > 15 * 60 * 1000) return null;
      return value;
    } catch (_) { return null; }
  };

  saveHandoff();
  const handoff = readHandoff();
  if (!handoff) return;

  const hasAuth = () => {
    try { return Boolean(localStorage.getItem('jwtToken')); } catch (_) { return false; }
  };
  const pageName = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const isDashboardPage = pageName === 'dashboard.html' || pageName === 'dashboard';
  const requestedTargetPage = SOURCE_PAGES.has(handoff.sourcePage) ? handoff.sourcePage : 'dashboard.html';
  const targetPage = requestedTargetPage === 'dashboard.html' && handoff.action === 'connect' ? 'deposit.html' : requestedTargetPage;
  const queryFor = page => {
    const q = new URLSearchParams();
    q.set('desktop', '1');
    q.set('desktop_action', handoff.action);
    q.set('desktop_return', handoff.returnUrl);
    q.set('desktop_state', handoff.state);
    q.set('desktop_source_page', targetPage);
    if (handoff.context) q.set('desktop_context', handoff.context);
    return `${page}?${q.toString()}`;
  };

  if (pageName === 'login.html' || pageName === 'signup.html') {
    if (hasAuth()) { window.location.replace(queryFor('dashboard.html')); return; }
    const waitForAuth = setInterval(() => {
      if (!hasAuth()) return;
      clearInterval(waitForAuth);
      window.location.replace(queryFor('dashboard.html'));
    }, 250);
    setTimeout(() => clearInterval(waitForAuth), 10 * 60 * 1000);
    return;
  }

  if (!hasAuth()) {
    window.location.replace(queryFor('login.html'));
    return;
  }

  let returned = false;
  const returnToDesktop = (status, reason = '') => {
    if (returned) return;
    returned = true;
    try { sessionStorage.removeItem(HANDOFF_KEY); } catch (_) {}
    const url = new URL(handoff.returnUrl);
    url.searchParams.set('state', handoff.state);
    url.searchParams.set('status', status);
    url.searchParams.set('action', handoff.action);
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
    if (handoff.action !== 'connect' || returned) return;
    const linkedButton = document.querySelector('.premium-link-wallet-btn.linked, #wallet-link-btn.linked');
    const linkedCard = document.getElementById('selected-wallet-card');
    if (linkedButton || (linkedCard && getComputedStyle(linkedCard).display !== 'none')) returnToDesktop('success', 'wallet linked');
  }
  function observePage() {
    wrapNotificationFunction();
    inspectWalletLinkState();
    inspectText(document.querySelector('#notification-center')?.innerText || '');
  }

  if (isDashboardPage && targetPage !== 'dashboard.html') {
    setTimeout(() => window.location.replace(queryFor(targetPage)), 250);
    return;
  }

  const observer = new MutationObserver(observePage);
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  const notificationPoll = setInterval(() => {
    if (returned) { clearInterval(notificationPoll); observer.disconnect(); return; }
    observePage();
  }, 350);
  window.addEventListener('beforeunload', () => { clearInterval(notificationPoll); observer.disconnect(); }, { once: true });

  const openWallet = () => {
    try {
      if (typeof window.openLinkWalletModal === 'function') window.openLinkWalletModal();
      else document.querySelector('#wallet-link-btn, .wallet-link-btn')?.click();
    } catch (_) {}
  };

  const restoreContextFields = () => {
    try {
      const context = JSON.parse(decodeURIComponent(escape(atob(handoff.context || ''))));
      for (const field of context?.fields || []) {
        if (!field?.id || field.value == null) continue;
        const el = document.getElementById(field.id);
        if (!el || /password|token|secret|cvv|cvc|otp|pin/i.test(field.id)) continue;
        el.value = String(field.value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } catch (_) {}
  };

  const executeTransaction = () => {
    restoreContextFields();
    const button = document.querySelector('#evm-deposit-btn, #crypto-withdraw-btn');
    if (!button || button.disabled) return false;
    const amount = document.querySelector('#evm-amount-usd, #withdraw-amount, #crypto-amount');
    if (amount && !String(amount.value || '').trim()) return false;
    button.click();
    return true;
  };

  const open = () => {
    if (handoff.action === 'connect') {
      openWallet();
      return;
    }
    if (handoff.action === 'transaction') {
      let attempts = 0;
      const retry = setInterval(() => {
        attempts += 1;
        if (executeTransaction() || attempts >= 40) clearInterval(retry);
      }, 500);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(open, 500), { once: true });
  else setTimeout(open, 500);
})();