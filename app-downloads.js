(() => {
  "use strict";
  const LOGO = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";
  const RELEASE = "https://github.com/william8697/Bithhash/releases/download/app-latest";
  const LEGACY = ["bithash-app-install-card", "bithash-app-install-modal"];
  const CARD = "bithash-native-app-card";
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const windows = /Windows/i.test(ua);
  const mac = /Macintosh|Mac OS X/i.test(ua) && !ios;
  const dashboard = () => { const p = location.pathname.toLowerCase().replace(/\/$/, ""); return p === "/dashboard" || p === "/dashboard.html" || p.endsWith("/dashboard"); };
  const native = () => { try { return !!window.Capacitor?.isNativePlatform?.(); } catch (_) { return false; } };
  const standalone = () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (_) { return false; } };

  function platform() {
    if (android) return { name:"Android", detail:"Direct APK install", icon:"fa-android", url:`${RELEASE}/BitHash-Capital-android.apk` };
    if (ios) return { name:"iPhone & iPad", detail:"App distribution", icon:"fa-apple", url:"https://github.com/william8697/Bithhash/releases/tag/app-latest" };
    if (windows) return { name:"Windows", detail:"Windows installer", icon:"fa-windows", url:`${RELEASE}/BitHash-Capital-windows.exe` };
    if (mac) return { name:"macOS", detail:"DMG installer", icon:"fa-apple", url:`${RELEASE}/BitHash-Capital-macos.dmg` };
    return { name:"Desktop", detail:"Windows installer", icon:"fa-desktop", url:`${RELEASE}/BitHash-Capital-windows.exe` };
  }

  function hideOld() {
    let s = document.getElementById("bithash-native-app-override");
    if (!s) { s=document.createElement("style"); s.id="bithash-native-app-override"; s.textContent=`#${LEGACY[0]},#${LEGACY[1]}{display:none!important}`; document.head.appendChild(s); }
    LEGACY.forEach(id => document.getElementById(id)?.remove());
  }

  function styles() {
    if (document.getElementById("bithash-native-app-styles")) return;
    const s=document.createElement("style"); s.id="bithash-native-app-styles"; s.textContent=`
      #${CARD}{width:100%;margin:0 0 22px;box-sizing:border-box}.bh-app-shell{position:relative;display:flex;align-items:center;gap:14px;min-height:76px;padding:14px 16px;overflow:hidden;border:1px solid rgba(215,173,87,.2);border-radius:18px;background:linear-gradient(135deg,rgba(18,24,31,.98),rgba(10,14,19,.98));box-shadow:0 12px 32px rgba(0,0,0,.16)}.bh-app-shell:after{content:"";position:absolute;width:180px;height:180px;right:-90px;top:-120px;border-radius:50%;background:rgba(215,173,87,.1);filter:blur(12px);pointer-events:none}.bh-app-logo{position:relative;z-index:1;flex:0 0 48px;width:48px;height:48px;border-radius:14px;overflow:hidden;border:1px solid rgba(215,173,87,.3);background:#080b0f}.bh-app-logo img{width:100%;height:100%;object-fit:cover;display:block}.bh-app-copy{position:relative;z-index:1;min-width:0;flex:1}.bh-app-kicker{margin-bottom:3px;color:#d7ad57;font:800 9px/1.2 Inter,sans-serif;letter-spacing:.12em}.bh-app-title{color:#f7f9fc;font:800 14px/1.3 Inter,sans-serif}.bh-app-meta{display:flex;gap:6px;align-items:center;margin-top:4px;color:#8e99a8;font:500 10px/1.3 Inter,sans-serif}.bh-app-meta i{color:#d7ad57}.bh-app-button{position:relative;z-index:2;flex:0 0 auto;display:inline-flex;gap:7px;align-items:center;justify-content:center;min-width:90px;padding:11px 14px;border:0;border-radius:12px;background:#d7ad57;color:#0a0d11;font:900 11px/1 Inter,sans-serif;cursor:pointer;box-shadow:0 8px 20px rgba(215,173,87,.17)}.bh-app-button:hover{filter:brightness(1.07);transform:translateY(-1px)}@media(max-width:640px){#${CARD}{margin-bottom:18px}.bh-app-shell{min-height:70px;padding:11px 12px;gap:11px;border-radius:16px}.bh-app-logo{flex-basis:42px;width:42px;height:42px;border-radius:12px}.bh-app-title{font-size:13px}.bh-app-kicker{font-size:8px}.bh-app-meta{font-size:9px}.bh-app-button{min-width:80px;padding:10px 11px}}@media(max-width:390px){.bh-app-shell{gap:9px;padding:10px}.bh-app-logo{flex-basis:38px;width:38px;height:38px}.bh-app-title{font-size:12px}.bh-app-meta{display:none}.bh-app-button{min-width:74px;padding:9px 10px}}
    `; document.head.appendChild(s);
  }

  function installedSignal() {
    try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true || !!window.Capacitor?.isNativePlatform?.(); } catch (_) { return false; }
  }

  function card(p) {
    const el=document.createElement("section"); el.id=CARD; el.setAttribute("aria-label","₿itHash Capital app");
    el.innerHTML=`<div class="bh-app-shell"><div class="bh-app-logo"><img src="${LOGO}" alt="₿itHash Capital logo"></div><div class="bh-app-copy"><div class="bh-app-kicker">BITCOIN MINING APP</div><div class="bh-app-title">Take your mining dashboard with you</div><div class="bh-app-meta"><i class="fa-brands ${p.icon}"></i><span>${p.name}</span><span>•</span><span>${p.detail}</span></div></div><button class="bh-app-button" type="button"><i class="fa-solid fa-download"></i><span>${ios ? "Get app" : "Install"}</span></button></div>`;
    el.querySelector("button").onclick=()=>location.assign(p.url); return el;
  }

  function anchor(){ for(const q of ["main .dashboard-content","main .content",".dashboard-content",".main-content",".content-area","main"]){const n=document.querySelector(q);if(n)return n;} return document.body; }
  function init(){ if(!dashboard()||native()||standalone()||installedSignal())return; hideOld(); styles(); if(document.getElementById(CARD))return; anchor().prepend(card(platform())); const o=new MutationObserver(hideOld); o.observe(document.body,{childList:true,subtree:true}); }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
