(() => {
  'use strict';

  // Mobile app policy: Android and iOS are PWA-only. There is no mobile
  // binary, store redirect, R2 object, or native download path.
  const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile/i;
  const ua = () => navigator.userAgent || '';
  const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(ua());
  const isMobile = () => MOBILE_UA.test(ua()) || isIOS();
  const isStandalone = () => Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true
  );

  function platformOf(el) {
    if (!(el instanceof Element)) return null;
    const value = String(el.getAttribute('data-platform') || el.getAttribute('data-os') || '').toLowerCase();
    if (/^(android|android-app)$/.test(value)) return 'android';
    if (/^(ios|ios-app|iphone|ipad)$/.test(value)) return 'ios';
    const text = [el.textContent, el.getAttribute('aria-label'), el.getAttribute('title')]
      .filter(Boolean).join(' ').toLowerCase();
    if (/android/.test(text)) return 'android';
    if (/\bios\b|iphone|ipad/.test(text)) return 'ios';
    return null;
  }

  function isMobileControl(el) {
    return Boolean(el instanceof Element && platformOf(el));
  }

  function isForbiddenMobileUrl(value) {
    const url = String(value || '').toLowerCase();
    return /\.apk(?:[?#]|$)|\.ipa(?:[?#]|$)|play\.google\.com|apps\.apple\.com|api\/apps\/download\/(?:android|ios)/i.test(url);
  }

  function removeNativeTarget(el) {
    if (!(el instanceof Element)) return;
    el.removeAttribute('href');
    el.removeAttribute('download');
    el.removeAttribute('onclick');
    el.removeAttribute('onpointerdown');
    el.removeAttribute('ontouchstart');
    el.dataset.bhPwaOnly = 'true';
    if (el.matches('a,[role="button"]')) el.setAttribute('role', 'button');
    if (el.tagName === 'A') el.setAttribute('href', '#bithash-pwa-install');
  }

  function sanitizeMobileControls(root = document) {
    root.querySelectorAll?.('a,button,[role="button"]').forEach(el => {
      if (isMobileControl(el)) removeNativeTarget(el);
    });
  }

  function installInstructions() {
    if (document.getElementById('bithash-pwa-install-guide')) return;
    const ios = isIOS();
    const root = document.createElement('div');
    root.id = 'bithash-pwa-install-guide';
    root.innerHTML = `
      <div class="bh-pwa-backdrop" role="presentation">
        <section class="bh-pwa-guide" role="dialog" aria-modal="true" aria-labelledby="bh-pwa-title">
          <img src="/resources/bithash-logo.png" alt="₿itHash Capital" class="bh-pwa-logo">
          <h2 id="bh-pwa-title">Install ₿itHash Capital</h2>
          <p>${ios ? 'On iPhone or iPad, use Safari to install the BitHash PWA.' : 'Your browser can install the BitHash PWA as an app on this device.'}</p>
          <ol>${ios
            ? '<li>Open this website in <strong>Safari</strong>.</li><li>Tap <strong>Share</strong>.</li><li>Select <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>'
            : '<li>Open the browser menu.</li><li>Select <strong>Install app</strong> or <strong>Add to home screen</strong>.</li><li>Confirm the installation.</li>'}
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

  async function requestInstall() {
    if (!isMobile() || isStandalone()) return;
    const installer = window.BitHashPWA?.triggerPWAInstall;
    if (typeof installer === 'function') {
      const prompted = await installer();
      if (prompted) return;
    }
    installInstructions();
  }

  function findMobileControl(event) {
    const target = event.target instanceof Element ? event.target : null;
    return target?.closest('a,button,[role="button"], [data-platform], [data-os]') || null;
  }

  function handleMobileClick(event) {
    if (!isMobile() || isStandalone()) return;
    const target = findMobileControl(event);
    if (!isMobileControl(target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    removeNativeTarget(target);
    void requestInstall();
  }

  function blockForbiddenNavigation(event) {
    if (!isMobile()) return;
    const target = findMobileControl(event);
    const href = target?.getAttribute?.('href');
    if (isForbiddenMobileUrl(href)) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      removeNativeTarget(target);
      void requestInstall();
    }
  }

  // Capture before application handlers so legacy inline handlers cannot win.
  window.addEventListener('pointerdown', handleMobileClick, { capture: true, passive: false });
  window.addEventListener('touchstart', handleMobileClick, { capture: true, passive: false });
  window.addEventListener('click', handleMobileClick, { capture: true, passive: false });
  window.addEventListener('click', blockForbiddenNavigation, { capture: true, passive: false });

  function normalize() { sanitizeMobileControls(document); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', normalize, { once: true });
  } else {
    normalize();
  }

  // Catch controls inserted later by homepage/UI scripts.
  if (window.MutationObserver) {
    new MutationObserver(mutations => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === 1) {
            if (isMobileControl(node)) removeNativeTarget(node);
            sanitizeMobileControls(node);
          }
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
})();
