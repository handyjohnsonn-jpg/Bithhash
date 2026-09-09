/* BitHash account-language runtime
 * Account preference is authoritative. Browser language is never used for authenticated users.
 * The runtime is silent and shared by every page through tracker.js.
 */
(function () {
  'use strict';
  if (window.__BITHHASH_ACCOUNT_LANGUAGE_RUNTIME__) return;
  window.__BITHHASH_ACCOUNT_LANGUAGE_RUNTIME__ = true;

  const API = 'https://bithash-backend-hz1a.onrender.com';
  const PREFS = API + '/api/users/preferences';
  const SETTINGS = API + '/api/users/settings';
  const LANGUAGES = API + '/api/settings/languages';
  const KEY = 'bithhash_language';
  const DEFAULT = 'en';
  const GOOGLE = 'https://translate.googleapis.com/translate_a/single';
  const CACHE_PREFIX = 'bithhash:i18n:v6:';
  const RTL = new Set(['ar','fa','he','ur','ps','sd','ku']);
  const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','PRE','CODE','SVG','CANVAS','INPUT','TEXTAREA','SELECT','OPTION']);
  const MAX = 1800;

  let language = DEFAULT;
  let observer = null;
  let scheduleTimer = null;
  let generation = 0;
  let applying = false;
  let catalog = null;
  const originals = new WeakMap();
  const attrOriginals = new WeakMap();

  function normalize(value) {
    if (!value) return DEFAULT;
    const v = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (['zh','zh-cn','zh-sg','zh-hans'].includes(v)) return 'zh-CN';
    if (['zh-tw','zh-hk','zh-mo','zh-hant'].includes(v)) return 'zh-TW';
    if (v === 'pt-br') return 'pt';
    if (v === 'fil') return 'tl';
    return v.split('-')[0] || DEFAULT;
  }

  function token() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || localStorage.getItem('authToken') ||
        sessionStorage.getItem('jwtToken') || sessionStorage.getItem('token') || sessionStorage.getItem('authToken') || '';
    } catch (_) { return ''; }
  }

  function setLocal(lang) { try { localStorage.setItem(KEY, normalize(lang)); } catch (_) {} }
  function getLocal() { try { return normalize(localStorage.getItem(KEY)); } catch (_) { return DEFAULT; } }

  function setDocumentLanguage(lang) {
    const l = normalize(lang);
    document.documentElement.lang = l;
    document.documentElement.dir = RTL.has(l) ? 'rtl' : 'ltr';
    document.documentElement.dataset.accountLanguage = l;
  }

  function nestedLanguage(value, depth = 0) {
    if (depth > 7 || value == null) return null;
    if (typeof value === 'string') return normalize(value);
    if (Array.isArray(value)) {
      for (const item of value) { const found = nestedLanguage(item, depth + 1); if (found) return found; }
      return null;
    }
    if (typeof value !== 'object') return null;
    for (const key of ['language','preferredLanguage','languageCode','locale','preferredLocale']) {
      if (typeof value[key] === 'string' && value[key].trim()) return normalize(value[key]);
      if (value[key] && typeof value[key] === 'object') {
        const found = nestedLanguage(value[key], depth + 1); if (found) return found;
      }
    }
    for (const key of ['preferences','data','user','settings','profile']) {
      if (value[key]) { const found = nestedLanguage(value[key], depth + 1); if (found) return found; }
    }
    return null;
  }

  async function getJSON(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal, cache: 'no-store' });
      if (!response.ok) return null;
      return await response.json();
    } catch (_) { return null; }
    finally { clearTimeout(timer); }
  }

  async function readAccountLanguage() {
    const t = token();
    if (!t) return null;
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json' };
    for (const endpoint of [PREFS, SETTINGS]) {
      const data = await getJSON(endpoint + '?_=' + Date.now(), { headers, credentials: 'include' });
      const found = nestedLanguage(data);
      if (found) return found;
    }
    return null;
  }

  async function persistAccountLanguage(lang) {
    const t = token();
    if (!t) return false;
    const l = normalize(lang);
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json', 'Content-Type': 'application/json' };
    const bodies = [{ language: l }, { preferredLanguage: l }, { preferences: { language: l } }];
    for (const body of bodies) {
      try {
        const response = await fetch(PREFS, { method: 'PATCH', headers, credentials: 'include', cache: 'no-store', body: JSON.stringify(body) });
        if (response.ok) return true;
      } catch (_) {}
    }
    try {
      const response = await fetch(SETTINGS, { method: 'PATCH', headers, credentials: 'include', cache: 'no-store', body: JSON.stringify({ language: l }) });
      if (response.ok) return true;
    } catch (_) {}
    return false;
  }

  function cacheKey(lang, source) { return CACHE_PREFIX + normalize(lang) + ':' + encodeURIComponent(source); }
  function getCached(lang, source) { try { return localStorage.getItem(cacheKey(lang, source)); } catch (_) { return null; } }
  function setCached(lang, source, translated) { try { localStorage.setItem(cacheKey(lang, source), translated); } catch (_) {} }

  function isDataText(text) {
    const s = String(text || '').trim();
    if (!s) return true;
    if (/^(https?:\/\/|www\.)/i.test(s)) return true;
    if (/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(s)) return true;
    if (/^0x[a-f0-9]{8,}$/i.test(s) || /^[a-f0-9]{24,}$/i.test(s)) return true;
    if (/^[\d\s.,:%+$€£¥₿()\/-]+$/.test(s)) return true;
    return false;
  }

  function sourceForNode(node) {
    if (!originals.has(node)) originals.set(node, (node.nodeValue || '').replace(/\s+/g, ' ').trim());
    return originals.get(node);
  }

  function eligibleTextNode(node) {
    const parent = node && node.parentElement;
    if (!parent || SKIP.has(parent.tagName)) return false;
    if (parent.closest('[data-no-translate], [translate="no"]')) return false;
    const source = sourceForNode(node);
    if (!source || source.length < 2 || source.length > MAX || isDataText(source)) return false;
    if (/^[A-Z0-9_./:-]{2,}$/.test(source) && !/\s/.test(source)) return false;
    return true;
  }

  function collectTextNodes() {
    if (!document.body) return [];
    const nodes = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) if (eligibleTextNode(node)) nodes.push(node);
    return nodes;
  }

  function collectAttributes() {
    if (!document.body) return [];
    const out = [];
    document.body.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach(el => {
      if (SKIP.has(el.tagName) || el.closest('[data-no-translate], [translate="no"]')) return;
      const current = attrOriginals.get(el) || {};
      const next = { ...current };
      for (const attr of ['placeholder','title','aria-label','alt']) {
        if (!el.hasAttribute(attr)) continue;
        if (!(attr in next)) next[attr] = (el.getAttribute(attr) || '').replace(/\s+/g, ' ').trim();
        const source = next[attr];
        if (source && source.length >= 2 && source.length <= MAX && !isDataText(source)) out.push({ el, attr, source });
      }
      attrOriginals.set(el, next);
    });
    return out;
  }

  async function translateOne(source, target) {
    if (target === 'en') return source;
    const cached = getCached(target, source);
    if (cached) return cached;
    try {
      const url = new URL(GOOGLE);
      url.searchParams.set('client', 'gtx');
      url.searchParams.set('sl', 'en');
      url.searchParams.set('tl', target);
      url.searchParams.set('dt', 't');
      url.searchParams.set('q', source);
      const data = await getJSON(url.toString());
      const translated = Array.isArray(data) && Array.isArray(data[0])
        ? data[0].map(part => Array.isArray(part) ? (part[0] || '') : '').join('').trim()
        : '';
      if (translated) { setCached(target, source, translated); return translated; }
    } catch (_) {}
    return source;
  }

  async function translateDom(target) {
    const myGeneration = ++generation;
    const nodes = collectTextNodes();
    const attrs = collectAttributes();
    const sources = [...new Set([...nodes.map(sourceForNode), ...attrs.map(x => x.source)].filter(Boolean))];
    if (!sources.length || target === 'en') {
      setDocumentLanguage(target);
      return;
    }

    applying = true;
    try {
      const map = new Map();
      let cursor = 0;
      const worker = async () => {
        while (cursor < sources.length) {
          const source = sources[cursor++];
          map.set(source, await translateOne(source, target));
        }
      };
      await Promise.all(Array.from({ length: Math.min(8, sources.length) }, worker));
      if (myGeneration !== generation) return;
      for (const node of nodes) {
        if (!node.isConnected) continue;
        const translated = map.get(sourceForNode(node));
        if (translated && node.nodeValue !== translated) node.nodeValue = translated;
      }
      for (const item of attrs) {
        if (!item.el.isConnected) continue;
        const translated = map.get(item.source);
        if (translated && item.el.getAttribute(item.attr) !== translated) item.el.setAttribute(item.attr, translated);
      }
      setDocumentLanguage(target);
    } finally { applying = false; }
  }

  function scheduleTranslation() {
    clearTimeout(scheduleTimer);
    scheduleTimer = setTimeout(() => translateDom(language), 100);
  }

  function installObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(mutations => {
      if (applying) return;
      const changed = mutations.some(m => (m.type === 'childList' && m.addedNodes.length) || m.type === 'characterData');
      if (changed) scheduleTranslation();
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function codeFromElement(el) {
    if (!el) return null;
    for (const key of ['language','lang','code','value']) {
      const value = el.dataset && el.dataset[key] ? el.dataset[key] : el.getAttribute && el.getAttribute('data-' + key);
      if (value && /^[A-Za-z]{2,3}(?:-[A-Za-z]{2,4})?$/.test(value)) return normalize(value);
    }
    if (el.tagName === 'OPTION' && el.value) return normalize(el.value);
    const select = el.closest('select');
    if (select && select.value) return normalize(select.value);
    return null;
  }

  async function ensureCatalog() {
    if (catalog) return catalog;
    const data = await getJSON(LANGUAGES);
    const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : Array.isArray(data?.languages) ? data.languages : [];
    catalog = list.map(x => ({
      code: normalize(x.code || x.languageCode || x.locale),
      name: String(x.name || x.nativeName || '').trim().toLowerCase(),
      nativeName: String(x.nativeName || x.name || '').trim().toLowerCase()
    })).filter(x => x.code);
    return catalog;
  }

  async function codeFromClickedElement(el) {
    const direct = codeFromElement(el);
    if (direct) return direct;
    const text = String(el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!text) return null;
    const list = await ensureCatalog();
    const match = list.find(x => x.name === text || x.nativeName === text || text.startsWith(x.name + ' ') || text.startsWith(x.nativeName + ' '));
    return match ? match.code : null;
  }

  async function setLanguage(next, persist = true) {
    const l = normalize(next);
    language = l;
    setLocal(l);
    setDocumentLanguage(l);
    await translateDom(l);
    if (persist) await persistAccountLanguage(l);
    window.dispatchEvent(new CustomEvent('bithhash:language-applied', { detail: { language: l } }));
    return true;
  }

  function installSelectorBridge() {
    document.addEventListener('change', event => {
      const el = event.target;
      if (!el) return;
      const id = String(el.id || '').toLowerCase();
      const name = String(el.name || '').toLowerCase();
      const cls = String(el.className || '').toLowerCase();
      if (el.tagName === 'SELECT' && /language|locale|lang/.test(id + ' ' + name + ' ' + cls) && el.value) setLanguage(el.value, true);
    }, true);
    document.addEventListener('click', async event => {
      const raw = event.target && event.target.closest ? event.target.closest('[data-language],[data-lang],[data-code],[data-value],option,[role="option"]') : null;
      if (!raw) return;
      const context = raw.closest('[class*="language"],[id*="language"],[class*="locale"],[id*="locale"],select');
      if (!context && raw.tagName !== 'OPTION' && !raw.dataset.language && !raw.dataset.lang && !raw.dataset.code) return;
      const code = await codeFromClickedElement(raw);
      if (code) setLanguage(code, true);
    }, true);
  }

  async function boot() {
    setDocumentLanguage(getLocal());
    const serverLanguage = await readAccountLanguage();
    language = normalize(serverLanguage || getLocal() || DEFAULT);
    setLocal(language);
    setDocumentLanguage(language);
    await translateDom(language);
    installObserver();
    installSelectorBridge();
    document.documentElement.dataset.bithhashLanguageReady = 'true';
  }

  window.BitHashAccountLanguage = {
    get: () => language,
    set: lang => setLanguage(lang, true),
    refresh: async () => setLanguage((await readAccountLanguage()) || DEFAULT, false)
  };

  window.addEventListener('bithhash:languagechange', e => { const value = e?.detail?.language || e?.detail?.code; if (value) setLanguage(value, true); });
  window.addEventListener('bithhash:language-change', e => { const value = e?.detail?.language || e?.detail?.code; if (value) setLanguage(value, true); });
  window.addEventListener('languagechange', e => { const value = e?.detail?.language || e?.detail?.code; if (value) setLanguage(value, true); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
