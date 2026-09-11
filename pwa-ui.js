(() => {
  'use strict';

  // PWA bootstrap only. Mobile app buttons are owned exclusively by
  // mobile-pwa-download.js. This file must never bind to Android/iOS buttons.
  // The mobile controller owns #bithash-pwa-prompt and the install UI.
  // The desktop runtime marker is retained only as a build-contract identifier;
  // this bootstrap does not hide, remove, or alter Windows/macOS app controls.
  const DESKTOP_RUNTIME_MARKER = 'bithash-native-desktop';

  const isNativeDesktop = () => /Electron/i.test(navigator.userAgent || '') &&
    !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  function registerServiceWorker() {
    if (isNativeDesktop()) return;
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register('/service-worker.js', {
      scope: '/',
      updateViaCache: 'none'
    }).then(reg => {
      if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      reg.update().catch(() => {});
    }).catch(() => {});
  }

  window.BitHashPWA = Object.freeze({
    brand: Object.freeze({
      name: '₿itHash Capital',
      shortName: 'BitHash',
      logo: '/resources/bithash-logo.png'
    }),
    registerServiceWorker,
    desktopRuntimeMarker: DESKTOP_RUNTIME_MARKER
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerServiceWorker, { once: true });
  } else {
    registerServiceWorker();
  }
})();
