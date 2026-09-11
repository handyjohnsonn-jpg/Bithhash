(() => {
  "use strict";

  const BASE_URL = "https://www.bithashcapital.live";
  const DOWNLOADS = `${BASE_URL}/downloads`;
  const BUTTON_ID = "bithash-native-header-download";
  const HEADER_STYLE_ID = "bithash-native-header-download-styles";

  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIOS;

  const ICONS = {
    android: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.2 6.7 5.8 4.3a.6.6 0 1 1 1-.6l1.4 2.4a7.4 7.4 0 0 1 5.6 0l1.4-2.4a.6.6 0 1 1 1 .6l-1.4 2.4A6.8 6.8 0 0 1 18.5 12H5.5a6.8 6.8 0 0 1 1.7-5.3ZM8.2 9.1a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4Zm7.6 0a.7.7 0 1 0 0-1.4.7.7 0 0 0 0 1.4ZM5.5 13h13v5.3a2.2 2.2 0 0 1-2.2 2.2h-.9v-3.1a.6.6 0 1 0-1.2 0v3.1h-4.4v-3.1a.6.6 0 1 0-1.2 0v3.1h-.9a2.2 2.2 0 0 1-2.2-2.2V13Z"/></svg>',
    ios: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.9 12.7c0-2.4 2-3.5 2.1-3.6-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.2-1.7 2.9-.4 7.1 1.2 9.4.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.7-.1 2.9-1.3.9-1.3 1.3-2.5 1.3-2.5s-2.6-1-2.7-4.6Zm-2.3-6.9c.6-.8 1-1.9.9-3-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.8-1 2.9 1 .1 2-.5 2.7-1.2Z"/></svg>',
    windows: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m2 4.2 9-1.2v8.3H2V4.2Zm10-1.4 10-1.3v11.8H12V2.8ZM2 12.3h9v8.7l-9-1.3v-7.4Zm10 0h10v11.2l-10-1.4V12.3Z"/></svg>',
    macos: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.9 12.7c0-2.4 2-3.5 2.1-3.6-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.8-3.5.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.2-1.7 2.9-.4 7.1 1.2 9.4.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.8.7 3 .7 1.2 0 2-.1 2.8-1.3.9-1.3 1.3-2.5 1.3-2.5s-2.6-1-2.7-4.6Zm-2.3-6.9c.6-.8 1-1.9.9-3-.9 0-2 .6-2.6 1.3-.6.7-1.1 1.8-1 2.9 1 .1 2-.5 2.7-1.2Z"/></svg>'
  };

  function currentPlatform() {
    if (isAndroid) return { key: "android", label: "Download Android App", file: "BitHash-Capital-android.apk", icon: ICONS.android, note: "APK" };
    if (isIOS) return { key: "ios", label: "Get iPhone / iPad App", file: "BitHash-Capital-ios-unsigned.zip", icon: ICONS.ios, note: "iOS" };
    if (isWindows) return { key: "windows", label: "Download Windows App", file: "BitHash-Capital-windows.exe", icon: ICONS.windows, note: "EXE" };
    if (isMac) return { key: "macos", label: "Download macOS App", file: "BitHash-Capital-macos.dmg", icon: ICONS.macos, note: "DMG" };
    return { key: "windows", label: "Download Desktop App", file: "BitHash-Capital-windows.exe", icon: ICONS.windows, note: "EXE" };
  }

  function isHomePage() {
    const path = window.location.pathname.replace(/\\/+$/, "").toLowerCase();
    return path === "" || path === "/" || path === "/index" || path === "/index.html";
  }

  function removeDashboardInstallUi() {
    const path = window.location.pathname.toLowerCase();
    const dashboard = path === "/dashboard" || path === "/dashboard.html" || path.endsWith("/dashboard");
    if (!dashboard) return;
    [
      "bithash-native-app-card",
      "bithash-app-install-card",
      "bithash-app-install-modal",
      "bithash-app-install-styles"
    ].forEach(id => document.getElementById(id)?.remove());
    document.querySelectorAll("[id*=install][class*=app], [class*=install-banner], [class*=pwa-install]").forEach(el => el.remove());
  }

  function installStyles() {
    if (document.getElementById(HEADER_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = HEADER_STYLE_ID;
    style.textContent = `
      #${BUTTON_ID}{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:38px;padding:8px 12px;border:1px solid rgba(215,173,87,.38);border-radius:10px;background:#0d1218;color:#f7f9fc;text-decoration:none;font:800 11px/1 Inter,Arial,sans-serif;white-space:nowrap;box-sizing:border-box;cursor:pointer;transition:transform .16s ease,background .16s ease,border-color .16s ease,box-shadow .16s ease}
      #${BUTTON_ID}:hover{transform:translateY(-1px);background:#151c24;border-color:#d7ad57;box-shadow:0 8px 22px rgba(0,0,0,.24)}
      #${BUTTON_ID} svg{width:18px;height:18px;flex:0 0 18px;display:block}
      #${BUTTON_ID} .bh-native-note{font-size:9px;opacity:.68;font-weight:900}
      @media(max-width:760px){#${BUTTON_ID}{min-height:36px;padding:8px 10px;font-size:10px;gap:6px}#${BUTTON_ID} .bh-native-note{display:none}}
      @media(max-width:430px){#${BUTTON_ID} span:not(.bh-native-note){display:none}#${BUTTON_ID}{width:38px;padding:8px;min-width:38px}}
    `;
    document.head.appendChild(style);
  }

  function addHomeButton() {
    if (!isHomePage() || document.getElementById(BUTTON_ID)) return;
    const header = document.querySelector("#main-header header, #main-header, header");
    if (!header) return;
    const platform = currentPlatform();
    installStyles();

    const button = document.createElement("a");
    button.id = BUTTON_ID;
    button.href = `${DOWNLOADS}/${platform.file}`;
    button.setAttribute("download", platform.file);
    button.setAttribute("aria-label", platform.label);
    button.title = platform.label;
    button.innerHTML = `${platform.icon}<span>${platform.label}</span><span class="bh-native-note">${platform.note}</span>`;

    const auth = header.querySelector(".auth-buttons, #auth-buttons");
    const nav = header.querySelector(".nav-links, nav, .header-actions, .header-buttons");
    if (auth?.parentElement) auth.parentElement.insertBefore(button, auth);
    else if (nav) nav.appendChild(button);
    else header.querySelector(".header-container, .header-content")?.appendChild(button);
  }

  function init() {
    removeDashboardInstallUi();
    if (isHomePage()) addHomeButton();
    new MutationObserver(() => {
      removeDashboardInstallUi();
      if (isHomePage()) addHomeButton();
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
