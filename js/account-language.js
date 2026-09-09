/* BitHash account-wide language bridge.
 * The authenticated account preference is authoritative across devices.
 * This bridge deliberately contains no visible translation UI.
 */
(function () {
  'use strict';

  if (window.__BITHHASH_ACCOUNT_LANGUAGE_BRIDGE__) return;
  window.__BITHHASH_ACCOUNT_LANGUAGE_BRIDGE__ = true;

  const API = 'https://bithash-backend-hz1a.onrender.com';
  const PREFS = API + '/api/users/preferences';
  const SETTINGS = API + '/api/users/settings';
  const KEY = 'bithhash_language';
  const DEFAULT = 'en';
  const GOOGLE = 'https://translate.googleapis.com/translate_a/single';
  const CACHE_PREFIX = 'bithhash:t:v4:';
  const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','PRE','CODE','SVG','CANVAS','INPUT','TEXTAREA','SELECT','OPTION']);
  const DATA_RE = /^(?:0x[a-f0-9]{8,}|[a-f0-9]{24,}|[\d\s.,:%+$€£¥₿()\/-]+|https?:\/\/|www\.)$/i;

  let language = DEFAULT;
  let translating = false;
  let generation = 0;
  let observer;
  let timer;
  let writeTimer;

  function normalize(v) {
    if (!v) return DEFAULT;
    const s = String(v).trim().toLowerCase().replace(/_/g, '-');
    if (s === 'zh' || s === 'zh-cn' || s === 'zh-sg' || s === 'zh-hans') return 'zh-CN';
    if (s === 'zh-tw' || s === 'zh-hk' || s === 'zh-mo' || s === 'zh-hant') return 'zh-TW';
    if (s === 'pt-br') return 'pt';
    if (s === 'fil') return 'tl';
    return s.split('-')[0] || DEFAULT;
  }

  function token() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || localStorage.getItem('authToken') ||
        sessionStorage.getItem('jwtToken') || sessionStorage.getItem('token') || sessionStorage.getItem('authToken') || '';
    } catch (_) { return ''; }
  }

  function setLocal(v) { try { localStorage.setItem(KEY, normalize(v)); } catch (_) {} }
  function getLocal() { try { return normalize(localStorage.getItem(KEY)); } catch (_) { return DEFAULT; } }

  function setHtml(v) {
    const l = normalize(v);
    document.documentElement.lang = l;
    document.documentElement.dir = ['ar','fa','he','ur','ps','sd','ku'].includes(l) ? 'rtl' : 'ltr';
    document.documentElement.dataset.accountLanguage = l;
  }

  function getNestedLanguage(value, depth) {
    if (depth > 6 || value == null) return null;
    if (typeof value === 'string') return normalize(value);
    if (Array.isArray(value)) {
      for (const x of value) { const f = getNestedLanguage(x, depth + 1); if (f) return f; }
      return null;
    }
    if (typeof value !== 'object') return null;

    for (const k of ['language','preferredLanguage','languageCode','locale','preferredLocale','code']) {
      const x = value[k];
      if (typeof x === 'string' && x.trim()) return normalize(x);
      if (x && typeof x === 'object') {
        const f = getNestedLanguage(x, depth + 1);
        if (f) return f;
      }
    }
    for (const k of ['preferences','data','user','settings','profile']) {
      if (value[k]) { const f = getNestedLanguage(value[k], depth + 1); if (f) return f; }
    }
    return null;
  }

  async function readAccountLanguage() {
    const t = token();
    if (!t) return null;
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json', 'Cache-Control': 'no-cache' };
    for (const url of [PREFS, SETTINGS]) {
      try {
        const r = await fetch(url + '?_=' + Date.now(), { headers, credentials: 'include', cache: 'no-store' });
        if (!r.ok) continue;
        const body = await r.json();
        const found = getNestedLanguage(body, 0);
        if (found) return found;
      } catch (_) {}
    }
    return null;
  }

  async function saveAccountLanguage(l) {
    const t = token();
    if (!t) return;
    const lang = normalize(l);
    const headers = { Authorization: 'Bearer ' + t, Accept: 'application/json', 'Content-Type': 'application/json' };
    try {
      const r = await fetch(PREFS, { method: 'PATCH', headers, credentials: 'include', cache: 'no-store', body: JSON.stringify({ language: lang }) });
      if (r.ok) return;
    } catch (_) {}
    try {
      await fetch(SETTINGS, { method: 'PATCH', headers, credentials: 'include', cache: 'no-store', body: JSON.stringify({ language: lang }) });
    } catch (_) {}
  }

  function sourceText(node) {
    if (!node.__bithhashSource) node.__bithhashSource = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
    return node.__bithhashSource;
  }

  function valid(node) {
    const p = node.parentElement;
    if (!p || SKIP.has(p.tagName)) return false;
    if (p.closest('[data-no-translate],[translate="no"]')) return false;
    const s = sourceText(node);
    if (!s || s.length < 2 || s.length > 1800) return false;
    if (DATA_RE.test(s)) return false;
    if (/^[A-Z0-9_./:-]{2,}$/.test(s) && !/\s/.test(s)) return false;
    return true;
  }

  function collect() {
    if (!document.body) return [];
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) if (valid(n)) out.push(n);
    return out;
  }

  function cacheKey(l, s) { return CACHE_PREFIX + normalize(l) + ':' + encodeURIComponent(s); }
  function getCached(l, s) { try { return localStorage.getItem(cacheKey(l, s)); } catch (_) { return null; } }
  function setCached(l, s, v) { try { localStorage.setItem(cacheKey(l, s), v); } catch (_) {} }

  async function translateOne(source, target) {
    if (target === 'en') return source;
    const cached = getCached(target, source);
    if (cached) return cached;
    try {
      const u = new URL(GOOGLE);
      u.searchParams.set('client','gtx');
      u.searchParams.set('sl','en');
      u.searchParams.set('tl',target);
      u.searchParams.set('dt','t');
      u.searchParams.set('q',source);
      const r = await fetch(u.toString(), { cache:'no-store' });
      if (r.ok) {
        const data = await r.json();
        const result = Array.isArray(data) && Array.isArray(data[0]) ? data[0].map(x => x && x[0] || '').join('').trim() : '';
        if (result) { setCached(target, source, result); return result; }
      }
    } catch (_) {}
    return source;
  }

  async function translateDom(l) {
    const myGeneration = ++generation;
    if (translating) return;
    translating = true;
    try {
      const nodes = collect();
      const unique = [...new Set(nodes.map(sourceText).filter(Boolean))];
      const map = new Map();
      let cursor = 0;
      async function worker() {
        while (cursor < unique.length) {
          const s = unique[cursor++];
          map.set(s, await translateOne(s, l));
        }
      }
      await Promise.all(Array.from({ length: Math.min(6, unique.length || 1) }, worker));
      if (myGeneration !== generation) return;
      const changed = [];
      for (const n of nodes) {
        const s = sourceText(n);
        const translated = map.get(s);
        if (translated && n.isConnected && n.nodeValue !== translated) {
          n.__bithhashWriting = true;
          n.nodeValue = translated;
          changed.push(n);
        }
      }
      if (changed.length) {
        clearTimeout(writeTimer);
        writeTimer = setTimeout(() => changed.forEach(n => { try { n.__bithhashWriting = false; } catch (_) {} }), 0);
      }
      setHtml(l);
    } finally {
      translating = false;
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => translateDom(language), 160);
  }

  async function switchLanguage(next, persist) {
    const l = normalize(next);
    language = l;
    setLocal(l);
    setHtml(l);
    if (persist) await saveAccountLanguage(l);
    await translateDom(l);
    window.dispatchEvent(new CustomEvent('bithash:language-applied', { detail: { language: l } }));
  }

  function installObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(mutations => {
      const externalTextChange = mutations.some(m => m.type === 'characterData' && !m.target.__bithhashWriting);
      const added = mutations.some(m => [...m.addedNodes].some(n => n.nodeType === 1 || n.nodeType === 3));
      if (externalTextChange || added) schedule();
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  async function boot() {
    const local = getLocal();
    setHtml(local);
    const server = await readAccountLanguage();
    const selected = server || local || DEFAULT;
    language = normalize(selected);
    setLocal(language);
    setHtml(language);
    await translateDom(language);
    installObserver();
    document.documentElement.classList.add('bithhash-account-language-ready');
  }

  window.BitHashAccountLanguage = {
    get: () => language,
    set: l => switchLanguage(l, true),
    refresh: async () => switchLanguage((await readAccountLanguage()) || DEFAULT, false)
  };

  window.addEventListener('languagechange', e => {
    const requested = e.detail?.language || e.detail?.code;
    if (requested) switchLanguage(requested, true);
  });
  window.addEventListener('bithash:language-change', e => {
    const requested = e.detail?.language || e.detail?.code;
    if (requested) switchLanguage(requested, true);
  });

  const style = document.createElement('style');
  style.textContent = 'html.bithash-account-language-switch *{transition:none!important;animation:none!important}';
  (document.head || document.documentElement).appendChild(style);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once:true });
  else boot();
})();
