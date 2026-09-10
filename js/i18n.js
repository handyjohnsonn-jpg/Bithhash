(function () {
  'use strict';
  if (window.__BITHHASH_I18N_V3__) return;
  window.__BITHHASH_I18N_V3__ = true;

  const API_BASE = 'https://bithash-backend-hz1a.onrender.com';
  const PREFS_URL = API_BASE + '/api/users/preferences';
  const LANGUAGES_URL = API_BASE + '/api/settings/languages';
  const DEFAULT_LANGUAGE = 'en';
  const STORAGE_KEY = 'bithhash_language';
  const CATALOG_VERSION = '20260910-12';
  const CACHE_PREFIX = 'bithhash:i18n:v8:';
  const RTL = new Set(['ar','fa','he','ur','ps','sd','ku']);
  const SKIP_TAGS = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','PRE','CODE','SVG','CANVAS','OPTION']);
  const ATTRS = ['placeholder','title','aria-label','alt'];
  const MAX_TEXT = 1800;

  let current = DEFAULT_LANGUAGE;
  let catalogs = Object.create(null);
  let languageList = null;
  let applying = false;
  let generation = 0;
  let observer = null;
  let accountLanguagePromise = null;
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

  function localLanguage() {
    try { return normalizeLanguage(localStorage.getItem(STORAGE_KEY)); } catch (_) { return DEFAULT_LANGUAGE; }
  }

  function setLocalLanguage(lang) {
    try { localStorage.setItem(STORAGE_KEY, normalizeLanguage(lang)); } catch (_) {}
  }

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

  function setDocumentLanguage(lang) {
    const l = normalizeLanguage(lang);
    document.documentElement.lang = l;
    document.documentElement.dir = RTL.has(l) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = l;
  }

  bootHide();

  async function request(url, options = {}, timeout = 7000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal, cache: 'no-store' });
      let body = null;
      try { body = await response.json(); } catch (_) {}
      return { response, body };
    } catch (_) {
      return { response: null, body: null };
    } finally {
      clearTimeout(timer);
    }
  }

  function findLanguage(value, depth = 0) {
    if (depth > 8 || value == null) return null;
    if (typeof value === 'string') return normalizeLanguage(value);
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = findLanguage(item, depth + 1);
        if (found) return found;
      }
      return null;
    }
    if (typeof value !== 'object') return null;
    for (const key of ['language','preferredLanguage','languageCode','locale','preferredLocale']) {
      if (typeof value[key] === 'string' && value[key].trim()) return normalizeLanguage(value[key]);
    }
    for (const key of ['preferences','data','user','settings','profile']) {
      if (value[key]) {
        const found = findLanguage(value[key], depth + 1);
        if (found) return found;
      }
    }
    return null;
  }

  async function getAccountLanguage() {
    if (!token()) return null;
    if (accountLanguagePromise) return accountLanguagePromise;
    accountLanguagePromise = (async () => {
      const headers = { Authorization: 'Bearer ' + token(), Accept: 'application/json' };
      const r = await request(PREFS_URL + '?_=' + Date.now(), { headers, credentials: 'include' });
      if (r.response?.ok) return findLanguage(r.body);
      return null;
    })();
    try { return await accountLanguagePromise; }
    finally { accountLanguagePromise = null; }
  }

  // This is the application's existing preference contract. Do not probe or alter
  // other settings endpoints: PATCH /api/users/preferences with { language }.
  async function saveAccountLanguage(lang) {
    const authToken = token();
    if (!authToken) return false;
    const l = normalizeLanguage(lang);
    const r = await request(PREFS_URL, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        Authorization: 'Bearer ' + authToken,
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ language: l })
    }, 9000);
    return !!r.response?.ok;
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
      const r = await fetch('/locales/' + encodeURIComponent(l) + '.json?v=' + CATALOG_VERSION, { cache: 'force-cache' });
      if (r.ok) {
        const json = await r.json();
        catalogs[l] = flatten(json);
        return catalogs[l];
      }
    } catch (_) {}
    catalogs[l] = {};
    return catalogs[l];
  }

  async function loadLanguages() {
    if (languageList) return languageList;
    const r = await request(LANGUAGES_URL, {}, 7000);
    const list = Array.isArray(r.body) ? r.body :
      (Array.isArray(r.body?.data) ? r.body.data :
      (Array.isArray(r.body?.languages) ? r.body.languages : []));
    languageList = list.map(item => ({
      code: normalizeLanguage(item.code || item.languageCode || item.locale),
      name: item.name || item.nativeName || '',
      nativeName: item.nativeName || item.name || '',
      flagCode: item.flagCode || ''
    })).filter(item => item.code);
    return languageList;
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
    let hash = 2166136261;
    for (let i = 0; i < source.length; i++) {
      hash ^= source.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const key = 'legacy.' + (hash >>> 0).toString(36);
    sourceKeys.set(source, key);
    return key;
  }

  function interpolation(value, vars) {
    return String(value ?? '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, key) => vars && key in vars ? String(vars[key]) : '');
  }

  function catalogValue(key, lang) {
    return (catalogs[normalizeLanguage(lang)] || {})[key];
  }

  function cacheGet(lang, source) {
    try { return localStorage.getItem(CACHE_PREFIX + normalizeLanguage(lang) + ':' + encodeURIComponent(source)); } catch (_) { return null; }
  }

  function cacheSet(lang, source, value) {
    try { localStorage.setItem(CACHE_PREFIX + normalizeLanguage(lang) + ':' + encodeURIComponent(source), value); } catch (_) {}
  }

  async function machineTranslate(source, lang) {
    if (lang === DEFAULT_LANGUAGE) return source;
    const cached = cacheGet(lang, source);
    if (cached) return cached;
    try {
      const u = new URL('https://translate.googleapis.com/translate_a/single');
      u.searchParams.set('client', 'gtx');
      u.searchParams.set('sl', 'auto');
      u.searchParams.set('tl', lang);
      u.searchParams.set('dt', 't');
      u.searchParams.set('q', source);
      const r = await request(u.toString(), {}, 5000);
      const value = Array.isArray(r.body) && Array.isArray(r.body[0])
        ? r.body[0].map(x => Array.isArray(x) ? x[0] || '' : '').join('').trim() : '';
      if (value) { cacheSet(lang, source, value); return value; }
    } catch (_) {}
    return source;
  }

  function collect() {
    const texts = [];
    const attrs = [];
    if (!document.body) return { texts, attrs };

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      const source = sourceOfText(node);
      if (!parent || skip(parent) || source.length < 2 || source.length > MAX_TEXT || dataLike(source)) continue;
      const explicitKey = parent.getAttribute('data-i18n');
      texts.push({ node, source, key: explicitKey || sourceKey(source) });
    }

    document.body.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach(el => {
      if (skip(el)) return;
      for (const attr of ATTRS) {
        if (!el.hasAttribute(attr)) continue;
        const source = sourceOfAttr(el, attr);
        if (source.length < 2 || source.length > MAX_TEXT || dataLike(source)) continue;
        const key = el.getAttribute('data-i18n-' + attr) || el.getAttribute('data-i18n') || sourceKey(source);
        attrs.push({ el, attr, source, key });
      }
    });
    return { texts, attrs };
  }

  async function resolve(item, lang) {
    const explicit = catalogValue(item.key, lang);
    if (explicit != null) return interpolation(explicit, {});
    if (lang === DEFAULT_LANGUAGE) return catalogValue(item.key, DEFAULT_LANGUAGE) ?? item.source;
    return (await machineTranslate(item.source, lang)) || item.source;
  }

  async function apply(lang, revealWhenDone = true) {
    const l = normalizeLanguage(lang);
    const mine = ++generation;
    current = l;
    setLocalLanguage(l);
    setDocumentLanguage(l);
    await loadCatalog(DEFAULT_LANGUAGE);
    await loadCatalog(l);

    const items = collect();
    const unique = new Map();
    for (const item of [...items.texts, ...items.attrs]) unique.set(item.key + '\u0000' + item.source, item);
    const entries = [...unique.values()];
    const resolved = new Map();
    let cursor = 0;

    const worker = async () => {
      while (cursor < entries.length) {
        const item = entries[cursor++];
        resolved.set(item.key + '\u0000' + item.source, await resolve(item, l));
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, Math.max(1, entries.length)) }, worker));
    if (mine !== generation) return;

    applying = true;
    document.documentElement.classList.add('bithhash-i18n-switch');
    try {
      for (const item of items.texts) {
        if (!item.node.isConnected) continue;
        const value = resolved.get(item.key + '\u0000' + item.source);
        if (value && item.node.nodeValue !== value) item.node.nodeValue = value;
      }
      for (const item of items.attrs) {
        if (!item.el.isConnected) continue;
        const value = resolved.get(item.key + '\u0000' + item.source);
        if (value && item.el.getAttribute(item.attr) !== value) item.el.setAttribute(item.attr, value);
      }
    } finally {
      applying = false;
      document.documentElement.classList.remove('bithhash-i18n-switch');
    }
    setDocumentLanguage(l);
    if (revealWhenDone) reveal();
    window.dispatchEvent(new CustomEvent('bithhash:languagechanged', { detail: { language: l } }));
  }

  function explicitTranslateElement(el, lang) {
    if (!el) return;
    const key = el.getAttribute('data-i18n');
    if (!key) return;
    const value = catalogValue(key, lang) ?? catalogValue(key, DEFAULT_LANGUAGE);
    if (value != null) el.textContent = interpolation(value, {});
  }

  function bindExplicitAttributes() {
    document.querySelectorAll('[data-i18n],[data-i18n-placeholder],[data-i18n-title],[data-i18n-aria-label],[data-i18n-alt]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (key) explicitTranslateElement(el, current);
      for (const attr of ATTRS) {
        const attrKey = el.getAttribute('data-i18n-' + attr);
        if (!attrKey) continue;
        const value = catalogValue(attrKey, current) ?? catalogValue(attrKey, DEFAULT_LANGUAGE);
        if (value != null) el.setAttribute(attr, interpolation(value, {}));
      }
    });
  }

  function findLanguageByText(text) {
    const normalized = String(text || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!normalized || !languageList) return null;
    return languageList.find(item =>
      [item.code, item.name, item.nativeName].filter(Boolean).some(value => String(value).trim().toLowerCase() === normalized)
    )?.code || null;
  }

  function bindSettingsLanguageBridge() {
    const clickHandler = event => {
      const target = event.target?.closest?.('[data-language],[data-lang],[data-code],#language-list [data-code],#language-list [data-language],#language-list [data-lang]');
      if (!target) return;
      const code = normalizeLanguage(target.getAttribute('data-language') || target.getAttribute('data-lang') || target.getAttribute('data-code'));
      if (code && code !== current) setLanguage(code, true);
    };
    document.addEventListener('click', clickHandler, true);

    const scanTrigger = () => {
      const selectors = ['#language-trigger','#language-value','#selected-language','.language-trigger','.selected-language'];
      for (const selector of selectors) {
        const el = document.querySelector(selector);
        const code = findLanguageByText(el?.textContent);
        if (code && code !== current) { setLanguage(code, true); return; }
      }
    };

    const settingsObserver = new MutationObserver(() => {
      if (!applying) scanTrigger();
    });
    if (document.body) settingsObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    window.addEventListener('bithhash:settings-language-selected', event => {
      const code = event.detail?.language || event.detail?.code;
      if (code) setLanguage(code, true);
    });
  }

  function installObserver() {
    if (observer || !document.body) return;
    let timer = null;
    observer = new MutationObserver(mutations => {
      if (applying) return;
      if (!mutations.some(m => m.type === 'childList' || m.type === 'characterData')) return;
      clearTimeout(timer);
      timer = setTimeout(() => apply(current, true), 120);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  async function setLanguage(lang, persist = true) {
    const l = normalizeLanguage(lang);
    if (!l) return false;
    setLocalLanguage(l);
    const localCatalog = await loadCatalog(l);
    if (!localCatalog && l !== DEFAULT_LANGUAGE) return false;
    if (persist && token()) await saveAccountLanguage(l);
    await apply(l, true);
    return true;
  }

  async function boot() {
    let selected = null;
    if (token()) selected = await getAccountLanguage();
    if (!selected) selected = localLanguage();
    if (!selected) selected = normalizeLanguage(navigator.language);
    if (!selected) selected = DEFAULT_LANGUAGE;
    current = normalizeLanguage(selected);
    setDocumentLanguage(current);
    await loadLanguages();
    await apply(current, true);
    bindExplicitAttributes();
    bindSettingsLanguageBridge();
    installObserver();
  }

  const api = {
    getLanguage: () => current,
    t: (key, vars = {}) => {
      const value = catalogValue(key, current) ?? catalogValue(key, DEFAULT_LANGUAGE);
      return value == null ? key : interpolation(value, vars);
    },
    changeLanguage: lang => setLanguage(lang, true),
    setLanguage: lang => setLanguage(lang, true),
    getSupportedLanguages: () => loadLanguages(),
    refreshAccountLanguage: async () => {
      const account = await getAccountLanguage();
      if (account && account !== current) await setLanguage(account, false);
      return account || current;
    },
    formatNumber: (value, options) => new Intl.NumberFormat(current, options).format(value),
    formatDate: (value, options) => new Intl.DateTimeFormat(current, options).format(new Date(value)),
    formatCurrency: (value, currency, options = {}) => new Intl.NumberFormat(current, { style: 'currency', currency, ...options }).format(value)
  };

  window.i18n = api;
  window.I18N = api;
  window.dispatchEvent(new CustomEvent('bithhash:i18n-ready'));
  boot().catch(() => { setDocumentLanguage(current); reveal(); installObserver(); });
})();
