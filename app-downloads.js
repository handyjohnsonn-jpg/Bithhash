(() => {
  "use strict";

  const INDEX = "/index.html";
  const DOWNLOADS = "/downloads";
  const FOOTER_ID = "bithash-unified-footer";
  const ROW_ID = "bithash-footer-app-downloads";
  const LEGACY_IDS = ["bithash-native-app-card", "bithash-app-install-card", "bithash-app-install-modal"];

  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIOS;

  const ICONS = {
    android: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.2 6.7 5.8 4.3a.6.6 0 1 1 1-.6l1.4 2.4a7.4 7.4 0 0 1 5.6 0l1.4-2.4a.6.6 0 1 1 1 .6l-1.4 2.4A6.8 6.8 0 0 1 18.5 12H5.5a6.8 6.8 0 0 1 1.7-5.3ZM8.2 9.1a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4Zm7.6 0a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4ZM5.5 13h13v5.3a2.2 2.2 0 0 1-2.2 2.2h-.9v-3.1a.6.6 0 1 0-1.2 0v3.1h-4.4v-3.1a.6.6 0 1 0-1.2 0v3.1h-.9a2.2 2.2 0 0 1-2.2-2.2V13Z"/></svg>',
    ios: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.9 12.7c0-2.4 2-3.5 2.1-3.6-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.2-1.7 2.9-.4 7.1 1.2 9.4.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.7-.7 3.1-.7 1.4 0 1.8.7 3 .7 1.2 0 2-.1 2.8-1.3.9-1.3 1.3-2.5 1.3-2.5s-2.6-1-2.7-4.6Zm-2.3-6.9c.6-.8 1-1.9.9-3-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.8-1 2.9 1 .1 2-.5 2.7-1.2Z"/></svg>',
    windows: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m2 4.2 9-1.2v8.3H2V4.2Zm10-1.4 10-1.3v11.8H12V2.8ZM2 12.3h9v8.7l-9-1.3v-7.4Zm10 0h10v11.2l-10-1.4V12.3Z"/></svg>',
    macos: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.9 12.7c0-2.4 2-3.5 2.1-3.6-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.2-1.7 2.9-.4 7.1 1.2 9.4.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.7-.7 3.1-.7 1.4 0 1.8.7 3 .7 1.2 0 2-.1 2.8-1.3.9-1.3 1.3-2.5 1.3-2.5s-2.6-1-2.7-4.6Zm-2.3-6.9c.6-.8 1-1.9.9-3-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.8-1 2.9 1 .1 2-.5 2.7-1.2Z"/></svg>'
  };

  const APPS = [
    { key: "android", icon: "android", name: "Android", file: "BitHash-Capital-android.apk", note: "APK" },
    { key: "android-aab", icon: "android", name: "Android AAB", file: "BitHash-Capital-android.aab", note: "AAB" },
    { key: "ios", icon: "ios", name: "iPhone / iPad", file: "BitHash-Capital-ios-unsigned.zip", note: "Native iOS" },
    { key: "windows", icon: "windows", name: "Windows", file: "BitHash-Capital-windows.exe", note: "EXE" },
    { key: "macos", icon: "macos", name: "MacBook / Mac", file: "BitHash-Capital-macos.dmg", note: "DMG" }
  ];

  function platform() {
    if (isAndroid) return "android";
    if (isIOS) return "ios";
    if (isWindows) return "windows";
    if (isMac) return "macos";
    return "windows";
  }

  function removeLegacyInstallUI() {
    LEGACY_IDS.forEach(id => document.getElementById(id)?.remove());
  }

  function installStyles() {
    if (document.getElementById("bithash-footer-app-download-styles")) return;
    const style = document.createElement("style");
    style.id = "bithash-footer-app-download-styles";
    style.textContent = `
      #${ROW_ID}{width:100%;margin:30px 0 8px;padding:0;display:flex;flex-wrap:wrap;align-items:stretch;justify-content:center;gap:10px;box-sizing:border-box}
      #${ROW_ID} .bh-app-title{width:100%;margin:0 0 5px;text-align:center;color:#d7ad57;font:800 11px/1.3 Inter,Arial,sans-serif;letter-spacing:.11em;text-transform:uppercase}
      #${ROW_ID} .bh-app-button{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:154px;min-height:42px;padding:10px 13px;border:1px solid rgba(215,173,87,.30);border-radius:11px;background:#0d1218;color:#f7f9fc;text-decoration:none;font:800 11px/1 Inter,Arial,sans-serif;cursor:pointer;box-sizing:border-box;transition:transform .16s ease,background .16s ease,border-color .16s ease,box-shadow .16s ease}
      #${ROW_ID} .bh-app-button:hover{transform:translateY(-1px);background:#151c24;border-color:rgba(215,173,87,.72);box-shadow:0 9px 24px rgba(0,0,0,.22)}
      #${ROW_ID} .bh-app-button.current{background:#d7ad57;border-color:#d7ad57;color:#080b0f;box-shadow:0 8px 22px rgba(215,173,87,.20)}
      #${ROW_ID} .bh-app-button svg{width:19px;height:19px;flex:0 0 19px;display:block}
      #${ROW_ID} .bh-app-note{font-size:9px;opacity:.68;font-weight:800}
      @media(max-width:700px){#${ROW_ID}{gap:8px;margin-top:22px}#${ROW_ID} .bh-app-button{min-width:calc(50% - 4px);padding:10px 8px;font-size:10px}}
      @media(max-width:390px){#${ROW_ID} .bh-app-button{min-width:100%;justify-content:flex-start;padding-left:14px}}
    `;
    document.head.appendChild(style);
  }

  function download(app) {
    const link = document.createElement("a");
    link.href = `${DOWNLOADS}/${app.file}`;
    link.download = app.file;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function buildButtons() {
    const row = document.createElement("div");
    row.id = ROW_ID;
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "BitHash Capital native application downloads");

    const title = document.createElement("div");
    title.className = "bh-app-title";
    title.textContent = "Download BitHash Capital Native Apps";
    row.appendChild(title);

    const current = platform();
    [...APPS].sort((a, b) => (a.key === current ? -1 : b.key === current ? 1 : 0)).forEach(app => {
      const button = document.createElement("a");
      button.className = `bh-app-button${app.key === current ? " current" : ""}`;
      button.href = `${DOWNLOADS}/${app.file}`;
      button.setAttribute("download", app.file);
      button.setAttribute("aria-label", `Download BitHash Capital ${app.name} native application`);
      button.innerHTML = `${ICONS[app.icon]}<span>${app.name}</span><span class="bh-app-note">${app.note}</span>`;
      button.addEventListener("click", event => {
        event.preventDefault();
        download(app);
      });
      row.appendChild(button);
    });
    return row;
  }

  async function getIndexFooter() {
    const response = await fetch(INDEX, { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error(`Index footer request failed: ${response.status}`);
    const html = await response.text();
    const footer = new DOMParser().parseFromString(html, "text/html").querySelector("footer");
    if (!footer) throw new Error("index.html has no footer");
    return footer;
  }

  async function ensureIndexFooter() {
    let footer = document.querySelector("footer");
    if (footer) {
      footer.id = FOOTER_ID;
      return footer;
    }

    // Pages such as dashboard/admin that do not contain a footer receive the
    // exact footer markup from index.html, not a simplified replacement.
    try {
      const template = await getIndexFooter();
      footer = template.cloneNode(true);
      footer.id = FOOTER_ID;
      document.body.appendChild(footer);
      return footer;
    } catch (error) {
      console.error("BitHash footer could not be copied from index.html.", error);
      return null;
    }
  }

  function addButtons(footer) {
    if (!footer) return;
    installStyles();
    removeLegacyInstallUI();
    footer.querySelector(`#${ROW_ID}`)?.remove();
    footer.appendChild(buildButtons());
  }

  async function init() {
    removeLegacyInstallUI();
    installStyles();
    const footer = await ensureIndexFooter();
    addButtons(footer);

    new MutationObserver(() => {
      removeLegacyInstallUI();
      const f = document.querySelector("footer");
      if (f && !f.querySelector(`#${ROW_ID}`)) addButtons(f);
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
