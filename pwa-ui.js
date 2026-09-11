(() => {
  'use strict';

  const BRAND = Object.freeze({
    name: '₿itHash Capital',
    shortName: 'BitHash',
    logo: '/resources/bithash-logo.png'
  });
  const DISMISS_KEY = 'bithash_pwa_prompt_dismissed_until_v9';
  let deferredInstallPrompt = null;
  let rendered = false;
  let relatedAppCheckComplete = false;
  let relatedAppInstalled = false;

  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true);
  const isNativeDesktop = () => Boolean(window.bithashDesktop?.isNativeDesktop);
  const isDismissed = () => {
    try { return Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now(); }
    catch (_) { return false; }
  };

  function platformOf(el) {
    return String(el?.getAttribute?.('data-platform') || el?.getAttribute?.('data-os') || '').toLowerCase();
  }

  function isMobileAppDownload(el) {
    if (!el || !(el instanceof Element)) return false;
    const platform = platformOf(el);
    if (['android', 'ios', 'iphone', 'ipad', 'mobile'].includes(platform)) return true;
    const text = String(el.textContent || '').trim().toLowerCase();
    return /^(android|ios|iphone|ipad|android app|ios app|mobile app)$/.test(text);
  }

  function isDesktopAppDownload(el) {
    if (!el || !(el instanceof Element)) return false;
    const platform = platformOf(el);
    if (['windows', 'win', 'macos', 'mac', 'desktop'].includes(platform)) return true;
    const text = String(el.textContent || '').trim().toLowerCase();
    return /^(windows|windows app|macos|mac app|desktop app)$/.test(text);
  }

  function enforceAppVisibility() {
    document.querySelectorAll('[data-platform],[data-os],a[href*="/downloads/"],a[href*="/api/apps/download/"]').forEach(el => {
      if (isMobileAppDownload(el)) {
        // Mobile browser may offer PWA installation, but an installed PWA must
        // never advertise another app download.
        const hide = isStandalone() || !isMobile();
        el.style.display = hide ? 'none' : '';
        if (isMobile() && !isStandalone()) {
          el.removeAttribute('href');
          el.removeAttribute('download');
        }
      }
      if (isDesktopAppDownload(el)) {
        // Native Windows/macOS apps must never advertise downloading another app.
        const hide = isMobile() || isNativeDesktop();
        el.style.display = hide ? 'none' : '';
        if (hide) {
          el.removeAttribute('href');
          el.removeAttribute('download');
        }
      }
    });
  }

  async function detectInstalledRelatedApp() {
    if (relatedAppCheckComplete) return relatedAppInstalled;
    relatedAppCheckComplete = true;
    try {
      if (typeof navigator.getInstalledRelatedApps !== 'function') return false;
      const apps = await navigator.getInstalledRelatedApps();
      relatedAppInstalled = Array.isArray(apps) && apps.some(app => app && app.platform === 'webapp');
    } catch (_) { relatedAppInstalled = false; }
    return relatedAppInstalled;
  }

  function injectStyles() {
    if (document.getElementById('bithash-pwa-prompt-style')) return;
    const style = document.createElement('style');
    style.id = 'bithash-pwa-prompt-style';
    style.textContent = `
      #bithash-pwa-prompt{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:10px;right:10px;z-index:2147483000;display:flex;justify-content:center;pointer-events:none;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      .bh-pwa-prompt{width:min(560px,100%);display:flex;align-items:center;gap:10px;padding:10px 11px;border:1px solid rgba(215,173,87,.34);border-radius:16px;background:rgba(10,14,19,.98);box-shadow:0 15px 42px rgba(0,0,0,.44);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);pointer-events:auto;animation:bhPwaIn .28s ease-out}
      .bh-pwa-logo{width:42px;height:42px;flex:0 0 42px;border-radius:12px;object-fit:contain;border:1px solid rgba(215,173,87,.3);background:#080B0F;padding:4px}
      .bh-pwa-copy{min-width:0;flex:1}.bh-pwa-title{margin:0;color:#f7f9fc;font-size:12.5px;font-weight:800}.bh-pwa-text{margin:3px 0 0;color:#929cab;font-size:10px;line-height:1.35}
      .bh-pwa-install{border:0;border-radius:11px;padding:10px 12px;background:#d7ad57;color:#090c10;font:800 11px/1 Inter,system-ui,sans-serif;white-space:nowrap;cursor:pointer}.bh-pwa-install:focus-visible,.bh-pwa-dismiss:focus-visible{outline:2px solid #fff;outline-offset:2px}
      .bh-pwa-dismiss{border:0;background:transparent;color:#8e99a8;font-size:18px;padding:5px;cursor:pointer}
      @keyframes bhPwaIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}
      @media(max-width:430px){.bh-pwa-prompt{gap:8px}.bh-pwa-logo{width:38px;height:38px;flex-basis:38px}.bh-pwa-text{font-size:9.5px}.bh-pwa-install{padding:9px 10px}}
      @media(prefers-reduced-motion:reduce){.bh-pwa-prompt{animation:none}}
    `;
    document.head.appendChild(style);
  }

  async function showInstallInstructions() {
    if (!isMobile() || isStandalone()) return;
    injectStyles();
    const root = document.getElementById('bithash-pwa-prompt') || document.createElement('div');
    root.id = 'bithash-pwa-prompt';
    root.innerHTML = `<div class="bh-pwa-prompt" role="dialog" aria-label="Install ${BRAND.name}"><img class="bh-pwa-logo" src="${BRAND.logo}" alt="${BRAND.name} logo"><div class="bh-pwa-copy"><p class="bh-pwa-title">Install ${BRAND.name}</p><p class="bh-pwa-text"></p></div><button class="bh-pwa-install" type="button">Install</button><button class="bh-pwa-dismiss" type="button" aria-label="Dismiss">×</button></div>`;
    if (!root.parentNode) document.body.appendChild(root);
    const text = root.querySelector('.bh-pwa-text');
    const button = root.querySelector('.bh-pwa-install');
    if (isIOS()) {
      text.textContent = 'Safari: tap Share, then Add to Home Screen. No App Store download is required.';
      button.textContent = 'How to install';
    } else {
      text.textContent = deferredInstallPrompt
        ? 'Install the official mobile PWA directly from Chrome.'
        : 'Chrome: open the browser menu and select Install app or Add to home screen.';
    }
    root.querySelector('.bh-pwa-dismiss').onclick = () => {
      try { localStorage.setItem(DISMISS_KEY, String(Date.now() + 86400000)); } catch (_) {}
      root.remove(); rendered = false;
    };
    button.onclick = async () => {
      if (deferredInstallPrompt) {
        try { deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; } catch (_) {}
        deferredInstallPrompt = null;
        root.remove(); rendered = false;
        return;
      }
      if (isIOS()) {
        alert('Open Safari Share, then choose Add to Home Screen. This installs ₿itHash Capital as the mobile PWA.');
      } else {
        alert('Open the Chrome menu and choose Install app or Add to home screen.');
      }
    };
    rendered = true;
  }

  async function triggerPWAInstall() {
    if (!isMobile() || isStandalone()) return;
    enforceAppVisibility();
    if (await detectInstalledRelatedApp()) return;
    if (deferredInstallPrompt) {
      try { deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; } catch (_) {}
      deferredInstallPrompt = null;
      document.getElementById('bithash-pwa-prompt')?.remove();
      rendered = false;
      return;
    }
    if (!rendered) await showInstallInstructions();
  }

  function scheduleMobilePrompt() {
    if (!isMobile() || isStandalone()) return;
    enforceAppVisibility();
    // Android may not have fired beforeinstallprompt yet; iOS never fires it.
    // Always show a controlled install card so mobile users have a visible PWA path.
    setTimeout(() => { if (!isStandalone()) triggerPWAInstall(); }, 1200);
  }

  document.addEventListener('click', event => {
    const target = event.target instanceof Element
      ? event.target.closest('a,button,[role="button"],[data-platform],[data-os]')
      : null;
    if (!target || !isMobileAppDownload(target) || !isMobile()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    target.removeAttribute('href');
    target.removeAttribute('download');
    triggerPWAInstall();
  }, true);

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then(reg => { if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); reg.update().catch(() => {}); })
      .catch(() => {});
  }

  window.BitHashPWA = Object.freeze({ triggerPWAInstall, isMobileAppDownload, brand: BRAND });

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (isMobile() && !isStandalone() && !rendered) triggerPWAInstall();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById('bithash-pwa-prompt')?.remove();
    rendered = false;
    relatedAppInstalled = true;
    enforceAppVisibility();
  });

  document.addEventListener('DOMContentLoaded', () => {
    registerServiceWorker();
    scheduleMobilePrompt();
  }, { once: true });
  new MutationObserver(() => enforceAppVisibility()).observe(document.documentElement, { childList: true, subtree: true });
})();
