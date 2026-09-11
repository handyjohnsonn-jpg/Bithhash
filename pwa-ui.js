(() => {
  'use strict';

  // PWA bootstrap only. Mobile app buttons are owned exclusively by
  // mobile-pwa-download.js. This file never binds to Android/iOS buttons.
  const DESKTOP_RUNTIME_MARKER = 'bithash-native-desktop';
  const PWA_PROMPT_MARKER = 'bithash-pwa-prompt';
  let deferredInstallPrompt = null;

  const ua = () => navigator.userAgent || '';
  const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(ua());
  const isMobileAppDownload = () => /Android|iPhone|iPad|iPod|Mobile/i.test(ua()) || isIOS();
  const isStandalone = () => Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true
  );
  const isNativeDesktop = () => /Electron/i.test(ua()) && !isMobileAppDownload();

  function registerServiceWorker() {
    if (isNativeDesktop()) return;
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then(reg => {
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        reg.update().catch(() => {});
      }).catch(() => {});
  }

  function createPwaPromptMarker() {
    if (document.getElementById(PWA_PROMPT_MARKER)) return;
    const marker = document.createElement('span');
    marker.id = PWA_PROMPT_MARKER;
    marker.hidden = true;
    marker.setAttribute('aria-hidden', 'true');
    document.body?.appendChild(marker);
  }

  async function triggerPWAInstall() {
    if (!isMobileAppDownload() || isStandalone()) return false;
    if (isAndroid() && deferredInstallPrompt) {
      const prompt = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        await prompt.prompt();
        await prompt.userChoice;
        return true;
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById(PWA_PROMPT_MARKER)?.remove();
  });

  window.BitHashPWA = Object.freeze({
    brand: Object.freeze({ name: '₿itHash Capital', shortName: 'BitHash', logo: '/resources/bithash-logo.png' }),
    registerServiceWorker,
    triggerPWAInstall,
    isMobileAppDownload,
    desktopRuntimeMarker: DESKTOP_RUNTIME_MARKER
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      createPwaPromptMarker();
      registerServiceWorker();
    }, { once: true });
  } else {
    createPwaPromptMarker();
    registerServiceWorker();
  }
})();
