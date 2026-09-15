(() => {
  'use strict';
  const DESKTOP_RUNTIME_MARKER = 'bithash-native-desktop';
  const PLATFORM_STYLE_ID = 'bithash-platform-gating-style';
  const ua = () => navigator.userAgent || '';
  const isDesktopRuntime = () => Boolean(window.bithashDesktop?.isNativeDesktop) || /Electron/i.test(ua());
  const isAndroid = () => /Android/i.test(ua());
  const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/i.test(ua()) && navigator.maxTouchPoints > 1);
  const isWindows = () => /Windows NT/i.test(ua());
  const isMacOS = () => /Macintosh|Mac OS X/i.test(ua()) && !isIOS();
  const isMobileWebsite = () => !isDesktopRuntime() && (isAndroid() || isIOS());
  const isStandalone = () => Boolean(window.matchMedia?.('(display-mode: standalone)').matches) || navigator.standalone === true;
  const detectPlatform = () => isIOS() ? 'ios' : isAndroid() ? 'android' : isWindows() ? 'windows' : isMacOS() ? 'macos' : 'other';
  function installDesktopClipboardFallback() {
    if (!isDesktopRuntime() || !document?.dispatchEvent || window.__bithashClipboardFallbackInstalled) return;
    window.__bithashClipboardFallbackInstalled = true;
    const nativeClipboard = navigator.clipboard;
    const requestNativeClipboard = (operation, value) => new Promise((resolve, reject) => {
      const id = `bithash-clipboard-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const eventName = 'bithash:clipboard-response';
      const timeout = setTimeout(() => { document.removeEventListener(eventName, onResponse); reject(new Error('Native clipboard request timed out.')); }, 5000);
      const onResponse = event => { const detail = event?.detail || {}; if (detail.id !== id) return; clearTimeout(timeout); document.removeEventListener(eventName, onResponse); if (detail.ok) resolve(detail.value || ''); else reject(new Error(detail.error || 'Native clipboard request failed.')); };
      document.addEventListener(eventName, onResponse);
      document.dispatchEvent(new CustomEvent('bithash:clipboard-request', { detail: { id, operation, value: value == null ? '' : String(value) } }));
    });
    const clipboardFacade = {
      readText: async () => { try { if (nativeClipboard?.readText && window.isSecureContext) return await nativeClipboard.readText(); } catch (_) {} return requestNativeClipboard('readText'); },
      writeText: async text => { try { if (nativeClipboard?.writeText && window.isSecureContext) { await nativeClipboard.writeText(String(text)); return; } } catch (_) {} await requestNativeClipboard('writeText', text); }
    };
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, enumerable: true, get: () => clipboardFacade }); }
    catch (_) { try { if (nativeClipboard) { nativeClipboard.readText = clipboardFacade.readText; nativeClipboard.writeText = clipboardFacade.writeText; } } catch (_) {} }
  }
  function registerServiceWorker() {
    if (isDesktopRuntime() || (!isAndroid() && !isIOS()) || !('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register('/service-worker.js', { scope: '/', updateViaCache: 'none' }).then(reg => { if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); reg.update().catch(() => {}); }).catch(() => {});
  }
  function ensureStyles() {
    if (document.getElementById(PLATFORM_STYLE_ID)) return;
    const style = document.createElement('style'); style.id = PLATFORM_STYLE_ID;
    style.textContent = '.bithash-platform-hidden{display:none!important}[data-bithash-platform-hidden="true"]{display:none!important}';
    document.head.appendChild(style);
  }
  function hideElement(element) { if (!element) return; element.hidden = true; element.classList.add('bithash-platform-hidden'); element.setAttribute('data-bithash-platform-hidden', 'true'); element.setAttribute('aria-hidden', 'true'); element.style?.setProperty('display', 'none', 'important'); }
  function hideLegacyMobileInstallUi() {
    document.querySelectorAll('#bithash-mobile-install-banner,#bithash-mobile-install-guide,.bithash-mobile-install-banner,.bithash-mobile-install-guide,[data-bithash-install-banner],[data-bithash-install-guide]').forEach(hideElement);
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
  function hideMobileInstallControls() { document.querySelectorAll('[data-pwa-install],[data-bh-pwa-only],a[href="#bithash-pwa-install"]').forEach(element => hideElement(element.closest('a,button,[role="button"]') || element)); }
  function hideMobileDownloadControls() {
    if (!isMobileWebsite()) return;
    const selector = ['a[data-download]','button[data-download]','[data-download-platform]','[data-native-download]','a[href*="/download"]','a[href*="download."]','a[href$=".exe"]','a[href$=".dmg"]','a[href$=".apk"]','a[href$=".ipa"]','[id*="download" i]','[class*="download" i]','[title*="download" i]','[aria-label*="download" i]','[data-testid*="download" i]','[data-action*="download" i]'].join(',');
    document.querySelectorAll(selector).forEach(element => hideElement(element.closest('a,button,[role="button"]') || element));
  }
  function hideDesktopDownloadControls() {
    if (!isDesktopRuntime()) return;
    const selector = ['a[data-download]','button[data-download]','[data-download-platform]','[data-native-download]','[data-pwa-install]','[data-bh-pwa-only]','a[href*="/download"]','a[href*="download."]','a[href$=".exe"]','a[href$=".dmg"]','a[href$=".apk"]','a[href$=".ipa"]','[id*="download" i]','[class*="download" i]','[title*="download" i]','[aria-label*="download" i]','[data-testid*="download" i]','[data-action*="download" i]'].join(',');
    document.querySelectorAll(selector).forEach(element => hideElement(element.closest('a,button,[role="button"]') || element));
  }
  function applyPlatformGating() {
    ensureStyles();
    hideLegacyMobileInstallUi();
    const platform = detectPlatform();
    document.querySelectorAll('a[href],button,[data-download-platform],[data-native-download]').forEach(element => {
      const nativePlatform = nativeDownloadPlatform(element); if (!nativePlatform) return;
      const allowed = !isDesktopRuntime() && platform === nativePlatform;
      element.toggleAttribute('hidden', !allowed); element.classList.toggle('bithash-platform-hidden', !allowed);
      element.setAttribute('data-bithash-platform-hidden', allowed ? 'false' : 'true');
      if (!allowed) element.setAttribute('aria-hidden', 'true'); else element.removeAttribute('aria-hidden');
    });
    hideMobileInstallControls(); hideMobileDownloadControls(); hideDesktopDownloadControls();
  }
  function bindInstallControls() {
    document.addEventListener('click', event => {
      const element = event.target instanceof Element ? event.target : null; if (!element) return;
      const nativeTarget = element.closest('a[href],button,[data-download-platform],[data-native-download]');
      if (nativeTarget && isDesktopRuntime() && nativeDownloadPlatform(nativeTarget)) { event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation?.(); return; }
      if (isDesktopRuntime()) {
        const desktopDownloadTarget = element.closest('a[data-download],button[data-download],[data-pwa-install],[data-bh-pwa-only],a[href*="/download"],a[href*="download."],a[href$=".exe"],a[href$=".dmg"],a[href$=".apk"],a[href$=".ipa"],[id*="download" i],[class*="download" i],[title*="download" i],[aria-label*="download" i],[data-testid*="download" i],[data-action*="download" i]');
        if (desktopDownloadTarget) { event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation?.(); hideElement(desktopDownloadTarget); return; }
      }
      const mobileTarget = element.closest('[data-pwa-install],[data-bh-pwa-only],a[href="#bithash-pwa-install"]');
      if (mobileTarget) { event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation?.(); }
    }, { capture: true });
  }
  function setupMobileInstallPrompt() {
    if (!isMobileWebsite() || isStandalone()) return;
    window.addEventListener('appinstalled', () => { window.__bithashInstallPrompt = null; });
  }
  window.BitHashPWA = Object.freeze({ brand: Object.freeze({ name: '₿itHash Capital', shortName: 'BitHash', logo: '/resources/bithash-logo.png' }), registerServiceWorker, desktopRuntimeMarker: DESKTOP_RUNTIME_MARKER, platform: detectPlatform });
  function init() {
    installDesktopClipboardFallback(); bindInstallControls(); applyPlatformGating(); registerServiceWorker(); setupMobileInstallPrompt();
    const observer = new MutationObserver(() => applyPlatformGating()); observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
