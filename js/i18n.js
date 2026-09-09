/* BitHash account-wide language runtime. Backend preference is authoritative for authenticated users. */
(function () {
  'use strict';
  if (window.__BITHHASH_I18N_LOADED__) return;
  window.__BITHHASH_I18N_LOADED__ = true;

  const API_BASE = 'https://bithash-backend-hz1a.onrender.com';
  const PREFS_URL = API_BASE + '/api/users/preferences';
  const LANGUAGE_KEY = 'bithhash_language';
  const DEFAULT_LANGUAGE = 'en';
  const GOOGLE_SCRIPT_ID = 'bithhash-google-translate-script';
  const GOOGLE_MOUNT_ID = 'bithhash-google-translate';
  const BOOT_TIMEOUT = 8000;
  const GOOGLE_CODES = {en:'en',es:'es',fr:'fr',de:'de',it:'it',pt:'pt',nl:'nl',sw:'sw',ar:'ar',af:'af',sq:'sq',am:'am',hy:'hy',az:'az',eu:'eu',be:'be',bn:'bn',bs:'bs',bg:'bg',ca:'ca',zh:'zh-CN','zh-cn':'zh-CN','zh-tw':'zh-TW','zh-hk':'zh-TW',hr:'hr',cs:'cs',da:'da',et:'et',fi:'fi',ka:'ka',el:'el',gu:'gu',ht:'ht',ha:'ha',he:'iw',hi:'hi',hu:'hu',is:'is',id:'id',ga:'ga',ja:'ja',jv:'jw',kn:'kn',kk:'kk',km:'km',ko:'ko',ky:'ky',lo:'lo',lv:'lv',lt:'lt',mk:'mk',ms:'ms',ml:'ml',mn:'mn',ne:'ne',no:'no',fa:'fa',pl:'pl',pa:'pa',ro:'ro',ru:'ru',sr:'sr',sk:'sk',sl:'sl',so:'so',sv:'sv',tl:'tl',tg:'tg',ta:'ta',te:'te',th:'th',tr:'tr',uk:'uk',ur:'ur',uz:'uz',vi:'vi',cy:'cy',yi:'yi',zu:'zu',fil:'tl',la:'la'};

  let activeLanguage = DEFAULT_LANGUAGE;
  let googleReady = null;
  let initialized = false;
  let saveChain = Promise.resolve();
  let reconcileTimer = null;

  function normalize(value) {
    if (!value) return DEFAULT_LANGUAGE;
    let v = String(value).trim().toLowerCase().replace(/_/g, '-');
    if (!v) return DEFAULT_LANGUAGE;
    if (['zh-cn','zh-sg','zh-hans'].includes(v)) return 'zh-CN';
    if (['zh-tw','zh-hk','zh-mo','zh-hant'].includes(v)) return 'zh-TW';
    if (v === 'pt-br') return 'pt';
    if (v === 'he-il') return 'he';
    if (v === 'fil') return 'tl';
    return v.split('-')[0];
  }
  function googleCode(language) { const n = normalize(language); return GOOGLE_CODES[n] || n; }
  function getToken() { try { return localStorage.getItem('jwtToken') || localStorage.getItem('token') || localStorage.getItem('authToken') || ''; } catch (_) { return ''; } }
  function localLanguage() { try { return normalize(localStorage.getItem(LANGUAGE_KEY)); } catch (_) { return DEFAULT_LANGUAGE; } }
  function saveLocal(language) { try { localStorage.setItem(LANGUAGE_KEY, normalize(language)); } catch (_) {} }
  function setDocumentLanguage(language) {
    const lang = normalize(language);
    document.documentElement.lang = lang;
    document.documentElement.dir = ['ar','fa','he','ur'].includes(lang) ? 'rtl' : 'ltr';
    document.documentElement.dataset.bithhashLanguage = lang;
  }
  function installSilentStyles() {
    if (!document.head || document.getElementById('bithhash-i18n-style')) return;
    const style = document.createElement('style');
    style.id = 'bithhash-i18n-style';
    style.textContent = '#bithhash-google-translate{position:fixed!important;left:-10000px!important;top:-10000px!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;z-index:-1!important}.goog-te-banner-frame,.goog-te-banner-frame.skiptranslate,.goog-te-balloon-frame,#goog-gt-tt,.goog-te-gadget,.goog-logo-link,.goog-te-gadget-icon,iframe.goog-te-menu-frame{display:none!important;visibility:hidden!important}.goog-text-highlight{background:transparent!important;box-shadow:none!important}body{top:0!important}html.bithhash-i18n-boot body{visibility:hidden!important}html.bithhash-i18n-ready body{visibility:visible!important}';
    document.head.appendChild(style);
  }
  function hideUntilReady() { installSilentStyles(); document.documentElement.classList.add('bithhash-i18n-boot'); document.documentElement.classList.remove('bithhash-i18n-ready'); }
  function reveal() { document.documentElement.classList.remove('bithhash-i18n-boot'); document.documentElement.classList.add('bithhash-i18n-ready'); }
  function ensureMount() {
    if (document.getElementById(GOOGLE_MOUNT_ID)) return;
    const mount = document.createElement('div'); mount.id = GOOGLE_MOUNT_ID; mount.setAttribute('aria-hidden','true');
    (document.body || document.documentElement).appendChild(mount);
  }
  function setTranslateCookie(language) {
    const target = googleCode(language);
    if (target === 'en') document.cookie = 'googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
    else document.cookie = 'googtrans=' + encodeURIComponent('/en/' + target) + '; path=/; max-age=31536000; SameSite=Lax';
  }
  function googleSelect() { return document.querySelector('.goog-te-combo'); }
  function chooseGoogleLanguage(language) {
    const target = googleCode(language), select = googleSelect();
    if (!select) return false;
    const option = Array.from(select.options || []).find(o => String(o.value).toLowerCase() === String(target).toLowerCase());
    if (!option) return false;
    if (select.value !== option.value) { select.value = option.value; select.dispatchEvent(new Event('change',{bubbles:true})); }
    return true;
  }
  function loadGoogle() {
    if (googleReady) return googleReady;
    googleReady = new Promise(resolve => {
      installSilentStyles(); ensureMount(); let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      window.googleTranslateElementInit = function () {
        try { if (window.google?.translate?.TranslateElement) new window.google.translate.TranslateElement({pageLanguage:'en',autoDisplay:false,multilanguagePage:true},GOOGLE_MOUNT_ID); } catch (_) {}
        setTimeout(finish,250);
      };
      if (window.google?.translate?.TranslateElement) { window.googleTranslateElementInit(); return; }
      let script = document.getElementById(GOOGLE_SCRIPT_ID);
      if (!script) { script = document.createElement('script'); script.id = GOOGLE_SCRIPT_ID; script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit'; script.async = true; script.onerror = finish; (document.head || document.documentElement).appendChild(script); }
      const started = Date.now();
      const poll = setInterval(() => {
        if (window.google?.translate?.TranslateElement) { clearInterval(poll); window.googleTranslateElementInit(); }
        else if (Date.now() - started > BOOT_TIMEOUT) { clearInterval(poll); finish(); }
      },100);
    });
    return googleReady;
  }
  async function waitForGoogleSelect(timeout=5000) {
    const started = Date.now();
    while (Date.now()-started < timeout) { if (googleSelect()) return true; await new Promise(r=>setTimeout(r,75)); }
    return false;
  }
  async function readBackendLanguage() {
    const token = getToken(); if (!token) return null;
    try {
      const response = await fetch(PREFS_URL,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},credentials:'include',cache:'no-store'});
      if (!response.ok) return null;
      const body = await response.json();
      const values = [body?.language,body?.locale,body?.languageCode,body?.preferredLanguage,body?.preferences?.language,body?.preferences?.locale,body?.data?.language,body?.data?.locale,body?.data?.preferences?.language,body?.user?.language,body?.user?.locale,body?.user?.preferences?.language,body?.settings?.language,body?.settings?.locale];
      const found = values.find(v=>typeof v==='string'&&v.trim());
      return found ? normalize(found) : null;
    } catch (_) { return null; }
  }
  function saveBackendLanguage(language) {
    const token = getToken(); if (!token) return Promise.resolve(false);
    const payload = JSON.stringify({language:normalize(language)});
    saveChain = saveChain.catch(()=>false).then(async()=>{
      try {
        let response = await fetch(PREFS_URL,{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,Accept:'application/json'},credentials:'include',cache:'no-store',body:payload});
        if (response.status===404 || response.status===405) response = await fetch(PREFS_URL,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,Accept:'application/json'},credentials:'include',cache:'no-store',body:payload});
        return response.ok;
      } catch (_) { return false; }
    });
    return saveChain;
  }
  function controlValue(element) {
    if (!element) return null;
    return element.dataset.code || element.dataset.language || element.dataset.lang || element.dataset.languageCode || (element.tagName==='SELECT'?element.value:null) || element.getAttribute('value');
  }
  function syncControls(language) {
    const lang=normalize(language);
    document.querySelectorAll('select[id*="language" i],select[name*="language" i],select[id*="locale" i],select[name*="locale" i]').forEach(select=>{
      const option=Array.from(select.options||[]).find(o=>normalize(o.value)===lang); if(option&&select.value!==option.value) select.value=option.value;
    });
    document.querySelectorAll('[data-language],[data-lang],[data-language-code],[data-code]').forEach(element=>{
      const value=controlValue(element); if(!value) return; const active=normalize(value)===lang;
      element.classList.toggle('active',active); element.classList.toggle('selected',active); element.setAttribute('aria-selected',active?'true':'false');
    });
  }
  function bindControls() {
    document.querySelectorAll('select,input,button,[data-language],[data-lang],[data-language-code],[data-code]').forEach(element=>{
      if(element.dataset.bithhashLanguageBound==='1') return;
      const id=String(element.id||'').toLowerCase(), name=String(element.name||'').toLowerCase();
      const isLanguage=id.includes('language')||id.includes('locale')||name.includes('language')||name.includes('locale')||element.hasAttribute('data-language')||element.hasAttribute('data-lang')||element.hasAttribute('data-language-code');
      if(!isLanguage) return;
      element.dataset.bithhashLanguageBound='1';
      element.addEventListener('change',()=>{const value=controlValue(element);if(value) window.BithHashI18n.setLanguage(value);},true);
    });
    const list=document.getElementById('language-list');
    if(list&&list.dataset.bithhashLanguageBound!=='1'){
      list.dataset.bithhashLanguageBound='1';
      list.addEventListener('click',event=>{const item=event.target.closest('.dropdown-item,[data-code],[data-language],[data-lang],[data-language-code]');if(!item||!list.contains(item))return;const value=controlValue(item);if(value)window.BithHashI18n.setLanguage(value);},true);
    }
  }
  async function applyLanguage(language) {
    const lang=normalize(language); activeLanguage=lang; saveLocal(lang); setDocumentLanguage(lang); syncControls(lang); setTranslateCookie(lang);
    if(lang===DEFAULT_LANGUAGE){ reveal(); return true; }
    await loadGoogle(); const ready=await waitForGoogleSelect(); if(ready) chooseGoogleLanguage(lang);
    setTimeout(()=>{if(activeLanguage===lang)chooseGoogleLanguage(lang);},700); reveal(); return ready;
  }
  async function setLanguage(language) {
    const lang=normalize(language); if(!lang)return; activeLanguage=lang; saveLocal(lang); setDocumentLanguage(lang); syncControls(lang); saveBackendLanguage(lang).catch(()=>{});
    await applyLanguage(lang);
    window.dispatchEvent(new CustomEvent('bithhash:languagechange',{detail:{language:lang}}));
    window.dispatchEvent(new CustomEvent('languagechange',{detail:{language:lang}}));
    setTimeout(()=>{if(activeLanguage!=='en')chooseGoogleLanguage(activeLanguage);},500);
  }
  function scheduleReconcile(){
    if(reconcileTimer)return; reconcileTimer=setTimeout(()=>{reconcileTimer=null;bindControls();syncControls(activeLanguage);if(activeLanguage!==DEFAULT_LANGUAGE){const select=googleSelect(),target=googleCode(activeLanguage);if(select&&String(select.value).toLowerCase()!==String(target).toLowerCase())chooseGoogleLanguage(activeLanguage);}},300);
  }
  function observeDom(){
    if(!window.MutationObserver||!document.documentElement)return;
    const observer=new MutationObserver(records=>{for(const record of records){if(record.type==='childList'&&record.addedNodes.length){scheduleReconcile();return;}}});
    observer.observe(document.documentElement,{childList:true,subtree:true});
  }
  async function initialize(){
    if(initialized)return; initialized=true; hideUntilReady(); bindControls();
    const authenticated=!!getToken(); let backendLanguage=null;
    if(authenticated) backendLanguage=await Promise.race([readBackendLanguage(),new Promise(resolve=>setTimeout(()=>resolve(null),BOOT_TIMEOUT))]);
    await applyLanguage(backendLanguage||localLanguage()||DEFAULT_LANGUAGE); observeDom(); reveal();
  }
  window.BithHashI18n={initialize,setLanguage,getLanguage:()=>activeLanguage||localLanguage(),refreshFromBackend:async()=>{const language=await readBackendLanguage();if(language)await applyLanguage(language);return language;}};
  try{hideUntilReady();}catch(_){ }
  setTimeout(()=>initialize().catch(()=>reveal()),0);
})();
