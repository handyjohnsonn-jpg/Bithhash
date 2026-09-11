(() => {
  'use strict';

  const BRAND = Object.freeze({
    name: '₿itHash Capital',
    shortName: 'BitHash',
    logo: '/resources/bithash-logo.png'
  });
  const DISMISS_KEY = 'bithash_pwa_prompt_dismissed_until_v4';
  let deferredInstallPrompt = null;
  let rendered = false;

  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true);
  const isDismissed = () => {
    try { return Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now(); } catch (_) { return false; }
  };

  async function isInstalled() {
    if (isStandalone()) return true;
    try {
      if (typeof navigator.getInstalledRelatedApps === 'function') {
        const apps = await navigator.getInstalledRelatedApps();
        return Array.isArray(apps) && apps.length > 0;
      }
    } catch (_) {}
    return false;
  }

  function isNativeMobileDownload(el) {
    if (!el || !(el instanceof Element)) return false;
    const platform = String(el.getAttribute('data-platform') || el.getAttribute('data-os') || '').toLowerCase();
    if (platform === 'android' || platform === 'ios' || platform === 'iphone' || platform === 'ipad') return true;
    const href = String(el.getAttribute('href') || '').toLowerCase();
    if (href.includes('play.google.com') || href.includes('apps.apple.com')) return true;
    const text = String(el.textContent || '').trim().toLowerCase();
    return /^(android|ios|iphone|ipad|android app|ios app)$/.test(text) && /download|app|mobile|install/i.test(String(el.closest('header,nav,[class*="download"],[class*="app"],[class*="menu"]')?.textContent || ''));
  }

  function lockNativeMobileDownloads(root = document) {
    try {
      root.querySelectorAll('a,button,[role="button"],[data-platform],[data-os]').forEach(el => {
        if (!isNativeMobileDownload(el)) return;
        el.setAttribute('aria-disabled', 'true');
        el.setAttribute('tabindex', '-1');
        el.dataset.pwaReplacement = 'true';
        el.style.pointerEvents = 'none';
        el.style.cursor = 'not-allowed';
        el.style.opacity = '0.5';
      });
    } catch (_) {}
  }

  // Capture at document level so dynamically-created download menus cannot launch
  // Google Play/App Store or native Android/iOS download handlers.
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target.closest('a,button,[role="button"],[data-platform],[data-os]') : null;
    if (target && isNativeMobileDownload(target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      lockNativeMobileDownloads();
    }
  }, true);

  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target instanceof Element ? event.target.closest('a,button,[role="button"],[data-platform],[data-os]') : null;
    if (target && isNativeMobileDownload(target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  function injectStyles() {
    if (document.getElementById('bithash-pwa-prompt-style')) return;
    const style = document.createElement('style');
    style.id = 'bithash-pwa-prompt-style';
    style.textContent = `
      [data-pwa-replacement="true"]{pointer-events:none!important;cursor:not-allowed!important;opacity:.5!important}
      #bithash-pwa-prompt{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:10px;right:10px;z-index:2147483000;display:flex;justify-content:center;pointer-events:none;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      .bh-pwa-prompt{width:min(560px,100%);display:flex;align-items:center;gap:10px;padding:10px 11px;border:1px solid rgba(215,173,87,.34);border-radius:16px;background:rgba(10,14,19,.98);box-shadow:0 15px 42px rgba(0,0,0,.44);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);pointer-events:auto;animation:bhPwaIn .28s ease-out}
      .bh-pwa-logo{width:42px;height:42px;flex:0 0 42px;border-radius:12px;object-fit:cover;border:1px solid rgba(215,173,87,.3);background:#080B0F}
      .bh-pwa-copy{min-width:0;flex:1}.bh-pwa-title{margin:0;color:#f7f9fc;font-size:12.5px;font-weight:800}.bh-pwa-text{margin:3px 0 0;color:#929cab;font-size:10px;line-height:1.35}
      .bh-pwa-install{border:0;border-radius:11px;padding:10px 12px;background:#d7ad57;color:#090c10;font:800 11px/1 Inter,system-ui,sans-serif;white-space:nowrap;cursor:pointer}.bh-pwa-install:focus-visible,.bh-pwa-dismiss:focus-visible{outline:2px solid #fff;outline-offset:2px}
      .bh-pwa-dismiss{border:0;background:transparent;color:#8e99a8;font-size:18px;padding:5px;cursor:pointer}
      @keyframes bhPwaIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}
      @media(max-width:430px){.bh-pwa-prompt{gap:8px}.bh-pwa-logo{width:38px;height:38px;flex-basis:38px}.bh-pwa-text{font-size:9.5px}.bh-pwa-install{padding:9px 10px}}
      @media(prefers-reduced-motion:reduce){.bh-pwa-prompt{animation:none}}
    `;
    document.head.appendChild(style);
  }

  async function renderPrompt() {
    if (rendered || !isMobile() || isDismissed() || isStandalone() || await isInstalled()) return;
    rendered = true;
    injectStyles();
    const root = document.createElement('div');
    root.id = 'bithash-pwa-prompt';
    root.innerHTML = `
      <div class="bh-pwa-prompt" role="dialog" aria-label="Install ${BRAND.name}">
        <img class="bh-pwa-logo" src="${BRAND.logo}" alt="${BRAND.name} logo">
        <div class="bh-pwa-copy"><p class="bh-pwa-title">Install ${BRAND.name}</p><p class="bh-pwa-text"></p></div>
        <button class="bh-pwa-install" type="button"></button>
        <button class="bh-pwa-dismiss" type="button" aria-label="Dismiss">×</button>
      </div>`;
    document.body.appendChild(root);

    const text = root.querySelector('.bh-pwa-text');
    const install = root.querySelector('.bh-pwa-install');
    if (deferredInstallPrompt) {
      text.textContent = 'Install the secure BitHash web app for a premium app-like experience.';
      install.textContent = 'Install';
    } else if (isIOS()) {
      text.textContent = 'In Safari, use Share, then Add to Home Screen. The BitHash PWA will then appear like an app.';
      install.textContent = 'How to install';
    } else {
      text.textContent = 'Open your browser menu and choose Install app or Add to Home screen when available.';
      install.textContent = 'How to install';
    }

    root.querySelector('.bh-pwa-dismiss').onclick = () => {
      try { localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 86400000)); } catch (_) {}
      root.remove(); rendered = false;
    };

    install.onclick = async () => {
      if (deferredInstallPrompt) {
        try {
          deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice;
        } catch (_) {}
        deferredInstallPrompt = null;
        root.remove(); rendered = false;
        return;
      }
      text.textContent = isIOS() ? 'Safari: tap Share, then Add to Home Screen.' : 'Chrome: open the browser menu and select Install app or Add to Home screen.';
      install.textContent = 'Got it';
      install.onclick = () => root.remove();
    };
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' }).then(registration => {
      if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      registration.update().catch(() => {});
    }).catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (isMobile() && !isStandalone() && !isDismissed()) setTimeout(renderPrompt, 250);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById('bithash-pwa-prompt')?.remove();
    rendered = false;
  });

  document.addEventListener('DOMContentLoaded', () => {
    lockNativeMobileDownloads();
    registerServiceWorker();
    if (isMobile() && !isStandalone() && !isDismissed()) setTimeout(renderPrompt, 900);
    try { new MutationObserver(() => lockNativeMobileDownloads()).observe(document.documentElement, {subtree:true, childList:true}); } catch (_) {}
  }, { once: true });
})();
