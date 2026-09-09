/* BitHash shared frontend language runtime */
(function () {
  'use strict';

  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API = 'https://bithash-backend-hz1a.onrender.com';
  const KEY = 'bithhash_language';
  const DEFAULT = 'en';
  const GOOGLE_COOKIE = 'googtrans';
  const GOOGLE_SCRIPT_ID = 'bithhash-google-translate-script';
  const GOOGLE_MOUNT_ID = 'bithhash-google-translate';

  function normalize(v) {
    if (!v) return DEFAULT;
    return String(v).trim().toLowerCase().replace(/_/g, '-').split('-')[0] || DEFAULT;
  }

  function token() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || '';
    } catch (_) {
      return '';
    }
  }

  function localLang() {
    try { return normalize(localStorage.getItem(KEY)); } catch (_) { return DEFAULT; }
  }

  function saveLocal(v) {
    try { localStorage.setItem(KEY, normalize(v)); } catch (_) {}
  }

  function readCookie(name) {
    const prefix = name + '=';
    const found = document.cookie.split(';').map(v => v.trim()).find(v => v.indexOf(prefix) === 0);
    return found ? decodeURIComponent(found.slice(prefix.length)) : '';
  }

  function writeCookie(name, value, days) {
    const maxAge = (days || 365) * 86400;
    document.cookie = name + '=' + encodeURIComponent(value) + '; path=/; max-age=' + maxAge + '; SameSite=Lax';
  }

  function setGoogleCookie(v) {
    const l = normalize(v);
    if (l === DEFAULT) {
      document.cookie = GOOGLE_COOKIE + '=; path=/; max-age=0; SameSite=Lax';
    } else {
      writeCookie(GOOGLE_COOKIE, '/en/' + l, 365);
    }
  }

  async function readBackendLanguage() {
    const t = token();
    if (!t) return null;

    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json' };
    const urls = [API + '/api/users/preferences', API + '/api/users/settings'];

    for (const url of urls) {
      try {
        const response = await fetch(url, {
          method: 'GET',
          headers,
          credentials: 'include',
          cache: 'no-store'
        });
        if (!response.ok) continue;

        const body = await response.json();
        const candidates = [
          body?.language,
          body?.locale,
          body?.languageCode,
          body?.preferredLanguage,
          body?.preferences?.language,
          body?.preferences?.locale,
          body?.data?.language,
          body?.data?.locale,
          body?.data?.preferences?.language,
          body?.user?.language,
          body?.user?.preferences?.language
        ];
        const found = candidates.find(v => typeof v === 'string' && v.trim());
        if (found) return normalize(found);
      } catch (_) {}
    }
    return null;
  }

  async function saveBackendLanguage(v) {
    const t = token();
    if (!t) return false;

    const l = normalize(v);
    const headers = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + t,
      Accept: 'application/json'
    };

    let saved = false;

    try {
      const response = await fetch(API + '/api/users/preferences', {
        method: 'PATCH',
        headers,
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify({ language: l })
      });
      saved = response.ok;
    } catch (_) {}

    if (!saved) {
      try {
        const response = await fetch(API + '/api/users/settings', {
          method: 'PUT',
          headers,
          credentials: 'include',
          cache: 'no-store',
          body: JSON.stringify({ language: l })
        });
        saved = response.ok;
      } catch (_) {}
    }

    return saved;
  }

  function setDocumentLanguage(v) {
    const l = normalize(v);
    document.documentElement.lang = l;
    document.documentElement.dir = (l === 'ar' || l === 'fa' || l === 'he' || l === 'ur') ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = l;
  }

  function ensureMount() {
    if (document.getElementById(GOOGLE_MOUNT_ID)) return;
    const mount = document.createElement('div');
    mount.id = GOOGLE_MOUNT_ID;
    mount.setAttribute('aria-hidden', 'true');
    mount.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
    (document.body || document.documentElement).appendChild(mount);
  }

  function hideGoogleUi() {
    if (document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = [
      '.goog-te-banner-frame.skiptranslate{display:none!important}',
      'body{top:0!important}',
      '.goog-te-balloon-frame{display:none!important}',
      '#goog-gt-tt{display:none!important}',
      '.goog-te-gadget{font-size:0!important}',
      '.goog-logo-link{display:none!important}',
      '.goog-te-gadget-icon{display:none!important}',
      'iframe.goog-te-menu-frame{z-index:2147483647!important}'
    ].join('');
    document.head.appendChild(style);
  }

  function triggerGoogleSelect(language) {
    const l = normalize(language);
    if (l === DEFAULT) return false;

    const select = document.querySelector('.goog-te-combo');
    if (!select) return false;

    if (select.value !== l) {
      select.value = l;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    return true;
  }

  function applyGoogleLanguage(language, attempts) {
    const l = normalize(language);
    if (l === DEFAULT) return;

    const maxAttempts = typeof attempts === 'number' ? attempts : 30;
    if (triggerGoogleSelect(l)) return;

    if (maxAttempts > 0) {
      setTimeout(() => applyGoogleLanguage(l, maxAttempts - 1), 250);
    }
  }

  function loadGoogle(language) {
    const l = normalize(language);
    if (l === DEFAULT) return;

    ensureMount();

    window.googleTranslateElementInit = function () {
      try {
        if (window.google?.translate?.TranslateElement) {
          new window.google.translate.TranslateElement({
            pageLanguage: 'en',
            autoDisplay: false,
            multilanguagePage: true,
            includedLanguages: 'af,sq,am,ar,hy,az,eu,be,bn,bs,bg,ca,zh-CN,zh-TW,hr,cs,da,nl,en,et,fi,fr,ka,de,el,gu,ht,ha,he,hi,hu,is,id,ga,it,ja,jv,kn,kk,km,ko,ky,lo,lv,lt,mk,ms,ml,mn,ne,no,fa,pl,pt,pa,ro,ru,sr,sk,sl,so,es,sw,sv,tl,tg,ta,te,th,tr,uk,ur,uz,vi,cy,yi,zu'
          }, GOOGLE_MOUNT_ID);
        }
      } catch (_) {}
      applyGoogleLanguage(l);
    };

    if (window.google?.translate?.TranslateElement) {
      window.googleTranslateElementInit();
      return;
    }

    if (document.getElementById(GOOGLE_SCRIPT_ID)) {
      applyGoogleLanguage(l);
      return;
    }

    const script = document.createElement('script');
    script.id = GOOGLE_SCRIPT_ID;
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onload = function () { applyGoogleLanguage(l); };
    script.onerror = function () {
      console.warn('[BitHash i18n] Google translation service failed to load.');
    };
    document.head.appendChild(script);
  }

  function getControlLanguage(element) {
    if (!element) return null;
    if (element.dataset?.language) return element.dataset.language;
    if (element.dataset?.lang) return element.dataset.lang;
    if (element.tagName === 'SELECT') return element.value;
    return null;
  }

  let controlTimer = null;
  function bindControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang]').forEach(element => {
      const id = String(element.id || '').toLowerCase();
      const name = String(element.name || '').toLowerCase();
      const isLanguageControl =
        id.includes('language') || id.includes('locale') ||
        name.includes('language') || name.includes('locale') ||
        element.dataset.language || element.dataset.lang;

      if (!isLanguageControl || element.dataset.bithhashI18nBound === '1') return;

      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('change', () => {
        const value = getControlLanguage(element);
        if (value) setLanguage(value);
      });
    });

    document.querySelectorAll('#language-list .dropdown-item').forEach(element => {
      if (element.dataset.bithhashI18nBound === '1') return;
      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        const value = element.dataset.code || element.dataset.language || element.dataset.lang;
        if (value) setLanguage(value);
      });
    });
  }

  function scheduleControlBinding() {
    bindControls();
    if (controlTimer) clearTimeout(controlTimer);
    controlTimer = setTimeout(bindControls, 300);
    setTimeout(bindControls, 1000);
    setTimeout(bindControls, 2500);
  }

  async function setLanguage(value, options) {
    const language = normalize(value);
    const opts = options || {};

    saveLocal(language);
    setDocumentLanguage(language);
    setGoogleCookie(language);

    // Save first so the next page can always recover the user's preference from the DB.
    await saveBackendLanguage(language);

    // Apply immediately when possible. Reload is still used as the final guarantee because
    // Google Translate initializes from the googtrans cookie during a fresh page load.
    if (language !== DEFAULT) loadGoogle(language);

    if (opts.reload !== false) {
      setTimeout(() => window.location.reload(), 150);
    }
  }

  async function initialize() {
    hideGoogleUi();
    ensureMount();

    const backendLanguage = await readBackendLanguage();
    const chosen = normalize(backendLanguage || localLang() || DEFAULT);

    saveLocal(chosen);
    setDocumentLanguage(chosen);
    setGoogleCookie(chosen);
    scheduleControlBinding();

    if (chosen !== DEFAULT) {
      loadGoogle(chosen);
      applyGoogleLanguage(chosen);
    }

    const observer = new MutationObserver(() => {
      scheduleControlBinding();
      if (chosen !== DEFAULT) applyGoogleLanguage(chosen, 5);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    window.addEventListener('languagechange', event => {
      const language = normalize(event?.detail?.language || chosen);
      setDocumentLanguage(language);
      if (language !== DEFAULT) {
        setGoogleCookie(language);
        loadGoogle(language);
        applyGoogleLanguage(language);
      }
    });
  }

  window.BithHashI18n = {
    initialize,
    setLanguage,
    getLanguage: localLang
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
