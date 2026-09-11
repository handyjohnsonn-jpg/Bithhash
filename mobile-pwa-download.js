/*
 * ₿itHash Capital mobile application download contract.
 * Android/iOS website controls install the official PWA only.
 * No APK, IPA, app-store, object-storage binary, or redirect URL is used.
 */
(() => {
  'use strict';

  const MOBILE_PLATFORMS = new Set(['android', 'ios']);
  const isMobileDevice = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(navigator.userAgent || '');

  function cloneMobileDownloadControls() {
    document.querySelectorAll('.app-download-item[data-platform]').forEach((item) => {
      const platform = String(item.getAttribute('data-platform') || '').toLowerCase();
      if (!MOBILE_PLATFORMS.has(platform) || item.dataset.bhPwaControl === 'true') return;

      const replacement = item.cloneNode(true);
      replacement.dataset.bhPwaControl = 'true';
      replacement.classList.remove('app-download-disabled');
      replacement.removeAttribute('disabled');
      replacement.removeAttribute('aria-disabled');
      replacement.removeAttribute('href');
      replacement.removeAttribute('download');
      replacement.removeAttribute('tabindex');
      replacement.removeAttribute('onclick');
      replacement.setAttribute('role', 'menuitem');
      replacement.style.pointerEvents = '';
      replacement.style.cursor = '';

      const small = replacement.querySelector('small');
      if (small) small.textContent = platform === 'android' ? 'Install the official PWA' : 'Add to your Home Screen';
      item.replaceWith(replacement);
    });
  }

  function deviceMatchesRequestedPlatform(platform) {
    if (!isMobileDevice()) return false;
    return platform === 'android' ? isAndroid() : platform === 'ios' ? isIOS() : false;
  }

  function showMobilePlatformNotice(platform) {
    const requested = platform === 'android' ? 'Android' : 'iPhone/iPad';
    const actual = isAndroid() ? 'Android' : (isIOS() ? 'iPhone/iPad' : 'desktop');
    if (actual === 'desktop') {
      window.alert(`Please open BitHash Capital on an ${requested} device to install the mobile PWA.`);
      return;
    }
    window.alert(`This ${actual} device does not match the ${requested} option. Choose the option for your device.`);
  }

  function requestInstall(platform) {
    if (!deviceMatchesRequestedPlatform(platform)) {
      showMobilePlatformNotice(platform);
      return;
    }
    if (window.BitHashPWA && typeof window.BitHashPWA.triggerPWAInstall === 'function') {
      void window.BitHashPWA.triggerPWAInstall();
      return;
    }
    window.alert(isIOS()
      ? 'In Safari, tap Share, then Add to Home Screen to install ₿itHash Capital.'
      : 'In Chrome, use the browser menu and choose Install app or Add to home screen.');
  }

  function bindControls() {
    cloneMobileDownloadControls();
    document.querySelectorAll('.app-download-item[data-platform][data-bh-pwa-control="true"]').forEach((item) => {
      if (item.dataset.bhPwaBound === 'true') return;
      item.dataset.bhPwaBound = 'true';
      item.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        requestInstall(String(item.getAttribute('data-platform') || '').toLowerCase());
      }, true);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindControls, { once: true });
  else bindControls();

  new MutationObserver(() => bindControls()).observe(document.documentElement, { childList: true, subtree: true });
})();
