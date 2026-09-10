(function () {
  'use strict';
  if (window.__BITHHASH_I18N_BRIDGE__) return;
  window.__BITHHASH_I18N_BRIDGE__ = true;

  function normalize(value) {
    if (!value) return '';
    const s = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (['zh','zh-cn','zh-sg','zh-hans'].includes(s)) return 'zh-CN';
    if (['zh-tw','zh-hk','zh-mo','zh-hant'].includes(s)) return 'zh-TW';
    if (s === 'pt-br') return 'pt';
    if (s === 'fil') return 'tl';
    return s.split('-')[0];
  }

  async function switchFromDetail(language) {
    const code = normalize(language);
    if (!code || !window.i18n?.changeLanguage) return;
    if (code !== window.i18n.getLanguage()) await window.i18n.changeLanguage(code);
  }

  window.addEventListener('languagechange', event => {
    switchFromDetail(event.detail?.language || event.detail?.code);
  });

  window.addEventListener('bithhash:settings-language-selected', event => {
    switchFromDetail(event.detail?.language || event.detail?.code);
  });

  document.addEventListener('click', async event => {
    const item = event.target?.closest?.('#language-list [data-code], #language-list [data-language], #language-list [data-lang]');
    if (item) {
      await switchFromDetail(item.getAttribute('data-code') || item.getAttribute('data-language') || item.getAttribute('data-lang'));
      return;
    }

    if (!event.target?.closest?.('#language-list')) return;
    setTimeout(async () => {
      const label = document.getElementById('selected-language-label');
      const text = label?.textContent?.trim();
      if (!text || !window.i18n?.getSupportedLanguages) return;
      const languages = await window.i18n.getSupportedLanguages();
      const match = languages.find(language =>
        [language.code, language.name, language.nativeName].filter(Boolean).some(name =>
          String(name).trim().toLowerCase() === text.toLowerCase()
        )
      );
      if (match) await switchFromDetail(match.code);
    }, 60);
  }, true);

  window.addEventListener('storage', event => {
    if (event.key === 'bithhash_language' && event.newValue) switchFromDetail(event.newValue);
  });
})();
