(function () {
  'use strict';
  if (window.__BITHHASH_I18N_V2__) return;
  window.__BITHHASH_I18N_V2__ = true;

  const API_BASE = 'https://bithash-backend-hz1a.onrender.com';
  const PREFS_URL = API_BASE + '/api/users/preferences';
  const SETTINGS_URL = API_BASE + '/api/users/settings';
  const LANGUAGES_URL = API_BASE + '/api/settings/languages';
  const DEFAULT_LANGUAGE = 'en';
  const STORAGE_KEY = 'bithhash_language';
  const CACHE_PREFIX = 'bithhash:i18n:v7:';
  const CACHE_DB = 'bithhash-i18n-v7';
  const CACHE_STORE = 'translations';
  const GOOGLE_URL = 'https://translate.googleapis.com/translate_a/single';
  const MYMEMORY_URL = 'https://api.mymemory.translated.net/get';
  const RTL = new Set(['ar','fa','he','ur','ps','sd','ku']);
  const SKIP_TAGS = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','PRE','CODE','SVG','CANVAS','OPTION']);
  const ATTRS = ['placeholder','title','aria-label','alt'];
  const MAX_TEXT = 1800;
  const BOOT_TIMEOUT = 5500;

  let current = DEFAULT_LANGUAGE;
  let catalogs = Object.create(null);
  let languageList = null;
  let observer = null;
  let applying = false;
  let generation = 0;
  let dbPromise = null;
  const originals = new WeakMap();
  const attrOriginals = new WeakMap();
  const sourceKeys = new Map();

  function normalizeLanguage(value) {
    if (!value) return DEFAULT_LANGUAGE;
    const s = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (['zh','zh-cn','zh-sg','zh-hans'].includes(s)) return 'zh-CN';
    if (['zh-tw','zh-hk','zh-mo','zh-hant'].includes(s)) return 'zh-TW';
    if (s === 'pt-br') return 'pt';
    if (s === 'fil') return 'tl';
    return s.split('-')[0] || DEFAULT_LANGUAGE;
  }

  function token() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || localStorage.getItem('authToken') ||
        sessionStorage.getItem('jwtToken') || sessionStorage.getItem('token') || sessionStorage.getItem('authToken') || '';
    } catch (_) { return ''; }
  }
  function authenticated() { return !!token(); }
  function localLanguage() { try { return normalizeLanguage(localStorage.getItem(STORAGE_KEY)); } catch (_) { return DEFAULT_LANGUAGE; } }
  function setLocalLanguage(lang) { try { localStorage.setItem(STORAGE_KEY, normalizeLanguage(lang)); } catch (_) {} }

  function bootHide() {
    if (document.documentElement.classList.contains('bithhash-i18n-boot')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-boot-style';
    style.textContent = 'html.bithhash-i18n-boot body{visibility:hidden!important}html.bithhash-i18n-ready body{visibility:visible!important}html.bithhash-i18n-switch *,html.bithhash-i18n-switch *::before,html.bithhash-i18n-switch *::after{transition:none!important;animation:none!important}';
    (document.head || document.documentElement).appendChild(style);
    document.documentElement.classList.add('bithhash-i18n-boot');
  }
  function reveal() {
    document.documentElement.classList.remove('bithhash-i18n-boot');
    document.documentElement.classList.add('bithhash-i18n-ready');
  }
  bootHide();

  function setDocumentLanguage(lang) {
    const l = normalizeLanguage(lang);
    document.documentElement.lang = l;
    document.documentElement.dir = RTL.has(l) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = l;
  }

  async function request(url, options = {}, timeout = BOOT_TIMEOUT) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal, cache: 'no-store' });
      let body = null;
      try { body = await response.json(); } catch (_) {}
      return { response, body };
    } catch (_) { return { response: null, body: null }; }
    finally { clearTimeout(timer); }
  }

  function findLanguage(value, depth = 0) {
    if (depth > 7 || value == null) return null;
    if (typeof value === 'string') return normalizeLanguage(value);
    if (Array.isArray(value)) {
      for (const x of value) { const f = findLanguage(x, depth + 1); if (f) return f; }
      return null;
    }
    if (typeof value !== 'object') return null;
    for (const k of ['language','preferredLanguage','languageCode','locale','preferredLocale']) {
      if (typeof value[k] === 'string' && value[k].trim()) return normalizeLanguage(value[k]);
    }
    for (const k of ['preferences','data','user','settings','profile']) {
      if (value[k]) { const f = findLanguage(value[k], depth + 1); if (f) return f; }
    }
    return null;
  }

  async function getAccountLanguage() {
    const t = token();
    if (!t) return null;
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json' };
    for (const url of [PREFS_URL, SETTINGS_URL]) {
      const r = await request(url + '?_=' + Date.now(), { headers, credentials: 'include' });
      if (r.response?.ok) { const found = findLanguage(r.body); if (found) return found; }
    }
    return null;
  }

  async function saveAccountLanguage(lang) {
    const t = token();
    if (!t) return false;
    const l = normalizeLanguage(lang);
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json', 'Content-Type': 'application/json' };
    const attempts = [
      { url: PREFS_URL, body: { language: l } },
      { url: PREFS_URL, body: { preferredLanguage: l } },
      { url: PREFS_URL, body: { preferences: { language: l } } },
      { url: SETTINGS_URL, body: { language: l } }
    ];
    for (const a of attempts) {
      const r = await request(a.url, { method: 'PATCH', headers, credentials: 'include', body: JSON.stringify(a.body) });
      if (r.response?.ok) return true;
    }
    return false;
  }

  function flatten(obj, prefix = '', out = {}) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
    for (const [key, value] of Object.entries(obj)) {
      const full = prefix ? prefix + '.' + key : key;
      if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, full, out);
      else if (typeof value === 'string') out[full] = value;
    }
    return out;
  }

  async function loadCatalog(lang) {
    const l = normalizeLanguage(lang);
    if (catalogs[l]) return catalogs[l];
    try {
      const r = await fetch('/locales/' + encodeURIComponent(l) + '.json?v=20260910-1', { cache: 'force-cache' });
      if (r.ok) {
        const json = await r.json();
        catalogs[l] = flatten(json);
        return catalogs[l];
      }
    } catch (_) {}
    catalogs[l] = {};
    return catalogs[l];
  }

  function sourceOfText(node) {
    if (!originals.has(node)) originals.set(node, (node.nodeValue || '').replace(/\s+/g, ' ').trim());
    return originals.get(node);
  }
  function sourceOfAttr(el, attr) {
    let map = attrOriginals.get(el);
    if (!map) { map = {}; attrOriginals.set(el, map); }
    if (!(attr in map)) map[attr] = (el.getAttribute(attr) || '').replace(/\s+/g, ' ').trim();
    return map[attr];
  }
  function skip(el) {
    if (!el || SKIP_TAGS.has(el.tagName)) return true;
    if (el.hasAttribute('data-no-translate') || el.closest('[data-no-translate],[translate="no"]')) return true;
    if (el.getAttribute('translate') === 'no') return true;
    if (el.isContentEditable) return true;
    return false;
  }
  function dataLike(text) {
    const s = String(text || '').trim();
    return !s || /^(https?:\/\/|www\.)/i.test(s) || /^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(s) ||
      /^0x[a-f0-9]{8,}$/i.test(s) || /^[a-f0-9]{24,}$/i.test(s) || /^[\d\s.,:%+$€£¥₿()\/-]+$/.test(s);
  }

  function sourceKey(source) {
    if (sourceKeys.has(source)) return sourceKeys.get(source);
    let h = 2166136261;
    for (let i = 0; i < source.length; i++) { h ^= source.charCodeAt(i); h = Math.imul(h, 16777619); }
    const key = 'legacy.' + (h >>> 0).toString(36);
    sourceKeys.set(source, key);
    return key;
  }

  function keyForElement(el) { return el?.getAttribute('data-i18n') || null; }
  function interpolation(value, vars) {
    return String(value ?? '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, k) => vars && k in vars ? String(vars[k]) : '');
  }
  function catalogValue(key, lang) { return (catalogs[normalizeLanguage(lang)] || {})[key]; }

  function cachedValue(lang, source) {
    try { return localStorage.getItem(CACHE_PREFIX + normalizeLanguage(lang) + ':' + encodeURIComponent(source)); } catch (_) { return null; }
  }
  function cacheValue(lang, source, value) {
    try { localStorage.setItem(CACHE_PREFIX + normalizeLanguage(lang) + ':' + encodeURIComponent(source), value); } catch (_) {}
  }

  function openDB() {
    if (dbPromise || !window.indexedDB) return dbPromise;
    dbPromise = new Promise(resolve => {
      try {
        const r = indexedDB.open(CACHE_DB, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(CACHE_STORE)) r.result.createObjectStore(CACHE_STORE); };
        r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(null);
      } catch (_) { resolve(null); }
    });
    return dbPromise;
  }
  async function idbGet(lang, source) {
    const db = await openDB(); if (!db) return null;
    return new Promise(resolve => { try { const r = db.transaction(CACHE_STORE,'readonly').objectStore(CACHE_STORE).get(normalizeLanguage(lang)+'|'+source); r.onsuccess=()=>resolve(r.result||null); r.onerror=()=>resolve(null); } catch (_) { resolve(null); } });
  }
  async function idbSet(lang, source, value) {
    const db = await openDB(); if (!db) return;
    try { db.transaction(CACHE_STORE,'readwrite').objectStore(CACHE_STORE).put(value, normalizeLanguage(lang)+'|'+source); } catch (_) {}
  }

  async function machineTranslate(source, lang) {
    if (lang === DEFAULT_LANGUAGE) return source;
    const cached = cachedValue(lang, source) || await idbGet(lang, source);
    if (cached) return cached;
    try {
      const u = new URL(GOOGLE_URL); u.searchParams.set('client','gtx'); u.searchParams.set('sl','auto'); u.searchParams.set('tl',lang); u.searchParams.set('dt','t'); u.searchParams.set('q',source);
      const r = await request(u.toString(), {}, 5000);
      const result = Array.isArray(r.body) && Array.isArray(r.body[0]) ? r.body[0].map(x => Array.isArray(x) ? x[0] || '' : '').join('').trim() : '';
      if (result) { cacheValue(lang, source, result); await idbSet(lang, source, result); return result; }
    } catch (_) {}
    if (source.length <= 500) {
      try {
        const u = new URL(MYMEMORY_URL); u.searchParams.set('q', source); u.searchParams.set('langpair','en|'+lang);
        const r = await request(u.toString(), {}, 5000); const result = r.body?.responseData?.translatedText?.trim();
        if (result) { cacheValue(lang, source, result); await idbSet(lang, source, result); return result; }
      } catch (_) {}
    }
    return source;
  }

  function collect() {
    const texts = [], attrs = [];
    if (!document.body) return { texts, attrs };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const p = n.parentElement, s = sourceOfText(n);
      if (!p || skip(p) || s.length < 2 || s.length > MAX_TEXT || dataLike(s)) continue;
      texts.push({ node:n, source:s, key:keyForElement(p) || sourceKey(s) });
    }
    document.body.querySelectorAll('[placeholder],[title],[aria-label],[alt],[data-i18n]').forEach(el => {
      if (skip(el)) return;
      for (const attr of ATTRS) if (el.hasAttribute(attr)) {
        const s = sourceOfAttr(el, attr); if (s.length < 2 || s.length > MAX_TEXT || dataLike(s)) continue;
        attrs.push({ el, attr, source:s, key:el.getAttribute('data-i18n-'+attr) || keyForElement(el) || sourceKey(s) });
      }
    });
    return { texts, attrs };
  }

  async function resolveTranslation(item, lang) {
    const explicit = catalogValue(item.key, lang);
    if (explicit != null) return interpolation(explicit, {});
    if (lang === DEFAULT_LANGUAGE) return catalogValue(item.key, DEFAULT_LANGUAGE) ?? item.source;
    return (await machineTranslate(item.source, lang)) || item.source;
  }

  async function apply(lang, revealWhenDone = true) {
    const l = normalizeLanguage(lang), my = ++generation;
    current = l; setLocalLanguage(l); setDocumentLanguage(l);
    await loadCatalog(DEFAULT_LANGUAGE); await loadCatalog(l);
    const items = collect();
    const unique = new Map(); allItems(items).forEach(x => unique.set(x.key + '\u0000' + x.source, x));
    const resolved = new Map();
    const entries = Array.from(unique.values()); let cursor = 0;
    const worker = async () => { while (cursor < entries.length) { const item=entries[cursor++]; resolved.set(item.key+'\u0000'+item.source, await resolveTranslation(item,l)); } };
    await Promise.all(Array.from({length:Math.min(8,Math.max(1,entries.length))},worker));
    if (my !== generation) return;
    applying = true; document.documentElement.classList.add('bithhash-i18n-switch');
    try {
      for (const x of items.texts) if (x.node.isConnected) { const v=resolved.get(x.key+'\u0000'+x.source); if(v && x.node.nodeValue!==v) x.node.nodeValue=v; }
      for (const x of items.attrs) if (x.el.isConnected) { const v=resolved.get(x.key+'\u0000'+x.source); if(v && x.el.getAttribute(x.attr)!==v) x.el.setAttribute(x.attr,v); }
    } finally { applying=false; document.documentElement.classList.remove('bithhash-i18n-switch'); }
    setDocumentLanguage(l); if (revealWhenDone) reveal();
  }
  function allItems(items) { return items.texts.concat(items.attrs); }

  function scheduleDynamic() {
    clearTimeout(scheduleDynamic.timer);
    scheduleDynamic.timer = setTimeout(() => { if (!applying) apply(current, true); }, 100);
  }
  function installObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(mutations => {
      if (applying) return;
      if (mutations.some(m => (m.type === 'childList' && m.addedNodes.length) || m.type === 'characterData')) scheduleDynamic();
    });
    observer.observe(document.body, { subtree:true, childList:true, characterData:true });
  }

  async function loadLanguages() {
    if (languageList) return languageList;
    const r = await request(LANGUAGES_URL, {}, 6000);
    const list = Array.isArray(r.body) ? r.body : (Array.isArray(r.body?.data) ? r.body.data : (Array.isArray(r.body?.languages) ? r.body.languages : []));
    languageList = list.map(x => ({ code:normalizeLanguage(x.code||x.languageCode||x.locale), name:x.name||x.nativeName||'', nativeName:x.nativeName||x.name||'', flagCode:x.flagCode||'' })).filter(x=>x.code);
    return languageList;
  }

  async function setLanguage(lang, persist = true) {
    const l = normalizeLanguage(lang);
    await apply(l, true);
    if (persist) await saveAccountLanguage(l);
    window.dispatchEvent(new CustomEvent('bithhash:language-applied', { detail:{ language:l, persisted:!!persist } }));
    return l;
  }

  function bindControls() {
    document.addEventListener('change', e => {
      const el=e.target; if(!el || el.tagName!=='SELECT') return;
      const s=String(el.id||'')+' '+String(el.name||'')+' '+String(el.className||'');
      if(/language|locale|lang/i.test(s) && el.value) setLanguage(el.value,true);
    }, true);
    document.addEventListener('click', e => {
      const el=e.target?.closest?.('[data-language],[data-lang],[data-language-code]');
      if(el){const l=el.dataset.language||el.dataset.lang||el.dataset.languageCode;if(l)setLanguage(l,true);}
    }, true);
  }

  async function boot() {
    setDocumentLanguage(localLanguage());
    const preferred = authenticated() ? await getAccountLanguage() : null;
    current = normalizeLanguage(preferred || localLanguage() || DEFAULT_LANGUAGE);
    setLocalLanguage(current); setDocumentLanguage(current);
    const work = apply(current, true);
    await Promise.race([work, new Promise(r => setTimeout(r, BOOT_TIMEOUT))]);
    reveal(); installObserver(); bindControls();
  }

  window.i18n = {
    getLanguage: () => current,
    getCurrentLanguage: () => current,
    t: (key, vars={}) => {
      const value = catalogValue(key,current) ?? catalogValue(key,DEFAULT_LANGUAGE);
      return value == null ? key : interpolation(value,vars);
    },
    changeLanguage: lang => setLanguage(lang,true),
    setLanguage: lang => setLanguage(lang,true),
    getSupportedLanguages: () => loadLanguages(),
    formatNumber: (value, options) => new Intl.NumberFormat(current, options).format(value),
    formatDate: (value, options) => new Intl.DateTimeFormat(current, options).format(new Date(value)),
    formatCurrency: (value, currency='USD', options={}) => new Intl.NumberFormat(current,{style:'currency',currency,...options}).format(value),
    refreshAccountLanguage: async () => setLanguage((await getAccountLanguage()) || DEFAULT_LANGUAGE, false)
  };
  window.BitHashAccountLanguage = { get:()=>current, set:lang=>setLanguage(lang,true), refresh:async()=>setLanguage((await getAccountLanguage())||DEFAULT_LANGUAGE,false) };
  window.addEventListener('bithhash:languagechange', e => { const l=e?.detail?.language||e?.detail?.code; if(l)setLanguage(l,true); });
  window.addEventListener('bithhash:language-change', e => { const l=e?.detail?.language||e?.detail?.code; if(l)setLanguage(l,true); });

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot,{once:true}); else boot();
})();
