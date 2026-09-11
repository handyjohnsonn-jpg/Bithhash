/*
 * ₿itHash Capital mobile application contract.
 * Android/iOS app buttons install the production PWA only.
 * No APK, IPA, store URL, object-storage URL, or native binary may be
 * reached from a mobile app button.
 */
(() => {
  'use strict';

  const EVENTS = ['pointerdown', 'touchstart', 'click'];
  const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i;
  let lastHandled = 0;

  const isMobile = () => MOBILE.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );

  function textOf(el) {
    return [
      el?.textContent,
      el?.getAttribute?.('aria-label'),
      el?.getAttribute?.('title'),
      el?.getAttribute?.('id'),
      el?.getAttribute?.('class'),
      el?.getAttribute?.('data-platform'),
      el?.getAttribute?.('data-os')
    ].filter(Boolean).join(' ').replace(/\s+/g, ' ').toLowerCase();
  }

  function hrefOf(el) {
    return String(el?.getAttribute?.('href') || '').toLowerCase();
  }

  function isMobileAppButton(el) {
    if (!el || !(el instanceof Element)) return false;
    const text = textOf(el);
    const href = hrefOf(el);
    const platform = String(
      el.getAttribute('data-platform') || el.getAttribute('data-os') || ''
    ).toLowerCase();

    if (/^(android|ios|iphone|ipad|mobile|android-app|ios-app)$/.test(platform)) return true;
    if (/\b(android|android app|ios|ios app|iphone|ipad|mobile app)\b/.test(text)) return true;
    if (/\.(apk|ipa)(?:[?#]|$)/i.test(href)) return true;
    if (/\/api\/app-download\b|\/downloads\/.*\.(exe|dmg|apk|ipa)(?:[?#]|$)/i.test(href)) return true;
    if (/media\.bithashcapital\.live|r2\.cloudflarestorage\.com|objectstorage/i.test(href) &&
        /\b(app|download|install|android|ios|mobile)\b/i.test(text + ' ' + href)) return true;
    return false;
  }

  function requestedPlatform(el) {
    const raw = String(
      el.getAttribute('data-platform') || el.getAttribute('data-os') || ''
    ).toLowerCase();
    if (raw === 'android' || /\bandroid\b/i.test(textOf(el))) return 'android';
    return 'ios';
  }

  function neutralize(el) {
    if (!isMobileAppButton(el)) return;
    // Android/iOS controls are PWA controls, never native download controls.
    el.removeAttribute('href');
    el.removeAttribute('download');
    el.removeAttribute('onclick');
    el.removeAttribute('onpointerdown');
    el.removeAttribute('ontouchstart');
    el.removeAttribute('onmousedown');
    el.removeAttribute('disabled');
    el.removeAttribute('aria-disabled');
    el.removeAttribute('tabindex');
    el.dataset.bhPwaControl = 'true';
    el.setAttribute('role', el.tagName === 'A' ? 'button' : (el.getAttribute('role') || 'button'));
  }

  function installFromGesture(platform) {
    if (!isMobile() || isStandalone()) return;

    // pwa-ui.js owns the install prompt and Safari instructions. Delegating to
    // the canonical installer keeps Android/iOS controls on exactly one path.
    const installer = window.BitHashPWA?.triggerPWAInstall;
    if (typeof installer === 'function') {
      void installer();
      return;
    }

    // If pwa-ui.js has not initialized yet, wait for it instead of navigating
    // to any native installer or download URL.
    window.setTimeout(() => {
      const retry = window.BitHashPWA?.triggerPWAInstall;
      if (typeof retry === 'function') void retry();
      else if (platform === 'ios') {
        window.alert('Open Safari Share and choose Add to Home Screen to install BitHash Capital.');
      } else {
        window.alert('Open the Chrome browser menu and choose Install app or Add to home screen to install BitHash Capital.');
      }
    }, 0);
  }

  function handle(event) {
    if (!isMobile() || isStandalone()) return;
    const raw = event.target instanceof Element ? event.target : event.target?.parentElement;
    const target = raw?.closest?.('a,button,[role="button"],[data-platform],[data-os]');
    if (!target || !isMobileAppButton(target)) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    neutralize(target);

    const now = Date.now();
    if (now - lastHandled < 500) return;
    lastHandled = now;
    installFromGesture(requestedPlatform(target));
  }

  // Window capture runs before legacy document-level handlers in index.html.
  EVENTS.forEach(type => window.addEventListener(type, handle, {
    capture: true,
    passive: false
  }));

  function scan(root = document) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll('a,button,[role="button"],[data-platform],[data-os]').forEach(neutralize);
  }

  function start() {
    scan();
    new MutationObserver(records => records.forEach(record => {
      record.addedNodes.forEach(node => {
        if (node.nodeType === 1) {
          neutralize(node);
          scan(node);
        }
      });
    })).observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
