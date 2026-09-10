(() => {
  "use strict";

  let deferredInstallPrompt = null;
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
      #bithash-mobile-app-install-card {
        display:none;
        width:100%;
        margin:0 0 20px;
        padding:16px;
        border:1px solid rgba(247,166,0,.32);
        border-radius:16px;
        background:var(--bg-base,#080B0F);
        box-shadow:0 10px 28px rgba(0,0,0,.18);
        overflow:hidden;
        position:relative;
        z-index:30;
      }
      #bithash-mobile-app-install-card::before {
        content:"";
        position:absolute;
        left:0;
        top:0;
        bottom:0;
        width:3px;
        background:var(--accent,#F7A600);
      }
      .bithash-mobile-app-install-card-inner { display:flex; align-items:center; gap:12px; }
      .bithash-mobile-app-logo {
        width:50px;
        height:50px;
        flex:0 0 50px;
        object-fit:contain;
        padding:5px;
        border-radius:13px;
        background:rgba(247,166,0,.07);
        border:1px solid rgba(247,166,0,.18);
      }
      .bithash-mobile-app-copy { min-width:0; flex:1; }
      .bithash-mobile-app-copy strong {
        display:block;
        color:var(--text-primary,#fff);
        font:750 13px/1.3 Inter,sans-serif;
      }
      .bithash-mobile-app-copy span {
        display:block;
        margin-top:3px;
        color:var(--text-muted,#6C7480);
        font:500 10px/1.45 Inter,sans-serif;
      }
      .bithash-mobile-app-install-btn {
        min-height:44px;
        flex:0 0 auto;
        display:inline-flex;
        align-items:center;
        justify-content:center;
        gap:7px;
        padding:0 15px;
        border:1px solid rgba(247,166,0,.65);
        border-radius:10px;
        background:var(--accent,#F7A600);
        color:#080B0F;
        font:800 11px/1 Inter,sans-serif;
        white-space:nowrap;
        cursor:pointer;
        box-shadow:0 6px 18px rgba(247,166,0,.18);
      }
      .bithash-mobile-app-install-btn:active { transform:scale(.97); }
      .bithash-mobile-app-install-modal {
        position:fixed;
        inset:0;
        z-index:100000;
        display:flex;
        align-items:flex-end;
        justify-content:center;
        padding:16px;
        background:rgba(0,0,0,.72);
        backdrop-filter:blur(6px);
        -webkit-backdrop-filter:blur(6px);
      }
      .bithash-mobile-app-install-dialog {
        width:min(100%,430px);
        padding:22px;
        border:1px solid rgba(247,166,0,.25);
        border-radius:20px;
        background:var(--bg-base,#080B0F);
        color:var(--text-primary,#fff);
        box-shadow:0 24px 70px rgba(0,0,0,.55);
      }
      .bithash-mobile-app-install-dialog-head { display:flex; align-items:center; gap:11px; margin-bottom:14px; }
      .bithash-mobile-app-install-dialog-logo {
        width:42px;
        height:42px;
        padding:4px;
        object-fit:contain;
        border-radius:11px;
        background:rgba(247,166,0,.07);
        border:1px solid rgba(247,166,0,.16);
      }
      .bithash-mobile-app-install-dialog h3 { margin:0; font:750 18px/1.3 Inter,sans-serif; }
      .bithash-mobile-app-install-dialog p { margin:0 0 16px; color:var(--text-secondary,#B7BDC6); font:400 13px/1.55 Inter,sans-serif; }
      .bithash-mobile-app-install-dialog ol { margin:0 0 18px; padding-left:20px; color:var(--text-secondary,#B7BDC6); font:400 13px/1.7 Inter,sans-serif; }
      .bithash-mobile-app-install-dialog-close {
        width:100%;
        min-height:43px;
        border:0;
        border-radius:11px;
        background:var(--accent,#F7A600);
        color:#080B0F;
        font:700 13px Inter,sans-serif;
        cursor:pointer;
      }
      @media(max-width:480px){
        #bithash-mobile-app-install-card { margin:0 0 16px; padding:14px; }
        .bithash-mobile-app-install-card-inner { gap:10px; }
        .bithash-mobile-app-logo { width:44px; height:44px; flex-basis:44px; }
        .bithash-mobile-app-copy strong { font-size:12px; }
        .bithash-mobile-app-copy span { font-size:9px; }
        .bithash-mobile-app-install-btn { min-height:42px; padding:0 12px; font-size:10px; }
      }
      @media(max-width:360px){
        .bithash-mobile-app-copy span { display:none; }
        .bithash-mobile-app-install-btn { padding:0 10px; }
      }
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
      <div class="bithash-mobile-app-install-dialog" role="dialog" aria-modal="true" aria-label="Install BitHash">
        <div class="bithash-mobile-app-install-dialog-head">
          <img class="bithash-mobile-app-install-dialog-logo" src="${BIT_HASH_LOGO}" alt="BitHash app logo">
          <h3>Install BitHash App</h3>
        </div>
        <p>You are about to install BitHash on your phone. The BitHash logo will be used for the app on your home screen.</p>
        <ol>${ios
          ? '<li>Tap your browser\'s <strong>Share</strong> button.</li><li>Select <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong> to finish.</li>'
          : '<li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>Confirm the installation.</li><li>Open BitHash from your home screen.</li>'}</ol>
        <button type="button" class="bithash-mobile-app-install-dialog-close">Close</button>
      </div>`;
    modal.addEventListener("click", e => {
      if (e.target === modal || e.target.closest(".bithash-mobile-app-install-dialog-close")) closeInstructions();
    });
    document.body.appendChild(modal);
  };

  const installApp = async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch (_) {}
      deferredInstallPrompt = null;
      return;
    }
    showInstallInstructions();
  };

  const createInstallCard = () => {
    if (!isMobile() || !isDashboard() || isStandalone()) return;

    injectManifest();
    injectStyles();

    let card = document.getElementById("bithash-mobile-app-install-card");
    if (!card) {
      card = document.createElement("section");
      card.id = "bithash-mobile-app-install-card";
      card.setAttribute("aria-label", "BitHash mobile app installation");
      card.innerHTML = `
        <div class="bithash-mobile-app-install-card-inner">
          <img class="bithash-mobile-app-logo" src="${BIT_HASH_LOGO}" alt="BitHash app logo">
          <div class="bithash-mobile-app-copy">
            <strong>Install the BitHash App</strong>
            <span>Get quick access to your mining dashboard from your phone.</span>
          </div>
          <button type="button" class="bithash-mobile-app-install-btn" aria-label="Install the BitHash app">
            <i class="fas fa-download" aria-hidden="true"></i><span>Install App</span>
          </button>
        </div>`;
      card.querySelector(".bithash-mobile-app-install-btn").addEventListener("click", installApp);
    }

    const main = document.querySelector("main.main-content, main, .main-content, #main-content, .content-area");
    if (main) {
      if (card.parentNode !== main) main.insertBefore(card, main.firstElementChild || null);
    } else if (card.parentNode !== document.body) {
      document.body.insertBefore(card, document.body.firstElementChild || null);
    }

    card.style.display = "block";
  };

  const start = () => {
    if (!isMobile() || !isDashboard() || isStandalone()) return;
    createInstallCard();
    [150, 500, 1200, 2500, 5000].forEach(ms => window.setTimeout(createInstallCard, ms));
  };

  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    createInstallCard();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    document.getElementById("bithash-mobile-app-install-card")?.remove();
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once:true });
  else start();

  window.addEventListener("pageshow", start);
  window.addEventListener("resize", () => {
    if (isMobile() && isDashboard() && !isStandalone()) createInstallCard();
    else document.getElementById("bithash-mobile-app-install-card")?.remove();
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js", { scope:"/" }).catch(() => {});
    }, { once:true });
  }
})();
