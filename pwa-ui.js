(() => {
  'use strict';

  const DESKTOP_RUNTIME_MARKER = 'bithash-native-desktop';
  const PWA_PROMPT_MARKER = 'bithash-pwa-prompt';
  const PWA_BANNER_ID = 'bithash-pwa-install-banner';
  const PWA_GUIDE_ID = 'bithash-pwa-install-guide';
  let deferredInstallPrompt = null;
  let lastPlatform = 'android';
  let installPromptConsumed = false;

  const ua = () => navigator.userAgent || '';
  const isStandalone = () => Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true);
  const isDesktopRuntime = () => /Electron/i.test(ua());
  const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/i.test(ua()) && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(ua());
  const detectPlatform = () => isIOS() ? 'ios' : 'android';

  function registerServiceWorker() {
    if (isDesktopRuntime()) return;
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then(reg => { if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); reg.update().catch(() => {}); })
      .catch(() => {});
  }

  function createPwaPromptMarker() {
    if (document.getElementById(PWA_PROMPT_MARKER)) return;
    const marker = document.createElement('span');
    marker.id = PWA_PROMPT_MARKER;
    marker.hidden = true;
    marker.setAttribute('aria-hidden', 'true');
    document.body?.appendChild(marker);
  }

  function ensureStyles() {
    if (document.getElementById('bh-pwa-install-style')) return;
    const style = document.createElement('style');
    style.id = 'bh-pwa-install-style';
    style.textContent = `#${PWA_BANNER_ID}{position:fixed;top:max(12px,env(safe-area-inset-top,0px));left:50%;transform:translate(-50%,-150%);width:min(680px,calc(100vw - 24px));z-index:2147483646;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;opacity:0;pointer-events:none;transition:transform .42s cubic-bezier(.2,.8,.2,1),opacity .28s ease}#${PWA_BANNER_ID}.is-visible{transform:translate(-50%,0);opacity:1;pointer-events:auto}.bh-pwa-banner{display:flex;align-items:center;gap:14px;padding:14px 15px;border:1px solid rgba(247,166,0,.30);border-radius:20px;background:linear-gradient(135deg,rgba(15,20,27,.98),rgba(8,11,15,.97));box-shadow:0 22px 70px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.035),inset 0 1px 0 rgba(255,255,255,.04);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px)}.bh-pwa-banner-icon{width:44px;height:44px;flex:0 0 44px;border-radius:13px;object-fit:contain;background:#080B0F;padding:5px;border:1px solid rgba(255,255,255,.09);box-shadow:0 6px 18px rgba(0,0,0,.28)}.bh-pwa-banner-copy{min-width:0;flex:1}.bh-pwa-banner-copy strong{display:block;color:#fff;font-size:14px;line-height:1.2;margin-bottom:4px;letter-spacing:-.01em}.bh-pwa-banner-copy span{display:block;color:#aab3bf;font-size:12px;line-height:1.4}.bh-pwa-install-btn{border:0;border-radius:12px;padding:10px 16px;background:#f7a600;color:#080B0F;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap;box-shadow:0 6px 18px rgba(247,166,0,.18);transition:transform .18s ease,background .18s ease}.bh-pwa-install-btn:hover{background:#ffb11a;transform:translateY(-1px)}.bh-pwa-dismiss-btn{border:0;background:transparent;color:#7f8995;width:30px;height:30px;border-radius:9px;cursor:pointer;font-size:18px;line-height:1;flex:0 0 30px}.bh-pwa-dismiss-btn:hover{background:rgba(255,255,255,.07);color:#fff}#${PWA_GUIDE_ID}{position:fixed;inset:0;z-index:2147483647;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.bh-pwa-backdrop{min-height:100%;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(4,7,10,.86);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}.bh-pwa-guide{width:min(460px,100%);padding:28px;border:1px solid rgba(247,166,0,.30);border-radius:24px;background:linear-gradient(145deg,#10161d,#0a0e13);color:#f7f9fc;box-shadow:0 28px 100px rgba(0,0,0,.70),inset 0 1px 0 rgba(255,255,255,.04)}.bh-pwa-logo{width:56px;height:56px;object-fit:contain;border-radius:16px;margin-bottom:16px;background:#080B0F;padding:5px;border:1px solid rgba(255,255,255,.08)}.bh-pwa-guide h2{margin:0 0 9px;font-size:22px;letter-spacing:-.025em}.bh-pwa-guide p{margin:0 0 18px;color:#a6afba;font-size:13px;line-height:1.6}.bh-pwa-guide ol{margin:0 0 21px;padding-left:22px;color:#d7dde5;font-size:13px;line-height:1.75}.bh-pwa-guide li{margin:5px 0}.bh-pwa-close{width:100%;border:0;border-radius:13px;padding:12px;background:#f7a600;color:#090c10;font-weight:800;cursor:pointer}.bh-pwa-close:hover{background:#ffb11a}@media(max-width:520px){#${PWA_BANNER_ID}{top:max(8px,env(safe-area-inset-top,0px));width:calc(100vw - 16px)}.bh-pwa-banner{padding:11px;gap:10px;border-radius:17px}.bh-pwa-banner-icon{width:38px;height:38px;flex-basis:38px;border-radius:11px}.bh-pwa-banner-copy strong{font-size:13px}.bh-pwa-banner-copy span{font-size:11px}.bh-pwa-install-btn{padding:9px 11px}.bh-pwa-dismiss-btn{width:26px;height:26px;flex-basis:26px}}`;
    document.head.appendChild(style);
  }

  function removeBanner() { document.getElementById(PWA_BANNER_ID)?.remove(); }

  function showInstallBanner(platform = detectPlatform(), force = false) {
    if (isStandalone() || isDesktopRuntime()) return;
    lastPlatform = platform;
    ensureStyles();
    let root = document.getElementById(PWA_BANNER_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = PWA_BANNER_ID;
      root.innerHTML = `<div class="bh-pwa-banner" role="status" aria-live="polite"><img src="/resources/bithash-logo.png" alt="₿itHash Capital" class="bh-pwa-banner-icon"><div class="bh-pwa-banner-copy"><strong>Install ₿itHash Capital</strong><span></span></div><button type="button" class="bh-pwa-install-btn">Install</button><button type="button" class="bh-pwa-dismiss-btn" aria-label="Dismiss install prompt">×</button></div>`;
      document.body.appendChild(root);
      root.querySelector('.bh-pwa-install-btn').addEventListener('click', () => void triggerPWAInstall(lastPlatform));
      root.querySelector('.bh-pwa-dismiss-btn').addEventListener('click', removeBanner);
    }
    const copy = root.querySelector('.bh-pwa-banner-copy span');
    if (copy) copy.textContent = platform === 'ios'
      ? 'Add the secure BitHash app experience to your iPhone or iPad.'
      : 'Install the secure BitHash app directly from your browser.';
    requestAnimationFrame(() => root.classList.add('is-visible'));
    if (force) root.classList.add('is-visible');
  }

  function installInstructions(platform = lastPlatform) {
    if (document.getElementById(PWA_GUIDE_ID)) return;
    ensureStyles();
    const ios = platform === 'ios';
    const root = document.createElement('div');
    root.id = PWA_GUIDE_ID;
    root.innerHTML = `<div class="bh-pwa-backdrop" role="presentation"><section class="bh-pwa-guide" role="dialog" aria-modal="true" aria-labelledby="bh-pwa-title"><img src="/resources/bithash-logo.png" alt="₿itHash Capital" class="bh-pwa-logo"><h2 id="bh-pwa-title">Install ₿itHash Capital</h2><p>${ios ? 'Safari does not expose the native web install prompt. Use Add to Home Screen and BitHash will open as a standalone app.' : 'The browser has already handled or temporarily suppressed its native install prompt. Use the browser install option below instead of downloading an APK.'}</p><ol>${ios ? '<li>Tap the <strong>Share</strong> button in Safari.</li><li>Select <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong> to finish.</li>' : '<li>Open the browser menu <strong>⋮</strong>.</li><li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>Confirm the installation.</li>'}</ol><button type="button" class="bh-pwa-close">Done</button></section></div>`;
    document.body.appendChild(root);
    root.querySelector('.bh-pwa-close').addEventListener('click', () => root.remove(), { once: true });
  }

  async function triggerPWAInstall(platform = detectPlatform()) {
    if (isStandalone()) return false;
    lastPlatform = platform;

    if (deferredInstallPrompt && !installPromptConsumed) {
      const prompt = deferredInstallPrompt;
      deferredInstallPrompt = null;
      installPromptConsumed = true;
      try {
        removeBanner();
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice?.outcome === 'accepted') return true;
        installInstructions(platform);
        return false;
      } catch (_) {
        installInstructions(platform);
        return false;
      }
    }

    // iOS never exposes beforeinstallprompt. Android browsers may also suppress it
    // after a previous dismissal. The browser's own install UI is the only reliable
    // fallback; do not redirect to a retired APK/IPA or call the backend.
    installInstructions(platform);
    return true;
  }

  function bindInstallControls() {
    document.addEventListener('click', event => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element || isStandalone()) return;
      const target = element.closest('[data-pwa-install], [data-bh-pwa-only], a[href="#bithash-pwa-install"]');
      if (!target) return;
      const platform = target.getAttribute('data-platform') || detectPlatform();
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      void triggerPWAInstall(platform);
    }, { capture: true });
  }

  function handlePwaQuery() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('pwa') !== '1' || isStandalone()) return;
      const platform = params.get('platform') === 'ios' ? 'ios' : detectPlatform();
      window.history.replaceState({}, '', window.location.pathname || '/');
      setTimeout(() => void triggerPWAInstall(platform), 0);
    } catch (_) {}
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installPromptConsumed = false;
    showInstallBanner(detectPlatform(), true);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installPromptConsumed = false;
    removeBanner();
    document.getElementById(PWA_PROMPT_MARKER)?.remove();
  });

  window.BitHashPWA = Object.freeze({
    brand: Object.freeze({ name: '₿itHash Capital', shortName: 'BitHash', logo: '/resources/bithash-logo.png' }),
    registerServiceWorker,
    triggerPWAInstall,
    desktopRuntimeMarker: DESKTOP_RUNTIME_MARKER
  });

  function init() {
    createPwaPromptMarker();
    bindInstallControls();
    registerServiceWorker();
    handlePwaQuery();
    if (!isStandalone() && (isIOS() || isAndroid())) {
      setTimeout(() => {
        if (!isStandalone() && !document.getElementById(PWA_BANNER_ID)) showInstallBanner(detectPlatform());
      }, 700);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
