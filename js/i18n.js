/*
 * BitHash account-wide application localization runtime.
 *
 * IMPORTANT:
 * - This is NOT Google Translate and does not load a browser translation widget.
 * - The authenticated user's language stored by the BitHash backend is the source of truth.
 * - localStorage is used only as a short-lived boot cache so a returning device can render
 *   the correct language immediately while the account preference is revalidated.
 * - Translation happens silently inside the application and the page is revealed only after
 *   the initial language pass has completed or timed out.
 * - Translations are cached locally per device/language/text so repeated page loads do not
 *   repeatedly call a translation provider.
 */
(function () {
  'use strict';

  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API_BASE = 'https://bithash-backend-hz1a.onrender.com';
  const SETTINGS_URL = API_BASE + '/api/users/settings';
  const LANGUAGE_KEY = 'bithhash_language';
  const DEFAULT_LANGUAGE = 'en';

  // Public/open translation providers are used only as a translation engine.
  // No provider controls the user's language preference and no provider creates UI.
  const TRANSLATION_PROVIDERS = [
    'https://translate.argosopentech.com/translate',
    'https://libretranslate.de/translate'
  ];
  const MYMEMORY_URL = 'https://api.mymemory.translated.net/get';

  const BOOT_TIMEOUT = 6500;
  const SETTINGS_TIMEOUT = 4500;
  const PROVIDER_TIMEOUT = 5000;
  const MYMEMORY_TIMEOUT = 4500;
  const MAX_BATCH_ITEMS = 24;
  const MAX_BATCH_CHARS = 7000;
  const MAX_TEXT_BYTES = 1800;
  const SYNC_INTERVAL = 30000;
  const MUTATION_DEBOUNCE = 180;

  const RTL_LANGUAGES = new Set(['ar', 'fa', 'he', 'ur', 'ps', 'sd', 'ku']);
  const NON_TRANSLATABLE_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'PRE', 'CODE', 'SVG', 'CANVAS',
    'INPUT', 'TEXTAREA', 'OPTION', 'SELECT'
  ]);
  const DATA_CLASS_SKIP = /(^|[-_ ])(?:user|username|email|phone|wallet|address|hash|tx|transaction|amount|balance|price|timestamp|datetime|date|time|crypto|asset|symbol|id)([-_ ]|$)/i;

  let activeLanguage = DEFAULT_LANGUAGE;
  let initialized = false;
  let observer = null;
  let mutationTimer = null;
  let syncTimer = null;
  let saveChain = Promise.resolve();
  let lastBackendLanguage = null;
  let translationCacheDb = null;
  let translationCacheMemory = new Map();
  let translatedNodes = new Map();
  let translationGeneration = 0;

  function normalizeLanguage(value) {
    if (!value) return DEFAULT_LANGUAGE;
    const raw = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (!raw) return DEFAULT_LANGUAGE;
    if (['zh-cn', 'zh-sg', 'zh-hans', 'zh'].includes(raw)) return 'zh-CN';
    if (['zh-tw', 'zh-hk', 'zh-mo', 'zh-hant'].includes(raw)) return 'zh-TW';
    if (raw === 'pt-br') return 'pt';
    if (raw === 'he-il') return 'he';
    if (raw === 'fil') return 'tl';
    return raw.split('-')[0];
  }

  function providerLanguage(language) {
    const lang = normalizeLanguage(language);
    const map = {
      'zh-CN': 'zh',
      'zh-TW': 'zh',
      he: 'he',
      tl: 'tl'
    };
    return map[lang] || lang;
  }

  function getToken() {
    try {
      return localStorage.getItem('jwtToken') ||
        localStorage.getItem('token') ||
        localStorage.getItem('authToken') ||
        sessionStorage.getItem('jwtToken') ||
        sessionStorage.getItem('token') ||
        sessionStorage.getItem('authToken') || '';
    } catch (_) {
      return '';
    }
  }

  function isAuthenticated() {
    return Boolean(getToken());
  }

  function getCachedLanguage() {
    try {
      return normalizeLanguage(localStorage.getItem(LANGUAGE_KEY));
    } catch (_) {
      return DEFAULT_LANGUAGE;
    }
  }

  function setCachedLanguage(language) {
    try {
      localStorage.setItem(LANGUAGE_KEY, normalizeLanguage(language));
    } catch (_) {}
  }

  function setDocumentLanguage(language) {
    const lang = normalizeLanguage(language);
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL_LANGUAGES.has(lang) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = lang;
  }

  function installBootStyles() {
    if (!document.head || document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = [
      'html.bithhash-i18n-boot body{visibility:hidden!important}',
      'html.bithhash-i18n-ready body{visibility:visible!important}',
      '[dir="rtl"]{direction:rtl}'
    ].join('');
    document.head.appendChild(style);
  }

  function hideUntilReady() {
    installBootStyles();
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
    return { controller, clear: () => clearTimeout(timer) };
  }

  async function fetchJson(url, options, timeoutMs) {
    const signal = timeoutSignal(timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: signal.controller.signal });
      let body = null;
      try { body = await response.json(); } catch (_) {}
      return { response, body };
    } finally {
      signal.clear();
    }
  }

  function extractBackendLanguage(body) {
    const values = [
      body?.language,
      body?.locale,
      body?.languageCode,
      body?.preferredLanguage,
      body?.preferences?.language,
      body?.preferences?.locale,
      body?.data?.language,
      body?.data?.locale,
      body?.data?.preferences?.language,
      body?.user?.language,
      body?.user?.locale,
      body?.user?.preferences?.language,
      body?.settings?.language,
      body?.settings?.locale
    ];
    const found = values.find(value => typeof value === 'string' && value.trim());
    return found ? normalizeLanguage(found) : null;
  }

  async function readBackendSettings() {
    const token = getToken();
    if (!token) return null;

    try {
      const { response, body } = await fetchJson(
        SETTINGS_URL + '?_=' + Date.now(),
        {
          method: 'GET',
          headers: {
            Authorization: 'Bearer ' + token,
            Accept: 'application/json',
            'Cache-Control': 'no-cache'
          },
          credentials: 'include',
          cache: 'no-store'
        },
        SETTINGS_TIMEOUT
      );

      if (!response.ok) return null;
      return body || null;
    } catch (_) {
      return null;
    }
  }

  async function readBackendLanguage() {
    const settings = await readBackendSettings();
    return extractBackendLanguage(settings);
  }

  async function saveBackendLanguage(language) {
    const token = getToken();
    if (!token) return false;

    const normalized = normalizeLanguage(language);

    saveChain = saveChain.catch(() => false).then(async () => {
      try {
        // Keep the user's existing timezone. The BitHash settings endpoint stores
        // language and timezone together, so do not overwrite the timezone here.
        const current = await readBackendSettings();
        const timezone = current?.timezone || current?.data?.timezone || current?.preferences?.timezone || 'UTC';

        const { response } = await fetchJson(
          SETTINGS_URL,
          {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + token,
              Accept: 'application/json'
            },
            credentials: 'include',
            cache: 'no-store',
            body: JSON.stringify({ language: normalized, timezone })
          },
          SETTINGS_TIMEOUT
        );

        if (response.ok) lastBackendLanguage = normalized;
        return response.ok;
      } catch (_) {
        return false;
      }
    });

    return saveChain;
  }

  function isVisibleElement(element) {
    if (!element || element.nodeType !== 1) return false;
    const style = window.getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  }

  function shouldSkipElement(element) {
    if (!element || element.nodeType !== 1) return true;
    if (NON_TRANSLATABLE_TAGS.has(element.tagName)) return true;
    if (element.closest('[data-no-translate], [translate="no"], [aria-hidden="true"]')) return true;
    if (element.isContentEditable) return true;

    const id = String(element.id || '');
    const cls = String(element.className || '');
    const combined = id + ' ' + cls;
    if (DATA_CLASS_SKIP.test(combined)) return true;

    return false;
  }

  function normalizeText(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function looksLikeData(text) {
    const value = normalizeText(text);
    if (!value) return true;
    if (/^(https?:\/\/|www\.)/i.test(value)) return true;
    if (/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(value)) return true;
    if (/^0x[a-f0-9]{12,}$/i.test(value)) return true;
    if (/^[a-f0-9]{24,}$/i.test(value)) return true;
    if (/^[\d\s.,:%+$€£¥₿-]+$/.test(value)) return true;
    if (/^[A-Z0-9_-]{3,30}$/.test(value) && !/\s/.test(value)) return true;
    return false;
  }

  function collectTextNodes(root = document.body) {
    if (!root) return [];

    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent || shouldSkipElement(parent)) return NodeFilter.FILTER_REJECT;
        if (!isVisibleElement(parent)) return NodeFilter.FILTER_REJECT;

        const text = normalizeText(node.nodeValue);
        if (!text || text.length < 2 || looksLikeData(text)) return NodeFilter.FILTER_REJECT;
        if (text.length > 3500) return NodeFilter.FILTER_REJECT;
        if (translatedNodes.has(node)) return NodeFilter.FILTER_ACCEPT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    let node;
    while ((node = walker.nextNode())) nodes.push(node);
    return nodes;
  }

  function cacheKey(language, text) {
    return normalizeLanguage(language) + '|' + text;
  }

  function openCache() {
    if (translationCacheDb) return translationCacheDb;
    if (!('indexedDB' in window)) return null;

    try {
      translationCacheDb = new Promise(resolve => {
        const request = indexedDB.open('bithhash-i18n-cache-v2', 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('translations')) {
            db.createObjectStore('translations');
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      });
      return translationCacheDb;
    } catch (_) {
      return null;
    }
  }

  async function cacheGet(language, text) {
    const key = cacheKey(language, text);
    if (translationCacheMemory.has(key)) return translationCacheMemory.get(key);

    const dbPromise = openCache();
    if (!dbPromise) return null;
    const db = await dbPromise;
    if (!db) return null;

    return new Promise(resolve => {
      try {
        const request = db.transaction('translations', 'readonly').objectStore('translations').get(key);
        request.onsuccess = () => {
          const value = request.result || null;
          if (value) translationCacheMemory.set(key, value);
          resolve(value);
        };
        request.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function cacheSet(language, text, translated) {
    if (!translated || translated === text) return;
    const key = cacheKey(language, text);
    translationCacheMemory.set(key, translated);

    const dbPromise = openCache();
    if (!dbPromise) return;
    const db = await dbPromise;
    if (!db) return;

    try {
      const tx = db.transaction('translations', 'readwrite');
      tx.objectStore('translations').put(translated, key);
    } catch (_) {}
  }

  function utf8Bytes(text) {
    try { return new TextEncoder().encode(text).length; } catch (_) { return text.length; }
  }

  function chunks(items, maxItems, maxChars) {
    const output = [];
    let batch = [];
    let chars = 0;

    for (const item of items) {
      const size = item.text.length;
      if (batch.length && (batch.length >= maxItems || chars + size > maxChars)) {
        output.push(batch);
        batch = [];
        chars = 0;
      }
      batch.push(item);
      chars += size;
    }
    if (batch.length) output.push(batch);
    return output;
  }

  async function libreTranslateBatch(items, language) {
    const source = 'en';
    const target = providerLanguage(language);
    const payload = {
      q: items.map(item => item.text),
      source,
      target,
      format: 'text'
    };

    for (const endpoint of TRANSLATION_PROVIDERS) {
      const signal = timeoutSignal(PROVIDER_TIMEOUT);
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload),
          signal: signal.controller.signal,
          cache: 'no-store'
        });

        if (!response.ok) continue;
        const data = await response.json();
        const values = Array.isArray(data.translatedText)
          ? data.translatedText
          : (Array.isArray(data.translations) ? data.translations.map(x => x.translatedText || x) : null);

        if (!values || values.length !== items.length) continue;
        return values.map(value => String(value || '').trim());
      } catch (_) {
        // Try the next provider.
      } finally {
        signal.clear();
      }
    }

    return null;
  }

  async function myMemoryTranslate(text, language) {
    const target = providerLanguage(language);
    if (utf8Bytes(text) > 500) return null;

    const signal = timeoutSignal(MYMEMORY_TIMEOUT);
    try {
      const url = new URL(MYMEMORY_URL);
      url.searchParams.set('q', text);
      url.searchParams.set('langpair', 'en|' + target);
      url.searchParams.set('mt', '1');

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: signal.controller.signal,
        cache: 'no-store'
      });
      if (!response.ok) return null;

      const data = await response.json();
      const translated = data?.responseData?.translatedText;
      if (!translated || /MYMEMORY WARNING/i.test(translated)) return null;
      return String(translated).trim();
    } catch (_) {
      return null;
    } finally {
      signal.clear();
    }
  }

  async function translateItems(items, language) {
    if (!items.length || language === DEFAULT_LANGUAGE) return;

    const missing = [];
    for (const item of items) {
      const cached = await cacheGet(language, item.text);
      if (cached) {
        item.node.textContent = cached;
        translatedNodes.set(item.node, item.text);
      } else {
        missing.push(item);
      }
    }

    if (!missing.length) return;

    const generation = translationGeneration;
    const batches = chunks(missing, MAX_BATCH_ITEMS, MAX_BATCH_CHARS);

    for (const batch of batches) {
      if (generation !== translationGeneration) return;

      const translated = await libreTranslateBatch(batch, language);
      if (translated) {
        for (let i = 0; i < batch.length; i++) {
          const source = batch[i].text;
          const value = translated[i];
          if (!value || value === source) continue;
          await cacheSet(language, source, value);
          if (batch[i].node.isConnected) {
            batch[i].node.textContent = value;
            translatedNodes.set(batch[i].node, source);
          }
        }
        continue;
      }

      // Final free fallback. MyMemory has a 500-byte segment limit, so only
      // request segments it can safely accept.
      for (const item of batch) {
        if (generation !== translationGeneration) return;
        if (utf8Bytes(item.text) > MAX_TEXT_BYTES) continue;
        const value = await myMemoryTranslate(item.text, language);
        if (!value || value === item.text) continue;
        await cacheSet(language, item.text, value);
        if (item.node.isConnected) {
          item.node.textContent = value;
          translatedNodes.set(item.node, item.text);
        }
      }
    }
  }

  function restoreOriginalTranslations() {
    translatedNodes.forEach((original, node) => {
      if (node && node.isConnected) node.textContent = original;
    });
    translatedNodes.clear();
  }

  async function translateCurrentPage() {
    if (activeLanguage === DEFAULT_LANGUAGE) return;

    restoreOriginalTranslations();
    const nodes = collectTextNodes();
    const items = nodes.map(node => ({ node, text: normalizeText(node.nodeValue) }));
    await translateItems(items, activeLanguage);
  }

  function scheduleDomTranslation() {
    if (mutationTimer) clearTimeout(mutationTimer);
    mutationTimer = setTimeout(() => {
      mutationTimer = null;
      if (activeLanguage !== DEFAULT_LANGUAGE) {
        translateCurrentPage().catch(() => {});
      }
    }, MUTATION_DEBOUNCE);
  }

  function observeDom() {
    if (observer || !document.body || !window.MutationObserver) return;
    observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList' && record.addedNodes.length) {
          scheduleDomTranslation();
          return;
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function bindLanguageControls() {
    document.querySelectorAll(
      'select[id*="language" i],select[name*="language" i],select[id*="locale" i],select[name*="locale" i],'
      + '[data-language],[data-lang],[data-language-code]'
    ).forEach(element => {
      if (element.dataset.bithhashLanguageBound === '1') return;
      element.dataset.bithhashLanguageBound = '1';
      element.addEventListener('change', () => {
        const value = element.dataset.language || element.dataset.lang || element.dataset.languageCode || element.value;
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

  async function applyLanguage(language, options = {}) {
    const lang = normalizeLanguage(language);
    const generation = ++translationGeneration;
    activeLanguage = lang;
    setCachedLanguage(lang);
    setDocumentLanguage(lang);
    bindLanguageControls();

    if (lang === DEFAULT_LANGUAGE) {
      restoreOriginalTranslations();
      reveal();
      return true;
    }

    await translateCurrentPage();
    if (generation === translationGeneration && !options.keepHidden) reveal();
    return generation === translationGeneration;
  }

  async function setLanguage(language) {
    const lang = normalizeLanguage(language);
    if (!lang) return;

    await applyLanguage(lang, { keepHidden: false });

    // The database write is deliberately silent and does not block the UI.
    saveBackendLanguage(lang).catch(() => {});

    window.dispatchEvent(new CustomEvent('bithhash:languagechange', {
      detail: { language: lang, source: 'account-preference' }
    }));
    window.dispatchEvent(new CustomEvent('languagechange', {
      detail: { language: lang }
    }));
  }

  async function reconcileFromBackend() {
    if (!isAuthenticated()) return null;
    const language = await readBackendLanguage();
    if (!language) return null;

    lastBackendLanguage = language;
    if (language !== activeLanguage) {
      await applyLanguage(language);
    } else {
      setDocumentLanguage(language);
      bindLanguageControls();
    }
    return language;
  }

  function startAccountSync() {
    if (syncTimer) return;
    syncTimer = setInterval(() => {
      if (!document.hidden && isAuthenticated()) reconcileFromBackend().catch(() => {});
    }, SYNC_INTERVAL);

    window.addEventListener('focus', () => reconcileFromBackend().catch(() => {}));
    window.addEventListener('pageshow', () => reconcileFromBackend().catch(() => {}));
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    hideUntilReady();
    installBootStyles();

    // Unauthenticated/public pages use English unless the user has an explicit
    // cached account language from a previous authenticated session. Once a token
    // exists, the backend preference always wins.
    const cached = getCachedLanguage();
    setDocumentLanguage(isAuthenticated() ? cached : DEFAULT_LANGUAGE);

    let backendLanguage = null;
    if (isAuthenticated()) {
      backendLanguage = await readBackendLanguage();
    }

    const initialLanguage = backendLanguage || (isAuthenticated() ? cached : DEFAULT_LANGUAGE);
    lastBackendLanguage = backendLanguage;

    // Do not make a user stare at a loading screen because a translation provider
    // is unavailable. The account language is established first; translation is
    // best-effort and cached for subsequent visits.
    const translationPromise = applyLanguage(initialLanguage, { keepHidden: true });
    await Promise.race([
      translationPromise,
      new Promise(resolve => setTimeout(resolve, BOOT_TIMEOUT))
    ]);

    reveal();
    observeDom();
    bindLanguageControls();
    startAccountSync();

    // If the backend was temporarily unavailable during boot, reconcile shortly
    // after authentication/network recovery without changing the user's cache.
    if (isAuthenticated() && !backendLanguage) {
      setTimeout(() => reconcileFromBackend().catch(() => {}), 1200);
    }
  }

  window.BithHashI18n = {
    initialize,
    setLanguage,
    getLanguage: () => activeLanguage,
    refreshFromBackend: reconcileFromBackend
  };

  try { hideUntilReady(); } catch (_) {}
  setTimeout(() => initialize().catch(() => reveal()), 0);
})();
