/* BitHash account-wide language runtime.
 * The saved account preference is the source of truth; browser storage is only a cache.
 * Translation is silent and applies to every page that is built from this repository.
 */
(function () {
  'use strict';
  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API_BASE = 'https://bithash-backend-hz1a.onrender.com';
  const PREFS_URL = API_BASE + '/api/users/preferences';
  const LANGUAGE_KEY = 'bithhash_language';
  const DEFAULT_LANGUAGE = 'en';
  const GOOGLE_SCRIPT_ID = 'bithhash-google-translate-script';
  const GOOGLE_MOUNT_ID = 'bithhash-google-translate';
  const BOOT_TIMEOUT = 9000;
  const PREF_RETRY_DELAYS = [0, 700, 1800, 4000];
  const SYNC_INTERVAL = 30000;

  const GOOGLE_CODES = {
    en:'en',es:'es',fr:'fr',de:'de',it:'it',pt:'pt',nl:'nl',sw:'sw',ar:'ar',af:'af',sq:'sq',am:'am',hy:'hy',az:'az',eu:'eu',be:'be',bn:'bn',bs:'bs',bg:'bg',ca:'ca',zh:'zh-CN','zh-cn':'zh-CN','zh-tw':'zh-TW','zh-hk':'zh-TW',hr:'hr',cs:'cs',da:'da',et:'et',fi:'fi',ka:'ka',el:'el',gu:'gu',ht:'ht',ha:'ha',he:'iw',hi:'hi',hu:'hu',is:'is',id:'id',ga:'ga',ja:'ja',jv:'jw',kn:'kn',kk:'kk',km:'km',ko:'ko',ky:'ky',lo:'lo',lv:'lv',lt:'lt',mk:'mk',ms:'ms',ml:'ml',mn:'mn',ne:'ne',no:'no',fa:'fa',pl:'pl',pa:'pa',ro:'ro',ru:'ru',sr:'sr',sk:'sk',sl:'sl',so:'so',sv:'sv',tl:'tl',tg:'tg',ta:'ta',te:'te',th:'th',tr:'tr',uk:'uk',ur:'ur',uz:'uz',vi:'vi',cy:'cy',yi:'yi',zu:'zu',fil:'tl',la:'la'
  };

  let activeLanguage = DEFAULT_LANGUAGE;
  let initialized = false;
  let googleReady = null;
  let saveChain = Promise.resolve();
  let reconcileTimer = null;
  let syncTimer = null;
  let observer = null;
  let lastBackendLanguage = null;

  function normalize(value) {
    if (!value) return DEFAULT_LANGUAGE;
    const v = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (!v) return DEFAULT_LANGUAGE;
    if (['zh-cn','zh-sg','zh-hans'].includes(v)) return 'zh-CN';
    if (['zh-tw','zh-hk','zh-mo','zh-hant'].includes(v)) return 'zh-TW';
    if (v === 'pt-br') return 'pt';
    if (v === 'he-il') return 'he';
    if (v === 'fil') return 'tl';
    return v.split('-')[0];
  }

  function googleCode(language) {
    const n = normalize(language);
    return GOOGLE_CODES[n] || n;
  }

  function getToken() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || localStorage.getItem('authToken') ||
        sessionStorage.getItem('jwtToken') || sessionStorage.getItem('token') || sessionStorage.getItem('authToken') || '';
    } catch (_) { return ''; }
  }

  function isAuthenticated() { return !!getToken(); }

  function localLanguage() {
    try { return normalize(localStorage.getItem(LANGUAGE_KEY)); } catch (_) { return DEFAULT_LANGUAGE; }
  }

  function saveLocal(language) {
    try { localStorage.setItem(LANGUAGE_KEY, normalize(language)); } catch (_) {}
  }

  function setDocumentLanguage(language) {
    const lang = normalize(language);
    document.documentElement.lang = lang;
    document.documentElement.dir = ['ar','fa','he','ur'].includes(lang) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = lang;
  }

  function installSilentStyles() {
    if (!document.head || document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = '#bithhash-google-translate{position:fixed!important;left:-10000px!important;top:-10000px!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;z-index:-1!important}.goog-te-banner-frame,.goog-te-banner-frame.skiptranslate,.goog-te-balloon-frame,#goog-gt-tt,.goog-te-gadget,.goog-logo-link,.goog-te-gadget-icon,iframe.goog-te-menu-frame{display:none!important;visibility:hidden!important}.goog-text-highlight{background:transparent!important;box-shadow:none!important}body{top:0!important}html.bithhash-i18n-boot body{visibility:hidden!important}html.bithhash-i18n-ready body{visibility:visible!important}';
    document.head.appendChild(style);
  }

  function hideUntilReady() {
    installSilentStyles();
    document.documentElement.classList.add('bithhash-i18n-boot');
    document.documentElement.classList.remove('bithhash-i18n-ready');
  }

  function reveal() {
    document.documentElement.classList.remove('bithhash-i18n-boot');
    document.documentElement.classList.add('bithhash-i18n-ready');
  }

  function ensureMount() {
    if (document.getElementById(GOOGLE_MOUNT_ID)) return;
    const mount = document.createElement('div');
    mount.id = GOOGLE_MOUNT_ID;
    mount.setAttribute('aria-hidden', 'true');
    (document.body || document.documentElement).appendChild(mount);
  }

  function setTranslateCookie(language) {
    const target = googleCode(language);
    const base = location.protocol === 'https:' ? 'https://' : 'http://';
    try {
      if (target === 'en') {
        document.cookie = 'googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
        document.cookie = 'googtrans=; path=/; domain=' + location.hostname + '; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
      } else {
        document.cookie = 'googtrans=' + encodeURIComponent('/en/' + target) + '; path=/; max-age=31536000; SameSite=Lax';
      }
    } catch (_) {}
  }

  function googleSelect() { return document.querySelector('.goog-te-combo'); }

  function chooseGoogleLanguage(language) {
    const target = googleCode(language);
    const select = googleSelect();
    if (!select) return false;
    const option = Array.from(select.options || []).find(o => String(o.value).toLowerCase() === String(target).toLowerCase());
    if (!option) return false;
    if (select.value !== option.value) {
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }

  function loadGoogle() {
    if (googleReady) return googleReady;
    googleReady = new Promise(resolve => {
      installSilentStyles();
      ensureMount();
      let finished = false;
      const finish = () => { if (!finished) { finished = true; resolve(); } };

      window.googleTranslateElementInit = function () {
        try {
          if (window.google?.translate?.TranslateElement) {
            new window.google.translate.TranslateElement({ pageLanguage:'en', autoDisplay:false, multilanguagePage:true }, GOOGLE_MOUNT_ID);
          }
        } catch (_) {}
        setTimeout(finish, 350);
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
        script.onerror = finish;
        (document.head || document.documentElement).appendChild(script);
      }

      const started = Date.now();
      const poll = setInterval(() => {
        if (window.google?.translate?.TranslateElement) {
          clearInterval(poll);
          window.googleTranslateElementInit();
        } else if (Date.now() - started > BOOT_TIMEOUT) {
          clearInterval(poll);
          finish();
        }
      }, 100);
    });
    return googleReady;
  }

  async function waitForGoogleSelect(timeout = 6000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (googleSelect()) return true;
      await new Promise(resolve => setTimeout(resolve, 75));
    }
    return false;
  }

  function extractLanguage(body) {
    const values = [
      body?.language, body?.locale, body?.languageCode, body?.preferredLanguage,
      body?.preferences?.language, body?.preferences?.locale,
      body?.data?.language, body?.data?.locale, body?.data?.preferences?.language,
      body?.user?.language, body?.user?.locale, body?.user?.preferences?.language,
      body?.settings?.language, body?.settings?.locale
    ];
    const found = values.find(v => typeof v === 'string' && v.trim());
    return found ? normalize(found) : null;
  }

  async function readBackendLanguage() {
    const token = getToken();
    if (!token) return null;
    try {
      const response = await fetch(PREFS_URL + '?_=' + Date.now(), {
        method: 'GET',
        headers: { Authorization:'Bearer ' + token, Accept:'application/json', 'Cache-Control':'no-cache' },
        credentials: 'include',
        cache: 'no-store'
      });
      if (!response.ok) return null;
      return extractLanguage(await response.json());
    } catch (_) { return null; }
  }

  async function readBackendLanguageWithRetry() {
    for (const delay of PREF_RETRY_DELAYS) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      const language = await readBackendLanguage();
      if (language) return language;
    }
    return null;
  }

  function saveBackendLanguage(language) {
    const token = getToken();
    if (!token) return Promise.resolve(false);
    const normalized = normalize(language);
    const payload = JSON.stringify({ language: normalized });

    saveChain = saveChain.catch(() => false).then(async () => {
      try {
        let response = await fetch(PREFS_URL, {
          method:'PATCH',
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,Accept:'application/json'},
          credentials:'include', cache:'no-store', body:payload
        });
        if (response.status === 404 || response.status === 405) {
          response = await fetch(PREFS_URL, {
            method:'PUT',
            headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,Accept:'application/json'},
            credentials:'include', cache:'no-store', body:payload
          });
        }
        if (response.ok) lastBackendLanguage = normalized;
        return response.ok;
      } catch (_) { return false; }
    });
    return saveChain;
  }

  function controlValue(element) {
    if (!element) return null;
    return element.dataset.code || element.dataset.language || element.dataset.lang || element.dataset.languageCode ||
      (element.tagName === 'SELECT' ? element.value : null) || element.getAttribute('value');
  }

  function syncControls(language) {
    const lang = normalize(language);
    document.querySelectorAll('select[id*="language" i],select[name*="language" i],select[id*="locale" i],select[name*="locale" i]').forEach(select => {
      const option = Array.from(select.options || []).find(o => normalize(o.value) === lang);
      if (option && select.value !== option.value) select.value = option.value;
    });
    document.querySelectorAll('[data-language],[data-lang],[data-language-code],[data-code]').forEach(element => {
      const value = controlValue(element);
      if (!value) return;
      const active = normalize(value) === lang;
      element.classList.toggle('active', active);
      element.classList.toggle('selected', active);
      element.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function bindControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang],[data-language-code],[data-code]').forEach(element => {
      if (element.dataset.bithhashLanguageBound === '1') return;
      const id = String(element.id || '').toLowerCase();
      const name = String(element.name || '').toLowerCase();
      const isLanguage = id.includes('language') || id.includes('locale') || name.includes('language') || name.includes('locale') ||
        element.hasAttribute('data-language') || element.hasAttribute('data-lang') || element.hasAttribute('data-language-code');
      if (!isLanguage) return;
      element.dataset.bithhashLanguageBound = '1';
      element.addEventListener('change', () => {
        const value = controlValue(element);
        if (value) setLanguage(value);
      }, true);
    });

    const list = document.getElementById('language-list');
    if (list && list.dataset.bithhashLanguageBound !== '1') {
      list.dataset.bithhashLanguageBound = '1';
      list.addEventListener('click', event => {
        const item = event.target.closest('.dropdown-item,[data-code],[data-language],[data-lang],[data-language-code]');
        if (!item || !list.contains(item)) return;
        const value = controlValue(item);
        if (value) setLanguage(value);
      }, true);
    }
  }

  async function applyLanguage(language, options = {}) {
    const lang = normalize(language);
    activeLanguage = lang;
    saveLocal(lang);
    setDocumentLanguage(lang);
    syncControls(lang);
    setTranslateCookie(lang);

    if (lang === DEFAULT_LANGUAGE) {
      reveal();
      return true;
    }

    await loadGoogle();
    const ready = await waitForGoogleSelect();
    if (ready) {
      chooseGoogleLanguage(lang);
      await new Promise(resolve => setTimeout(resolve, 250));
      chooseGoogleLanguage(lang);
    }

    if (!options.keepHidden) reveal();
    return ready;
  }

  async function setLanguage(language) {
    const lang = normalize(language);
    if (!lang) return;

    activeLanguage = lang;
    saveLocal(lang);
    setDocumentLanguage(lang);
    syncControls(lang);

    /* Persist first, then translate silently. Never make the UI wait for the database write. */
    saveBackendLanguage(lang).catch(() => {});
    await applyLanguage(lang);

    window.dispatchEvent(new CustomEvent('bithhash:languagechange', { detail:{ language:lang } }));
    window.dispatchEvent(new CustomEvent('languagechange', { detail:{ language:lang } }));
  }

  async function reconcileFromBackend() {
    if (!isAuthenticated()) return null;
    const language = await readBackendLanguage();
    if (!language) return null;
    lastBackendLanguage = language;
    if (language !== activeLanguage) await applyLanguage(language);
    else syncControls(language);
    return language;
  }

  function scheduleReconcile() {
    if (reconcileTimer) return;
    reconcileTimer = setTimeout(() => {
      reconcileTimer = null;
      bindControls();
      syncControls(activeLanguage);
      if (activeLanguage !== DEFAULT_LANGUAGE) {
        chooseGoogleLanguage(activeLanguage);
      }
    }, 250);
  }

  function observeDom() {
    if (!window.MutationObserver || !document.documentElement || observer) return;
    observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList' && record.addedNodes.length) {
          scheduleReconcile();
          return;
        }
      }
    });
    observer.observe(document.documentElement, { childList:true, subtree:true });
  }

  function startAccountSync() {
    if (syncTimer) return;
    syncTimer = setInterval(async () => {
      if (!document.hidden && isAuthenticated()) await reconcileFromBackend();
    }, SYNC_INTERVAL);

    window.addEventListener('focus', () => { reconcileFromBackend().catch(() => {}); });
    window.addEventListener('pageshow', () => { reconcileFromBackend().catch(() => {}); });
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    hideUntilReady();
    bindControls();

    let backendLanguage = null;
    if (isAuthenticated()) {
      backendLanguage = await readBackendLanguageWithRetry();
    }

    /* Authenticated account preference always wins over browser cache. */
    const initialLanguage = backendLanguage || (isAuthenticated() ? localLanguage() : DEFAULT_LANGUAGE);
    lastBackendLanguage = backendLanguage || null;
    await applyLanguage(initialLanguage, { keepHidden:true });
    observeDom();
    startAccountSync();
    reveal();

    /* If the auth token appears shortly after page boot, immediately hydrate from the account. */
    if (!backendLanguage && !isAuthenticated()) {
      setTimeout(() => reconcileFromBackend().catch(() => {}), 1500);
    }
  }

  window.BithHashI18n = {
    initialize,
    setLanguage,
    getLanguage: () => activeLanguage || localLanguage(),
    refreshFromBackend: reconcileFromBackend
  };

  try { hideUntilReady(); } catch (_) {}
  setTimeout(() => initialize().catch(() => reveal()), 0);
})();
