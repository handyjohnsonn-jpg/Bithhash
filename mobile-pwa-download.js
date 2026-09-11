/*
 * ₿itHash Capital mobile application contract.
 * Android/iOS controls install the official PWA only.
 * There is deliberately no APK, IPA, App Store, Play Store, object-storage,
 * or native-package target in the mobile install path.
 */
(() => {
  'use strict';

  const MOBILE_PLATFORMS = new Set(['android', 'ios', 'iphone', 'ipad', 'mobile']);
  const EVENT_TYPES = ['pointerdown', 'touchstart', 'click'];

  const ua = () => navigator.userAgent || '';
  const isMobileDevice = () => /Android|iPhone|iPad|iPod|Mobile/i.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(ua());
  const isStandalone = () => Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true);

  function controlText(el) {
    return [
      el?.textContent,
      el?.getAttribute?.('aria-label'),
      el?.getAttribute?.('title'),
      el?.getAttribute?.('data-platform'),
      el?.getAttribute?.('data-os'),
      el?.className
    ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function isMobileDownloadControl(el) {
    if (!el || !(el instanceof Element)) return false;
    const platform = String(el.getAttribute('data-platform') || el.getAttribute('data-os') || '').toLowerCase();
    if (MOBILE_PLATFORMS.has(platform)) return true;

    const text = controlText(el);
    const href = String(el.getAttribute('href') || '').toLowerCase();
    const download = el.hasAttribute('download');

    if (/\b(android|ios|iphone|ipad|android app|ios app|mobile app)\b/.test(text)) return true;
    if (/\.(apk|ipa)(?:[?#]|$)/i.test(href)) return true;
    if (/(?:\/|\b)(android|ios)(?:[-_./]|$)/i.test(href) && /\b(app|download|install)\b/i.test(text + ' ' + href)) return true;
    if (download && /\b(app|android|ios|mobile)\b/i.test(text)) return true;
    if (/media\.bithashcapital\.live|r2\.cloudflarestorage\.com|objectstorage/i.test(href) && /\b(android|ios|app|download)\b/i.test(text)) return true;
    return false;
  }

  function requestedPlatform(el) {
    const raw = String(el.getAttribute('data-platform') || el.getAttribute('data-os') || '').toLowerCase();
    if (raw === 'android' || /\bandroid\b/i.test(controlText(el))) return 'android';
    return 'ios';
  }

  function deviceMatches(platform) {
    return isMobileDevice() && (platform === 'android' ? isAndroid() : platform === 'ios' ? isIOS() : false);
  }

  function showPlatformNotice(platform) {
    const requested = platform === 'android' ? 'Android' : 'iPhone/iPad';
    const actual = isAndroid() ? 'Android' : (isIOS() ? 'iPhone/iPad' : 'desktop');
    window.alert(actual === 'desktop'
      ? `Please open BitHash Capital on an ${requested} device to install the mobile PWA.`
      : `This ${actual} device does not match the ${requested} option. Choose the option for your device.`);
  }

  function requestInstall(platform) {
    if (!deviceMatches(platform)) {
      showPlatformNotice(platform);
      return;
    }
    if (isStandalone()) return;
    if (window.BitHashPWA && typeof window.BitHashPWA.triggerPWAInstall === 'function') {
      void window.BitHashPWA.triggerPWAInstall();
      return;
    }
    window.alert(isIOS()
      ? 'In Safari, tap Share, then Add to Home Screen to install ₿itHash Capital.'
      : 'In Chrome, use the browser menu and choose Install app or Add to home screen.');
  }

  function sanitize(el) {
    if (!isMobileDownloadControl(el)) return false;
    el.removeAttribute('href');
    el.removeAttribute('download');
    el.removeAttribute('onclick');
    el.removeAttribute('onpointerdown');
    el.removeAttribute('ontouchstart');
    el.removeAttribute('onmousedown');
    el.removeAttribute('aria-disabled');
    el.classList.remove('app-download-disabled');
    el.dataset.bhPwaControl = 'true';
    return true;
  }

  function bindControl(el) {
    if (!sanitize(el) || el.dataset.bhPwaBound === 'true') return;
    el.dataset.bhPwaBound = 'true';
    const handler = event => {
      if (!isMobileDevice() || isStandalone()) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      requestInstall(requestedPlatform(el));
    };
    EVENT_TYPES.forEach(type => el.addEventListener(type, handler, { capture: true, passive: false }));
  }

  function scan(root = document) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('a,button,[role="button"],[data-platform],[data-os"]').forEach(bindControl);
  }

  function firewall(event) {
    if (!isMobileDevice() || isStandalone()) return;
    const rawTarget = event.target instanceof Element ? event.target : event.target?.parentElement;
    const target = rawTarget?.closest?.('a,button,[role="button"],[data-platform],[data-os"]');
    if (!target || !isMobileDownloadControl(target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    bindControl(target);
    requestInstall(requestedPlatform(target));
  }

  EVENT_TYPES.forEach(type => document.addEventListener(type, firewall, { capture: true, passive: false }));

  function start() {
    scan();
    new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === 1) {
          bindControl(node);
          scan(node);
        }
      }));
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
