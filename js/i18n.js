/* BitHash global language runtime.
 * The translation engine is completely invisible to users. Language preference is
 * persisted server-side and reloaded on every authenticated device/session.
 */
(function () {
  'use strict';
  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API = 'https://bithash-backend-hz1a.onrender.com';
  const LANGUAGE_KEY = 'bithhash_language';
  const PENDING_KEY = 'bithhash_language_pending';
  const DEFAULT = 'en';
  const SCRIPT_ID = 'bithhash-google-translate-script';
  const MOUNT_ID = 'bithhash-google-translate';
  const GOOGLE_CODES = {
    en:'en',es:'es',fr:'fr',de:'de',it:'it',pt:'pt',nl:'nl',sw:'sw',ar:'ar',af:'af',sq:'sq',am:'am',hy:'hy',az:'az',eu:'eu',be:'be',bn:'bn',bs:'bs',bg:'bg',ca:'ca',zh:'zh-CN','zh-cn':'zh-CN','zh-tw':'zh-TW',hr:'hr',cs:'cs',da:'da',et:'et',fi:'fi',ka:'ka',el:'el',gu:'gu',ht:'ht',ha:'ha',he:'iw',hi:'hi',hu:'hu',is:'is',id:'id',ga:'ga',ja:'ja',jv:'jw',kn:'kn',kk:'kk',km:'km',ko:'ko',ky:'ky',lo:'lo',lv:'lv',lt:'lt',mk:'mk',ms:'ms',ml:'ml',mn:'mn',ne:'ne',no:'no',fa:'fa',pl:'pl',pa:'pa',ro:'ro',ru:'ru',sr:'sr',sk:'sk',sl:'sl',so:'so',sv:'sv',tl:'tl',tg:'tg',ta:'ta',te:'te',th:'th',tr:'tr',uk:'uk',ur:'ur',uz:'uz',vi:'vi',cy:'cy',yi:'yi',zu:'zu',fil:'tl',la:'la'
  };

  let activeLanguage = DEFAULT;
  let backendSaveInFlight = null;
  let googleReadyPromise = null;
  let observer = null;
  let lastRequestedLanguage = null;

  function normalize(value) {
    if (!value) return DEFAULT;
    const v = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (!v) return DEFAULT;
    if (['zh-cn','zh-sg','zh-hans'].includes(v)) return 'zh-CN';
    if (['zh-tw','zh-hk','zh-mo','zh-hant'].includes(v)) return 'zh-TW';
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

  function getLocalLanguage() {
    try { return normalize(localStorage.getItem(LANGUAGE_KEY)); } catch (_) { return DEFAULT; }
  }

  function saveLocal(language) {
    try { localStorage.setItem(LANGUAGE_KEY, normalize(language)); } catch (_) {}
  }

  function markPending(language) {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ language: normalize(language), at: Date.now() }));
    } catch (_) {}
  }

  function clearPending() {
    try { localStorage.removeItem(PENDING_KEY); } catch (_) {}
  }

  function getPending() {
    try {
      const item = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
      if (!item || !item.language) return null;
      if (Date.now() - Number(item.at || 0) > 10 * 60 * 1000) {
        localStorage.removeItem(PENDING_KEY);
        return null;
      }
      return normalize(item.language);
    } catch (_) { return null; }
  }

  function setDocumentLanguage(language) {
    const lang = normalize(language);
    document.documentElement.lang = lang;
    document.documentElement.dir = ['ar','fa','he','ur'].includes(lang) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = lang;
  }

  function installInvisibleUi() {
    if (!document.head || document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = [
      '#bithhash-google-translate{position:fixed!important;left:-10000px!important;top:-10000px!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;z-index:-1!important}',
      '.goog-te-banner-frame,.goog-te-banner-frame.skiptranslate{display:none!important;visibility:hidden!important;height:0!important}',
      '.goog-te-balloon-frame,#goog-gt-tt{display:none!important;visibility:hidden!important}',
      '.goog-te-gadget,.goog-te-gadget-simple,.goog-logo-link,.goog-te-gadget-icon{display:none!important}',
      'body{top:0!important;position:static!important}',
      'html{top:0!important}',
      'iframe.goog-te-menu-frame{display:none!important;visibility:hidden!important}'
    ].join('');
    document.head.appendChild(style);
  }

  function ensureMount() {
    if (document.getElementById(MOUNT_ID)) return;
    const mount = document.createElement('div');
    mount.id = MOUNT_ID;
    mount.setAttribute('aria-hidden', 'true');
    mount.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
    (document.body || document.documentElement).appendChild(mount);
  }

  function setGoogleCookie(language) {
    const target = googleCode(language);
    if (target === DEFAULT) {
      document.cookie = 'googtrans=; path=/; max-age=0; SameSite=Lax';
      document.cookie = 'googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    } else {
      document.cookie = 'googtrans=' + encodeURIComponent('/en/' + target) + '; path=/; max-age=' + (365 * 86400) + '; SameSite=Lax';
    }
  }

  function selectGoogleLanguage(language) {
    const target = googleCode(language);
    const select = document.querySelector('.goog-te-combo');
    if (!select) return false;
    const option = Array.from(select.options || []).find(function (item) {
      return String(item.value).toLowerCase() === String(target).toLowerCase();
    });
    if (!option) return false;
    if (select.value !== option.value) {
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }

  function loadGoogleEngine() {
    if (googleReadyPromise) return googleReadyPromise;
    googleReadyPromise = new Promise(function (resolve) {
      ensureMount();
      window.googleTranslateElementInit = function () {
        try {
          if (window.google && window.google.translate && window.google.translate.TranslateElement) {
            new window.google.translate.TranslateElement({
              pageLanguage: 'en',
              autoDisplay: false,
              multilanguagePage: true
            }, MOUNT_ID);
          }
        } catch (_) {}
        window.setTimeout(resolve, 0);
      };

      if (window.google && window.google.translate && window.google.translate.TranslateElement) {
        window.googleTranslateElementInit();
        return;
      }

      let script = document.getElementById(SCRIPT_ID);
      if (!script) {
        script = document.createElement('script');
        script.id = SCRIPT_ID;
        script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
        script.async = true;
        script.onerror = function () { resolve(); };
        (document.head || document.documentElement).appendChild(script);
      }

      const started = Date.now();
      const poll = window.setInterval(function () {
        if (window.google && window.google.translate && window.google.translate.TranslateElement) {
          window.clearInterval(poll);
          window.googleTranslateElementInit();
        } else if (Date.now() - started > 6000) {
          window.clearInterval(poll);
          resolve();
        }
      }, 100);
    });
    return googleReadyPromise;
  }

  function requestGoogleTranslation(language) {
    const lang = normalize(language);
    if (lang === DEFAULT) return true;
    return selectGoogleLanguage(lang);
  }

  function translateNow(language) {
    const lang = normalize(language);
    activeLanguage = lang;
    saveLocal(lang);
    setDocumentLanguage(lang);
    setGoogleCookie(lang);
    if (lang === DEFAULT) {
      clearPending();
      /* Returning to English is handled without exposing the translation engine. */
      const select = document.querySelector('.goog-te-combo');
      if (select) {
        const english = Array.from(select.options || []).find(function (o) { return String(o.value).toLowerCase() === 'en'; });
        if (english && select.value !== english.value) {
          select.value = english.value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      return true;
    }
    return requestGoogleTranslation(lang);
  }

  async function readBackendLanguage() {
    const t = token();
    if (!t) return null;
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json' };
    const urls = [API + '/api/users/preferences', API + '/api/users/settings'];
    for (const url of urls) {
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
        const found = values.find(function (value) { return typeof value === 'string' && value.trim(); });
        if (found) return normalize(found);
      } catch (_) {}
    }
    return null;
  }

  async function saveBackendLanguage(language) {
    const t = token();
    if (!t) return false;
    const lang = normalize(language);
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t, Accept: 'application/json' };
    const attempts = [
      ['PATCH', API + '/api/users/preferences'],
      ['PUT', API + '/api/users/preferences'],
      ['PATCH', API + '/api/users/settings'],
      ['PUT', API + '/api/users/settings']
    ];
    for (const pair of attempts) {
      try {
        const response = await fetch(pair[1], {
          method: pair[0], headers, credentials: 'include', cache: 'no-store',
          body: JSON.stringify({ language: lang })
        });
        if (response.ok) return true;
        if (response.status === 401 || response.status === 403) break;
      } catch (_) {}
    }
    return false;
  }

  function persistLanguage(language) {
    if (backendSaveInFlight) return backendSaveInFlight;
    backendSaveInFlight = saveBackendLanguage(language).finally(function () {
      backendSaveInFlight = null;
    });
    return backendSaveInFlight;
  }

  function getLanguageFromElement(element) {
    if (!element) return null;
    return element.dataset.language || element.dataset.lang || element.dataset.languageCode ||
      (element.tagName === 'SELECT' ? element.value : null) || null;
  }

  function bindLanguageControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang],[data-language-code]').forEach(function (element) {
      if (element.dataset.bithhashI18nBound === '1') return;
      const id = String(element.id || '').toLowerCase();
      const name = String(element.name || '').toLowerCase();
      const isLanguage = id.includes('language') || id.includes('locale') || name.includes('language') ||
        name.includes('locale') || element.dataset.language || element.dataset.lang || element.dataset.languageCode;
      if (!isLanguage) return;
      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('change', function () {
        const value = getLanguageFromElement(element);
        if (value) setLanguage(value);
      }, { passive: true });
    });

    /* Account Settings uses a premium custom dropdown rather than a native select. */
    const languageList = document.getElementById('language-list');
    if (languageList && languageList.dataset.bithhashI18nClickBound !== '1') {
      languageList.dataset.bithhashI18nClickBound = '1';
      languageList.addEventListener('click', function (event) {
        const item = event.target.closest('.dropdown-item');
        if (!item || !languageList.contains(item)) return;
        const value = item.dataset.code || item.dataset.language || item.dataset.lang;
        if (value) setLanguage(value);
      }, true);
    }
  }

  function startBindingObserver() {
    bindLanguageControls();
    if (observer || !document.documentElement) return;
    observer = new MutationObserver(function () {
      bindLanguageControls();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  async function setLanguage(value, options) {
    options = options || {};
    const lang = normalize(value);
    if (!lang || lang === lastRequestedLanguage && !options.force) return;
    lastRequestedLanguage = lang;
    activeLanguage = lang;
    saveLocal(lang);
    markPending(lang);
    setDocumentLanguage(lang);

    /* Translation is deliberately applied before waiting for the database write. */
    if (lang === DEFAULT) {
      translateNow(DEFAULT);
      clearPending();
    } else {
      setGoogleCookie(lang);
      const applied = translateNow(lang);
      if (!applied) {
        loadGoogleEngine().then(function () {
          if (activeLanguage === lang) {
            translateNow(lang);
            clearPending();
          }
        });
      } else {
        clearPending();
      }
    }

    window.dispatchEvent(new CustomEvent('bithhash:languagechange', { detail: { language: lang } }));
    window.dispatchEvent(new CustomEvent('languagechange', { detail: { language: lang } }));

    /* Never block the UI on the preference request. Other logged-in devices will read it on next load. */
    persistLanguage(lang).catch(function () {});

    if (options.reload === true) {
      window.setTimeout(function () { window.location.reload(); }, 0);
    }
  }

  async function initialize() {
    installInvisibleUi();
    startBindingObserver();

    const pending = getPending();
    const local = getLocalLanguage();
    const initial = pending || local || DEFAULT;
    activeLanguage = normalize(initial);
    lastRequestedLanguage = activeLanguage;
    setDocumentLanguage(activeLanguage);

    /* Warm the invisible engine immediately for a saved non-English preference. */
    if (activeLanguage !== DEFAULT) {
      setGoogleCookie(activeLanguage);
      loadGoogleEngine().then(function () {
        if (activeLanguage !== DEFAULT) translateNow(activeLanguage);
        clearPending();
      });
    } else {
      setGoogleCookie(DEFAULT);
      clearPending();
    }

    const backend = await readBackendLanguage();
    if (backend && backend !== activeLanguage) {
      activeLanguage = backend;
      lastRequestedLanguage = backend;
      saveLocal(backend);
      setDocumentLanguage(backend);
      if (backend === DEFAULT) {
        setGoogleCookie(DEFAULT);
        translateNow(DEFAULT);
        clearPending();
      } else {
        setGoogleCookie(backend);
        loadGoogleEngine().then(function () {
          if (activeLanguage === backend) translateNow(backend);
          clearPending();
        });
      }
      window.dispatchEvent(new CustomEvent('bithhash:languagechange', { detail: { language: backend } }));
      window.dispatchEvent(new CustomEvent('languagechange', { detail: { language: backend } }));
    }
  }

  window.BithHashI18n = {
    initialize,
    setLanguage,
    getLanguage: function () { return activeLanguage || getLocalLanguage(); },
    refreshFromBackend: async function () {
      const backend = await readBackendLanguage();
      if (backend && backend !== activeLanguage) await setLanguage(backend, { force: true });
      return backend;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
