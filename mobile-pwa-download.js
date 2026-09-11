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
  const IOS = /iPhone|iPad|iPod/i;
  let deferredInstallPrompt = null;
  let lastHandled = 0;

  const isMobile = () => MOBILE.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOS = () => IOS.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(navigator.userAgent || '');
  const isStandalone = () => Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );

  window.addEventListener('beforeinstallprompt', event => {
    // Keep the browser's real install event for the actual button gesture.
    event.preventDefault();
    deferredInstallPrompt = event;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
  });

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
    ['href', 'download', 'onclick', 'onpointerdown', 'ontouchstart', 'onmousedown'].forEach(
      attr => el.removeAttribute(attr)
    );
    el.removeAttribute('disabled');
    el.removeAttribute('aria-disabled');
    el.removeAttribute('tabindex');
    el.dataset.bhPwaControl = 'true';
    el.setAttribute('role', el.tagName === 'A' ? 'button' : (el.getAttribute('role') || 'button'));
  }

  function showIOSInstructions() {
    if (document.getElementById('bithash-ios-install-guide')) return;
    const root = document.createElement('div');
    root.id = 'bithash-ios-install-guide';
    root.innerHTML = `
      <div style="position:fixed;inset:0;z-index:2147483647;background:rgba(4,7,10,.86);display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,-apple-system,sans-serif">
        <div style="width:min(430px,100%);background:#0d1218;color:#f7f9fc;border:1px solid rgba(215,173,87,.3);border-radius:20px;padding:22px;box-shadow:0 24px 80px rgba(0,0,0,.6)">
          <div style="font-size:18px;font-weight:800;margin-bottom:8px">Install ₿itHash Capital</div>
          <div style="color:#a6afba;font-size:13px;line-height:1.5;margin-bottom:16px">Safari does not provide a website API that can open the iOS Add to Home Screen prompt automatically.</div>
          <div style="display:grid;gap:9px;margin-bottom:16px">
            <div style="padding:11px;border-radius:12px;background:rgba(255,255,255,.04)"><b>1. Tap Share</b><br><span style="color:#8e99a8;font-size:12px">Use Safari's Share button.</span></div>
            <div style="padding:11px;border-radius:12px;background:rgba(255,255,255,.04)"><b>2. Add to Home Screen</b><br><span style="color:#8e99a8;font-size:12px">Choose Add to Home Screen and confirm.</span></div>
            <div style="padding:11px;border-radius:12px;background:rgba(255,255,255,.04)"><b>3. Launch BitHash</b><br><span style="color:#8e99a8;font-size:12px">Open the new BitHash icon from your Home Screen.</span></div>
          </div>
          <button type="button" style="width:100%;border:0;border-radius:12px;padding:12px;background:#d7ad57;color:#090c10;font-weight:800" id="bithash-ios-install-close">Got it</button>
        </div>
      </div>`;
    document.body.appendChild(root);
    root.querySelector('#bithash-ios-install-close').onclick = () => root.remove();
  }

  function installFromGesture(platform) {
    if (!isMobile() || isStandalone()) return;

    if (platform === 'android') {
      if (deferredInstallPrompt) {
        // This call is made directly from the captured user gesture.
        const prompt = deferredInstallPrompt;
        deferredInstallPrompt = null;
        try {
          prompt.prompt();
          prompt.userChoice?.catch?.(() => {});
        } catch (_) {}
      } else {
        window.alert('BitHash Capital is ready to install. Open the Chrome browser menu and choose Install app or Add to home screen.');
      }
      return;
    }

    showIOSInstructions();
  }

  function handle(event) {
    if (!isMobile() || isStandalone()) return;
    const raw = event.target instanceof Element ? event.target : event.target?.parentElement;
    const target = raw?.closest?.('a,button,[role="button"],[data-platform],[data-os]');
    if (!target || !isMobileAppButton(target)) return;

    // Stop the original anchor/onclick before it can navigate to the binary or
    // the old iOS object-storage URL.
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    neutralize(target);

    const now = Date.now();
    if (now - lastHandled < 500) return;
    lastHandled = now;
    installFromGesture(requestedPlatform(target));
  }

  // Window capture is intentional: index.html contains a legacy document-level
  // mobile blocker. Running above document capture makes the PWA controller win
  // even if that legacy handler is still present in a cached/generated page.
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
