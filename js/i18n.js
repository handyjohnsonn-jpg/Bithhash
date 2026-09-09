/* BitHash global language runtime. Backend preference is authoritative for authenticated users. Translation is silent and never shows a translation UI. */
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
  const INIT_TIMEOUT = 6000;
  const GOOGLE_CODES = {
    en:'en',es:'es',fr:'fr',de:'de',it:'it',pt:'pt',nl:'nl',sw:'sw',ar:'ar',af:'af',sq:'sq',am:'am',hy:'hy',az:'az',eu:'eu',be:'be',bn:'bn',bs:'bs',bg:'bg',ca:'ca',zh:'zh-CN','zh-cn':'zh-CN','zh-tw':'zh-TW',hr:'hr',cs:'cs',da:'da',et:'et',fi:'fi',ka:'ka',el:'el',gu:'gu',ht:'ht',ha:'ha',he:'iw',hi:'hi',hu:'hu',is:'is',id:'id',ga:'ga',ja:'ja',jv:'jw',kn:'kn',kk:'kk',km:'km',ko:'ko',ky:'ky',lo:'lo',lv:'lv',lt:'lt',mk:'mk',ms:'ms',ml:'ml',mn:'mn',ne:'ne',no:'no',fa:'fa',pl:'pl',pa:'pa',ro:'ro',ru:'ru',sr:'sr',sk:'sk',sl:'sl',so:'so',sv:'sv',tl:'tl',tg:'tg',ta:'ta',te:'te',th:'th',tr:'tr',uk:'uk',ur:'ur',uz:'uz',vi:'vi',cy:'cy',yi:'yi',zu:'zu',fil:'tl',la:'la'
  };

  let activeLanguage = DEFAULT_LANGUAGE;
  let googleReady = null;
  let savePromise = Promise.resolve(false);
  let initialized = false;
  let reconcileTimer = null;
  let mutationObserver = null;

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

  function googleCode(language) { return GOOGLE_CODES[normalize(language)] || normalize(language); }

  function token() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || localStorage.getItem('authToken') || '';
    } catch (_) { return ''; }
  }

  function getLocalLanguage() {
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

  function installInvisibleUi() {
    if (!document.head || document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = [
      '#' + GOOGLE_MOUNT_ID + '{position:fixed!important;left:-10000px!important;top:-10000px!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;z-index:-1!important}',
      '.goog-te-banner-frame,.goog-te-banner-frame.skiptranslate{display:none!important;visibility:hidden!important;height:0!important}',
      '.goog-te-balloon-frame,#goog-gt-tt{display:none!important;visibility:hidden!important}',
      '.goog-te-gadget,.goog-te-gadget-simple,.goog-logo-link,.goog-te-gadget-icon{display:none!important}',
      'body{top:0!important;position:static!important}',
      'html{top:0!important}',
      'iframe.goog-te-menu-frame{display:none!important;visibility:hidden!important}',
      'html.bithhash-i18n-boot body{visibility:hidden!important}',
      'html.bithhash-i18n-ready body{visibility:visible!important}'
    ].join('');
    document.head.appendChild(style);
  }

  function hideUntilReady() {
    installInvisibleUi();
    document.documentElement.classList.remove('bithhash-i18n-ready');
    document.documentElement.classList.add('bithhash-i18n-boot');
  }

  function revealPage() {
    document.documentElement.classList.remove('bithhash-i18n-boot');
    document.documentElement.classList.add('bithhash-i18n-ready');
  }

  function ensureMount() {
    if (document.getElementById(GOOGLE_MOUNT_ID)) return;
    const mount = document.createElement('div');
    mount.id = GOOGLE_MOUNT_ID;
    mount.setAttribute('aria-hidden', 'true');
    mount.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
    (document.body || document.documentElement).appendChild(mount);
  }

  function setGoogleCookie(language) {
    const target = googleCode(language);
    const base = '/en/' + target;
    if (target === 'en') {
      document.cookie = 'googtrans=; path=/; max-age=0; SameSite=Lax';
      document.cookie = 'googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    } else {
      document.cookie = 'googtrans=' + encodeURIComponent(base) + '; path=/; max-age=' + (365 * 86400) + '; SameSite=Lax';
    }
  }

  function findGoogleSelect() { return document.querySelector('.goog-te-combo'); }

  function selectGoogleLanguage(language) {
    const target = googleCode(language);
    const select = findGoogleSelect();
    if (!select) return false;
    const option = Array.from(select.options || []).find(function (item) {
      return String(item.value).toLowerCase() === String(target).toLowerCase();
    });
    if (!option) return false;
    if (select.value !== option.value) select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles:true }));
    return true;
  }

  function loadGoogleEngine() {
    if (googleReady) return googleReady;
    googleReady = new Promise(function (resolve) {
      installInvisibleUi();
      ensureMount();
      let finished = false;
      function done() { if (!finished) { finished = true; resolve(); } }
      window.googleTranslateElementInit = function () {
        try {
          if (window.google && window.google.translate && window.google.translate.TranslateElement) {
            new window.google.translate.TranslateElement({ pageLanguage:'en', autoDisplay:false, multilanguagePage:true }, GOOGLE_MOUNT_ID);
          }
        } catch (_) {}
        window.setTimeout(done, 100);
      };
      if (window.google && window.google.translate && window.google.translate.TranslateElement) {
        window.googleTranslateElementInit();
        return;
      }
      let script = document.getElementById(GOOGLE_SCRIPT_ID);
      if (!script) {
        script = document.createElement('script');
        script.id = GOOGLE_SCRIPT_ID;
        script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
        script.async = true;
        script.onload = function () { window.setTimeout(function () { if (findGoogleSelect()) done(); }, 100); };
        script.onerror = done;
        (document.head || document.documentElement).appendChild(script);
      }
      const started = Date.now();
      const poll = window.setInterval(function () {
        if (window.google && window.google.translate && window.google.translate.TranslateElement) {
          window.clearInterval(poll);
          window.googleTranslateElementInit();
        } else if (Date.now() - started > INIT_TIMEOUT) {
          window.clearInterval(poll);
          done();
        }
      }, 100);
    });
    return googleReady;
  }

  function waitForGoogleSelect(timeout) {
    return new Promise(function (resolve) {
      const started = Date.now();
      const poll = window.setInterval(function () {
        if (findGoogleSelect()) {
          window.clearInterval(poll); resolve(true);
        } else if (Date.now() - started >= timeout) {
          window.clearInterval(poll); resolve(false);
        }
      }, 50);
    });
  }

  async function readBackendLanguage() {
    const t = token();
    if (!t) return null;
    try {
      const response = await fetch(PREFS_URL, {
        method:'GET',
        headers:{ Authorization:'Bearer ' + t, Accept:'application/json' },
        credentials:'include', cache:'no-store'
      });
      if (!response.ok) return null;
      const body = await response.json();
      const values = [body?.language,body?.locale,body?.languageCode,body?.preferredLanguage,body?.preferences?.language,body?.preferences?.locale,body?.data?.language,body?.data?.locale,body?.data?.preferences?.language,body?.user?.language,body?.user?.locale,body?.user?.preferences?.language,body?.settings?.language,body?.settings?.locale];
      const found = values.find(function (value) { return typeof value === 'string' && value.trim(); });
      return found ? normalize(found) : null;
    } catch (_) { return null; }
  }

  async function saveBackendLanguage(language) {
    const t = token();
    if (!t) return false;
    const body = JSON.stringify({ language: normalize(language) });
    try {
      let response = await fetch(PREFS_URL, { method:'PATCH', headers:{'Content-Type':'application/json',Authorization:'Bearer '+t,Accept:'application/json'}, credentials:'include', cache:'no-store', body:body });
      if (response.status === 404 || response.status === 405) {
        response = await fetch(PREFS_URL, { method:'PUT', headers:{'Content-Type':'application/json',Authorization:'Bearer '+t,Accept:'application/json'}, credentials:'include', cache:'no-store', body:body });
      }
      return response.ok;
    } catch (_) { return false; }
  }

  function persistLanguage(language) {
    savePromise = savePromise.catch(function () { return false; }).then(function () { return saveBackendLanguage(language); });
    return savePromise;
  }

  function getLanguageFromElement(element) {
    if (!element) return null;
    return element.dataset.code || element.dataset.language || element.dataset.lang || element.dataset.languageCode || (element.tagName === 'SELECT' ? element.value : null) || element.getAttribute('value') || null;
  }

  function syncLanguageControls(language) {
    const lang = normalize(language);
    document.querySelectorAll('select[id*="language" i],select[name*="language" i],select[id*="locale" i],select[name*="locale" i]').forEach(function (select) {
      const wanted = Array.from(select.options || []).find(function (option) { return normalize(option.value) === lang; });
      if (wanted && select.value !== wanted.value) select.value = wanted.value;
    });
    document.querySelectorAll('[data-language],[data-lang],[data-language-code],[data-code]').forEach(function (element) {
      const value = getLanguageFromElement(element);
      if (!value) return;
      const active = normalize(value) === lang;
      element.classList.toggle('active', active);
      element.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function bindLanguageControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang],[data-language-code]').forEach(function (element) {
      if (element.dataset.bithhashI18nBound === '1') return;
      const id = String(element.id || '').toLowerCase();
      const name = String(element.name || '').toLowerCase();
      const isLanguageControl = id.includes('language') || id.includes('locale') || name.includes('language') || name.includes('locale') || element.hasAttribute('data-language') || element.hasAttribute('data-lang') || element.hasAttribute('data-language-code');
      if (!isLanguageControl) return;
      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('change', function () {
        const value = getLanguageFromElement(element);
        if (value) setLanguage(value);
      });
    });
    const languageList = document.getElementById('language-list');
    if (languageList && languageList.dataset.bithhashI18nClickBound !== '1') {
      languageList.dataset.bithhashI18nClickBound = '1';
      languageList.addEventListener('click', function (event) {
        const item = event.target.closest('.dropdown-item,[data-code],[data-language],[data-lang],[data-language-code]');
        if (!item || !languageList.contains(item)) return;
        const value = getLanguageFromElement(item);
        if (value) setLanguage(value);
      }, true);
    }
  }

  async function applyLanguage(language) {
    const lang = normalize(language);
    activeLanguage = lang;
    saveLocal(lang);
    setDocumentLanguage(lang);
    syncLanguageControls(lang);
    setGoogleCookie(lang);
    if (lang === DEFAULT_LANGUAGE) { revealPage(); return true; }
    await loadGoogleEngine();
    const found = await waitForGoogleSelect(4000);
    if (found) selectGoogleLanguage(lang);
    window.setTimeout(function () { if (activeLanguage === lang) selectGoogleLanguage(lang); }, 500);
    revealPage();
    return found;
  }

  async function setLanguage(value, options) {
    options = options || {};
    const lang = normalize(value);
    if (!lang) return;
    activeLanguage = lang;
    saveLocal(lang);
    setDocumentLanguage(lang);
    syncLanguageControls(lang);
    persistLanguage(lang).catch(function () {});
    await applyLanguage(lang);
    window.dispatchEvent(new CustomEvent('bithhash:languagechange', {detail:{language:lang}}));
    window.dispatchEvent(new CustomEvent('languagechange', {detail:{language:lang}}));
    if (options.reload === true) window.setTimeout(function () { window.location.reload(); }, 0);
  }

  function scheduleReconcile() {
    if (reconcileTimer) return;
    reconcileTimer = window.setTimeout(function () {
      reconcileTimer = null;
      if (activeLanguage !== DEFAULT_LANGUAGE) {
        bindLanguageControls();
        syncLanguageControls(activeLanguage);
        if (findGoogleSelect()) selectGoogleLanguage(activeLanguage);
      }
    }, 250);
  }

  function startObserver() {
    if (!window.MutationObserver || mutationObserver || !document.documentElement) return;
    mutationObserver = new MutationObserver(function (records) {
      let relevant = false;
      for (const record of records) {
        if (record.type === 'childList' && record.addedNodes.length) { relevant = true; break; }
        if (record.type === 'characterData') { relevant = true; break; }
      }
      if (relevant) scheduleReconcile();
    });
    mutationObserver.observe(document.documentElement, {childList:true,subtree:true,characterData:true});
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    hideUntilReady();
    bindLanguageControls();
    const authenticated = !!token();
    const localLanguage = getLocalLanguage();
    let backendPromise = Promise.resolve(null);
    if (authenticated) backendPromise = readBackendLanguage();
    let backendLanguage = null;
    if (authenticated) {
      backendLanguage = await Promise.race([backendPromise,new Promise(function(resolve){window.setTimeout(function(){resolve(null);},INIT_TIMEOUT);})]);
    }
    await applyLanguage(backendLanguage || localLanguage || DEFAULT_LANGUAGE);
    if (authenticated) {
      backendPromise.then(async function (lateLanguage) {
        if (lateLanguage && lateLanguage !== activeLanguage) {
          await applyLanguage(lateLanguage);
          window.dispatchEvent(new CustomEvent('bithhash:languagechange',{detail:{language:lateLanguage}}));
          window.dispatchEvent(new CustomEvent('languagechange',{detail:{language:lateLanguage}}));
        }
      }).catch(function () {});
    }
    startObserver();
    revealPage();
  }

  window.BithHashI18n = {
    initialize: initialize,
    setLanguage: setLanguage,
    getLanguage: function () { return activeLanguage || getLocalLanguage(); },
    refreshFromBackend: async function () {
      const backend = await readBackendLanguage();
      if (backend && backend !== activeLanguage) await applyLanguage(backend);
      return backend;
    }
  };

  try { hideUntilReady(); } catch (_) {}
  window.setTimeout(function () { initialize().catch(function () { revealPage(); }); }, 0);
})();
