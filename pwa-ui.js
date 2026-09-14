(() => {
  'use strict';

  const DESKTOP_RUNTIME_MARKER = 'bithash-native-desktop';
  const PLATFORM_STYLE_ID = 'bithash-platform-gating-style';
  const INSTALL_UI_ID = 'bithash-mobile-install-banner';
  const INSTALL_GUIDE_ID = 'bithash-mobile-install-guide';
  const INSTALL_DISMISSED_KEY = 'bithash-pwa-install-dismissed-until';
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
    if (!isDesktopRuntime() || !document?.dispatchEvent) return;
    if (window.__bithashClipboardFallbackInstalled) return;
    window.__bithashClipboardFallbackInstalled = true;

    const nativeClipboard = navigator.clipboard;
    const requestNativeClipboard = (operation, value) => new Promise((resolve, reject) => {
      const id = `bithash-clipboard-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const eventName = 'bithash:clipboard-response';
      const timeout = setTimeout(() => {
        document.removeEventListener(eventName, onResponse);
        reject(new Error('Native clipboard request timed out.'));
      }, 5000);
      const onResponse = event => {
        const detail = event?.detail || {};
        if (detail.id !== id) return;
        clearTimeout(timeout);
        document.removeEventListener(eventName, onResponse);
        if (detail.ok) resolve(detail.value || '');
        else reject(new Error(detail.error || 'Native clipboard request failed.'));
      };
      document.addEventListener(eventName, onResponse);
      document.dispatchEvent(new CustomEvent('bithash:clipboard-request', {
        detail: { id, operation, value: value == null ? '' : String(value) }
      }));
    });

    const clipboardFacade = {
      readText: async () => {
        try {
          if (nativeClipboard?.readText && window.isSecureContext) return await nativeClipboard.readText();
        } catch (_) {}
        return requestNativeClipboard('readText');
      },
      writeText: async text => {
        try {
          if (nativeClipboard?.writeText && window.isSecureContext) {
            await nativeClipboard.writeText(String(text));
            return;
          }
        } catch (_) {}
        await requestNativeClipboard('writeText', text);
      }
    };

    try {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        enumerable: true,
        get: () => clipboardFacade
      });
    } catch (_) {
      try {
        if (nativeClipboard) {
          nativeClipboard.readText = clipboardFacade.readText;
          nativeClipboard.writeText = clipboardFacade.writeText;
        }
      } catch (_) {}
    }
  }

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

  function ensureInstallStyles() {
    if (document.getElementById('bithash-mobile-install-styles')) return;
    const style = document.createElement('style');
    style.id = 'bithash-mobile-install-styles';
    style.textContent = `
      #${INSTALL_UI_ID}{position:fixed;top:0;left:0;right:0;z-index:2147483646;padding:calc(8px + env(safe-area-inset-top,0px)) 10px 8px;background:rgba(8,11,15,.98);border-bottom:1px solid rgba(255,255,255,.12);box-shadow:0 8px 28px rgba(0,0,0,.42);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#fff;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
      #${INSTALL_UI_ID} .bithash-install-inner{display:flex;align-items:center;gap:10px;max-width:720px;margin:0 auto}
      #${INSTALL_UI_ID} .bithash-install-logo{width:38px;height:38px;flex:0 0 38px;display:block;object-fit:contain;object-position:center;background:#080b0f;border-radius:10px;border:1px solid rgba(255,255,255,.08);padding:3px}
      #${INSTALL_UI_ID} .bithash-install-copy{min-width:0;flex:1;line-height:1.2}
      #${INSTALL_UI_ID} .bithash-install-title{font-size:14px;font-weight:700;letter-spacing:.01em}
      #${INSTALL_UI_ID} .bithash-install-subtitle{margin-top:3px;font-size:11px;color:#aeb6c2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #${INSTALL_UI_ID} .bithash-install-button{border:0;border-radius:10px;padding:9px 13px;background:#f7a600;color:#080b0f;font-size:12px;font-weight:800;white-space:nowrap;cursor:pointer;box-shadow:0 4px 14px rgba(247,166,0,.18)}
      #${INSTALL_UI_ID} .bithash-install-button:disabled{opacity:.58;cursor:default}
      #${INSTALL_UI_ID} .bithash-install-close{border:0;background:transparent;color:#8e98a6;font-size:20px;line-height:1;padding:4px;cursor:pointer}
      #${INSTALL_GUIDE_ID}{position:fixed;top:calc(64px + env(safe-area-inset-top,0px));left:10px;right:10px;z-index:2147483645;background:#11161d;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:13px 14px;color:#fff;box-shadow:0 14px 40px rgba(0,0,0,.5)}
      #${INSTALL_GUIDE_ID} .bithash-guide-title{font-size:13px;font-weight:800;margin-bottom:6px}
      #${INSTALL_GUIDE_ID} .bithash-guide-body{font-size:12px;line-height:1.45;color:#b7bec8}
      #${INSTALL_GUIDE_ID} .bithash-guide-close{margin-top:9px;border:0;background:rgba(255,255,255,.08);color:#fff;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700}
      @media (min-width:768px){#${INSTALL_UI_ID}{padding-left:18px;padding-right:18px}#${INSTALL_UI_ID} .bithash-install-inner{max-width:900px}}
    `;
    document.head.appendChild(style);
  }

  function isDismissed() {
    try { return Number(sessionStorage.getItem(INSTALL_DISMISSED_KEY) || '0') > Date.now(); } catch (_) { return false; }
  }

  function dismissInstallBanner() {
    try { sessionStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now() + 30 * 60 * 1000)); } catch (_) {}
    document.getElementById(INSTALL_UI_ID)?.remove();
    document.getElementById(INSTALL_GUIDE_ID)?.remove();
  }

  function showIOSInstallGuide() {
    let guide = document.getElementById(INSTALL_GUIDE_ID);
    if (guide) return;
    guide = document.createElement('div');
    guide.id = INSTALL_GUIDE_ID;
    guide.setAttribute('role', 'dialog');
    guide.setAttribute('aria-label', 'Install BitHash on iPhone or iPad');
    guide.innerHTML = '<div class="bithash-guide-title">Add ₿itHash to your Home Screen</div><div class="bithash-guide-body">In Safari, tap the <strong>Share</strong> button, choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>. iOS does not allow websites to trigger the native install prompt directly.</div><button class="bithash-guide-close" type="button">Got it</button>';
    guide.querySelector('button')?.addEventListener('click', () => guide.remove());
    document.body.appendChild(guide);
  }

  function showAndroidInstallHelp() {
    let guide = document.getElementById(INSTALL_GUIDE_ID);
    if (guide) return;
    guide = document.createElement('div');
    guide.id = INSTALL_GUIDE_ID;
    guide.setAttribute('role', 'dialog');
    guide.setAttribute('aria-label', 'Install BitHash on Android');
    guide.innerHTML = '<div class="bithash-guide-title">Install ₿itHash</div><div class="bithash-guide-body">If your browser does not open the install dialog automatically, open the browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</div><button class="bithash-guide-close" type="button">Got it</button>';
    guide.querySelector('button')?.addEventListener('click', () => guide.remove());
    document.body.appendChild(guide);
  }

  function createInstallBanner() {
    if (!isMobileWebsite() || isStandalone() || isDismissed() || document.getElementById(INSTALL_UI_ID)) return null;
    ensureInstallStyles();
    const banner = document.createElement('aside');
    banner.id = INSTALL_UI_ID;
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'BitHash app installation');
    const platform = detectPlatform();
    const isApple = platform === 'ios';
    banner.innerHTML = `
      <div class="bithash-install-inner">
        <img class="bithash-install-logo" src="/resources/bithash-logo.png" width="38" height="38" alt="₿itHash" decoding="async">
        <div class="bithash-install-copy">
          <div class="bithash-install-title">Install ₿itHash</div>
          <div class="bithash-install-subtitle">${isApple ? 'Add the secure web app to your Home Screen' : 'Get the app-like BitHash experience'}</div>
        </div>
        <button class="bithash-install-button" type="button">${isApple ? 'Add' : 'Install'}</button>
        <button class="bithash-install-close" type="button" aria-label="Dismiss install prompt">×</button>
      </div>`;

    banner.querySelector('.bithash-install-close')?.addEventListener('click', dismissInstallBanner);
    const button = banner.querySelector('.bithash-install-button');
    button?.addEventListener('click', async () => {
      if (isApple) {
        showIOSInstallGuide();
        return;
      }
      if (window.__bithashInstallPrompt) {
        const promptEvent = window.__bithashInstallPrompt;
        window.__bithashInstallPrompt = null;
        try {
          const result = await promptEvent.prompt();
          if (result?.outcome === 'accepted') dismissInstallBanner();
        } catch (_) {}
        return;
      }
      showAndroidInstallHelp();
    });

    document.body.appendChild(banner);
    return banner;
  }

  function setupMobileInstallPrompt() {
    if (!isMobileWebsite() || isStandalone()) return;
    createInstallBanner();

    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      window.__bithashInstallPrompt = event;
      const banner = createInstallBanner();
      const button = banner?.querySelector('.bithash-install-button');
      if (button) {
        button.disabled = false;
        button.textContent = 'Install';
      }
    });

    window.addEventListener('appinstalled', () => {
      window.__bithashInstallPrompt = null;
      document.getElementById(INSTALL_UI_ID)?.remove();
      document.getElementById(INSTALL_GUIDE_ID)?.remove();
    });

    if (document.readyState === 'complete') {
      window.setTimeout(createInstallBanner, 450);
    } else {
      window.addEventListener('load', () => window.setTimeout(createInstallBanner, 450), { once: true });
    }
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
    installDesktopClipboardFallback();
    bindInstallControls();
    applyPlatformGating();
    registerServiceWorker();
    setupMobileInstallPrompt();
    const observer = new MutationObserver(() => applyPlatformGating());
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
