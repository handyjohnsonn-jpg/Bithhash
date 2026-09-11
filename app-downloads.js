(() => {
  "use strict";

  const RELEASE = "https://github.com/william8697/Bithhash/releases/download/app-latest";
  const DOWNLOADS = "/downloads";
  const INDEX = "/index.html";
  const FOOTER_ID = "bithash-unified-footer";
  const APP_ROW_ID = "bithash-footer-app-downloads";
  const LEGACY = ["bithash-native-app-card", "bithash-app-install-card", "bithash-app-install-modal"];

  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIOS;

  const LOGOS = {
    android: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.2 6.7 5.8 4.3a.6.6 0 1 1 1-.6l1.4 2.4a7.4 7.4 0 0 1 5.6 0l1.4-2.4a.6.6 0 1 1 1 .6l-1.4 2.4A6.8 6.8 0 0 1 18.5 12H5.5a6.8 6.8 0 0 1 1.7-5.3ZM8.2 9.1a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4Zm7.6 0a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4ZM5.5 13h13v5.3a2.2 2.2 0 0 1-2.2 2.2h-.9v-3.1a.6.6 0 1 0-1.2 0v3.1h-4.4v-3.1a.6.6 0 1 0-1.2 0v3.1h-.9a2.2 2.2 0 0 1-2.2-2.2V13Zm-2.2 0a1.7 1.7 0 0 1 1.7 1.7v2.8a1.7 1.7 0 1 1-3.4 0v-2.8A1.7 1.7 0 0 1 3.3 13Zm17.4 0a1.7 1.7 0 0 1 1.7 1.7v2.8a1.7 1.7 0 1 1-3.4 0v-2.8a1.7 1.7 0 0 1 1.7-1.7Z"/></svg>',
    ios: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.9 12.7c0-2.4 2-3.5 2.1-3.6-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.2-1.7 2.9-.4 7.1 1.2 9.4.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.7-.7 3.1-.7 1.4 0 1.8.7 3 .7 1.2 0 2-.1 2.8-1.3.9-1.3 1.3-2.5 1.3-2.5s-2.6-1-2.7-4.6Zm-2.3-6.9c.6-.8 1-1.9.9-3-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.8-1 2.9 1 .1 2-.5 2.7-1.2Z"/></svg>',
    windows: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m2 4.2 9-1.2v8.3H2V4.2Zm10-1.4 10-1.3v11.8H12V2.8ZM2 12.3h9v8.7l-9-1.3v-7.4Zm10 0h10v11.2l-10-1.4V12.3Z"/></svg>',
    macos: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.9 12.7c0-2.4 2-3.5 2.1-3.6-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.2-1.7 2.9-.4 7.1 1.2 9.4.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.7-.7 3.1-.7 1.4 0 1.8.7 3 .7 1.2 0 2-.1 2.8-1.3.9-1.3 1.3-2.5 1.3-2.5s-2.6-1-2.7-4.6Zm-2.3-6.9c.6-.8 1-1.9.9-3-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.8-1 2.9 1 .1 2-.5 2.7-1.2Z"/></svg>'
  };

  // All links are same-origin. Vercel rewrites /downloads/* to the native release files,
  // so the browser never navigates to GitHub just to obtain the installer.
  const APPS = [
    { key: "android", name: "Android", url: `${DOWNLOADS}/BitHash-Capital-android.apk`, detail: "APK — install" },
    { key: "android-aab", name: "Android App Bundle", url: `${DOWNLOADS}/BitHash-Capital-android.aab`, detail: "AAB — Play distribution" },
    { key: "ios", name: "iPhone / iPad", url: `${DOWNLOADS}/BitHash-Capital-ios-unsigned.zip`, detail: "Native iOS archive" },
    { key: "windows", name: "Windows", url: `${DOWNLOADS}/BitHash-Capital-windows.exe`, detail: "EXE — installer" },
    { key: "macos", name: "MacBook / Mac", url: `${DOWNLOADS}/BitHash-Capital-macos.dmg`, detail: "DMG — installer" }
  ];

  function currentPlatform() {
    if (isAndroid) return "android";
    if (isIOS) return "ios";
    if (isWindows) return "windows";
    if (isMac) return "macos";
    return "windows";
  }

  function styles() {
    if (document.getElementById("bithash-footer-app-styles")) return;
    const s = document.createElement("style");
    s.id = "bithash-footer-app-styles";
    s.textContent = `
      #${APP_ROW_ID}{width:100%;margin:28px 0 8px;display:flex;flex-wrap:wrap;justify-content:center;gap:10px;box-sizing:border-box}
      #${APP_ROW_ID} .bh-download-title{width:100%;text-align:center;margin:0 0 5px;color:#d7ad57;font:800 11px/1.3 Inter,Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase}
      #${APP_ROW_ID} .bh-download-button{appearance:none;-webkit-appearance:none;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:9px;min-width:154px;padding:11px 15px;border:1px solid rgba(215,173,87,.3);border-radius:12px;background:#0d1218;color:#f7f9fc;font:800 11px/1 Inter,Arial,sans-serif;cursor:pointer;transition:transform .16s ease,background .16s ease,border-color .16s ease,box-shadow .16s ease;box-shadow:0 8px 22px rgba(0,0,0,.18)}
      #${APP_ROW_ID} .bh-download-button:hover{transform:translateY(-1px);background:#151c24;border-color:rgba(215,173,87,.7);box-shadow:0 10px 26px rgba(0,0,0,.24)}
      #${APP_ROW_ID} .bh-download-button.is-current{background:#d7ad57;border-color:#d7ad57;color:#080b0f;box-shadow:0 8px 22px rgba(215,173,87,.2)}
      #${APP_ROW_ID} .bh-download-button svg{width:19px;height:19px;display:block;flex:0 0 19px}
      #${APP_ROW_ID} .bh-download-button .bh-device-note{opacity:.65;font-weight:700;font-size:9px}
      @media(max-width:700px){#${APP_ROW_ID}{gap:8px;margin-top:22px}#${APP_ROW_ID} .bh-download-button{min-width:calc(50% - 4px);padding:10px 9px;font-size:10px}}
      @media(max-width:390px){#${APP_ROW_ID} .bh-download-button{min-width:100%;justify-content:flex-start;padding-left:14px}}
    `;
    document.head.appendChild(s);
  }

  function hideLegacy() {
    LEGACY.forEach(id => document.getElementById(id)?.remove());
  }

  function startDownload(app) {
    // The URL is same-origin, so the download starts from BitHash itself.
    // Do not use window.location or any external-page navigation.
    const link = document.createElement("a");
    link.href = app.url;
    link.download = app.url.split("/").pop();
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function buildDownloadRow() {
    const existing = document.getElementById(APP_ROW_ID);
    if (existing) existing.remove();

    const row = document.createElement("div");
    row.id = APP_ROW_ID;
    row.setAttribute("aria-label", "BitHash Capital native application downloads");

    const title = document.createElement("div");
    title.className = "bh-download-title";
    title.textContent = "Download BitHash Capital Native Apps";
    row.appendChild(title);

    const platform = currentPlatform();
    [...APPS].sort((a, b) => (a.key === platform ? -1 : b.key === platform ? 1 : 0)).forEach(app => {
      const button = document.createElement("a");
      button.className = "bh-download-button" + (app.key === platform ? " is-current" : "");
      button.href = app.url;
      button.setAttribute("download", app.url.split("/").pop());
      button.setAttribute("rel", "noopener");
      button.setAttribute("aria-label", `Download BitHash Capital for ${app.name}`);
      button.innerHTML = `${LOGOS[app.key === "android-aab" ? "android" : app.key]}<span>${app.name}</span><span class="bh-device-note">${app.detail}</span>`;
      button.addEventListener("click", () => startDownload(app));
      row.appendChild(button);
    });

    return row;
  }

  function footerTemplateFromIndex() {
    return fetch(INDEX, { credentials: "same-origin", cache: "no-store" })
      .then(response => {
        if (!response.ok) throw new Error(`Unable to load index footer: ${response.status}`);
        return response.text();
      })
      .then(html => new DOMParser().parseFromString(html, "text/html").querySelector("footer"));
  }

  async function unifyFooter() {
    const current = document.querySelector("footer");
    if (!current) return null;

    let template = null;
    try { template = await footerTemplateFromIndex(); } catch (_) { template = null; }

    if (template) {
      const replacement = template.cloneNode(true);
      replacement.id = FOOTER_ID;
      current.replaceWith(replacement);
      return replacement;
    }

    current.id = FOOTER_ID;
    return current;
  }

  function addDownloadButtons(footer) {
    if (!footer) return;
    styles();
    hideLegacy();
    footer.querySelector(`#${APP_ROW_ID}`)?.remove();
    footer.appendChild(buildDownloadRow());
  }

  async function init() {
    hideLegacy();
    styles();
    const footer = await unifyFooter();
    addDownloadButtons(footer);

    const observer = new MutationObserver(() => {
      const f = document.querySelector("footer");
      if (!f) return;
      if (f.id !== FOOTER_ID) f.id = FOOTER_ID;
      if (!f.querySelector(`#${APP_ROW_ID}`)) addDownloadButtons(f);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
