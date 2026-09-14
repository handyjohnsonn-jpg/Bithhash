(() => {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const desktopFlow = params.get('desktop') === '1';
  const desktopAction = params.get('desktop_action') || '';
  const desktopReturn = params.get('desktop_return') || '';
  const desktopState = params.get('desktop_state') || '';
  const desktopSourcePage = params.get('desktop_source_page') || '';
  const desktopContextRaw = params.get('desktop_context') || '';
  const HANDOFF_KEY = 'bithash.desktop.wallet.handoff.v3';
  const SOURCE_PAGES = new Set(['deposit.html', 'withdrawal.html', 'dashboard.html']);
  const VALID_ACTIONS = new Set(['connect', 'transaction']);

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

  if (!desktopFlow || !desktopState || !VALID_ACTIONS.has(desktopAction) || !desktopReturn) return;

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
      if (!value || Date.now() - Number(value.createdAt || 0) > 30 * 60 * 1000) return null;
      if (value.state !== desktopState || value.action !== desktopAction) return null;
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
  const isLoginPage = pageName === 'login.html' || pageName === 'login';

  const queryFor = page => {
    const q = new URLSearchParams();
    q.set('desktop', '1');
    q.set('desktop_action', handoff.action);
    q.set('desktop_return', handoff.returnUrl);
    q.set('desktop_state', handoff.state);
    q.set('desktop_source_page', handoff.sourcePage);
    if (handoff.context) q.set('desktop_context', handoff.context);
    return `${page}?${q.toString()}`;
  };

  // The desktop app always lands on the Dashboard first. The dashboard then
  // immediately continues the pending operation instead of becoming a dead end.
  // This also means a login can happen without losing the original action.
  if (isLoginPage) {
    if (hasAuth()) {
      window.location.replace(queryFor('dashboard.html'));
      return;
    }
    const waitForAuth = setInterval(() => {
      if (!hasAuth()) return;
      clearInterval(waitForAuth);
      window.location.replace(queryFor('dashboard.html'));
    }, 250);
    setTimeout(() => clearInterval(waitForAuth), 30 * 60 * 1000);
    return;
  }

  if (!hasAuth()) {
    window.location.replace(queryFor('login.html'));
    return;
  }

  const decodeContext = () => {
    try {
      const raw = atob(handoff.context || '');
      return JSON.parse(decodeURIComponent(escape(raw)));
    } catch (_) { return {}; }
  };

  const context = decodeContext();
  const sourcePage = SOURCE_PAGES.has(context.page) ? context.page : handoff.sourcePage;

  const openBrowserWalletWorkspace = () => {
    // The actual wallet/transaction UI already lives in deposit.html and is
    // extension-aware. Dashboard is the required landing surface; after the
    // user reaches it we continue automatically to the exact wallet activity.
    const target = new URL('deposit.html', location.href);
    target.hash = 'web3-wallet-section';
    target.search = queryFor('deposit.html').split('?')[1] || '';
    window.location.replace(target.toString());
  };

  const ensureDashboardWalletSection = () => {
    if (!isDashboardPage) return;
    let section = document.getElementById('desktop-web3-wallet-section');
    if (!section) {
      section = document.createElement('section');
      section.id = 'desktop-web3-wallet-section';
      section.setAttribute('aria-label', 'Web3 Wallets');
      section.style.cssText = 'margin:24px 0;padding:22px;border:1px solid rgba(247,166,0,.22);border-radius:18px;background:linear-gradient(145deg,rgba(247,166,0,.06),rgba(255,255,255,.025));box-shadow:0 18px 50px rgba(0,0,0,.18);';
      section.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <div style="width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:rgba(247,166,0,.12);color:#F7A600;font-size:20px;">◈</div>
          <div style="flex:1;min-width:220px;">
            <div style="font-weight:700;font-size:1.05rem;color:var(--text-primary,#fff);">Web3 Wallets</div>
            <div id="desktop-wallet-flow-status" style="margin-top:4px;font-size:.84rem;color:var(--text-secondary,#B7BDC6);">Preparing your secure browser-wallet workspace…</div>
          </div>
        </div>`;
      const candidates = [
        document.querySelector('main'),
        document.querySelector('.main-content'),
        document.querySelector('.content'),
        document.querySelector('.dashboard-content'),
        document.body
      ];
      const host = candidates.find(Boolean);
      if (host) host.prepend(section);
    }
    section.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const status = document.getElementById('desktop-wallet-flow-status');
    if (status) status.textContent = handoff.action === 'connect'
      ? 'Opening wallet linking in your browser…'
      : 'Opening the pending transaction in your browser…';
  };

  let returned = false;
  const returnToDesktop = (status, reason = '') => {
    if (returned) return;
    returned = true;
    try { sessionStorage.removeItem(HANDOFF_KEY); } catch (_) {}
    try {
      const url = new URL(handoff.returnUrl);
      url.searchParams.set('state', handoff.state);
      url.searchParams.set('status', status);
      url.searchParams.set('action', handoff.action);
      if (reason) url.searchParams.set('reason', String(reason).slice(0, 180));
      window.location.replace(url.toString());
    } catch (_) {}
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

  if (isDashboardPage) {
    ensureDashboardWalletSection();
    // Give the dashboard a short, visible handoff state, then continue to the
    // real wallet page automatically. This prevents the post-login dead-end.
    setTimeout(openBrowserWalletWorkspace, 650);
    return;
  }

  // Deposit/transaction workspace. The browser has the user's wallet extension,
  // so never attempt to use window.ethereum inside the Electron renderer.
  const restoreContextFields = () => {
    try {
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

  const openWallet = () => {
    try {
      if (typeof window.openLinkWalletModal === 'function') {
        window.openLinkWalletModal();
        return true;
      }
      const button = document.querySelector('#wallet-link-btn, .wallet-link-btn');
      if (button) { button.click(); return true; }
    } catch (_) {}
    return false;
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

  const openExactActivity = () => {
    if (handoff.action === 'connect') {
      let attempts = 0;
      const retry = setInterval(() => {
        attempts += 1;
        if (openWallet() || attempts >= 40) clearInterval(retry);
      }, 250);
      return;
    }
    let attempts = 0;
    const retry = setInterval(() => {
      attempts += 1;
      if (executeTransaction() || attempts >= 60) clearInterval(retry);
    }, 400);
  };

  const observer = new MutationObserver(observePage);
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  const notificationPoll = setInterval(() => {
    if (returned) { clearInterval(notificationPoll); observer.disconnect(); return; }
    observePage();
  }, 350);
  window.addEventListener('beforeunload', () => { clearInterval(notificationPoll); observer.disconnect(); }, { once: true });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(openExactActivity, 500), { once: true });
  else setTimeout(openExactActivity, 500);
})();
