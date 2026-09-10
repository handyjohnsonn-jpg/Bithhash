(() => {
  "use strict";

  let deferredInstallPrompt = null;

  const isMobile = () => window.matchMedia("(max-width: 767px)").matches;

  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  const isIOS = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  const isDashboard = () => {
    const path = window.location.pathname.toLowerCase();
    return path.endsWith("/dashboard") || path.endsWith("/dashboard.html");
  };

  const isLoggedIn = () => Boolean(localStorage.getItem("jwtToken"));

  const injectStyles = () => {
    if (document.getElementById("bithash-mobile-app-install-styles")) return;

    const style = document.createElement("style");
    style.id = "bithash-mobile-app-install-styles";
    style.textContent = `
      .bithash-mobile-app-install-card {
        display: none;
        position: relative;
        width: 100%;
        margin: -2px 0 20px;
        padding: 15px;
        border: 1px solid rgba(247,166,0,.22);
        border-radius: 16px;
        background: var(--bg-base, #080B0F);
        box-shadow: 0 10px 28px rgba(0,0,0,.16);
        overflow: hidden;
      }
      .bithash-mobile-app-install-card::before {
        content: "";
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 3px;
        background: var(--accent, #F7A600);
      }
      .bithash-mobile-app-install-card-inner {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .bithash-mobile-app-logo {
        width: 46px;
        height: 46px;
        padding: 5px;
        flex: 0 0 46px;
        object-fit: contain;
        border-radius: 13px;
        background: rgba(247,166,0,.07);
        border: 1px solid rgba(247,166,0,.16);
      }
      .bithash-mobile-app-copy {
        min-width: 0;
        flex: 1;
      }
      .bithash-mobile-app-copy strong {
        display: block;
        color: var(--text-primary, #fff);
        font: 750 13px/1.25 Inter, sans-serif;
        letter-spacing: -.01em;
      }
      .bithash-mobile-app-copy span {
        display: block;
        margin-top: 3px;
        color: var(--text-muted, #6C7480);
        font: 500 10px/1.4 Inter, sans-serif;
      }
      .bithash-mobile-app-install-btn {
        min-height: 38px;
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 0 12px;
        border: 1px solid rgba(247,166,0,.42);
        border-radius: 10px;
        background: rgba(247,166,0,.10);
        color: var(--accent, #F7A600);
        font: 700 11px/1 Inter, sans-serif;
        white-space: nowrap;
        cursor: pointer;
        transition: background .18s ease, border-color .18s ease, transform .15s ease;
      }
      .bithash-mobile-app-install-btn:hover {
        background: rgba(247,166,0,.16);
        border-color: rgba(247,166,0,.68);
      }
      .bithash-mobile-app-install-btn:active {
        transform: scale(.97);
      }
      .bithash-mobile-app-install-btn i {
        font-size: 11px;
      }
      .bithash-mobile-app-install-modal {
        position: fixed;
        inset: 0;
        z-index: 100000;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding: 16px;
        background: rgba(0,0,0,.72);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
      }
      .bithash-mobile-app-install-dialog {
        width: min(100%, 430px);
        padding: 22px;
        border: 1px solid rgba(247,166,0,.25);
        border-radius: 20px;
        background: var(--bg-base, #080B0F);
        color: var(--text-primary, #fff);
        box-shadow: 0 24px 70px rgba(0,0,0,.55);
      }
      .bithash-mobile-app-install-dialog-head {
        display: flex;
        align-items: center;
        gap: 11px;
        margin-bottom: 14px;
      }
      .bithash-mobile-app-install-dialog-logo {
        width: 42px;
        height: 42px;
        padding: 4px;
        object-fit: contain;
        border-radius: 11px;
        background: rgba(247,166,0,.07);
        border: 1px solid rgba(247,166,0,.16);
      }
      .bithash-mobile-app-install-dialog h3 {
        margin: 0;
        font: 750 18px/1.3 Inter, sans-serif;
      }
      .bithash-mobile-app-install-dialog p {
        margin: 0 0 16px;
        color: var(--text-secondary, #B7BDC6);
        font: 400 13px/1.55 Inter, sans-serif;
      }
      .bithash-mobile-app-install-dialog ol {
        margin: 0 0 18px;
        padding-left: 20px;
        color: var(--text-secondary, #B7BDC6);
        font: 400 13px/1.7 Inter, sans-serif;
      }
      .bithash-mobile-app-install-dialog-close {
        width: 100%;
        min-height: 43px;
        border: 0;
        border-radius: 11px;
        background: var(--accent, #F7A600);
        color: #080B0F;
        font: 700 13px Inter, sans-serif;
        cursor: pointer;
      }
      @media (max-width: 380px) {
        .bithash-mobile-app-install-card {
          padding: 12px;
          margin-bottom: 16px;
        }
        .bithash-mobile-app-logo {
          width: 42px;
          height: 42px;
          flex-basis: 42px;
        }
        .bithash-mobile-app-copy strong { font-size: 12px; }
        .bithash-mobile-app-copy span { font-size: 9px; }
        .bithash-mobile-app-install-btn {
          padding: 0 10px;
          min-height: 36px;
          font-size: 10px;
        }
      }
    `;
    document.head.appendChild(style);
  };

  const closeInstructions = () => {
    const modal = document.querySelector(".bithash-mobile-app-install-modal");
    if (modal) modal.remove();
  };

  const showInstallInstructions = () => {
    closeInstructions();

    const ios = isIOS();
    const modal = document.createElement("div");
    modal.className = "bithash-mobile-app-install-modal";
    modal.innerHTML = ios
      ? `
        <div class="bithash-mobile-app-install-dialog" role="dialog" aria-modal="true" aria-label="Install BitHash">
          <div class="bithash-mobile-app-install-dialog-head">
            <img class="bithash-mobile-app-install-dialog-logo" src="https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png" alt="BitHash">
            <h3>Install BitHash</h3>
          </div>
          <p>You are about to add the BitHash app to your device. It opens from your home screen like an app.</p>
          <ol>
            <li>Tap your browser's <strong>Share</strong> button.</li>
            <li>Select <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong> to finish.</li>
          </ol>
          <button type="button" class="bithash-mobile-app-install-dialog-close">Got it</button>
        </div>
      `
      : `
        <div class="bithash-mobile-app-install-dialog" role="dialog" aria-modal="true" aria-label="Install BitHash">
          <div class="bithash-mobile-app-install-dialog-head">
            <img class="bithash-mobile-app-install-dialog-logo" src="https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png" alt="BitHash">
            <h3>Install BitHash</h3>
          </div>
          <p>You are about to install the BitHash app on your device. Your browser will ask you to confirm the installation.</p>
          <ol>
            <li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong> if your browser shows a menu.</li>
            <li>Confirm the installation.</li>
            <li>Open BitHash from your home screen.</li>
          </ol>
          <button type="button" class="bithash-mobile-app-install-dialog-close">Got it</button>
        </div>
      `;

    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest(".bithash-mobile-app-install-dialog-close")) {
        closeInstructions();
      }
    });

    document.body.appendChild(modal);
  };

  const installApp = async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } catch (_) {
        // The browser may reject the prompt if installation is not available.
      }
      deferredInstallPrompt = null;
      return;
    }

    showInstallInstructions();
  };

  const createInstallCard = () => {
    if (!isMobile() || !isDashboard() || !isLoggedIn() || isStandalone()) return;
    if (document.getElementById("bithash-mobile-app-install-card")) return;

    const dashboardHeader = document.querySelector(".dashboard-header");
    if (!dashboardHeader) return;

    injectStyles();

    const card = document.createElement("section");
    card.id = "bithash-mobile-app-install-card";
    card.className = "bithash-mobile-app-install-card";
    card.setAttribute("aria-label", "BitHash mobile app");
    card.innerHTML = `
      <div class="bithash-mobile-app-install-card-inner">
        <img class="bithash-mobile-app-logo" src="https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png" alt="BitHash app logo">
        <div class="bithash-mobile-app-copy">
          <strong>Get the BitHash App</strong>
          <span>Install BitHash on your phone for quick access to your mining dashboard.</span>
        </div>
        <button type="button" class="bithash-mobile-app-install-btn" aria-label="Install BitHash app">
          <i class="fas fa-download" aria-hidden="true"></i>
          <span>Install</span>
        </button>
      </div>
    `;

    card.querySelector(".bithash-mobile-app-install-btn").addEventListener("click", installApp);
    dashboardHeader.insertAdjacentElement("afterend", card);

    requestAnimationFrame(() => {
      card.style.display = "block";
    });
  };

  const register = () => {
    if (!("serviceWorker" in navigator)) return;

    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js", { scope: "/" })
        .catch(() => {
          // PWA support is optional; the website continues normally if it fails.
        });

      createInstallCard();
    });
  };

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    createInstallCard();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    const card = document.getElementById("bithash-mobile-app-install-card");
    if (card) card.remove();
  });

  if (isIOS()) {
    window.addEventListener("pageshow", createInstallCard);
  }

  register();
})();
