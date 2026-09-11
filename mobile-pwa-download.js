(() => {
  'use strict';

  // SINGLE mobile application path:
  // Android/iOS buttons never download, redirect to, or open native binaries.
  // They request installation of this site's PWA in the current browser.

  const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile/i;
  let deferredInstallPrompt = null;

  const ua = () => navigator.userAgent || '';
  const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(ua());
  const isMobile = () => MOBILE_UA.test(ua()) || isIOS();
  const isStandalone = () => Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );

  function buttonPlatform(el) {
    const value = String(
      el?.getAttribute?.('data-platform') || el?.getAttribute?.('data-os') || ''
    ).toLowerCase();
    if (value === 'android' || value === 'ios') return value;

    const text = [el?.textContent, el?.getAttribute?.('aria-label'), el?.getAttribute?.('title')]
      .filter(Boolean).join(' ').toLowerCase();
    if (/android/.test(text)) return 'android';
    if (/ios|iphone|ipad/.test(text)) return 'ios';
    return null;
  }

  function isMobileDownloadButton(el) {
    if (!el || !(el instanceof Element)) return false;
    return buttonPlatform(el) !== null;
  }

  function removeNativeTarget(el) {
    // Remove only native download/navigation attributes from the mobile app
    // controls. Windows/macOS controls are not selected or modified here.
    el.removeAttribute('href');
    el.removeAttribute('download');
    el.removeAttribute('onclick');
    el.removeAttribute('onpointerdown');
    el.removeAttribute('ontouchstart');
    el.dataset.bhPwaOnly = 'true';
    el.setAttribute('role', 'button');
  }

  function installInstructions(platform) {
    const existing = document.getElementById('bithash-pwa-install-guide');
    if (existing) return;

    const ios = platform === 'ios' || isIOS();
    const root = document.createElement('div');
    root.id = 'bithash-pwa-install-guide';
    root.innerHTML = `
      <div class="bh-pwa-backdrop" role="presentation">
        <section class="bh-pwa-guide" role="dialog" aria-modal="true" aria-labelledby="bh-pwa-title">
          <img src="/resources/bithash-logo.png" alt="₿itHash Capital" class="bh-pwa-logo">
          <h2 id="bh-pwa-title">Install ₿itHash Capital</h2>
          <p>${ios
            ? 'On iPhone or iPad, use Safari to install the BitHash PWA.'
            : 'Your browser can install the BitHash PWA as an app on this device.'}</p>
          <ol>
            ${ios
              ? '<li>Open this website in <strong>Safari</strong>.</li><li>Tap <strong>Share</strong>.</li><li>Select <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>'
              : '<li>Open the browser menu.</li><li>Select <strong>Install app</strong> or <strong>Add to home screen</strong>.</li><li>Confirm the installation.</li>'}
          </ol>
          <button type="button" class="bh-pwa-close">Got it</button>
        </section>
      </div>`;

    if (!document.getElementById('bh-pwa-install-style')) {
      const style = document.createElement('style');
      style.id = 'bh-pwa-install-style';
      style.textContent = `
        #bithash-pwa-install-guide{position:fixed;inset:0;z-index:2147483647;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
        .bh-pwa-backdrop{min-height:100%;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(4,7,10,.84);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
        .bh-pwa-guide{width:min(430px,100%);padding:24px;border:1px solid rgba(215,173,87,.34);border-radius:20px;background:#0d1218;color:#f7f9fc;box-shadow:0 24px 80px rgba(0,0,0,.6)}
        .bh-pwa-logo{width:52px;height:52px;object-fit:contain;border-radius:14px;margin-bottom:14px;background:#080B0F;padding:5px}
        .bh-pwa-guide h2{margin:0 0 8px;font-size:20px}.bh-pwa-guide p{margin:0 0 16px;color:#a6afba;font-size:13px;line-height:1.5}.bh-pwa-guide ol{margin:0 0 18px;padding-left:22px;color:#d7dde5;font-size:13px;line-height:1.65}.bh-pwa-guide li{margin:6px 0}
        .bh-pwa-close{width:100%;border:0;border-radius:12px;padding:12px;background:#d7ad57;color:#090c10;font-weight:800;cursor:pointer}
      `;
      document.head.appendChild(style);
    }

    document.body.appendChild(root);
    root.querySelector('.bh-pwa-close').addEventListener('click', () => root.remove(), { once: true });
  }

  async function requestInstall(platform) {
    if (!isMobile() || isStandalone()) return;

    // Android/Chromium: use the browser's real PWA installation prompt.
    if (isAndroid() && deferredInstallPrompt) {
      const prompt = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        await prompt.prompt();
        await prompt.userChoice;
      } catch (_) {}
      return;
    }

    // iOS has no web API for opening Add to Home Screen. Show OS-specific
    // browser instructions instead of redirecting to a native app.
    installInstructions(platform);
  }

  function handleClick(event) {
    if (!isMobile() || isStandalone()) return;
    const target = event.target instanceof Element
      ? event.target.closest('a,button,[role="button"]')
      : null;
    if (!isMobileDownloadButton(target)) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    removeNativeTarget(target);
    void requestInstall(buttonPlatform(target));
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById('bithash-pwa-install-guide')?.remove();
  });

  window.addEventListener('click', handleClick, { capture: true, passive: false });

  // Only normalize the two mobile app controls. Desktop app controls remain
  // completely outside this code path.
  function normalizeMobileButtons() {
    document.querySelectorAll('a,button,[role="button"]').forEach(el => {
      if (!isMobileDownloadButton(el)) return;
      removeNativeTarget(el);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', normalizeMobileButtons, { once: true });
  } else {
    normalizeMobileButtons();
  }
})();
