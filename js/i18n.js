/*
 * BitHash Frontend Language Runtime
 *
 * The user's language is read from the authenticated backend preference and
 * applied to every frontend page through Google Translate's page translator.
 * This intentionally lives in one shared file so all self-contained HTML pages
 * use the exact same language source of truth.
 */
(function () {
  'use strict';

  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API_BASE_URL = 'https://bithash-backend-hz1a.onrender.com';
  const LANGUAGE_KEY = 'bithhash_language';
  const DEFAULT_LANGUAGE = 'en';
  const GOOGLE_COOKIE = 'googtrans';
  const GOOGLE_SOURCE = 'en';

  function normalizeLanguage(value) {
    if (!value) return DEFAULT_LANGUAGE;
    const raw = String(value).trim().toLowerCase().replace('_', '-');
    if (!raw) return DEFAULT_LANGUAGE;
    return raw.split('-')[0];
  }

  function getToken() {
    try {
      return localStorage.getItem('jwtToken') || localStorage.getItem('token') || '';
    } catch (_) {
      return '';
    }
  }

  function getCookie(name) {
    const prefix = name + '=';
    const item = document.cookie.split(';').map(v => v.trim()).find(v => v.indexOf(prefix) === 0);
    return item ? decodeURIComponent(item.slice(prefix.length)) : '';
  }

  function setCookie(name, value) {
    const encoded = encodeURIComponent(value);
    document.cookie = name + '=' + encoded + '; path=/; max-age=31536000; SameSite=Lax';
    if (location.hostname) {
      document.cookie = name + '=' + encoded + '; domain=' + location.hostname + '; path=/; max-age=31536000; SameSite=Lax';
    }
  }

  function clearGoogleLanguageCookie() {
    document.cookie = GOOGLE_COOKIE + '=; path=/; max-age=0; SameSite=Lax';
    if (location.hostname) {
      document.cookie = GOOGLE_COOKIE + '=; domain=' + location.hostname + '; path=/; max-age=0; SameSite=Lax';
    }
  }

  function setGoogleLanguage(language) {
    const lang = normalizeLanguage(language);
    if (lang === DEFAULT_LANGUAGE) {
      clearGoogleLanguageCookie();
    } else {
      setCookie(GOOGLE_COOKIE, '/' + GOOGLE_SOURCE + '/' + lang);
    }
  }

  function saveLocalLanguage(language) {
    try {
      localStorage.setItem(LANGUAGE_KEY, normalizeLanguage(language));
    } catch (_) {}
  }

  function getLocalLanguage() {
    try {
      return normalizeLanguage(localStorage.getItem(LANGUAGE_KEY));
    } catch (_) {
      return DEFAULT_LANGUAGE;
    }
  }

  async function getBackendLanguage() {
    const token = getToken();
    if (!token) return null;

    try {
      const response = await fetch(API_BASE_URL + '/api/users/preferences', {
        method: 'GET',
        headers: {
          'Authorization': 'Bearer ' + token,
          'Accept': 'application/json'
        },
        credentials: 'include'
      });

      if (!response.ok) return null;
      const body = await response.json();
      const candidates = [
        body && body.language,
        body && body.locale,
        body && body.languageCode,
        body && body.preferredLanguage,
        body && body.preferences && body.preferences.language,
        body && body.preferences && body.preferences.locale,
        body && body.data && body.data.language,
        body && body.data && body.data.locale,
        body && body.data && body.data.preferences && body.data.preferences.language,
        body && body.user && body.user.language,
        body && body.user && body.user.preferences && body.user.preferences.language
      ];

      const found = candidates.find(v => typeof v === 'string' && v.trim());
      return found ? normalizeLanguage(found) : null;
    } catch (error) {
      console.warn('[BitHash i18n] Could not read backend language:', error);
      return null;
    }
  }

  async function saveBackendLanguage(language) {
    const token = getToken();
    if (!token) return false;

    try {
      const response = await fetch(API_BASE_URL + '/api/users/preferences', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token,
          'Accept': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({ language: normalizeLanguage(language) })
      });
      return response.ok;
    } catch (error) {
      console.warn('[BitHash i18n] Could not save backend language:', error);
      return false;
    }
  }

  function updateDocumentLanguage(language) {
    const lang = normalizeLanguage(language);
    document.documentElement.setAttribute('lang', lang);
    document.documentElement.setAttribute('data-bithhash-language', lang);
  }

  function loadGoogleTranslator() {
    if (window.google && window.google.translate) return;
    if (document.getElementById('bithhash-google-translate-script')) return;

    window.googleTranslateElementInit = function () {
      try {
        const mount = document.getElementById('bithhash-google-translate');
        if (!mount || !window.google || !google.translate) return;
        new google.translate.TranslateElement({
          pageLanguage: GOOGLE_SOURCE,
          autoDisplay: false,
          multilanguagePage: true
        }, mount);
      } catch (error) {
        console.warn('[BitHash i18n] Google translator initialization failed:', error);
      }
    };

    const script = document.createElement('script');
    script.id = 'bithhash-google-translate-script';
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onerror = function () {
      console.warn('[BitHash i18n] Google translation service could not be loaded.');
    };
    document.head.appendChild(script);
  }

  function ensureMount() {
    if (document.getElementById('bithhash-google-translate')) return;
    const mount = document.createElement('div');
    mount.id = 'bithhash-google-translate';
    mount.setAttribute('aria-hidden', 'true');
    mount.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;overflow:hidden;z-index:-1;opacity:0;pointer-events:none;';
    (document.body || document.documentElement).appendChild(mount);
  }

  function hideGoogleChrome() {
    if (document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = [
      '.goog-te-banner-frame.skiptranslate{display:none!important}',
      'body{top:0!important}',
      '.goog-te-balloon-frame{display:none!important}',
      '#goog-gt-tt{display:none!important}',
      '.goog-te-gadget{font-size:0!important}',
      '.goog-logo-link{display:none!important}',
      '.goog-te-gadget-icon{display:none!important}',
      'iframe.goog-te-menu-frame{z-index:2147483647!important}'
    ].join('');
    document.head.appendChild(style);
  }

  function findLanguageControls() {
    const controls = [];
    document.querySelectorAll('select, input, button, [data-language], [data-lang]').forEach(el => {
      const id = String(el.id || '').toLowerCase();
      const name = String(el.getAttribute('name') || '').toLowerCase();
      const dataLanguage = el.getAttribute('data-language') || el.getAttribute('data-lang');
      if (id.includes('language') || id.includes('locale') || name.includes('language') || name.includes('locale') || dataLanguage) {
        controls.push(el);
      }
    });
    return controls;
  }

  function extractControlLanguage(el) {
    if (el.matches('[data-language]')) return normalizeLanguage(el.getAttribute('data-language'));
    if (el.matches('[data-lang]')) return normalizeLanguage(el.getAttribute('data-lang'));
    if (el.tagName === 'SELECT') return normalizeLanguage(el.value);
    return null;
  }

  function bindLanguageControls() {
    findLanguageControls().forEach(el => {
      if (el.dataset.bithhashI18nBound === '1') return;
      el.dataset.bithhashI18nBound = '1';

      el.addEventListener('change', async function () {
        const language = extractControlLanguage(el);
        if (!language) return;
        await window.BithHashI18n.setLanguage(language, { reload: true });
      });

      if (!el.matches('select')) {
        el.addEventListener('click', async function () {
          const language = extractControlLanguage(el);
          if (!language) return;
          await window.BithHashI18n.setLanguage(language, { reload: true });
        });
      }
    });
  }

  async function setLanguage(language, options) {
    const lang = normalizeLanguage(language);
    const opts = options || {};

    saveLocalLanguage(lang);
    updateDocumentLanguage(lang);
    setGoogleLanguage(lang);

    await saveBackendLanguage(lang);

    if (opts.reload !== false) {
      location.reload();
    }
  }

  async function initialize() {
    hideGoogleChrome();
    ensureMount();

    const localLanguage = getLocalLanguage();
    const backendLanguage = await getBackendLanguage();
    const language = backendLanguage || localLanguage || DEFAULT_LANGUAGE;

    saveLocalLanguage(language);
    updateDocumentLanguage(language);

    const currentGoogle = getCookie(GOOGLE_COOKIE);
    const expectedGoogle = language === DEFAULT_LANGUAGE ? '' : '/' + GOOGLE_SOURCE + '/' + language;

    if (currentGoogle !== expectedGoogle) {
      setGoogleLanguage(language);
      if (currentGoogle && currentGoogle !== expectedGoogle) {
        location.reload();
        return;
      }
    }

    if (language !== DEFAULT_LANGUAGE) {
      loadGoogleTranslator();
    }

    bindLanguageControls();

    const observer = new MutationObserver(function () {
      bindLanguageControls();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    window.setTimeout(bindLanguageControls, 500);
    window.setTimeout(bindLanguageControls, 2000);
  }

  window.BithHashI18n = {
    initialize: initialize,
    setLanguage: setLanguage,
    getLanguage: getLocalLanguage
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
