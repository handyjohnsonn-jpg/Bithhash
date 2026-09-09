/* BitHash account-wide localization runtime
 *
 * The backend account preference is the source of truth. This file is loaded globally
 * by tracker.js, so every page uses the same language runtime.
 *
 * Design goals:
 *  - account preference, not browser language, decides the language for authenticated users
 *  - GET/PATCH /api/users/preferences is the primary preference API
 *  - translation is silent
 *  - language switches are atomic: the DOM is not rewritten one node at a time
 *  - dynamic content is translated without re-translating the whole page
 *  - text, placeholders, titles, aria-labels and image alt text are covered
 *  - values such as wallet addresses, hashes, IDs and numeric balances are never translated
 *  - cached translations make subsequent pages fast and prevent visible flicker
 */
(function () {
  'use strict';

  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API_BASE = 'https://bithash-backend-hz1a.onrender.com';
  const PREFERENCES_URL = API_BASE + '/api/users/preferences';
  const SETTINGS_URL = API_BASE + '/api/users/settings';
  const LANGUAGE_KEY = 'bithhash_language';
  const DEFAULT_LANGUAGE = 'en';
  const CACHE_DB = 'bithhash-i18n-cache-v3';
  const CACHE_STORE = 'translations';
  const BOOT_TIMEOUT = 5000;
  const REQUEST_TIMEOUT = 5000;
  const MAX_TEXT_LENGTH = 1800;
  const MAX_CONCURRENT = 6;
  const MUTATION_DELAY = 120;

  // Google Translate's public endpoint is used as the first free translation engine.
  // MyMemory is a fallback. Neither provider stores or decides the user's preference.
  const GOOGLE_TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single';
  const MYMEMORY_URL = 'https://api.mymemory.translated.net/get';

  const RTL_LANGUAGES = new Set(['ar', 'fa', 'he', 'ur', 'ps', 'sd', 'ku']);
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'PRE', 'CODE', 'SVG', 'CANVAS',
    'INPUT', 'TEXTAREA', 'OPTION', 'SELECT'
  ]);
  const SKIP_ATTRIBUTES = ['data-no-translate', 'translate'];
  const DATA_LIKE_CLASS = /(^|[-_ ])(?:wallet|address|hash|tx|transaction|amount|balance|price|timestamp|datetime|crypto|symbol|uuid|identifier|account[-_ ]?id|user[-_ ]?id)([-_ ]|$)/i;

  let activeLanguage = DEFAULT_LANGUAGE;
  let initialized = false;
  let observer = null;
  let mutationTimer = null;
  let syncTimer = null;
  let cacheDbPromise = null;
  let cacheMemory = new Map();
  let sourceByNode = new WeakMap();
  let sourceByAttribute = new WeakMap();
  let switchGeneration = 0;
  let saveChain = Promise.resolve();

  function normalizeLanguage(value) {
    if (!value) return DEFAULT_LANGUAGE;
    const raw = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (!raw) return DEFAULT_LANGUAGE;
    if (['zh-cn', 'zh-sg', 'zh-hans'].includes(raw)) return 'zh-CN';
    if (['zh-tw', 'zh-hk', 'zh-mo', 'zh-hant'].includes(raw)) return 'zh-TW';
    if (raw === 'zh') return 'zh-CN';
    if (raw === 'pt-br') return 'pt';
    if (raw === 'he-il') return 'he';
    if (raw === 'fil') return 'tl';
    return raw.split('-')[0];
  }

  function providerLanguage(language) {
    const lang = normalizeLanguage(language);
    return lang === 'zh-CN' || lang === 'zh-TW' ? lang : lang;
  }

  function getToken() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') ||
        localStorage.getItem('authToken') || sessionStorage.getItem('jwtToken') ||
        sessionStorage.getItem('token') || sessionStorage.getItem('authToken') || '';
    } catch (_) { return ''; }
  }

  function authenticated() { return !!getToken(); }

  function cachedLanguage() {
    try { return normalizeLanguage(localStorage.getItem(LANGUAGE_KEY)); }
    catch (_) { return DEFAULT_LANGUAGE; }
  }

  function cacheLanguage(language) {
    try { localStorage.setItem(LANGUAGE_KEY, normalizeLanguage(language)); } catch (_) {}
  }

  function setDocumentLanguage(language) {
    const lang = normalizeLanguage(language);
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL_LANGUAGES.has(lang) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = lang;
  }

  function installBootStyle() {
    if (!document.head || document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = [
      'html.bithhash-i18n-boot body{visibility:hidden!important}',
      'html.bithhash-i18n-ready body{visibility:visible!important}',
      'html.bithhash-i18n-switch *{transition:none!important;animation:none!important}',
      '[dir="rtl"]{direction:rtl}'
    ].join('');
    document.head.appendChild(style);
  }

  function bootHide() {
    installBootStyle();
    document.documentElement.classList.add('bithhash-i18n-boot');
    document.documentElement.classList.remove('bithhash-i18n-ready');
  }

  function reveal() {
    document.documentElement.classList.remove('bithhash-i18n-boot');
    document.documentElement.classList.add('bithhash-i18n-ready');
  }

  function timeoutSignal(ms) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return { signal: controller.signal, clear: () => clearTimeout(timer) };
  }

  async function jsonFetch(url, options = {}, timeout = REQUEST_TIMEOUT) {
    const t = timeoutSignal(timeout);
    try {
      const response = await fetch(url, { ...options, signal: t.signal });
      let body = null;
      try { body = await response.json(); } catch (_) {}
      return { response, body };
    } catch (_) {
      return { response: null, body: null };
    } finally { t.clear(); }
  }

  function findLanguage(value, depth = 0) {
    if (depth > 4 || value == null) return null;
    if (typeof value === 'string') {
      const n = normalizeLanguage(value);
      return n !== DEFAULT_LANGUAGE || value.toLowerCase() === 'en' ? n : null;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = findLanguage(item, depth + 1);
        if (found) return found;
      }
      return null;
    }
    if (typeof value !== 'object') return null;

    const preferredKeys = [
      'language', 'preferredLanguage', 'languageCode', 'locale', 'preferredLocale'
    ];
    for (const key of preferredKeys) {
      if (typeof value[key] === 'string' && value[key].trim()) return normalizeLanguage(value[key]);
    }
    for (const key of ['preferences', 'data', 'user', 'settings']) {
      if (value[key]) {
        const found = findLanguage(value[key], depth + 1);
        if (found) return found;
      }
    }
    return null;
  }

  async function readAccountLanguage() {
    const token = getToken();
    if (!token) return null;
    const headers = { Authorization: 'Bearer ' + token, Accept: 'application/json', 'Cache-Control': 'no-cache' };
    const first = await jsonFetch(PREFERENCES_URL + '?_=' + Date.now(), {
      method: 'GET', headers, credentials: 'include', cache: 'no-store'
    });
    if (first.response && first.response.ok) {
      const found = findLanguage(first.body);
      if (found) return found;
    }

    // Compatibility fallback for installations that still expose /settings.
    const second = await jsonFetch(SETTINGS_URL + '?_=' + Date.now(), {
      method: 'GET', headers, credentials: 'include', cache: 'no-store'
    });
    return second.response && second.response.ok ? findLanguage(second.body) : null;
  }

  async function saveAccountLanguage(language) {
    const token = getToken();
    if (!token) return false;
    const normalized = normalizeLanguage(language);

    saveChain = saveChain.catch(() => false).then(async () => {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
        Accept: 'application/json'
      };

      const primary = await jsonFetch(PREFERENCES_URL, {
        method: 'PATCH', headers, credentials: 'include', cache: 'no-store',
        body: JSON.stringify({ language: normalized })
      });
      if (primary.response && primary.response.ok) return true;

      // Compatibility fallback: some older backend builds store language with timezone.
      const current = await jsonFetch(SETTINGS_URL + '?_=' + Date.now(), {
        method: 'GET', headers, credentials: 'include', cache: 'no-store'
      });
      const timezone = current.body?.timezone || current.body?.data?.timezone ||
        current.body?.preferences?.timezone || current.body?.settings?.timezone || 'UTC';

      const fallback = await jsonFetch(SETTINGS_URL, {
        method: 'PUT', headers, credentials: 'include', cache: 'no-store',
        body: JSON.stringify({ language: normalized, timezone })
      });
      return !!(fallback.response && fallback.response.ok);
    });

    return saveChain;
  }

  function normalizeText(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }

  function hasSkipAttribute(element) {
    if (!element) return true;
    if (SKIP_ATTRIBUTES.some(attr => element.hasAttribute(attr))) {
      if (element.getAttribute('translate') === 'yes') return false;
      return true;
    }
    if (element.closest('[data-no-translate], [translate="no"]')) return true;
    return false;
  }

  function shouldSkipElement(element) {
    if (!element || element.nodeType !== 1) return true;
    if (SKIP_TAGS.has(element.tagName)) return true;
    if (hasSkipAttribute(element)) return true;
    if (element.isContentEditable) return true;
    if (element.closest('[aria-hidden="true"]')) return true;
    return false;
  }

  function looksLikeData(text, element) {
    const value = normalizeText(text);
    if (!value) return true;
    if (/^(https?:\/\/|www\.)/i.test(value)) return true;
    if (/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(value)) return true;
    if (/^0x[a-f0-9]{12,}$/i.test(value)) return true;
    if (/^[a-f0-9]{24,}$/i.test(value)) return true;
    if (/^[\d\s.,:%+$€£¥₿()/-]+$/.test(value)) return true;
    if (element && DATA_LIKE_CLASS.test(String(element.className || '') + ' ' + String(element.id || ''))) {
      // A class named balance/address often wraps both labels and values. Only skip
      // the text when it itself looks like a data value, not merely because of the class.
      return /^[A-Z0-9_:\-./]+$/.test(value) && !/\s/.test(value);
    }
    return false;
  }

  function collectNodes(root = document.body) {
    if (!root) return { text: [], attributes: [] };
    const text = [];
    const attributes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent || shouldSkipElement(parent)) return NodeFilter.FILTER_REJECT;
        const source = sourceByNode.get(node) || normalizeText(node.nodeValue);
        if (!source || source.length < 2 || source.length > MAX_TEXT_LENGTH || looksLikeData(source, parent)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) text.push({ node, source: sourceByNode.get(node) || normalizeText(node.nodeValue) });

    root.querySelectorAll?.('[placeholder],[title],[aria-label],[alt]').forEach(element => {
      if (shouldSkipElement(element)) return;
      for (const attr of ['placeholder', 'title', 'aria-label', 'alt']) {
        if (!element.hasAttribute(attr)) continue;
        const current = element.getAttribute(attr) || '';
        const source = sourceByAttribute.get(element)?.[attr] || normalizeText(current);
        if (!source || source.length < 2 || source.length > MAX_TEXT_LENGTH || looksLikeData(source, element)) continue;
        attributes.push({ element, attr, source });
      }
    });
    return { text, attributes };
  }

  function openCache() {
    if (cacheDbPromise) return cacheDbPromise;
    if (!window.indexedDB) return null;
    cacheDbPromise = new Promise(resolve => {
      try {
        const request = indexedDB.open(CACHE_DB, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(CACHE_STORE)) db.createObjectStore(CACHE_STORE);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch (_) { resolve(null); }
    });
    return cacheDbPromise;
  }

  async function cacheGet(language, source) {
    const key = normalizeLanguage(language) + '|' + source;
    if (cacheMemory.has(key)) return cacheMemory.get(key);
    const dbPromise = openCache();
    if (!dbPromise) return null;
    const db = await dbPromise;
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const request = db.transaction(CACHE_STORE, 'readonly').objectStore(CACHE_STORE).get(key);
        request.onsuccess = () => {
          const value = request.result || null;
          if (value) cacheMemory.set(key, value);
          resolve(value);
        };
        request.onerror = () => resolve(null);
      } catch (_) { resolve(null); }
    });
  }

  async function cacheSet(language, source, translated) {
    if (!translated || translated === source) return;
    const key = normalizeLanguage(language) + '|' + source;
    cacheMemory.set(key, translated);
    const dbPromise = openCache();
    if (!dbPromise) return;
    const db = await dbPromise;
    if (!db) return;
    try { db.transaction(CACHE_STORE, 'readwrite').objectStore(CACHE_STORE).put(translated, key); } catch (_) {}
  }

  async function googleTranslate(source, language) {
    const target = providerLanguage(language);
    const t = timeoutSignal(REQUEST_TIMEOUT);
    try {
      const url = new URL(GOOGLE_TRANSLATE_URL);
      url.searchParams.set('client', 'gtx');
      url.searchParams.set('sl', 'en');
      url.searchParams.set('tl', target);
      url.searchParams.set('dt', 't');
      url.searchParams.set('q', source);
      const response = await fetch(url.toString(), { method: 'GET', signal: t.signal, cache: 'no-store' });
      if (!response.ok) return null;
      const data = await response.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
      const result = data[0].map(part => Array.isArray(part) ? part[0] : '').filter(Boolean).join('');
      return result.trim() || null;
    } catch (_) { return null; }
    finally { t.clear(); }
  }

  async function myMemoryTranslate(source, language) {
    if (source.length > 500) return null;
    const t = timeoutSignal(REQUEST_TIMEOUT);
    try {
      const url = new URL(MYMEMORY_URL);
      url.searchParams.set('q', source);
      url.searchParams.set('langpair', 'en|' + providerLanguage(language));
      url.searchParams.set('mt', '1');
      const response = await fetch(url.toString(), { method: 'GET', signal: t.signal, cache: 'no-store' });
      if (!response.ok) return null;
      const data = await response.json();
      const result = data?.responseData?.translatedText;
      if (!result || /MYMEMORY WARNING/i.test(result)) return null;
      return String(result).trim() || null;
    } catch (_) { return null; }
    finally { t.clear(); }
  }

  async function translateOne(source, language) {
    if (language === DEFAULT_LANGUAGE || !source) return source;
    const cached = await cacheGet(language, source);
    if (cached) return cached;

    let result = await googleTranslate(source, language);
    if (!result || result === source) result = await myMemoryTranslate(source, language);
    if (result && result !== source) await cacheSet(language, source, result);
    return result || source;
  }

  async function translateEntries(entries, language, generation) {
    const result = [];
    let index = 0;
    async function worker() {
      while (index < entries.length) {
        if (generation !== switchGeneration) return;
        const current = entries[index++];
        const translated = await translateOne(current.source, language);
        result.push({ ...current, translated });
      }
    }
    const workers = Math.min(MAX_CONCURRENT, Math.max(1, entries.length));
    await Promise.all(Array.from({ length: workers }, worker));
    return generation === switchGeneration ? result : [];
  }

  function rememberAttributeSource(element, attr, source) {
    const map = sourceByAttribute.get(element) || {};
    if (!map[attr]) map[attr] = source;
    sourceByAttribute.set(element, map);
  }

  function atomicallyApply(entries) {
    requestAnimationFrame(() => {
      for (const entry of entries) {
        if (!entry.node?.isConnected && !entry.element?.isConnected) continue;
        if (entry.node) {
          sourceByNode.set(entry.node, entry.source);
          entry.node.nodeValue = entry.translated;
        } else if (entry.element) {
          rememberAttributeSource(entry.element, entry.attr, entry.source);
          entry.element.setAttribute(entry.attr, entry.translated);
        }
      }
    });
  }

  async function translatePage(language, root = document.body, generation = switchGeneration) {
    if (language === DEFAULT_LANGUAGE) return true;
    const collected = collectNodes(root);
    const entries = [
      ...collected.text.map(item => ({ ...item, node: item.node })),
      ...collected.attributes.map(item => ({ ...item, element: item.element }))
    ];
    if (!entries.length) return true;
    const translated = await translateEntries(entries, language, generation);
    if (generation !== switchGeneration) return false;
    atomicallyApply(translated);
    return true;
  }

  function restoreSources() {
    const collected = collectNodes(document.body);
    // Restore text nodes using the stored source before switching away from a language.
    collected.text.forEach(item => {
      const source = sourceByNode.get(item.node);
      if (source) item.node.nodeValue = source;
    });
    collected.attributes.forEach(item => {
      const map = sourceByAttribute.get(item.element);
      const source = map?.[item.attr];
      if (source) item.element.setAttribute(item.attr, source);
    });
  }

  async function applyLanguage(language, options = {}) {
    const lang = normalizeLanguage(language);
    const generation = ++switchGeneration;
    activeLanguage = lang;
    cacheLanguage(lang);
    setDocumentLanguage(lang);
    bindLanguageControls();

    if (lang === DEFAULT_LANGUAGE) {
      restoreSources();
      reveal();
      return true;
    }

    // During a live switch the old language remains visible. The new language is
    // fetched and committed in one animation frame, eliminating the shaking/flicker
    // caused by changing hundreds of DOM nodes one by one.
    document.documentElement.classList.add('bithhash-i18n-switch');
    const ok = await translatePage(lang, document.body, generation);
    if (generation !== switchGeneration) return false;
    document.documentElement.classList.remove('bithhash-i18n-switch');
    if (!options.keepHidden) reveal();
    return ok;
  }

  async function setLanguage(language) {
    const lang = normalizeLanguage(language);
    if (!lang) return;
    await applyLanguage(lang);

    // Save only after the visual switch; never show a translating/loading UI.
    saveAccountLanguage(lang).catch(() => {});
    window.dispatchEvent(new CustomEvent('bithhash:languagechange', {
      detail: { language: lang, source: 'account-preference' }
    }));
    window.dispatchEvent(new CustomEvent('languagechange', { detail: { language: lang } }));
  }

  function bindLanguageControls() {
    const selectors = [
      'select[id*="language" i]', 'select[name*="language" i]',
      'select[id*="locale" i]', 'select[name*="locale" i]',
      '[data-language]', '[data-lang]', '[data-language-code]'
    ];
    document.querySelectorAll(selectors.join(',')).forEach(element => {
      if (element.dataset.bithhashLanguageBound === '1') return;
      element.dataset.bithhashLanguageBound = '1';
      element.addEventListener('change', () => {
        const value = element.dataset.language || element.dataset.lang ||
          element.dataset.languageCode || element.value;
        if (value) setLanguage(value).catch(() => {});
      }, true);
    });

    const list = document.getElementById('language-list');
    if (list && list.dataset.bithhashLanguageBound !== '1') {
      list.dataset.bithhashLanguageBound = '1';
      list.addEventListener('click', event => {
        const item = event.target.closest('[data-code],[data-language],[data-lang],[data-language-code]');
        if (!item || !list.contains(item)) return;
        const value = item.dataset.code || item.dataset.language || item.dataset.lang || item.dataset.languageCode;
        if (value) setLanguage(value).catch(() => {});
      }, true);
    }
  }

  function scheduleDynamicTranslation() {
    clearTimeout(mutationTimer);
    mutationTimer = setTimeout(async () => {
      mutationTimer = null;
      if (!initialized || activeLanguage === DEFAULT_LANGUAGE) return;
      // Translate only newly inserted DOM. Never restore/retranslate the entire page.
      const generation = switchGeneration;
      const pendingRoots = observer?._bithhashPendingRoots || [];
      observer._bithhashPendingRoots = [];
      for (const root of pendingRoots) {
        if (generation !== switchGeneration || !root?.isConnected) return;
        await translatePage(activeLanguage, root, generation);
      }
      bindLanguageControls();
    }, MUTATION_DELAY);
  }

  function observeDom() {
    if (observer || !document.body || !window.MutationObserver) return;
    observer = new MutationObserver(records => {
      if (!observer._bithhashPendingRoots) observer._bithhashPendingRoots = [];
      for (const record of records) {
        if (record.type !== 'childList' || !record.addedNodes.length) continue;
        record.addedNodes.forEach(node => {
          if (node.nodeType === 1) observer._bithhashPendingRoots.push(node);
        });
      }
      if (observer._bithhashPendingRoots.length) scheduleDynamicTranslation();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  async function reconcileFromBackend() {
    if (!authenticated()) return null;
    const language = await readAccountLanguage();
    if (!language) return null;
    if (language !== activeLanguage) await applyLanguage(language);
    else setDocumentLanguage(language);
    return language;
  }

  function startAccountSync() {
    if (syncTimer) return;
    syncTimer = setInterval(() => {
      if (!document.hidden && authenticated()) reconcileFromBackend().catch(() => {});
    }, 30000);
    window.addEventListener('focus', () => reconcileFromBackend().catch(() => {}));
    window.addEventListener('pageshow', () => reconcileFromBackend().catch(() => {}));
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    installBootStyle();
    bootHide();

    const cached = cachedLanguage();
    const initial = authenticated() ? cached : DEFAULT_LANGUAGE;
    setDocumentLanguage(initial);

    let backendLanguage = null;
    if (authenticated()) backendLanguage = await readAccountLanguage();
    const selected = backendLanguage || initial;

    // Establish the account language before the page is revealed. If translation
    // providers are unavailable, reveal the page rather than leaving it blank.
    const translation = applyLanguage(selected, { keepHidden: true });
    await Promise.race([translation, new Promise(resolve => setTimeout(resolve, BOOT_TIMEOUT))]);
    reveal();
    observeDom();
    bindLanguageControls();
    startAccountSync();

    if (authenticated() && !backendLanguage) {
      setTimeout(() => reconcileFromBackend().catch(() => {}), 1000);
    }
  }

  window.BithHashI18n = {
    initialize,
    setLanguage,
    getLanguage: () => activeLanguage,
    refreshFromBackend: reconcileFromBackend
  };

  try { bootHide(); } catch (_) {}
  setTimeout(() => initialize().catch(() => reveal()), 0);
})();
