/* BitHash - production-wide language runtime.
 * Every page can load this file. The user's DB language is the source of truth;
 * localStorage is used as a fast/pending fallback. Google Translate performs the
 * actual page translation, including pages whose text is generated dynamically.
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
  const GOOGLE_SCRIPT_ID = 'bithhash-google-translate-script';
  const GOOGLE_MOUNT_ID = 'bithhash-google-translate';

  // Backend codes -> Google Translate codes. Do not strip regional codes such as zh-CN.
  const GOOGLE_CODES = {
    en:'en', es:'es', fr:'fr', de:'de', it:'it', pt:'pt', nl:'nl',
    sw:'sw', ar:'ar', af:'af', sq:'sq', am:'am', hy:'hy', az:'az', eu:'eu',
    be:'be', bn:'bn', bs:'bs', bg:'bg', ca:'ca', zh:'zh-CN', 'zh-cn':'zh-CN', 'zh-tw':'zh-TW',
    hr:'hr', cs:'cs', da:'da', et:'et', fi:'fi', ka:'ka', el:'el', gu:'gu', ht:'ht', ha:'ha',
    he:'iw', hi:'hi', hu:'hu', is:'is', id:'id', ga:'ga', ja:'ja', jv:'jw', kn:'kn', kk:'kk',
    km:'km', ko:'ko', ky:'ky', lo:'lo', lv:'lv', lt:'lt', mk:'mk', ms:'ms', ml:'ml', mn:'mn',
    ne:'ne', no:'no', fa:'fa', pl:'pl', pa:'pa', ro:'ro', ru:'ru', sr:'sr', sk:'sk', sl:'sl',
    so:'so', sv:'sv', tl:'tl', tg:'tg', ta:'ta', te:'te', th:'th', tr:'tr', uk:'uk', ur:'ur',
    uz:'uz', vi:'vi', cy:'cy', yi:'yi', zu:'zu', fil:'tl', cs:'cs', la:'la'
  };

  function normalize(value) {
    if (!value) return DEFAULT;
    let v = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (!v) return DEFAULT;
    // Keep the important Chinese regional variants; otherwise use the base language.
    if (v === 'zh-cn' || v === 'zh-sg' || v === 'zh-hans') return 'zh-CN';
    if (v === 'zh-tw' || v === 'zh-hk' || v === 'zh-mo' || v === 'zh-hant') return 'zh-TW';
    if (v === 'pt-br') return 'pt';
    if (v === 'he-il') return 'he';
    return v.split('-')[0];
  }

  function googleCode(value) {
    const n = normalize(value);
    return GOOGLE_CODES[n] || GOOGLE_CODES[n.toLowerCase()] || n;
  }

  function getToken() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || '';
    } catch (_) { return ''; }
  }

  function getLocalLanguage() {
    try { return normalize(localStorage.getItem(LANGUAGE_KEY)); } catch (_) { return DEFAULT; }
  }

  function saveLocalLanguage(language) {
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

  function pendingLanguage() {
    try {
      const item = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
      if (!item || !item.language) return null;
      // Keep a failed save locally for up to 10 minutes, then let the DB take over.
      if (Date.now() - Number(item.at || 0) > 10 * 60 * 1000) {
        clearPending();
        return null;
      }
      return normalize(item.language);
    } catch (_) { return null; }
  }

  function readCookie(name) {
    const prefix = name + '=';
    const item = document.cookie.split(';').map(v => v.trim()).find(v => v.indexOf(prefix) === 0);
    return item ? decodeURIComponent(item.slice(prefix.length)) : '';
  }

  function writeCookie(name, value, days) {
    const maxAge = (days || 365) * 86400;
    document.cookie = name + '=' + encodeURIComponent(value) + '; path=/; max-age=' + maxAge + '; SameSite=Lax';
  }

  function setGoogleCookie(language) {
    const target = googleCode(language);
    if (target === DEFAULT) {
      document.cookie = GOOGLE_COOKIE + '=; path=/; max-age=0; SameSite=Lax';
      document.cookie = GOOGLE_COOKIE + '=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
      return;
    }
    // Google expects /source/target, not the backend's language label.
    writeCookie(GOOGLE_COOKIE, '/en/' + target, 365);
  }

  async function readBackendLanguage() {
    const t = getToken();
    if (!t) return null;
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json' };
    const urls = [
      API + '/api/users/preferences',
      API + '/api/users/settings'
    ];

    for (const url of urls) {
      try {
        const response = await fetch(url, { method:'GET', headers, credentials:'include', cache:'no-store' });
        if (!response.ok) continue;
        const body = await response.json();
        const candidates = [
          body?.language, body?.locale, body?.languageCode, body?.preferredLanguage,
          body?.preferences?.language, body?.preferences?.locale,
          body?.data?.language, body?.data?.locale, body?.data?.preferences?.language,
          body?.user?.language, body?.user?.locale, body?.user?.preferences?.language,
          body?.settings?.language, body?.settings?.locale
        ];
        const found = candidates.find(v => typeof v === 'string' && v.trim());
        if (found) return normalize(found);
      } catch (_) {}
    }
    return null;
  }

  async function saveBackendLanguage(language) {
    const t = getToken();
    if (!t) return false;
    const l = normalize(language);
    const headers = { 'Content-Type':'application/json', Authorization:'Bearer ' + t, Accept:'application/json' };
    const requests = [
      { url: API + '/api/users/preferences', method:'PATCH', body:{ language:l } },
      { url: API + '/api/users/preferences', method:'PUT', body:{ language:l } },
      { url: API + '/api/users/settings', method:'PUT', body:{ language:l } },
      { url: API + '/api/users/settings', method:'PATCH', body:{ language:l } }
    ];

    for (const request of requests) {
      try {
        const response = await fetch(request.url, {
          method: request.method,
          headers,
          credentials:'include',
          cache:'no-store',
          body: JSON.stringify(request.body)
        });
        if (response.ok) {
          clearPending();
          return true;
        }
        // A 401/403 means trying another HTTP verb is not useful.
        if (response.status === 401 || response.status === 403) break;
      } catch (_) {}
    }
    return false;
  }

  function setDocumentLanguage(language) {
    const l = normalize(language);
    document.documentElement.lang = l;
    document.documentElement.dir = ['ar','fa','he','ur'].includes(l) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = l;
  }

  function ensureMount() {
    if (document.getElementById(GOOGLE_MOUNT_ID)) return;
    const mount = document.createElement('div');
    mount.id = GOOGLE_MOUNT_ID;
    mount.setAttribute('aria-hidden','true');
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
    const target = googleCode(language);
    const select = document.querySelector('.goog-te-combo');
    if (!select || !target) return false;

    // Google sometimes populates the select asynchronously. Find the exact target option.
    const option = Array.from(select.options || []).find(o => String(o.value).toLowerCase() === String(target).toLowerCase());
    if (!option) return false;

    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles:true }));
    return true;
  }

  function applyGoogleLanguage(language, attempts) {
    const l = normalize(language);
    if (l === DEFAULT) return true;
    if (triggerGoogleSelect(l)) return true;
    const left = typeof attempts === 'number' ? attempts : 60;
    if (left > 0) setTimeout(() => applyGoogleLanguage(l, left - 1), 250);
    return false;
  }

  function loadGoogle(language) {
    const l = normalize(language);
    if (l === DEFAULT) return;
    ensureMount();

    window.googleTranslateElementInit = function () {
      try {
        if (window.google?.translate?.TranslateElement) {
          // Do not use includedLanguages: Google then exposes the complete language set
          // supported by the Google Translate widget instead of a hand-maintained subset.
          new window.google.translate.TranslateElement({
            pageLanguage:'en',
            autoDisplay:false,
            multilanguagePage:true
          }, GOOGLE_MOUNT_ID);
        }
      } catch (error) {
        console.warn('[BitHash i18n] Google Translate initialization failed.', error);
      }
      applyGoogleLanguage(l);
    };

    if (window.google?.translate?.TranslateElement) {
      window.googleTranslateElementInit();
      return;
    }

    let script = document.getElementById(GOOGLE_SCRIPT_ID);
    if (!script) {
      script = document.createElement('script');
      script.id = GOOGLE_SCRIPT_ID;
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      script.onerror = () => console.warn('[BitHash i18n] Google Translate could not be loaded.');
      document.head.appendChild(script);
    }
    applyGoogleLanguage(l);
  }

  function getControlLanguage(element) {
    if (!element) return null;
    if (element.dataset?.language) return element.dataset.language;
    if (element.dataset?.lang) return element.dataset.lang;
    if (element.dataset?.code) return element.dataset.code;
    if (element.tagName === 'SELECT') return element.value;
    return null;
  }

  function bindControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang],[data-code]').forEach(element => {
      const id = String(element.id || '').toLowerCase();
      const name = String(element.name || '').toLowerCase();
      const isLanguageControl = id.includes('language') || id.includes('locale') || name.includes('language') || name.includes('locale') || element.dataset.language || element.dataset.lang;
      if (!isLanguageControl || element.dataset.bithhashI18nBound === '1') return;
      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('change', () => {
        const value = getControlLanguage(element);
        if (value) setLanguage(value);
      });
    });

    document.querySelectorAll('#language-list .dropdown-item,[data-language-code]').forEach(element => {
      if (element.dataset.bithhashI18nBound === '1') return;
      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        const value = element.dataset.code || element.dataset.language || element.dataset.lang || element.dataset.languageCode;
        if (value) setLanguage(value);
      });
    });
  }

  function scheduleBinding() {
    bindControls();
    [250,750,1500,3000].forEach(ms => setTimeout(bindControls, ms));
  }

  async function setLanguage(value, options) {
    const language = normalize(value);
    const opts = options || {};
    if (!language) return;

    // Apply locally immediately so the UI never appears stuck on the old language.
    saveLocalLanguage(language);
    markPending(language);
    setDocumentLanguage(language);
    setGoogleCookie(language);

    const saved = await saveBackendLanguage(language);
    if (saved) clearPending();

    if (language !== DEFAULT) {
      loadGoogle(language);
      applyGoogleLanguage(language);
    }

    if (opts.reload !== false) {
      // A fresh document is important because Google Translate reads googtrans during startup.
      setTimeout(() => window.location.reload(), 300);
    }
  }

  async function initialize() {
    hideGoogleUi();
    ensureMount();

    const pending = pendingLanguage();
    const backend = await readBackendLanguage();
    const chosen = pending || backend || getLocalLanguage() || DEFAULT;

    saveLocalLanguage(chosen);
    setDocumentLanguage(chosen);
    setGoogleCookie(chosen);
    scheduleBinding();

    if (chosen !== DEFAULT) {
      loadGoogle(chosen);
      applyGoogleLanguage(chosen);
    }

    // Translate text inserted later by API calls, cards, tables, modals, etc.
    let mutationTimer = null;
    const observer = new MutationObserver(() => {
      scheduleBinding();
      if (chosen !== DEFAULT) {
        clearTimeout(mutationTimer);
        mutationTimer = setTimeout(() => applyGoogleLanguage(chosen, 8), 100);
      }
    });
    observer.observe(document.documentElement, { childList:true, subtree:true });

    window.addEventListener('languagechange', event => {
      const language = normalize(event?.detail?.language || getLocalLanguage());
      saveLocalLanguage(language);
      setDocumentLanguage(language);
      setGoogleCookie(language);
      if (language !== DEFAULT) {
        loadGoogle(language);
        applyGoogleLanguage(language);
      }
    });
  }

  window.BithHashI18n = { initialize, setLanguage, getLanguage:getLocalLanguage };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once:true });
  else initialize();
})();
