(() => {
  "use strict";
  const APP_NAME = "₿itHash Capital";
  const LOGO_URL = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";
  const RELEASE_BASE = "https://github.com/william8697/Bithhash/releases/download/app-latest";
  const LEGACY_CARD = "bithash-app-install-card";
  const LEGACY_MODAL = "bithash-app-install-modal";
  const CARD_ID = "bithash-native-app-card";
  const STATE_KEY = "bithash_native_app_installed_v1";
  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIOS;
  const isDashboard = () => { const path = window.location.pathname.toLowerCase().replace(/\/$/, ""); return path === "/dashboard" || path === "/dashboard.html" || path.endsWith("/dashboard"); };
  const nativeRuntime = () => { try { return Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform()); } catch (_) { return false; } };
  const isStandalone = () => { try { return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true; } catch (_) { return false; } };

  function getPlatform() {
    if (isAndroid) return { label: "Android", detail: "Direct APK install", icon: "fa-android", url: `${RELEASE_BASE}/BitHash-Capital-android.apk` };
    if (isIOS) return { label: "iPhone & iPad", detail: "iOS app", icon: "fa-apple", url: `${RELEASE_BASE}/BitHash-Capital-ios.ipa` };
    if (isWindows) return { label: "Windows", detail: "Windows installer", icon: "fa-windows", url: `${RELEASE_BASE}/BitHash-Capital-windows.exe` };
    if (isMac) return { label: "macOS", detail: "DMG installer", icon: "fa-apple", url: `${RELEASE_BASE}/BitHash-Capital-macos.dmg` };
    return { label: "Desktop", detail: "Windows installer", icon: "fa-desktop", url: `${RELEASE_BASE}/BitHash-Capital-windows.exe` };
  }

  function hideLegacyInstallUi() {
    if (!document.getElementById("bithash-native-app-override")) {
      const style = document.createElement("style"); style.id = "bithash-native-app-override";
      style.textContent = `#${LEGACY_CARD},#${LEGACY_MODAL}{display:none!important}#${CARD_ID}{display:block!important}`;
      document.head.appendChild(style);
    }
    document.getElementById(LEGACY_CARD)?.remove(); document.getElementById(LEGACY_MODAL)?.remove();
  }
  function storedInstalled() { try { return localStorage.getItem(STATE_KEY) === "1"; } catch (_) { return false; } }
  function markInstalled() { try { localStorage.setItem(STATE_KEY, "1"); } catch (_) {} }
  async function detectInstalled() {
    if (nativeRuntime() || storedInstalled() || isStandalone()) return true;
    try { if (typeof navigator.getInstalledRelatedApps === "function") { const apps = await navigator.getInstalledRelatedApps(); if (Array.isArray(apps) && apps.length) return true; } } catch (_) {}
    return false;
  }

  function injectStyles() {
    if (document.getElementById("bithash-native-app-styles")) return;
    const style = document.createElement("style"); style.id = "bithash-native-app-styles";
    style.textContent = `
      #${CARD_ID}{width:100%;margin:0 0 22px;box-sizing:border-box}
      .bh-native-app-shell{position:relative;display:flex;align-items:center;gap:14px;min-height:78px;padding:14px 16px;overflow:hidden;border:1px solid rgba(215,173,87,.20);border-radius:18px;background:linear-gradient(135deg,rgba(18,24,31,.98),rgba(10,14,19,.98));box-shadow:0 12px 32px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.035)}
      .bh-native-app-shell:after{content:"";position:absolute;width:190px;height:190px;right:-95px;top:-120px;border-radius:50%;background:rgba(215,173,87,.10);filter:blur(12px);pointer-events:none}
      .bh-native-app-brand{position:relative;z-index:1;flex:0 0 48px;width:48px;height:48px;overflow:hidden;border-radius:14px;border:1px solid rgba(215,173,87,.30);background:#080b0f;box-shadow:0 8px 22px rgba(0,0,0,.24)}
      .bh-native-app-brand img{display:block;width:100%;height:100%;object-fit:cover}
      .bh-native-app-copy{position:relative;z-index:1;min-width:0;flex:1}
      .bh-native-app-kicker{display:flex;align-items:center;gap:6px;margin-bottom:3px;color:#d7ad57;font:800 9px/1.2 Inter,sans-serif;letter-spacing:.12em}
      .bh-native-app-dot{width:5px;height:5px;border-radius:50%;background:#d7ad57;box-shadow:0 0 0 4px rgba(215,173,87,.10)}
      .bh-native-app-title{color:#f7f9fc;font:800 14px/1.3 Inter,sans-serif;letter-spacing:-.01em}
      .bh-native-app-meta{display:flex;align-items:center;gap:6px;margin-top:4px;color:#8e99a8;font:500 10px/1.3 Inter,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .bh-native-app-meta i{color:#d7ad57;font-size:12px}.bh-native-app-separator{opacity:.45}
      .bh-native-app-button{position:relative;z-index:2;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-width:92px;padding:11px 14px;border:0;border-radius:12px;background:#d7ad57;color:#0a0d11;font:900 11px/1 Inter,sans-serif;cursor:pointer;box-shadow:0 8px 20px rgba(215,173,87,.17);transition:transform .16s ease,filter .16s ease}
      .bh-native-app-button:hover{filter:brightness(1.07);transform:translateY(-1px)}.bh-native-app-button:active{transform:scale(.98)}
      @media(max-width:640px){#${CARD_ID}{margin-bottom:18px}.bh-native-app-shell{min-height:72px;padding:12px;gap:11px;border-radius:16px}.bh-native-app-brand{flex-basis:42px;width:42px;height:42px;border-radius:12px}.bh-native-app-title{font-size:13px}.bh-native-app-kicker{font-size:8px}.bh-native-app-meta{font-size:9px}.bh-native-app-button{min-width:82px;padding:10px 11px}}
      @media(max-width:390px){.bh-native-app-shell{gap:9px;padding:10px}.bh-native-app-brand{flex-basis:38px;width:38px;height:38px}.bh-native-app-title{font-size:12px}.bh-native-app-meta{display:none}.bh-native-app-button{min-width:74px;padding:9px 10px}}
    `; document.head.appendChild(style);
  }

  function buildCard(platform) {
    const wrapper = document.createElement("section"); wrapper.id = CARD_ID; wrapper.setAttribute("aria-label", `${APP_NAME} app`);
    wrapper.innerHTML = `<div class="bh-native-app-shell"><div class="bh-native-app-brand"><img src="${LOGO_URL}" alt="${APP_NAME} logo" loading="eager"></div><div class="bh-native-app-copy"><div class="bh-native-app-kicker"><span class="bh-native-app-dot"></span> BITCOIN MINING APP</div><div class="bh-native-app-title">Take your mining dashboard with you</div><div class="bh-native-app-meta"><i class="fa-brands ${platform.icon}"></i><span>${platform.label}</span><span class="bh-native-app-separator">•</span><span>${platform.detail}</span></div></div><button class="bh-native-app-button" type="button" data-native-install><i class="fa-solid fa-download"></i><span>Install</span></button></div>`;
    wrapper.querySelector("[data-native-install]").addEventListener("click", () => { markInstalled(); window.location.href = platform.url; });
    return wrapper;
  }

  function findDashboardAnchor() {
    for (const selector of ["main .dashboard-content","main .content",".dashboard-content",".main-content",".content-area","main"]) { const node = document.querySelector(selector); if (node) return node; }
    return document.body;
  }

  async function init() {
    if (!isDashboard() || nativeRuntime() || isStandalone()) return;
    hideLegacyInstallUi(); injectStyles();
    if (await detectInstalled()) { document.getElementById(CARD_ID)?.remove(); return; }
    if (document.getElementById(CARD_ID)) return;
    findDashboardAnchor().prepend(buildCard(getPlatform()));
    const observer = new MutationObserver(() => { document.getElementById(LEGACY_CARD)?.remove(); document.getElementById(LEGACY_MODAL)?.remove(); });
    observer.observe(document.body, { childList:true, subtree:true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once:true }); else init();
})();
