(() => {
  "use strict";

  const LOGO = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";
  const RELEASE = "https://github.com/william8697/Bithhash/releases/download/app-latest";
  const INDEX = "/index.html";
  const FOOTER_ID = "bithash-unified-footer";
  const APP_ROW_ID = "bithash-footer-app-downloads";
  const LEGACY = ["bithash-native-app-card", "bithash-app-install-card", "bithash-app-install-modal"];

  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIOS;

  const APPS = [
    { key: "android", name: "Android", icon: "fa-android", url: `${RELEASE}/BitHash-Capital-android.apk`, detail: "APK" },
    { key: "ios", name: "iPhone / iPad", icon: "fa-apple", url: `${RELEASE}/BitHash-Capital-ios-unsigned.zip`, detail: "iOS" },
    { key: "windows", name: "Windows", icon: "fa-windows", url: `${RELEASE}/BitHash-Capital-windows.exe`, detail: "EXE" },
    { key: "macos", name: "MacBook / Mac", icon: "fa-apple", url: `${RELEASE}/BitHash-Capital-macos.dmg`, detail: "DMG" }
  ];

  function currentPlatform() {
    if (isAndroid) return "android";
    if (isIOS) return "ios";
    if (isWindows) return "windows";
    if (isMac) return "macos";
    return "windows";
  }

  function native() {
    try { return !!window.Capacitor?.isNativePlatform?.(); } catch (_) { return false; }
  }

  function standalone() {
    try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (_) { return false; }
  }

  function styles() {
    if (document.getElementById("bithash-footer-app-styles")) return;
    const s = document.createElement("style");
    s.id = "bithash-footer-app-styles";
    s.textContent = `
      #${APP_ROW_ID}{width:100%;margin:28px 0 8px;display:flex;flex-wrap:wrap;justify-content:center;gap:10px;box-sizing:border-box}
      #${APP_ROW_ID} .bh-download-title{width:100%;text-align:center;margin:0 0 4px;color:#d7ad57;font:800 11px/1.3 Inter,Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase}
      #${APP_ROW_ID} .bh-download-button{appearance:none;-webkit-appearance:none;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:148px;padding:11px 15px;border:1px solid rgba(215,173,87,.3);border-radius:12px;background:#0d1218;color:#f7f9fc;font:800 11px/1 Inter,Arial,sans-serif;cursor:pointer;transition:transform .16s ease,background .16s ease,border-color .16s ease,box-shadow .16s ease;box-shadow:0 8px 22px rgba(0,0,0,.18)}
      #${APP_ROW_ID} .bh-download-button:hover{transform:translateY(-1px);background:#151c24;border-color:rgba(215,173,87,.7);box-shadow:0 10px 26px rgba(0,0,0,.24)}
      #${APP_ROW_ID} .bh-download-button.is-current{background:#d7ad57;border-color:#d7ad57;color:#080b0f;box-shadow:0 8px 22px rgba(215,173,87,.2)}
      #${APP_ROW_ID} .bh-download-button i{font-size:15px;min-width:16px;text-align:center}
      #${APP_ROW_ID} .bh-download-button .bh-device-note{opacity:.65;font-weight:700;font-size:9px}
      @media(max-width:700px){#${APP_ROW_ID}{gap:8px;margin-top:22px}#${APP_ROW_ID} .bh-download-button{min-width:calc(50% - 4px);padding:10px 9px;font-size:10px}}
      @media(max-width:390px){#${APP_ROW_ID} .bh-download-button{min-width:100%;justify-content:flex-start;padding-left:14px}}
    `;
    document.head.appendChild(s);
  }

  function hideLegacy() {
    LEGACY.forEach(id => document.getElementById(id)?.remove());
  }

  function buildDownloadRow() {
    const existing = document.getElementById(APP_ROW_ID);
    if (existing) existing.remove();

    const row = document.createElement("div");
    row.id = APP_ROW_ID;
    row.setAttribute("aria-label", "BitHash Capital app downloads");

    const title = document.createElement("div");
    title.className = "bh-download-title";
    title.textContent = "Download BitHash Capital App";
    row.appendChild(title);

    const platform = currentPlatform();
    APPS.forEach(app => {
      const button = document.createElement("a");
      button.className = "bh-download-button" + (app.key === platform ? " is-current" : "");
      button.href = app.url;
      button.setAttribute("download", "");
      button.setAttribute("rel", "noopener");
      button.setAttribute("aria-label", `Download BitHash Capital for ${app.name}`);
      button.innerHTML = `<i class="fa-brands ${app.icon}" aria-hidden="true"></i><span>${app.name}</span><span class="bh-device-note">${app.detail}</span>`;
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
      .then(html => {
        const parsed = new DOMParser().parseFromString(html, "text/html");
        return parsed.querySelector("footer");
      });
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
    const existing = footer.querySelector(`#${APP_ROW_ID}`);
    if (existing) existing.remove();
    footer.appendChild(buildDownloadRow());
  }

  async function init() {
    if (native() || standalone()) return;
    hideLegacy();
    styles();

    const footer = await unifyFooter();
    addDownloadButtons(footer);

    // Some pages/components can rebuild their footer after load. Re-apply without
    // changing page content outside the footer.
    const observer = new MutationObserver(() => {
      const f = document.querySelector("footer");
      if (!f) return;
      if (!f.id || f.id !== FOOTER_ID) f.id = FOOTER_ID;
      if (!f.querySelector(`#${APP_ROW_ID}`)) addDownloadButtons(f);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
