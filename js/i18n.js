/* BitHash background translation runtime. Google Translate is mounted off-screen and never shown. */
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
  const READY_TIMEOUT = 4500;
  const GOOGLE_CODES = {
    en:'en',es:'es',fr:'fr',de:'de',it:'it',pt:'pt',nl:'nl',sw:'sw',ar:'ar',af:'af',sq:'sq',am:'am',hy:'hy',az:'az',eu:'eu',be:'be',bn:'bn',bs:'bs',bg:'bg',ca:'ca',zh:'zh-CN','zh-cn':'zh-CN','zh-tw':'zh-TW',hr:'hr',cs:'cs',da:'da',et:'et',fi:'fi',ka:'ka',el:'el',gu:'gu',ht:'ht',ha:'ha',he:'iw',hi:'hi',hu:'hu',is:'is',id:'id',ga:'ga',ja:'ja',jv:'jw',kn:'kn',kk:'kk',km:'km',ko:'ko',ky:'ky',lo:'lo',lv:'lv',lt:'lt',mk:'mk',ms:'ms',ml:'ml',mn:'mn',ne:'ne',no:'no',fa:'fa',pl:'pl',pa:'pa',ro:'ro',ru:'ru',sr:'sr',sk:'sk',sl:'sl',so:'so',sv:'sv',tl:'tl',tg:'tg',ta:'ta',te:'te',th:'th',tr:'tr',uk:'uk',ur:'ur',uz:'uz',vi:'vi',cy:'cy',yi:'yi',zu:'zu',fil:'tl',la:'la'
  };
  let activeLanguage = null;
  let applying = false;
  let backendSaveInFlight = null;
  let revealTimer = null;
  let bindTimer = null;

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
  function googleCode(language) { const n = normalize(language); return GOOGLE_CODES[n] || n; }
  function token() { try { return localStorage.getItem('jwtToken') || localStorage.getItem('token') || ''; } catch (_) { return ''; } }
  function getLocalLanguage() { try { return normalize(localStorage.getItem(LANGUAGE_KEY)); } catch (_) { return DEFAULT; } }
  function saveLocal(language) { try { localStorage.setItem(LANGUAGE_KEY, normalize(language)); } catch (_) {} }
  function getPending() {
    try {
      const item = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
      if (!item || !item.language) return null;
      if (Date.now() - Number(item.at || 0) > 10 * 60 * 1000) { localStorage.removeItem(PENDING_KEY); return null; }
      return normalize(item.language);
    } catch (_) { return null; }
  }
  function markPending(language) { try { localStorage.setItem(PENDING_KEY, JSON.stringify({ language: normalize(language), at: Date.now() })); } catch (_) {} }
  function clearPending() { try { localStorage.removeItem(PENDING_KEY); } catch (_) {} }
  function setDocumentLanguage(language) {
    const lang = normalize(language);
    document.documentElement.lang = lang;
    document.documentElement.dir = ['ar','fa','he','ur'].includes(lang) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = lang;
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
  function installInvisibleGoogleUi() {
    if (!document.head || document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = '#bithhash-google-translate{position:fixed!important;left:-10000px!important;top:-10000px!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;z-index:-1!important}.goog-te-banner-frame,.goog-te-banner-frame.skiptranslate{display:none!important;visibility:hidden!important;height:0!important}.goog-te-balloon-frame,#goog-gt-tt{display:none!important;visibility:hidden!important}.goog-te-gadget,.goog-te-gadget-simple{display:none!important}.goog-logo-link,.goog-te-gadget-icon{display:none!important}body{top:0!important;position:static!important}html{top:0!important}iframe.goog-te-menu-frame{display:none!important;visibility:hidden!important}html.bithhash-translation-pending body{visibility:hidden!important}html.bithhash-translation-ready body{visibility:visible!important}';
    document.head.appendChild(style);
  }
  function setPendingVisual(pending) {
    installInvisibleGoogleUi();
    document.documentElement.classList.toggle('bithhash-translation-pending', !!pending);
    document.documentElement.classList.toggle('bithhash-translation-ready', !pending);
  }
  function reveal() {
    if (revealTimer) clearTimeout(revealTimer);
    revealTimer = null;
    setPendingVisual(false);
  }
  function ensureMount() {
    if (document.getElementById(MOUNT_ID)) return;
    const mount = document.createElement('div');
    mount.id = MOUNT_ID;
    mount.setAttribute('aria-hidden', 'true');
    mount.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
    (document.body || document.documentElement).appendChild(mount);
  }
  function selectGoogleLanguage(language) {
    const target = googleCode(language);
    const select = document.querySelector('.goog-te-combo');
    if (!select) return false;
    const option = Array.from(select.options || []).find(function (o) { return String(o.value).toLowerCase() === String(target).toLowerCase(); });
    if (!option) return false;
    if (select.value !== option.value) { select.value = option.value; select.dispatchEvent(new Event('change', { bubbles: true })); }
    return true;
  }
  function applyGoogleLanguage(language) { const lang = normalize(language); if (lang === DEFAULT) return true; if (selectGoogleLanguage(lang)) { reveal(); return true; } return false; }
  function loadGoogle(language) {
    const lang = normalize(language);
    if (lang === DEFAULT) { reveal(); return; }
    ensureMount();
    window.googleTranslateElementInit = function () {
      try {
        if (window.google && window.google.translate && window.google.translate.TranslateElement) {
          new window.google.translate.TranslateElement({ pageLanguage:'en', autoDisplay:false, multilanguagePage:true }, MOUNT_ID);
        }
      } catch (_) {}
      applyGoogleLanguage(lang);
    };
    if (window.google && window.google.translate && window.google.translate.TranslateElement) { window.googleTranslateElementInit(); return; }
    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      script.onerror = reveal;
      document.head.appendChild(script);
    }
    let attempts = 0;
    const timer = setInterval(function () { attempts += 1; if (applyGoogleLanguage(lang) || attempts >= 18) { clearInterval(timer); reveal(); } }, 250);
  }
  async function readBackendLanguage() {
    const t = token(); if (!t) return null;
    const headers = { Authorization:'Bearer ' + t, Accept:'application/json' };
    for (const url of [API + '/api/users/preferences', API + '/api/users/settings']) {
      try {
        const response = await fetch(url, { method:'GET', headers:headers, credentials:'include', cache:'no-store' });
        if (!response.ok) continue;
        const body = await response.json();
        const values = [body?.language,body?.locale,body?.languageCode,body?.preferredLanguage,body?.preferences?.language,body?.preferences?.locale,body?.data?.language,body?.data?.locale,body?.data?.preferences?.language,body?.user?.language,body?.user?.locale,body?.user?.preferences?.language,body?.settings?.language,body?.settings?.locale];
        const found = values.find(function (v) { return typeof v === 'string' && v.trim(); });
        if (found) return normalize(found);
      } catch (_) {}
    }
    return null;
  }
  async function saveBackendLanguage(language) {
    const t = token(); if (!t) return false;
    const lang = normalize(language);
    const headers = { 'Content-Type':'application/json', Authorization:'Bearer ' + t, Accept:'application/json' };
    for (const pair of [['PATCH',API + '/api/users/preferences'],['PUT',API + '/api/users/preferences'],['PATCH',API + '/api/users/settings'],['PUT',API + '/api/users/settings']]) {
      try {
        const response = await fetch(pair[1], { method:pair[0], headers:headers, credentials:'include', cache:'no-store', body:JSON.stringify({ language:lang }) });
        if (response.ok) { clearPending(); return true; }
        if (response.status === 401 || response.status === 403) break;
      } catch (_) {}
    }
    return false;
  }
  function bindLanguageControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang],[data-language-code]').forEach(function (element) {
      if (element.dataset.bithhashI18nBound === '1') return;
      const id = String(element.id || '').toLowerCase(), name = String(element.name || '').toLowerCase();
      const isLanguage = id.includes('language') || id.includes('locale') || name.includes('language') || name.includes('locale') || element.dataset.language || element.dataset.lang || element.dataset.languageCode;
      if (!isLanguage) return;
      element.dataset.bithhashI18nBound = '1';
      element.addEventListener('change', function () {
        const value = element.dataset.language || element.dataset.lang || element.dataset.languageCode || (element.tagName === 'SELECT' ? element.value : null);
        if (value) setLanguage(value);
      });
    });
  }
  function scheduleBinding() { bindLanguageControls(); if (bindTimer) clearTimeout(bindTimer); bindTimer = setTimeout(bindLanguageControls, 400); }
  async function setLanguage(value, options) {
    options = options || {};
    const lang = normalize(value);
    if (!lang || applying) return;
    applying = true;
    saveLocal(lang); markPending(lang); setDocumentLanguage(lang); setGoogleCookie(lang);
    if (lang === DEFAULT) {
      setPendingVisual(true); clearPending(); window.setTimeout(function () { window.location.reload(); }, 20); return;
    }
    setPendingVisual(true); loadGoogle(lang); applyGoogleLanguage(lang);
    window.dispatchEvent(new CustomEvent('bithhash:languagechange', { detail:{ language:lang } }));
    if (!backendSaveInFlight) backendSaveInFlight = saveBackendLanguage(lang).finally(function () { backendSaveInFlight = null; });
    await backendSaveInFlight;
    if (options.reload === true) window.setTimeout(function () { window.location.reload(); }, 50); else reveal();
    applying = false;
  }
  async function initialize() {
    installInvisibleGoogleUi(); scheduleBinding();
    const pending = getPending(), local = getLocalLanguage(), immediate = pending || local || DEFAULT;
    activeLanguage = normalize(immediate); setDocumentLanguage(activeLanguage);
    if (activeLanguage === DEFAULT) { setGoogleCookie(DEFAULT); reveal(); }
    else { setPendingVisual(true); loadGoogle(activeLanguage); revealTimer = setTimeout(reveal, READY_TIMEOUT); }
    const backend = await readBackendLanguage();
    if (backend && backend !== activeLanguage) {
      activeLanguage = normalize(backend); saveLocal(activeLanguage); setDocumentLanguage(activeLanguage); setGoogleCookie(activeLanguage);
      if (activeLanguage === DEFAULT) { setPendingVisual(true); window.setTimeout(function () { window.location.reload(); }, 20); return; }
      setPendingVisual(true); loadGoogle(activeLanguage); revealTimer = setTimeout(reveal, READY_TIMEOUT);
    }
    if (pending && backend && pending === backend) clearPending();
  }
  window.BithHashI18n = { initialize:initialize, setLanguage:setLanguage, getLanguage:function () { return activeLanguage || getLocalLanguage(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once:true }); else initialize();
})();
