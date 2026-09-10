(() => {
  "use strict";

  const APP_NAME = "₿itHash Capital";
  const BIT_HASH_LOGO = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";

  const isMobile = () => window.matchMedia("(max-width: 768px)").matches;
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  const isDashboard = () => /\/(dashboard(?:\.html)?|dashboard)\/?$/i.test(window.location.pathname);

  const injectManifest = () => {
    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = "/manifest.json";
      document.head.appendChild(link);
    }
    if (!document.querySelector('meta[name="theme-color"]')) {
      const meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.content = "#080B0F";
      document.head.appendChild(meta);
    }
    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
      const link = document.createElement("link");
      link.rel = "apple-touch-icon";
      link.href = BIT_HASH_LOGO;
      document.head.appendChild(link);
    }
  };

  const injectStyles = () => {
    if (document.getElementById("bithash-mobile-app-install-styles")) return;
    const style = document.createElement("style");
    style.id = "bithash-mobile-app-install-styles";
    style.textContent = `
      html, body { min-height:100%; background:var(--bg-base,#080B0F)!important; }
      body { min-height:100dvh; padding-bottom:env(safe-area-inset-bottom,0px); }
      @media (max-width:768px) { body { overscroll-behavior-y:none; } }
      #bithash-mobile-app-install-card {
        display:none; width:100%; margin:0 0 20px; padding:16px; border:1px solid rgba(247,166,0,.28);
        border-radius:18px; background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.015)),var(--bg-base,#080B0F);
        box-shadow:0 14px 36px rgba(0,0,0,.24); overflow:hidden; position:relative; z-index:30;
      }
      #bithash-mobile-app-install-card::before { content:""; position:absolute; left:0;top:0;bottom:0;width:3px;background:#F7A600; }
      .bithash-mobile-app-install-card-inner { display:flex;align-items:center;gap:12px; }
      .bithash-mobile-app-logo { width:52px;height:52px;flex:0 0 52px;object-fit:contain;padding:6px;border-radius:14px;background:rgba(247,166,0,.07);border:1px solid rgba(247,166,0,.18); }
      .bithash-mobile-app-copy { min-width:0;flex:1; }
      .bithash-mobile-app-copy strong { display:block;color:var(--text-primary,#fff);font:750 13px/1.3 Inter,sans-serif; }
      .bithash-mobile-app-copy span { display:block;margin-top:4px;color:var(--text-muted,#6C7480);font:500 10px/1.45 Inter,sans-serif; }
      .bithash-mobile-app-install-btn { min-height:44px;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:0 15px;border:1px solid rgba(247,166,0,.65);border-radius:11px;background:#F7A600;color:#080B0F;font:800 11px/1 Inter,sans-serif;white-space:nowrap;cursor:pointer;box-shadow:0 7px 20px rgba(247,166,0,.16); }
      .bithash-mobile-app-install-btn:active { transform:scale(.97); }
      .bithash-mobile-app-install-modal { position:fixed;inset:0;z-index:100000;display:flex;align-items:flex-end;justify-content:center;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));background:rgba(0,0,0,.74);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px); }
      .bithash-mobile-app-install-dialog { width:min(100%,440px);padding:22px;border:1px solid rgba(247,166,0,.24);border-radius:24px;background:linear-gradient(180deg,#10151d,#080B0F);color:#fff;box-shadow:0 28px 80px rgba(0,0,0,.6); }
      .bithash-mobile-app-install-dialog-head { display:flex;align-items:center;gap:12px;margin-bottom:14px; }
      .bithash-mobile-app-install-dialog-logo { width:48px;height:48px;padding:5px;object-fit:contain;border-radius:14px;background:rgba(247,166,0,.07);border:1px solid rgba(247,166,0,.16); }
      .bithash-mobile-app-install-dialog h3 { margin:0;font:750 19px/1.3 Inter,sans-serif; }
      .bithash-mobile-app-install-dialog .app-kicker { margin:3px 0 0;color:#F7A600;font:700 10px/1.3 Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase; }
      .bithash-mobile-app-install-dialog p { margin:0 0 16px;color:#B7BDC6;font:400 13px/1.6 Inter,sans-serif; }
      .bithash-mobile-app-install-dialog ol { margin:0 0 18px;padding-left:21px;color:#B7BDC6;font:400 13px/1.75 Inter,sans-serif; }
      .bithash-mobile-app-install-dialog li { padding-left:3px; }
      .bithash-mobile-app-install-dialog-close { width:100%;min-height:45px;border:0;border-radius:12px;background:#F7A600;color:#080B0F;font:800 13px Inter,sans-serif;cursor:pointer; }
      .bithash-app-launch-overlay { position:fixed;inset:0;z-index:200000;display:flex;align-items:center;justify-content:center;background:#080B0F;opacity:1;transition:opacity .35s ease,visibility .35s ease;visibility:visible; }
      .bithash-app-launch-overlay.hidden { opacity:0;visibility:hidden;pointer-events:none; }
      .bithash-app-launch-inner { display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px; }
      .bithash-app-launch-logo { width:64px;height:64px;object-fit:contain;padding:8px;animation:bithashAppPulse 1.35s ease-in-out infinite;filter:drop-shadow(0 0 16px rgba(247,166,0,.22)); }
      .bithash-app-launch-name { color:#fff;font:700 14px/1.2 Inter,sans-serif;letter-spacing:.01em; }
      .bithash-app-launch-status { color:#7f8996;font:500 10px/1 Inter,sans-serif; }
      @keyframes bithashAppPulse { 0%,100%{transform:scale(.94);opacity:.78} 50%{transform:scale(1);opacity:1} }
      @media(max-width:480px){
        #bithash-mobile-app-install-card { margin:0 0 16px;padding:14px; }
        .bithash-mobile-app-install-card-inner { gap:10px; }
        .bithash-mobile-app-logo { width:46px;height:46px;flex-basis:46px; }
        .bithash-mobile-app-copy strong { font-size:12px; }
        .bithash-mobile-app-copy span { font-size:9px; }
        .bithash-mobile-app-install-btn { min-height:42px;padding:0 12px;font-size:10px; }
      }
      @media(max-width:360px){ .bithash-mobile-app-copy span{display:none;} .bithash-mobile-app-install-btn{padding:0 10px;} }
    `;
    document.head.appendChild(style);
  };

  const closeInstructions = () => document.querySelector(".bithash-mobile-app-install-modal")?.remove();

  const showInstallInstructions = () => {
    closeInstructions();
    const modal = document.createElement("div");
    modal.className = "bithash-mobile-app-install-modal";
    const ios = isIOS();
    modal.innerHTML = `
      <div class="bithash-mobile-app-install-dialog" role="dialog" aria-modal="true" aria-label="Install ${APP_NAME}">
        <div class="bithash-mobile-app-install-dialog-head">
          <img class="bithash-mobile-app-install-dialog-logo" src="${BIT_HASH_LOGO}" alt="${APP_NAME} app logo">
          <div><h3>${APP_NAME}</h3><div class="app-kicker">Secure mobile experience</div></div>
        </div>
        <p>You are about to add the ${APP_NAME} app to your phone. This is an in-app guide; no browser install popup will be opened.</p>
        <ol>${ios ? '<li>Tap your browser\'s <strong>Share</strong> button.</li><li>Select <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong> to finish.</li>' : '<li>Open your browser menu.</li><li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>Confirm the installation, then open <strong>₿itHash Capital</strong> from your home screen.</li>'}</ol>
        <button type="button" class="bithash-mobile-app-install-dialog-close">Continue</button>
      </div>`;
    modal.addEventListener("click", e => { if (e.target === modal || e.target.closest(".bithash-mobile-app-install-dialog-close")) closeInstructions(); });
    document.body.appendChild(modal);
  };

  const createInstallCard = () => {
    if (!isMobile() || !isDashboard() || isStandalone()) return;
    injectManifest(); injectStyles();
    let card = document.getElementById("bithash-mobile-app-install-card");
    if (!card) {
      card = document.createElement("section");
      card.id = "bithash-mobile-app-install-card";
      card.setAttribute("aria-label", `${APP_NAME} installation`);
      card.innerHTML = `<div class="bithash-mobile-app-install-card-inner"><img class="bithash-mobile-app-logo" src="${BIT_HASH_LOGO}" alt="${APP_NAME} logo"><div class="bithash-mobile-app-copy"><strong>Get ${APP_NAME}</strong><span>Install the premium mobile experience for faster access to your mining dashboard.</span></div><button type="button" class="bithash-mobile-app-install-btn" aria-label="Install ${APP_NAME}"><i class="fas fa-mobile-screen-button" aria-hidden="true"></i><span>Get App</span></button></div>`;
      card.querySelector(".bithash-mobile-app-install-btn").addEventListener("click", showInstallInstructions);
    }
    const main = document.querySelector("main.main-content, main, .main-content, #main-content, .content-area");
    if (main) { if (card.parentNode !== main) main.insertBefore(card, main.firstElementChild || null); }
    else if (card.parentNode !== document.body) document.body.insertBefore(card, document.body.firstElementChild || null);
    card.style.display = "block";
  };

  const showAppLaunch = () => {
    if (!isStandalone() || document.getElementById("bithash-app-launch-overlay")) return;
    injectStyles();
    const overlay = document.createElement("div");
    overlay.id = "bithash-app-launch-overlay";
    overlay.className = "bithash-app-launch-overlay";
    overlay.innerHTML = `<div class="bithash-app-launch-inner"><img class="bithash-app-launch-logo" src="${BIT_HASH_LOGO}" alt="${APP_NAME}"><div class="bithash-app-launch-name">${APP_NAME}</div><div class="bithash-app-launch-status">Loading your dashboard…</div></div>`;
    document.body.appendChild(overlay);
    const hide = () => window.setTimeout(() => overlay.classList.add("hidden"), 450);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hide, {once:true}); else hide();
  };

  const start = () => {
    injectManifest(); injectStyles();
    if (isStandalone()) { showAppLaunch(); return; }
    if (isMobile() && isDashboard()) createInstallCard();
  };

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    createInstallCard();
  });
  window.addEventListener("appinstalled", () => document.getElementById("bithash-mobile-app-install-card")?.remove());
  window.addEventListener("pageshow", start);
  window.addEventListener("resize", () => { if (isMobile() && isDashboard() && !isStandalone()) createInstallCard(); });

  if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("/service-worker.js", {scope:"/"}).catch(() => {}), {once:true});
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, {once:true}); else start();
})();
