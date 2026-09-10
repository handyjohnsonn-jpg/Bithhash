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
      .bithash-mobile-app-install-btn {
        display: none;
        align-items: center;
        justify-content: center;
        gap: 8px;
        height: 40px;
        min-width: 112px;
        padding: 0 13px;
        border: 1px solid rgba(247,166,0,.48);
        border-radius: 11px;
        background: rgba(247,166,0,.08);
        color: var(--text-primary, #fff);
        font: 700 12px/1 Inter, sans-serif;
        letter-spacing: .01em;
        text-decoration: none;
        white-space: nowrap;
        cursor: pointer;
        box-shadow: 0 4px 18px rgba(247,166,0,.08), inset 0 1px 0 rgba(255,255,255,.05);
        transition: background .2s ease, border-color .2s ease, box-shadow .2s ease, transform .15s ease;
      }
      .bithash-mobile-app-install-btn:hover {
        background: rgba(247,166,0,.14);
        border-color: rgba(247,166,0,.72);
        box-shadow: 0 6px 22px rgba(247,166,0,.12), inset 0 1px 0 rgba(255,255,255,.07);
      }
      .bithash-mobile-app-install-btn:active {
        transform: translateY(1px) scale(.98);
      }
      .bithash-mobile-app-install-btn .bithash-app-icon {
        width: 23px;
        height: 23px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(247,166,0,.42);
        border-radius: 7px;
        background: rgba(247,166,0,.12);
        color: var(--accent, #F7A600);
        flex: 0 0 23px;
      }
      .bithash-mobile-app-install-btn .bithash-app-icon i {
        font-size: 11px;
      }
      .bithash-mobile-app-install-btn .bithash-app-label {
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
        line-height: 1.05;
      }
      .bithash-mobile-app-install-btn .bithash-app-label strong {
        font-size: 12px;
        font-weight: 700;
      }
      .bithash-mobile-app-install-btn .bithash-app-label small {
        margin-top: 3px;
        color: var(--text-muted, #6C7480);
        font-size: 8px;
        font-weight: 600;
        letter-spacing: .08em;
        text-transform: uppercase;
      }
      .bithash-mobile-app-install-modal {
        position: fixed;
        inset: 0;
        z-index: 100000;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding: 18px;
        background: rgba(0,0,0,.72);
        backdrop-filter: blur(5px);
      }
      .bithash-mobile-app-install-card {
        width: min(100%, 420px);
        padding: 22px;
        border: 1px solid rgba(247,166,0,.24);
        border-radius: 20px;
        background: var(--bg-base, #080B0F);
        color: var(--text-primary, #fff);
        box-shadow: 0 24px 70px rgba(0,0,0,.55);
      }
      .bithash-mobile-app-install-card h3 {
        margin: 0 0 8px;
        font: 700 18px/1.3 Inter, sans-serif;
      }
      .bithash-mobile-app-install-card p {
        margin: 0 0 16px;
        color: var(--text-secondary, #B7BDC6);
        font: 400 14px/1.55 Inter, sans-serif;
      }
      .bithash-mobile-app-install-card ol {
        margin: 0 0 18px;
        padding-left: 20px;
        color: var(--text-secondary, #B7BDC6);
        font: 400 14px/1.7 Inter, sans-serif;
      }
      .bithash-mobile-app-install-close {
        width: 100%;
        height: 42px;
        border: 0;
        border-radius: 11px;
        background: var(--accent, #F7A600);
        color: #080B0F;
        font: 700 14px Inter, sans-serif;
        cursor: pointer;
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
        <div class="bithash-mobile-app-install-card" role="dialog" aria-modal="true" aria-label="Install BitHash">
          <h3>Install BitHash</h3>
          <p>Add BitHash to your iPhone or iPad so you can open it like an app.</p>
          <ol>
            <li>Tap your browser's <strong>Share</strong> button.</li>
            <li>Select <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong> to finish.</li>
          </ol>
          <button type="button" class="bithash-mobile-app-install-close">Got it</button>
        </div>
      `
      : `
        <div class="bithash-mobile-app-install-card" role="dialog" aria-modal="true" aria-label="Install BitHash">
          <h3>Install BitHash</h3>
          <p>Your browser does not currently offer the automatic install prompt. Use your browser menu to add BitHash to your home screen.</p>
          <ol>
            <li>Open your browser menu.</li>
            <li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Confirm the installation.</li>
          </ol>
          <button type="button" class="bithash-mobile-app-install-close">Got it</button>
        </div>
      `;

    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest(".bithash-mobile-app-install-close")) {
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

  const createInstallButton = () => {
    if (!isMobile() || !isDashboard() || !isLoggedIn() || isStandalone()) return;

    const existing = document.querySelector(".bithash-mobile-app-install-btn");
    if (existing) return;

    const settingsButton = document.querySelector(".settings-btn");
    if (!settingsButton) return;

    injectStyles();

    const button = document.createElement("button");
    button.type = "button";
    button.className = "bithash-mobile-app-install-btn";
    button.setAttribute("aria-label", "Download BitHash app");
    button.innerHTML = `
      <span class="bithash-app-icon"><i class="fas fa-download" aria-hidden="true"></i></span>
      <span class="bithash-app-label"><strong>Download App</strong><small>BitHash Mobile</small></span>
    `;
    button.addEventListener("click", installApp);

    // Replace the Settings control on mobile rather than placing another
    // control beside it. Desktop Settings remains completely untouched.
    settingsButton.replaceWith(button);

    const mobileRule = document.createElement("style");
    mobileRule.id = "bithash-mobile-app-install-mobile-rule";
    mobileRule.textContent = `
      @media (max-width: 767px) {
        .bithash-mobile-app-install-btn { display: inline-flex !important; }
      }
      @media (min-width: 768px) {
        .bithash-mobile-app-install-btn { display: none !important; }
      }
    `;
    document.head.appendChild(mobileRule);
  };

  const register = () => {
    if (!("serviceWorker" in navigator)) return;

    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js", { scope: "/" })
        .catch(() => {
          // PWA support is optional; the website continues normally if it fails.
        });

      createInstallButton();
    });
  };

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    createInstallButton();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    const button = document.querySelector(".bithash-mobile-app-install-btn");
    if (button) button.remove();
  });

  if (isIOS()) {
    window.addEventListener("pageshow", createInstallButton);
  }

  register();
})();
