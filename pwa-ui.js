(() => {
  'use strict';

  const DESKTOP_RUNTIME_MARKER = 'bithash-native-desktop';
  const PLATFORM_STYLE_ID = 'bithash-platform-gating-style';
  const ua = () => navigator.userAgent || '';
  // The desktop shell intentionally removes the Electron token from its
  // user-agent for Google authentication compatibility. Detect the native
  // runtime through the preload bridge first, with Electron UA as a fallback
  // for development builds.
  const isDesktopRuntime = () => Boolean(window.bithashDesktop?.isNativeDesktop) || /Electron/i.test(ua());
  const isAndroid = () => /Android/i.test(ua());
  const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/i.test(ua()) && navigator.maxTouchPoints > 1);
  const isWindows = () => /Windows NT/i.test(ua());
  const isMacOS = () => /Macintosh|Mac OS X/i.test(ua()) && !isIOS();
  const isMobileWebsite = () => !isDesktopRuntime() && (isAndroid() || isIOS());
  const detectPlatform = () => isIOS() ? 'ios' : isAndroid() ? 'android' : isWindows() ? 'windows' : isMacOS() ? 'macos' : 'other';

  function registerServiceWorker() {
    if (isDesktopRuntime()) return;
    if (!isAndroid() && !isIOS()) return;
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' })
      .then(reg => { if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); reg.update().catch(() => {}); })
      .catch(() => {});
  }

  function ensureStyles() {
    if (document.getElementById(PLATFORM_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = PLATFORM_STYLE_ID;
    style.textContent = '.bithash-platform-hidden{display:none!important}[data-bithash-platform-hidden="true"]{display:none!important}';
    document.head.appendChild(style);
  }

  function nativeDownloadPlatform(element) {
    const declared = (element.getAttribute('data-platform') || element.getAttribute('data-download-platform') || '').toLowerCase();
    if (declared === 'windows' || declared === 'win') return 'windows';
    if (declared === 'macos' || declared === 'mac' || declared === 'darwin') return 'macos';
    const href = (element.getAttribute('href') || '').toLowerCase();
    if (href.includes('windows.exe') || href.includes('win-x64') || href.includes('win-arm64')) return 'windows';
    if (href.includes('macos.dmg') || href.includes('darwin') || href.endsWith('.dmg')) return 'macos';
    return null;
  }

  function hideElement(element) {
    element.hidden = true;
    element.classList.add('bithash-platform-hidden');
    element.setAttribute('data-bithash-platform-hidden', 'true');
    element.setAttribute('aria-hidden', 'true');
  }

  function hideMobileInstallControls() {
    document.querySelectorAll('[data-pwa-install],[data-bh-pwa-only],a[href="#bithash-pwa-install"]').forEach(hideElement);
  }

  function hideMobileDownloadControls() {
    if (!isMobileWebsite()) return;
    const selector = [
      'a[data-download]', 'button[data-download]', '[data-download-platform]', '[data-native-download]',
      'a[href*="/download"]', 'a[href*="download."]', 'a[href$=".exe"]', 'a[href$=".dmg"]',
      'a[href$=".apk"]', 'a[href$=".ipa"]',
      '[id*="download" i]', '[class*="download" i]', '[title*="download" i]', '[aria-label*="download" i]',
      '[data-testid*="download" i]', '[data-action*="download" i]',
      '.fa-download', '.fas.fa-download', '.far.fa-download', '.fab.fa-download',
      '.icon-download', '.download-icon', '.lucide-download', '[data-icon="download"]'
    ].join(',');
    document.querySelectorAll(selector).forEach(element => hideElement(element.closest('a,button,[role="button"]') || element));
  }

  // Native desktop builds are already installed. Do not expose any download,
  // install, APK/EXE/DMG, or download-icon controls inside the Electron app.
  // This intentionally runs only in the native desktop runtime so normal
  // website visitors keep the download UI.
  function hideDesktopDownloadControls() {
    if (!isDesktopRuntime()) return;
    const selector = [
      'a[data-download]', 'button[data-download]', '[data-download-platform]', '[data-native-download]',
      '[data-pwa-install]', '[data-bh-pwa-only]',
      'a[href*="/download"]', 'a[href*="download."]', 'a[href$=".exe"]', 'a[href$=".dmg"]',
      'a[href$=".apk"]', 'a[href$=".ipa"]',
      '[id*="download" i]', '[class*="download" i]', '[title*="download" i]', '[aria-label*="download" i]',
      '[data-testid*="download" i]', '[data-action*="download" i]',
      '.fa-download', '.fas.fa-download', '.far.fa-download', '.fab.fa-download',
      '.icon-download', '.download-icon', '.lucide-download', '[data-icon="download"]'
    ].join(',');
    document.querySelectorAll(selector).forEach(element => hideElement(element.closest('a,button,[role="button"]') || element));
  }

  function applyPlatformGating() {
    ensureStyles();
    const platform = detectPlatform();
    document.querySelectorAll('a[href],button,[data-download-platform],[data-native-download]').forEach(element => {
      const nativePlatform = nativeDownloadPlatform(element);
      if (!nativePlatform) return;
      const allowed = !isDesktopRuntime() && platform === nativePlatform;
      element.toggleAttribute('hidden', !allowed);
      element.classList.toggle('bithash-platform-hidden', !allowed);
      element.setAttribute('data-bithash-platform-hidden', allowed ? 'false' : 'true');
      if (!allowed) element.setAttribute('aria-hidden', 'true');
      else element.removeAttribute('aria-hidden');
    });
    hideMobileInstallControls();
    hideMobileDownloadControls();
    hideDesktopDownloadControls();
  }

  function bindInstallControls() {
    document.addEventListener('click', event => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element) return;
      const nativeTarget = element.closest('a[href],button,[data-download-platform],[data-native-download]');
      if (nativeTarget && isDesktopRuntime() && nativeDownloadPlatform(nativeTarget)) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
      if (isDesktopRuntime()) {
        const desktopDownloadTarget = element.closest('a[data-download],button[data-download],[data-pwa-install],[data-bh-pwa-only],a[href*="/download"],a[href*="download."],a[href$=".exe"],a[href$=".dmg"],a[href$=".apk"],a[href$=".ipa"],[id*="download" i],[class*="download" i],[title*="download" i],[aria-label*="download" i],[data-testid*="download" i],[data-action*="download" i]');
        if (desktopDownloadTarget) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation?.();
          hideElement(desktopDownloadTarget);
          return;
        }
      }
      const mobileTarget = element.closest('[data-pwa-install],[data-bh-pwa-only],a[href="#bithash-pwa-install"]');
      if (mobileTarget) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
      }
    }, { capture: true });
  }

  window.BitHashPWA = Object.freeze({
    brand: Object.freeze({ name: '₿itHash Capital', shortName: 'BitHash', logo: '/resources/bithash-logo.png' }),
    registerServiceWorker,
    desktopRuntimeMarker: DESKTOP_RUNTIME_MARKER,
    platform: detectPlatform
  });

  function init() {
    bindInstallControls();
    applyPlatformGating();
    registerServiceWorker();
    const observer = new MutationObserver(() => applyPlatformGating());
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
