(() => {
  'use strict';

  const DESKTOP_RUNTIME_MARKER = 'bithash-native-desktop';
  const PWA_PROMPT_MARKER = 'bithash-pwa-prompt';
  const PWA_BANNER_ID = 'bithash-pwa-install-banner';
  const PWA_GUIDE_ID = 'bithash-pwa-install-guide';
  const PLATFORM_STYLE_ID = 'bithash-platform-gating-style';
  let deferredInstallPrompt = null;
  let lastPlatform = null;

  const ua = () => navigator.userAgent || '';
  const isStandalone = () => Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true);
  const isDesktopRuntime = () => /Electron/i.test(ua());
  const isAndroid = () => /Android/i.test(ua());
  const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/i.test(ua()) && navigator.maxTouchPoints > 1);
  const isWindows = () => /Windows NT/i.test(ua());
  const isMacOS = () => /Macintosh|Mac OS X/i.test(ua()) && !isIOS();
  const detectPlatform = () => isIOS() ? 'ios' : isAndroid() ? 'android' : isWindows() ? 'windows' : isMacOS() ? 'macos' : 'other';
  const isMobilePwaPlatform = platform => platform === 'android' || platform === 'ios';

  function registerServiceWorker() {
    if (isDesktopRuntime()) return;
    if (!isMobilePwaPlatform(detectPlatform())) return;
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
    if (document.getElementById(PLATFORM_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = PLATFORM_STYLE_ID;
    style.textContent = `
      .bithash-platform-hidden{display:none!important}
      [data-bithash-platform-hidden="true"]{display:none!important}
      #${PWA_BANNER_ID}{position:fixed;top:12px;left:50%;transform:translate(-50%,-140%);width:min(620px,calc(100vw - 24px));z-index:2147483646;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;opacity:0;pointer-events:none;transition:transform .38s cubic-bezier(.2,.8,.2,1),opacity .25s ease}
      #${PWA_BANNER_ID}.is-visible{transform:translate(-50%,0);opacity:1;pointer-events:auto}
      .bh-pwa-banner{display:flex;align-items:center;gap:14px;padding:13px 14px;border:1px solid rgba(247,166,0,.28);border-radius:18px;background:rgba(10,14,19,.96);box-shadow:0 18px 60px rgba(0,0,0,.48),0 0 0 1px rgba(255,255,255,.035);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
      .bh-pwa-banner-icon{width:42px;height:42px;flex:0 0 42px;border-radius:12px;object-fit:contain;background:#080B0F;padding:4px;border:1px solid rgba(255,255,255,.08)}
      .bh-pwa-banner-copy{min-width:0;flex:1}.bh-pwa-banner-copy strong{display:block;color:#fff;font-size:14px;line-height:1.2;margin-bottom:3px}.bh-pwa-banner-copy span{display:block;color:#9ea8b4;font-size:12px;line-height:1.35}
      .bh-pwa-install-btn{border:0;border-radius:11px;padding:10px 14px;background:#f7a600;color:#080B0F;font-weight:800;font-size:12px;cursor:pointer;white-space:nowrap}.bh-pwa-install-btn:hover{background:#ffb11a}
      .bh-pwa-dismiss-btn{border:0;background:transparent;color:#7f8995;width:30px;height:30px;border-radius:8px;cursor:pointer;font-size:18px;line-height:1}.bh-pwa-dismiss-btn:hover{background:rgba(255,255,255,.06);color:#fff}
      #${PWA_GUIDE_ID}{position:fixed;inset:0;z-index:2147483647;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.bh-pwa-backdrop{min-height:100%;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(4,7,10,.84);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
      .bh-pwa-guide{width:min(440px,100%);padding:26px;border:1px solid rgba(247,166,0,.28);border-radius:22px;background:#0d1218;color:#f7f9fc;box-shadow:0 24px 90px rgba(0,0,0,.65)}.bh-pwa-logo{width:54px;height:54px;object-fit:contain;border-radius:15px;margin-bottom:15px;background:#080B0F;padding:5px}.bh-pwa-guide h2{margin:0 0 8px;font-size:21px;letter-spacing:-.02em}.bh-pwa-guide p{margin:0 0 18px;color:#a6afba;font-size:13px;line-height:1.55}.bh-pwa-guide ol{margin:0 0 20px;padding-left:22px;color:#d7dde5;font-size:13px;line-height:1.7}.bh-pwa-guide li{margin:6px 0}.bh-pwa-close{width:100%;border:0;border-radius:12px;padding:12px;background:#f7a600;color:#090c10;font-weight:800;cursor:pointer}
      @media(max-width:520px){#${PWA_BANNER_ID}{top:8px;width:calc(100vw - 16px)}.bh-pwa-banner{padding:11px;gap:10px}.bh-pwa-banner-icon{width:38px;height:38px;flex-basis:38px}.bh-pwa-banner-copy span{font-size:11px}.bh-pwa-install-btn{padding:9px 11px}.bh-pwa-dismiss-btn{width:26px;height:26px}}
    `;
    document.head.appendChild(style);
  }

  function removeBanner() { document.getElementById(PWA_BANNER_ID)?.remove(); }

  function nativeDownloadPlatform(element) {
    const declared = (element.getAttribute('data-platform') || element.getAttribute('data-download-platform') || '').toLowerCase();
    if (declared === 'windows' || declared === 'win') return 'windows';
    if (declared === 'macos' || declared === 'mac' || declared === 'darwin') return 'macos';
    const href = (element.getAttribute('href') || '').toLowerCase();
    if (href.includes('windows.exe') || href.includes('win-x64') || href.includes('win-arm64')) return 'windows';
    if (href.includes('macos.dmg') || href.includes('darwin') || href.endsWith('.dmg')) return 'macos';
    return null;
  }

  function nativeDownloadCopy(platform) {
    if (platform === 'windows') return 'Windows 10 (64-bit) or Windows 11 (64-bit). Windows on ARM requires Windows 10 version 1903 or later.';
    if (platform === 'macos') return 'macOS 13 Ventura or later. Universal Intel + Apple silicon build.';
    return '';
  }

  function applyPlatformGating() {
    ensureStyles();
    const platform = detectPlatform();
    document.querySelectorAll('a[href],button,[data-download-platform],[data-native-download]').forEach(element => {
      const nativePlatform = nativeDownloadPlatform(element);
      if (nativePlatform) {
        const allowed = platform === nativePlatform;
        element.toggleAttribute('hidden', !allowed);
        element.classList.toggle('bithash-platform-hidden', !allowed);
        element.setAttribute('data-bithash-platform-hidden', allowed ? 'false' : 'true');
        if (!allowed) element.setAttribute('aria-hidden', 'true'); else element.removeAttribute('aria-hidden');
        if (allowed && element instanceof HTMLElement) {
          const requirement = nativeDownloadCopy(nativePlatform);
          if (requirement && !element.getAttribute('title')) element.setAttribute('title', requirement);
        }
      }
    });

    document.querySelectorAll('[data-pwa-install],[data-bh-pwa-only],a[href="#bithash-pwa-install"]').forEach(element => {
      const allowed = isMobilePwaPlatform(platform) && !isStandalone() && !isDesktopRuntime();
      element.toggleAttribute('hidden', !allowed);
      element.classList.toggle('bithash-platform-hidden', !allowed);
      element.setAttribute('data-bithash-platform-hidden', allowed ? 'false' : 'true');
    });
  }

  function showInstallBanner(platform = detectPlatform()) {
    if (!isMobilePwaPlatform(platform) || isStandalone() || isDesktopRuntime()) return;
    lastPlatform = platform;
    ensureStyles();
    let root = document.getElementById(PWA_BANNER_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = PWA_BANNER_ID;
      root.innerHTML = `<div class="bh-pwa-banner" role="status" aria-live="polite"><img src="/resources/bithash-logo.png" alt="₿itHash Capital" class="bh-pwa-banner-icon"><div class="bh-pwa-banner-copy"><strong>Install ₿itHash Capital</strong><span>Add the secure app experience to your ${platform === 'ios' ? 'iPhone or iPad' : 'Android device'}.</span></div><button type="button" class="bh-pwa-install-btn">Install</button><button type="button" class="bh-pwa-dismiss-btn" aria-label="Dismiss install prompt">×</button></div>`;
      document.body.appendChild(root);
      root.querySelector('.bh-pwa-install-btn').addEventListener('click', () => void triggerPWAInstall(lastPlatform));
      root.querySelector('.bh-pwa-dismiss-btn').addEventListener('click', removeBanner);
    }
    const copy = root.querySelector('.bh-pwa-banner-copy span');
    if (copy) copy.textContent = `Add the secure app experience to your ${platform === 'ios' ? 'iPhone or iPad' : 'Android device'}.`;
    requestAnimationFrame(() => root.classList.add('is-visible'));
  }

  function installInstructions(platform = lastPlatform) {
    if (!isMobilePwaPlatform(platform) || document.getElementById(PWA_GUIDE_ID)) return;
    ensureStyles();
    const ios = platform === 'ios';
    const root = document.createElement('div');
    root.id = PWA_GUIDE_ID;
    root.innerHTML = `<div class="bh-pwa-backdrop" role="presentation"><section class="bh-pwa-guide" role="dialog" aria-modal="true" aria-labelledby="bh-pwa-title"><img src="/resources/bithash-logo.png" alt="₿itHash Capital" class="bh-pwa-logo"><h2 id="bh-pwa-title">Install ₿itHash Capital</h2><p>${ios ? 'Your browser does not expose a native install prompt. Add BitHash to your Home Screen in a few taps.' : 'The browser install prompt is not currently available. You can still install BitHash from the browser menu.'}</p><ol>${ios ? '<li>Tap the <strong>Share</strong> button in Safari.</li><li>Select <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong> to finish.</li>' : '<li>Open the browser menu.</li><li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>Confirm the installation.</li>'}</ol><button type="button" class="bh-pwa-close">Done</button></section></div>`;
    document.body.appendChild(root);
    root.querySelector('.bh-pwa-close').addEventListener('click', () => root.remove(), { once: true });
  }

  async function triggerPWAInstall(platform = detectPlatform()) {
    if (!isMobilePwaPlatform(platform) || isStandalone() || isDesktopRuntime()) return false;
    lastPlatform = platform;
    if (deferredInstallPrompt) {
      const prompt = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        removeBanner();
        await prompt.prompt();
        const choice = await prompt.userChoice;
        return choice?.outcome === 'accepted';
      } catch (_) { return false; }
    }
    installInstructions(platform);
    return true;
  }

  function bindInstallControls() {
    document.addEventListener('click', event => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element || isStandalone()) return;
      const nativeTarget = element.closest('a[href],button,[data-download-platform],[data-native-download]') || element;
      const nativePlatform = nativeDownloadPlatform(nativeTarget);
      if (nativePlatform && nativePlatform !== detectPlatform()) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
      const target = element.closest('[data-pwa-install], [data-bh-pwa-only], a[href="#bithash-pwa-install"]');
      if (!target) return;
      const platform = target.getAttribute('data-platform') || detectPlatform();
      if (!isMobilePwaPlatform(platform) || platform !== detectPlatform()) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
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
      const requested = params.get('platform');
      const platform = requested === 'ios' || requested === 'android' ? requested : detectPlatform();
      window.history.replaceState({}, '', window.location.pathname || '/');
      if (platform !== detectPlatform() || !isMobilePwaPlatform(platform)) return;
      setTimeout(() => void triggerPWAInstall(platform), 0);
    } catch (_) {}
  }

  window.addEventListener('beforeinstallprompt', event => {
    if (!isAndroid() || isStandalone() || isDesktopRuntime()) return;
    event.preventDefault();
    deferredInstallPrompt = event;
    showInstallBanner('android');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    removeBanner();
    document.getElementById(PWA_PROMPT_MARKER)?.remove();
  });

  window.BitHashPWA = Object.freeze({
    brand: Object.freeze({ name: '₿itHash Capital', shortName: 'BitHash', logo: '/resources/bithash-logo.png' }),
    registerServiceWorker,
    triggerPWAInstall,
    desktopRuntimeMarker: DESKTOP_RUNTIME_MARKER,
    platform: detectPlatform
  });

  function init() {
    createPwaPromptMarker();
    bindInstallControls();
    applyPlatformGating();
    registerServiceWorker();
    handlePwaQuery();
    const platform = detectPlatform();
    if (!isStandalone() && isIOS()) setTimeout(() => showInstallBanner('ios'), 900);
    if (!isMobilePwaPlatform(platform)) removeBanner();
    const observer = new MutationObserver(() => applyPlatformGating());
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
