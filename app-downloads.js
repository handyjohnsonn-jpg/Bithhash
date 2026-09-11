(() => {
  "use strict";

  const DOWNLOADS = "https://www.bithashcapital.live/downloads";
  const LEGACY_IDS = ["bithash-native-app-card", "bithash-app-install-card", "bithash-app-install-modal"];
  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIOS;

  const ICONS = {
    android: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.2 6.7 5.8 4.3a.6.6 0 1 1 1-.6l1.4 2.4a7.4 7.4 0 0 1 5.6 0l1.4-2.4a.6.6 0 1 1 1 .6l-1.4 2.4A6.8 6.8 0 0 1 18.5 12H5.5a6.8 6.8 0 0 1 1.7-5.3ZM8.2 9.1a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4Zm7.6 0a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4ZM5.5 13h13v5.3a2.2 2.2 0 0 1-2.2 2.2h-.9v-3.1a.6.6 0 1 0-1.2 0v3.1h-4.4v-3.1a.6.6 0 1 0-1.2 0v3.1h-.9a2.2 2.2 0 0 1-2.2-2.2V13Z"/></svg>',
    apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.9 12.7c0-2.4 2-3.5 2.1-3.6-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.2-1.7 2.9-.4 7.1 1.2 9.4.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.7-.7 3-1.3 1.2.6 1.8 1.3 3 1.3 1.2 0 2-.1 2.8-1.3.9-1.3 1.3-2.5 1.3-2.5s-2.6-1-2.7-4.6Zm-2.3-6.9c.6-.8 1-1.9.9-3-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.8-1 2.9Z"/></svg>',
    windows: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m2 4.2 9-1.2v8.3H2V4.2Zm10-1.4 10-1.3v11.8H12V2.8ZM2 12.3h9v8.7l-9-1.3v-7.4Zm10 0h10v11.2l-10-1.4V12.3Z"/></svg>'
  };

  const APPS = [
    { key: "android", name: "Android", file: "BitHash-Capital-android.apk", note: "APK", icon: "android" },
    { key: "android-aab", name: "Android AAB", file: "BitHash-Capital-android.aab", note: "AAB", icon: "android" },
    { key: "ios", name: "iPhone / iPad", file: "BitHash-Capital-ios-unsigned.zip", note: "iOS", icon: "apple" },
    { key: "windows", name: "Windows", file: "BitHash-Capital-windows.exe", note: "EXE", icon: "windows" },
    { key: "macos", name: "macOS", file: "BitHash-Capital-macos.dmg", note: "DMG", icon: "apple" }
  ];

  function currentPlatform() {
    if (isAndroid) return "android";
    if (isIOS) return "ios";
    if (isWindows) return "windows";
    if (isMac) return "macos";
    return "windows";
  }

  function removeLegacyInstallUI() {
    LEGACY_IDS.forEach(id => {
      const element = document.getElementById(id);
      if (element) element.remove();
    });
  }

  function installStyles() {
    if (document.getElementById("bithash-native-download-styles")) return;
    const style = document.createElement("style");
    style.id = "bithash-native-download-styles";
    style.textContent = `
      #bithash-footer-app-downloads{width:100%;margin:28px 0 8px;display:flex;flex-wrap:wrap;justify-content:center;gap:10px;box-sizing:border-box}
      #bithash-footer-app-downloads .bh-download-title{width:100%;margin-bottom:4px;text-align:center;color:#d7ad57;font:800 11px/1.3 Inter,Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase}
      #bithash-footer-app-downloads .bh-download-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:150px;min-height:40px;padding:9px 12px;border:1px solid rgba(215,173,87,.3);border-radius:11px;background:#0d1218;color:#f7f9fc;text-decoration:none;font:800 11px/1 Inter,Arial,sans-serif;box-sizing:border-box}
      #bithash-footer-app-downloads .bh-download-button:hover{border-color:#d7ad57;background:#151c24}
      #bithash-footer-app-downloads .bh-download-button.current{background:#d7ad57;color:#080b0f;border-color:#d7ad57}
      #bithash-footer-app-downloads svg{width:18px;height:18px;flex:0 0 18px}
      #bithash-footer-app-downloads .bh-download-note{font-size:9px;opacity:.7}
      @media(max-width:700px){#bithash-footer-app-downloads .bh-download-button{min-width:calc(50% - 5px)}}
      @media(max-width:390px){#bithash-footer-app-downloads .bh-download-button{min-width:100%}}
    `;
    document.head.appendChild(style);
  }

  function buildDownloadRow(footer) {
    if (!footer || document.getElementById("bithash-footer-app-downloads")) return;
    const row = document.createElement("div");
    row.id = "bithash-footer-app-downloads";
    const title = document.createElement("div");
    title.className = "bh-download-title";
    title.textContent = "Download BitHash Capital Native Apps";
    row.appendChild(title);

    const current = currentPlatform();
    APPS.forEach(app => {
      const button = document.createElement("a");
      button.className = "bh-download-button" + (app.key === current ? " current" : "");
      button.href = DOWNLOADS + "/" + app.file;
      button.setAttribute("download", app.file);
      button.rel = "noopener";
      button.setAttribute("aria-label", "Download BitHash Capital " + app.name + " native application");
      button.innerHTML = ICONS[app.icon] + "<span>" + app.name + "</span><span class=\"bh-download-note\">" + app.note + "</span>";
      row.appendChild(button);
    });
    footer.appendChild(row);
  }

  function removeDashboardInstallUI() {
    const path = window.location.pathname.toLowerCase().replace(/\\/$/, "");
    if (path === "/dashboard" || path === "/dashboard.html" || path.endsWith("/dashboard")) {
      removeLegacyInstallUI();
      document.querySelectorAll("[id*=install][class*=app], .install-banner, .pwa-install-banner, .app-install-banner").forEach(element => element.remove());
    }
  }

  function init() {
    removeLegacyInstallUI();
    removeDashboardInstallUI();
    installStyles();
    buildDownloadRow(document.querySelector("footer"));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
