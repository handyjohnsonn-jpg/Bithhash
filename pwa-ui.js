(() => {
  'use strict';

  const BRAND = Object.freeze({
    name: '₿itHash Capital',
    shortName: 'BitHash',
    logo: '/resources/bithash-logo.png'
  });
  const DISMISS_KEY = 'bithash_pwa_prompt_dismissed_until_v8';
  let deferredInstallPrompt = null;
  let rendered = false;
  let relatedAppCheckComplete = false;
  let relatedAppInstalled = false;

  const userAgent = () => navigator.userAgent || '';
  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOS = () => /iPhone|iPad|iPod/i.test(userAgent()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isNativeDesktop = () => /Electron/i.test(userAgent()) && !isMobile();
  const isStandalone = () => Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true);
  const isDismissed = () => {
    try { return Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now(); }
    catch (_) { return false; }
  };

  function isMobileAppDownload(el) {
    if (!el || !(el instanceof Element)) return false;
    const platform = String(el.getAttribute('data-platform') || el.getAttribute('data-os') || '').toLowerCase();
    if (['android', 'ios', 'iphone', 'ipad', 'mobile'].includes(platform)) return true;
    const text = String(el.textContent || '').trim().toLowerCase();
    return /^(android|ios|iphone|ipad|android app|ios app|mobile app)$/.test(text);
  }

  function hideNativeDesktopDownloads() {
    if (!isNativeDesktop()) return;
    document.documentElement.classList.add('bithash-native-desktop');

    document.querySelectorAll('.app-download-item, [data-platform="windows"], [data-platform="macos"], [data-platform="mac"], [data-os="windows"], [data-os="macos"], [data-os="mac"]').forEach(el => {
      el.remove();
    });

    document.querySelectorAll('a,button,[role="button"]').forEach(el => {
      const text = String(el.textContent || '').trim().toLowerCase();
      if (!/^(download|download app|desktop app|windows|windows app|macos|macos app|mac app)$/.test(text)) return;
      const context = String(el.closest('header,nav,section,footer,div')?.textContent || '').toLowerCase();
      if (/download|desktop|windows|macos|mac app/.test(context)) el.remove();
    });
  }

  async function detectInstalledRelatedApp() {
    if (relatedAppCheckComplete) return relatedAppInstalled;
    relatedAppCheckComplete = true;
    try {
      if (typeof navigator.getInstalledRelatedApps !== 'function') return false;
      const apps = await navigator.getInstalledRelatedApps();
      relatedAppInstalled = Array.isArray(apps) && apps.some(app => app && app.platform === 'webapp');
    } catch (_) {
      relatedAppInstalled = false;
    }
    return relatedAppInstalled;
  }

  function injectStyles() {
    if (document.getElementById('bithash-pwa-prompt-style')) return;
    const style = document.createElement('style');
    style.id = 'bithash-pwa-prompt-style';
    style.textContent = `
      .bithash-native-desktop .app-download-item,.bithash-native-desktop [data-platform="android"],.bithash-native-desktop [data-platform="ios"],.bithash-native-desktop [data-platform="windows"],.bithash-native-desktop [data-platform="macos"],.bithash-native-desktop [data-platform="mac"],.bithash-native-desktop [data-os="android"],.bithash-native-desktop [data-os="ios"],.bithash-native-desktop [data-os="windows"],.bithash-native-desktop [data-os="macos"],.bithash-native-desktop [data-os="mac"]{display:none!important}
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
    injectStyles();
    const root = document.getElementById('bithash-pwa-prompt') || document.createElement('div');
    root.id = 'bithash-pwa-prompt';
    root.innerHTML = `<div class="bh-pwa-prompt" role="dialog" aria-label="Install ${BRAND.name}"><img class="bh-pwa-logo" src="${BRAND.logo}" alt="${BRAND.name} logo"><div class="bh-pwa-copy"><p class="bh-pwa-title">Install ${BRAND.name}</p><p class="bh-pwa-text"></p></div><button class="bh-pwa-install" type="button">Got it</button><button class="bh-pwa-dismiss" type="button" aria-label="Dismiss">×</button></div>`;
    if (!root.parentNode) document.body.appendChild(root);
    root.querySelector('.bh-pwa-text').textContent = isIOS()
      ? 'Safari: tap Share, then Add to Home Screen. BitHash will appear like an app.'
      : 'Chrome: open the browser menu and select Install app or Add to home screen.';
    root.querySelector('.bh-pwa-dismiss').onclick = () => root.remove();
    root.querySelector('.bh-pwa-install').onclick = () => root.remove();
  }

  async function triggerPWAInstall() {
    if (!isMobile() || isStandalone() || isNativeDesktop()) return;
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
      } catch (_) {}
      deferredInstallPrompt = null;
      document.getElementById('bithash-pwa-prompt')?.remove();
      rendered = false;
      return;
    }
    await showInstallInstructions();
  }

  document.addEventListener('click', event => {
    const target = event.target instanceof Element
      ? event.target.closest('a,button,[role="button"],[data-platform],[data-os]')
      : null;
    if (!target || !isMobileAppDownload(target) || !isMobile()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void triggerPWAInstall();
  }, true);

  async function renderPrompt() {
    if (rendered || !isMobile() || isDismissed() || isStandalone() || isNativeDesktop()) return;
    if (await detectInstalledRelatedApp()) return;
    if (rendered || isStandalone()) return;
    rendered = true;
    injectStyles();
    const root = document.createElement('div');
    root.id = 'bithash-pwa-prompt';
    root.innerHTML = `<div class="bh-pwa-prompt" role="dialog" aria-label="Install ${BRAND.name}"><img class="bh-pwa-logo" src="${BRAND.logo}" alt="${BRAND.name} logo"><div class="bh-pwa-copy"><p class="bh-pwa-title">Install ${BRAND.name}</p><p class="bh-pwa-text"></p></div><button class="bh-pwa-install" type="button"></button><button class="bh-pwa-dismiss" type="button" aria-label="Dismiss">×</button></div>`;
    document.body.appendChild(root);
    const text = root.querySelector('.bh-pwa-text');
    const install = root.querySelector('.bh-pwa-install');
    if (deferredInstallPrompt) {
      text.textContent = 'Install the official BitHash web app for a premium app-like experience.';
      install.textContent = 'Install';
    } else if (isIOS()) {
      text.textContent = 'Safari: use Share, then Add to Home Screen.';
      install.textContent = 'How to install';
    } else {
      text.textContent = 'Use the browser menu and choose Install app or Add to home screen.';
      install.textContent = 'How to install';
    }
    root.querySelector('.bh-pwa-dismiss').onclick = () => {
      try { localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 86400000)); } catch (_) {}
      root.remove();
      rendered = false;
    };
    install.onclick = triggerPWAInstall;
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext || isNativeDesktop()) return;
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then(reg => {
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        reg.update().catch(() => {});
      })
      .catch(() => {});
  }

  window.BitHashPWA = Object.freeze({
    triggerPWAInstall,
    isMobileAppDownload,
    brand: BRAND
  });

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (isMobile() && !isStandalone() && !isDismissed() && !isNativeDesktop()) setTimeout(renderPrompt, 250);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById('bithash-pwa-prompt')?.remove();
    rendered = false;
    relatedAppInstalled = true;
  });

  document.addEventListener('DOMContentLoaded', () => {
    hideNativeDesktopDownloads();
    registerServiceWorker();
    if (isMobile() && !isStandalone() && !isDismissed()) setTimeout(renderPrompt, 900);
  }, { once: true });

  new MutationObserver(() => hideNativeDesktopDownloads()).observe(document.documentElement, { childList: true, subtree: true });
})();
