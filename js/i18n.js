/* BitHash shared frontend language runtime */
(function () {
  'use strict';
  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API = 'https://bithash-backend-hz1a.onrender.com';
  const KEY = 'bithhash_language';
  const DEFAULT = 'en';
  const GOOGLE_COOKIE = 'googtrans';

  function lang(v) {
    if (!v) return DEFAULT;
    return String(v).trim().toLowerCase().replace('_','-').split('-')[0] || DEFAULT;
  }
  function token() {
    try { return localStorage.getItem('jwtToken') || localStorage.getItem('token') || ''; } catch (_) { return ''; }
  }
  function localLang() {
    try { return lang(localStorage.getItem(KEY)); } catch (_) { return DEFAULT; }
  }
  function saveLocal(v) { try { localStorage.setItem(KEY, lang(v)); } catch (_) {} }
  function cookie(name) {
    const p = name + '=';
    const x = document.cookie.split(';').map(x => x.trim()).find(x => x.indexOf(p) === 0);
    return x ? decodeURIComponent(x.slice(p.length)) : '';
  }
  function setCookie(name, value) {
    const c = name + '=' + encodeURIComponent(value) + '; path=/; max-age=31536000; SameSite=Lax';
    document.cookie = c;
  }
  function setGoogle(v) {
    const l = lang(v);
    if (l === DEFAULT) {
      document.cookie = GOOGLE_COOKIE + '=; path=/; max-age=0; SameSite=Lax';
    } else {
      setCookie(GOOGLE_COOKIE, '/en/' + l);
    }
  }

  async function readBackendLanguage() {
    const t = token();
    if (!t) return null;
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json' };
    const urls = [API + '/api/users/preferences', API + '/api/users/settings'];
    for (const url of urls) {
      try {
        const r = await fetch(url, { headers, credentials: 'include' });
        if (!r.ok) continue;
        const b = await r.json();
        const values = [
          b?.language, b?.locale, b?.languageCode, b?.preferredLanguage,
          b?.preferences?.language, b?.preferences?.locale,
          b?.data?.language, b?.data?.locale, b?.data?.preferences?.language,
          b?.user?.language, b?.user?.preferences?.language
        ];
        const found = values.find(v => typeof v === 'string' && v.trim());
        if (found) return lang(found);
      } catch (_) {}
    }
    return null;
  }

  async function saveBackendLanguage(v) {
    const t = token();
    if (!t) return false;
    const l = lang(v);
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t, Accept: 'application/json' };
    let ok = false;
    try {
      const r = await fetch(API + '/api/users/preferences', {
        method: 'PATCH', headers, credentials: 'include', body: JSON.stringify({ language: l })
      });
      ok = r.ok;
    } catch (_) {}
    try {
      const r = await fetch(API + '/api/users/settings', {
        method: 'PUT', headers, credentials: 'include', body: JSON.stringify({ language: l })
      });
      ok = r.ok || ok;
    } catch (_) {}
    return ok;
  }

  function documentLanguage(v) {
    const l = lang(v);
    document.documentElement.lang = l;
    document.documentElement.dataset.bithhashLanguage = l;
  }

  function ensureMount() {
    if (document.getElementById('bithhash-google-translate')) return;
    const m = document.createElement('div');
    m.id = 'bithhash-google-translate';
    m.setAttribute('aria-hidden','true');
    m.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
    (document.body || document.documentElement).appendChild(m);
  }

  function hideGoogleUI() {
    if (document.getElementById('bithhash-i18n-style')) return;
    const s = document.createElement('style');
    s.id = 'bithhash-i18n-style';
    s.textContent = '.goog-te-banner-frame.skiptranslate{display:none!important}body{top:0!important}.goog-te-balloon-frame{display:none!important}#goog-gt-tt{display:none!important}.goog-te-gadget{font-size:0!important}.goog-logo-link{display:none!important}.goog-te-gadget-icon{display:none!important}iframe.goog-te-menu-frame{z-index:2147483647!important}';
    document.head.appendChild(s);
  }

  function loadGoogle() {
    if (window.google?.translate) {
      try { new google.translate.TranslateElement({ pageLanguage:'en', autoDisplay:false, multilanguagePage:true }, 'bithhash-google-translate'); } catch (_) {}
      return;
    }
    if (document.getElementById('bithhash-google-translate-script')) return;
    window.googleTranslateElementInit = function () {
      try { new google.translate.TranslateElement({ pageLanguage:'en', autoDisplay:false, multilanguagePage:true }, 'bithhash-google-translate'); } catch (_) {}
    };
    const s = document.createElement('script');
    s.id = 'bithhash-google-translate-script';
    s.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    s.async = true;
    document.head.appendChild(s);
  }

  async function setLanguage(v, options) {
    const l = lang(v), o = options || {};
    saveLocal(l);
    documentLanguage(l);
    setGoogle(l);
    await saveBackendLanguage(l);
    if (o.reload !== false) location.reload();
  }

  function extractControlLanguage(el) {
    return el?.dataset?.language || el?.dataset?.lang || (el?.tagName === 'SELECT' ? el.value : null);
  }

  function bindControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang]').forEach(el => {
      const id = String(el.id || '').toLowerCase(), name = String(el.name || '').toLowerCase();
      const hasLanguage = id.includes('language') || id.includes('locale') || name.includes('language') || name.includes('locale') || el.dataset.language || el.dataset.lang;
      if (!hasLanguage || el.dataset.bithhashI18nBound === '1') return;
      el.dataset.bithhashI18nBound = '1';
      el.addEventListener('change', () => { const l = extractControlLanguage(el); if (l) setLanguage(l); });
      el.addEventListener('click', () => { const l = extractControlLanguage(el); if (l) setLanguage(l); });
    });

    // Account Settings uses custom language dropdown items rather than a SELECT.
    document.querySelectorAll('#language-list .dropdown-item').forEach(el => {
      if (el.dataset.bithhashI18nBound === '1') return;
      el.dataset.bithhashI18nBound = '1';
      el.addEventListener('click', () => { if (el.dataset.code) setLanguage(el.dataset.code); });
    });
  }

  async function initialize() {
    hideGoogleUI();
    ensureMount();
    const backend = await readBackendLanguage();
    const chosen = backend || localLang() || DEFAULT;
    saveLocal(chosen);
    documentLanguage(chosen);
    const expected = chosen === DEFAULT ? '' : '/en/' + chosen;
    const current = cookie(GOOGLE_COOKIE);
    if (current !== expected) {
      setGoogle(chosen);
      if (current && current !== expected) { location.reload(); return; }
    }
    if (chosen !== DEFAULT) loadGoogle();
    bindControls();
    const observer = new MutationObserver(bindControls);
    observer.observe(document.documentElement, { childList:true, subtree:true });
    setTimeout(bindControls, 500);
    setTimeout(bindControls, 2000);
  }

  window.BithHashI18n = { initialize, setLanguage, getLanguage: localLang };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once:true });
  else initialize();
})();
