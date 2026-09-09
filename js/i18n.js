/* BitHash global language runtime.
 * Source of truth: authenticated user's language preference in the backend.
 * The runtime is loaded on every HTML page by the production build injector.
 * Google Translate handles the complete page, including API-rendered content.
 */
(function () {
  'use strict';

  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API = 'https://bithash-backend-hz1a.onrender.com';
  const LANGUAGE_KEY = 'bithhash_language';
  const PENDING_KEY = 'bithhash_language_pending';
  const DEFAULT = 'en';
  const GOOGLE_COOKIE = 'googtrans';
  const SCRIPT_ID = 'bithhash-google-translate-script';
  const MOUNT_ID = 'bithhash-google-translate';

  const GOOGLE_CODES = {
    en:'en', es:'es', fr:'fr', de:'de', it:'it', pt:'pt', nl:'nl', sw:'sw', ar:'ar',
    af:'af', sq:'sq', am:'am', hy:'hy', az:'az', eu:'eu', be:'be', bn:'bn', bs:'bs',
    bg:'bg', ca:'ca', zh:'zh-CN', 'zh-cn':'zh-CN', 'zh-tw':'zh-TW', hr:'hr', cs:'cs',
    da:'da', et:'et', fi:'fi', ka:'ka', el:'el', gu:'gu', ht:'ht', ha:'ha', he:'iw',
    hi:'hi', hu:'hu', is:'is', id:'id', ga:'ga', ja:'ja', jv:'jw', kn:'kn', kk:'kk',
    km:'km', ko:'ko', ky:'ky', lo:'lo', lv:'lv', lt:'lt', mk:'mk', ms:'ms', ml:'ml',
    mn:'mn', ne:'ne', no:'no', fa:'fa', pl:'pl', pa:'pa', ro:'ro', ru:'ru', sr:'sr',
    sk:'sk', sl:'sl', so:'so', sv:'sv', tl:'tl', tg:'tg', ta:'ta', te:'te', th:'th',
    tr:'tr', uk:'uk', ur:'ur', uz:'uz', vi:'vi', cy:'cy', yi:'yi', zu:'zu', fil:'tl',
    la:'la'
  };

  let activeLanguage = null;
  let googleReady = false;
  let applying = false;
  let pollTimer = null;
  let mutationTimer = null;

  function normalize(value) {
    if (!value) return DEFAULT;
    const v = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (!v) return DEFAULT;
    if (v === 'zh-cn' || v === 'zh-sg' || v === 'zh-hans') return 'zh-CN';
    if (v === 'zh-tw' || v === 'zh-hk' || v === 'zh-mo' || v === 'zh-hant') return 'zh-TW';
    if (v === 'pt-br') return 'pt';
    if (v === 'he-il') return 'he';
    return v.split('-')[0];
  }

  function googleCode(language) {
    const normalized = normalize(language);
    return GOOGLE_CODES[normalized] || normalized;
  }

  function token() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || '';
    } catch (_) { return ''; }
  }

  function localLanguage() {
    try { return normalize(localStorage.getItem(LANGUAGE_KEY)); } catch (_) { return DEFAULT; }
  }

  function saveLocal(language) {
    try { localStorage.setItem(LANGUAGE_KEY, normalize(language)); } catch (_) {}
  }

  function pendingLanguage() {
    try {
      const item = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
      if (!item?.language) return null;
      if (Date.now() - Number(item.at || 0) > 10 * 60 * 1000) {
        localStorage.removeItem(PENDING_KEY);
        return null;
      }
      return normalize(item.language);
    } catch (_) { return null; }
  }

  function markPending(language) {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ language: normalize(language), at: Date.now() }));
    } catch (_) {}
  }

  function clearPending() {
    try { localStorage.removeItem(PENDING_KEY); } catch (_) {}
  }

  function setDocumentLanguage(language) {
    const lang = normalize(language);
    document.documentElement.lang = lang;
    document.documentElement.dir = ['ar','fa','he','ur'].includes(lang) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = lang;
  }

  function setGoogleCookie(language) {
    const target = googleCode(language);
    if (target === DEFAULT) {
      document.cookie = `${GOOGLE_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
      document.cookie = `${GOOGLE_COOKIE}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
      return;
    }
    document.cookie = `${GOOGLE_COOKIE}=${encodeURIComponent('/en/' + target)}; path=/; max-age=${365 * 86400}; SameSite=Lax`;
  }

  function ensureMount() {
    if (document.getElementById(MOUNT_ID)) return;
    const mount = document.createElement('div');
    mount.id = MOUNT_ID;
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

  function selectGoogleLanguage(language) {
    const target = googleCode(language);
    const select = document.querySelector('.goog-te-combo');
    if (!select) return false;
    const option = Array.from(select.options || []).find(o => String(o.value).toLowerCase() === String(target).toLowerCase());
    if (!option) return false;
    if (select.value !== option.value) select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function applyGoogleLanguage(language, attempts = 80) {
    const lang = normalize(language);
    if (lang === DEFAULT) return true;
    if (selectGoogleLanguage(lang)) {
      googleReady = true;
      return true;
    }
    if (attempts > 0) setTimeout(() => applyGoogleLanguage(lang, attempts - 1), 250);
    return false;
  }

  function loadGoogle(language) {
    const lang = normalize(language);
    if (lang === DEFAULT) return;
    ensureMount();

    window.googleTranslateElementInit = function () {
      try {
        if (window.google?.translate?.TranslateElement) {
          new window.google.translate.TranslateElement({
            pageLanguage: 'en',
            autoDisplay: false,
            multilanguagePage: true
          }, MOUNT_ID);
        }
      } catch (error) {
        console.warn('[BitHash i18n] Google Translate initialization failed.', error);
      }
      applyGoogleLanguage(lang);
    };

    if (window.google?.translate?.TranslateElement) {
      window.googleTranslateElementInit();
      return;
    }

    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      script.onerror = () => console.warn('[BitHash i18n] Google Translate could not be loaded.');
      document.head.appendChild(script);
    }

    applyGoogleLanguage(lang);
  }

  async function readBackendLanguage() {
    const t = token();
    if (!t) return null;
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json' };
    for (const url of [API + '/api/users/preferences', API + '/api/users/settings']) {
      try {
        const response = await fetch(url, { method: 'GET', headers, credentials: 'include', cache: 'no-store' });
        if (!response.ok) continue;
        const body = await response.json();
        const values = [
          body?.language, body?.locale, body?.languageCode, body?.preferredLanguage,
          body?.preferences?.language, body?.preferences?.locale,
          body?.data?.language, body?.data?.locale, body?.data?.preferences?.language,
          body?.user?.language, body?.user?.locale, body?.user?.preferences?.language,
          body?.settings?.language, body?.settings?.locale
        ];
        const found = values.find(v => typeof v === 'string' && v.trim());
        if (found) return normalize(found);
      } catch (_) {}
    }
    return null;
  }

  async function saveBackendLanguage(language) {
    const t = token();
    if (!t) return false;
    const lang = normalize(language);
    const headers = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + t,
      Accept: 'application/json'
    };
    const attempts = [
      ['PATCH', API + '/api/users/preferences'],
      ['PUT', API + '/api/users/preferences'],
      ['PATCH', API + '/api/users/settings'],
      ['PUT', API + '/api/users/settings']
    ];
    for (const [method, url] of attempts) {
      try {
        const response = await fetch(url, {
          method,
          headers,
          credentials: 'include',
          cache: 'no-store',
          body: JSON.stringify({ language: lang })
        });
        if (response.ok) {
          clearPending();
          return true;
        }
        if (response.status === 401 || response.status === 403) break;
      } catch (_) {}
    }
    return false;
  }

  function bindLanguageControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang],[data-language-code]').forEach(element => {
      if (element.dataset.bithhashI18nBound === '1') return;
      const id = String(element.id || '').toLowerCase();
      const name = String(element.name || '').toLowerCase();
      const isLanguage = id.includes('language') || id.includes('locale') || name.includes('language') || name.includes('locale') || element.dataset.language || element.dataset.lang || element.dataset.languageCode;
      if (!isLanguage) return;
      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('change', () => {
        const value = element.dataset.language || element.dataset.lang || element.dataset.languageCode || (element.tagName === 'SELECT' ? element.value : null);
        if (value) setLanguage(value);
      });
    });

    document.querySelectorAll('#language-list .dropdown-item').forEach(element => {
      if (element.dataset.bithhashI18nBound === '1') return;
      const value = element.dataset.code || element.dataset.language || element.dataset.lang || element.dataset.languageCode;
      if (!value) return;
      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('click', () => setLanguage(value));
    });
  }

  function scheduleBinding() {
    bindLanguageControls();
    [250, 750, 1500, 3000].forEach(ms => setTimeout(bindLanguageControls, ms));
  }

  async function setLanguage(value, options = {}) {
    const lang = normalize(value);
    if (!lang) return;

    saveLocal(lang);
    markPending(lang);
    setDocumentLanguage(lang);
    setGoogleCookie(lang);

    // Apply immediately, then persist to the backend.
    if (lang === DEFAULT) {
      window.location.reload();
      return;
    }

    loadGoogle(lang);
    applyGoogleLanguage(lang);
    window.dispatchEvent(new CustomEvent('bithhash:languagechange', { detail: { language: lang } }));

    await saveBackendLanguage(lang);

    if (options.reload !== false) {
      // Reload after persistence so Google's startup cookie is honored reliably.
      setTimeout(() => window.location.reload(), 350);
    }
  }

  async function initialize() {
    hideGoogleUi();
    ensureMount();
    scheduleBinding();

    const pending = pendingLanguage();
    const backend = await readBackendLanguage();
    const chosen = pending || backend || localLanguage() || DEFAULT;

    activeLanguage = normalize(chosen);
    saveLocal(activeLanguage);
    setDocumentLanguage(activeLanguage);
    setGoogleCookie(activeLanguage);

    if (activeLanguage !== DEFAULT) {
      loadGoogle(activeLanguage);
      applyGoogleLanguage(activeLanguage);
    }

    // Account settings changes localStorage before its own save finishes.
    // Polling makes that custom selector work without requiring every page to know this runtime.
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        const current = localLanguage();
        if (current && current !== activeLanguage && !applying) {
          applying = true;
          activeLanguage = current;
          setDocumentLanguage(current);
          setGoogleCookie(current);
          if (current === DEFAULT) {
            window.location.reload();
          } else {
            loadGoogle(current);
            applyGoogleLanguage(current);
            window.dispatchEvent(new CustomEvent('bithhash:languagechange', { detail: { language: current } }));
          }
          setTimeout(() => { applying = false; }, 500);
        }
      }, 250);
    }

    if (!window.__BITHHASH_I18N_OBSERVER__) {
      window.__BITHHASH_I18N_OBSERVER__ = true;
      const observer = new MutationObserver(() => {
        scheduleBinding();
        if (activeLanguage && activeLanguage !== DEFAULT) {
          clearTimeout(mutationTimer);
          mutationTimer = setTimeout(() => applyGoogleLanguage(activeLanguage, 12), 120);
        }
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  window.BithHashI18n = {
    initialize,
    setLanguage,
    getLanguage: () => activeLanguage || localLanguage()
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
