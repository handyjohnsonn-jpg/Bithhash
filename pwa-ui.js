(() => {
  'use strict';

  const DESKTOP_RUNTIME_MARKER = 'bithash-native-desktop';
  const PWA_PROMPT_MARKER = 'bithash-pwa-prompt';
  let deferredInstallPrompt = null;

  const ua = () => navigator.userAgent || '';
  const isStandalone = () => Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true
  );
  const isDesktopRuntime = () => /Electron/i.test(ua());

  function registerServiceWorker() {
    if (isDesktopRuntime()) return;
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

  function installInstructions() {
    if (document.getElementById('bithash-pwa-install-guide')) return;
    const root = document.createElement('div');
    root.id = 'bithash-pwa-install-guide';
    root.innerHTML = `
      <div class="bh-pwa-backdrop" role="presentation">
        <section class="bh-pwa-guide" role="dialog" aria-modal="true" aria-labelledby="bh-pwa-title">
          <img src="/resources/bithash-logo.png" alt="₿itHash Capital" class="bh-pwa-logo">
          <h2 id="bh-pwa-title">Install ₿itHash Capital</h2>
          <p>Install this website for a faster, app-like experience from your browser.</p>
          <ol>
            <li>If your browser shows an <strong>Install</strong> option, select it.</li>
            <li>Otherwise open the browser menu.</li>
            <li>Select <strong>Add to Home Screen</strong> or the equivalent install option, then confirm.</li>
          </ol>
          <button type="button" class="bh-pwa-close">Got it</button>
        </section>
      </div>`;
    if (!document.getElementById('bh-pwa-install-style')) {
      const style = document.createElement('style');
      style.id = 'bh-pwa-install-style';
      style.textContent = `#bithash-pwa-install-guide{position:fixed;inset:0;z-index:2147483647;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.bh-pwa-backdrop{min-height:100%;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(4,7,10,.84);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}.bh-pwa-guide{width:min(430px,100%);padding:24px;border:1px solid rgba(215,173,87,.34);border-radius:20px;background:#0d1218;color:#f7f9fc;box-shadow:0 24px 80px rgba(0,0,0,.6)}.bh-pwa-logo{width:52px;height:52px;object-fit:contain;border-radius:14px;margin-bottom:14px;background:#080B0F;padding:5px}.bh-pwa-guide h2{margin:0 0 8px;font-size:20px}.bh-pwa-guide p{margin:0 0 16px;color:#a6afba;font-size:13px;line-height:1.5}.bh-pwa-guide ol{margin:0 0 18px;padding-left:22px;color:#d7dde5;font-size:13px;line-height:1.65}.bh-pwa-guide li{margin:6px 0}.bh-pwa-close{width:100%;border:0;border-radius:12px;padding:12px;background:#d7ad57;color:#090c10;font-weight:800;cursor:pointer}`;
      document.head.appendChild(style);
    }
    document.body.appendChild(root);
    root.querySelector('.bh-pwa-close').addEventListener('click', () => root.remove(), { once: true });
  }

  async function triggerPWAInstall() {
    if (isStandalone()) return false;
    if (deferredInstallPrompt) {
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
    installInstructions();
    return true;
  }

  function bindInstallControls() {
    document.addEventListener('click', event => {
      const target = event.target instanceof Element
        ? event.target.closest('[data-pwa-install], [data-bh-pwa-only], a[href="#bithash-pwa-install"]')
        : null;
      if (!target || isStandalone()) return;
      event.preventDefault();
      event.stopPropagation();
      void triggerPWAInstall();
    }, { capture: true });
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
    desktopRuntimeMarker: DESKTOP_RUNTIME_MARKER
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      createPwaPromptMarker();
      bindInstallControls();
      registerServiceWorker();
    }, { once: true });
  } else {
    createPwaPromptMarker();
    bindInstallControls();
    registerServiceWorker();
  }
})();
