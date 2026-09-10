(() => {
  "use strict";

  const APP_NAME = "₿itHash Capital";
  const API_URL = "https://bithash-backend-hz1a.onrender.com/api/installedapp";
  const APP_VERSION = "1.0.0";
  const DEVICE_KEY = "bithash_install_device_id";
  const REPORTED_KEY = "bithash_install_reported";
  const STYLE_ID = "bithash-app-install-styles";
  const CARD_ID = "bithash-app-install-card";
  const MODAL_ID = "bithash-app-install-modal";
  const LOGO_URL = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";

  const isDashboard = () => {
    const path = window.location.pathname.toLowerCase().replace(/\/$/, "");
    return path === "/dashboard" || path === "/dashboard.html" || path.endsWith("/dashboard");
  };

  const isStandalone = () => {
    try {
      return window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        window.navigator.standalone === true;
    } catch (_) {
      return window.navigator.standalone === true;
    }
  };

  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(navigator.userAgent);
  const isWindows = () => /Windows/i.test(navigator.userAgent);
  const isMac = () => /Macintosh|Mac OS X/i.test(navigator.userAgent) && !isIOS();

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function getDeviceId() {
    let id = null;
    try { id = localStorage.getItem(DEVICE_KEY); } catch (_) {}
    if (id) return id;

    try {
      id = crypto.randomUUID();
    } catch (_) {
      id = "bh-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
    }

    try { localStorage.setItem(DEVICE_KEY, id); } catch (_) {}
    return id;
  }

  function getToken() {
    try {
      return localStorage.getItem("jwtToken") || sessionStorage.getItem("jwtToken") || "";
    } catch (_) {
      return "";
    }
  }

  async function getDeviceDetails() {
    const details = {
      id: getDeviceId(),
      type: isMobile() ? "mobile" : "desktop",
      platform: "Unknown",
      platformVersion: "",
      architecture: "",
      model: "",
      browser: "Unknown",
      userAgent: navigator.userAgent || "",
      language: navigator.language || "",
      timezone: "",
      screen: {
        width: window.screen?.width || null,
        height: window.screen?.height || null,
        pixelRatio: window.devicePixelRatio || 1
      }
    };

    try {
      details.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (_) {}

    const ua = navigator.userAgent || "";
    if (/Edg\//i.test(ua)) details.browser = "Microsoft Edge";
    else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) details.browser = "Google Chrome";
    else if (/Firefox\//i.test(ua)) details.browser = "Mozilla Firefox";
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) details.browser = "Apple Safari";

    if (navigator.userAgentData) {
      details.platform = navigator.userAgentData.platform || details.platform;
      try {
        const high = await navigator.userAgentData.getHighEntropyValues([
          "platformVersion", "architecture", "model", "uaFullVersion"
        ]);
        details.platformVersion = high.platformVersion || "";
        details.architecture = high.architecture || "";
        details.model = high.model || "";
      } catch (_) {}
    } else if (isWindows()) details.platform = "Windows";
    else if (isMac()) details.platform = "macOS";
    else if (isAndroid()) details.platform = "Android";
    else if (isIOS()) details.platform = "iOS";

    return details;
  }

  function getLocation() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ permission: "unavailable" });
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => resolve({
          permission: "granted",
          latitude: Number(position.coords.latitude.toFixed(7)),
          longitude: Number(position.coords.longitude.toFixed(7)),
          accuracyMeters: Math.round(position.coords.accuracy || 0)
        }),
        (error) => resolve({
          permission: error && error.code === 1 ? "denied" : "unavailable"
        }),
        { enableHighAccuracy: false, timeout: 7000, maximumAge: 300000 }
      );
    });
  }

  async function reportInstalled(reason) {
    if (!isStandalone()) return;

    let alreadyReported = false;
    try { alreadyReported = localStorage.getItem(REPORTED_KEY) === "1"; } catch (_) {}
    if (alreadyReported) return;

    const [device, location] = await Promise.all([getDeviceDetails(), getLocation()]);
    const installedAt = new Date().toISOString();
    const token = getToken();

    const payload = {
      appName: APP_NAME,
      appVersion: APP_VERSION,
      source: "pwa",
      event: "installed",
      reason: reason || "standalone_launch",
      installedAt,
      timestamp: installedAt,
      deviceId: device.id,
      device,
      location,
      origin: window.location.origin,
      userAgent: navigator.userAgent || ""
    };

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        mode: "cors",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload),
        keepalive: true
      });

      if (response.ok) {
        try { localStorage.setItem(REPORTED_KEY, "1"); } catch (_) {}
      }
    } catch (error) {
      console.warn("₿itHash app installation could not be reported yet.", error);
    }
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      :root { --bh-install-bg:#0b0f14; --bh-install-border:rgba(255,255,255,.10); --bh-install-text:#f5f7fa; --bh-install-muted:#9ca7b5; --bh-install-accent:#d7ad57; }
      #${CARD_ID} { position:relative; width:100%; margin:18px 0 22px; box-sizing:border-box; z-index:4; }
      .bh-install-card { position:relative; overflow:hidden; display:flex; align-items:center; gap:16px; padding:16px 18px; border:1px solid var(--bh-install-border); border-radius:18px; background:linear-gradient(135deg,rgba(17,22,29,.98),rgba(8,11,15,.98)); box-shadow:0 12px 35px rgba(0,0,0,.20); }
      .bh-install-card:before { content:""; position:absolute; inset:0; pointer-events:none; background:radial-gradient(circle at 100% 0,rgba(215,173,87,.13),transparent 34%); }
      .bh-install-logo { position:relative; width:52px; height:52px; flex:0 0 52px; border-radius:14px; overflow:hidden; display:grid; place-items:center; background:#080b0f; border:1px solid rgba(215,173,87,.22); }
      .bh-install-logo img { width:100%; height:100%; object-fit:cover; display:block; }
      .bh-install-copy { position:relative; min-width:0; flex:1; }
      .bh-install-eyebrow { margin:0 0 4px; font-size:11px; font-weight:800; letter-spacing:.11em; text-transform:uppercase; color:var(--bh-install-accent); }
      .bh-install-title { margin:0; color:var(--bh-install-text); font-size:17px; line-height:1.25; font-weight:800; }
      .bh-install-subtitle { margin:4px 0 0; color:var(--bh-install-muted); font-size:13px; line-height:1.45; }
      .bh-install-action { position:relative; flex:0 0 auto; border:1px solid rgba(215,173,87,.35); border-radius:12px; background:#d7ad57; color:#0a0d11; padding:11px 15px; font:800 13px/1 inherit; cursor:pointer; box-shadow:0 8px 22px rgba(215,173,87,.16); transition:transform .16s ease,filter .16s ease; }
      .bh-install-action:hover { filter:brightness(1.06); transform:translateY(-1px); }
      .bh-install-action:active { transform:translateY(0); }
      .bh-install-modal-backdrop { position:fixed; inset:0; z-index:2147483000; display:grid; place-items:center; padding:20px; background:rgba(2,4,7,.72); backdrop-filter:blur(12px); -webkit-backdrop-filter:blur(12px); box-sizing:border-box; }
      .bh-install-modal { width:min(520px,100%); max-height:min(760px,calc(100dvh - 40px)); overflow:auto; border:1px solid rgba(255,255,255,.11); border-radius:24px; background:#0b0f14; color:#f5f7fa; box-shadow:0 30px 90px rgba(0,0,0,.5); padding:22px; box-sizing:border-box; }
      .bh-install-modal-head { display:flex; align-items:center; gap:13px; margin-bottom:18px; }
      .bh-install-modal-icon { width:46px; height:46px; border-radius:13px; overflow:hidden; flex:0 0 46px; background:#080b0f; border:1px solid rgba(215,173,87,.22); }
      .bh-install-modal-icon img { width:100%; height:100%; object-fit:cover; }
      .bh-install-modal h2 { margin:0; font-size:20px; line-height:1.2; }
      .bh-install-modal p { margin:5px 0 0; color:#9ca7b5; font-size:13px; line-height:1.5; }
      .bh-install-steps { display:grid; gap:10px; margin:18px 0; }
      .bh-install-step { display:flex; gap:12px; align-items:flex-start; padding:13px; border-radius:14px; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07); }
      .bh-install-step-num { width:26px; height:26px; flex:0 0 26px; border-radius:50%; display:grid; place-items:center; background:rgba(215,173,87,.15); color:#d7ad57; font-size:12px; font-weight:900; }
      .bh-install-step strong { display:block; margin-bottom:3px; font-size:13px; }
      .bh-install-step span { color:#9ca7b5; font-size:12px; line-height:1.45; }
      .bh-install-close { width:100%; padding:12px 14px; border-radius:13px; border:1px solid rgba(255,255,255,.10); background:#151b23; color:#f5f7fa; font-weight:800; cursor:pointer; }
      @media (max-width:680px) {
        #${CARD_ID} { margin:14px 0 18px; }
        .bh-install-card { padding:14px; gap:12px; border-radius:16px; }
        .bh-install-logo { width:46px; height:46px; flex-basis:46px; border-radius:12px; }
        .bh-install-title { font-size:15px; }
        .bh-install-subtitle { font-size:12px; }
        .bh-install-action { padding:10px 12px; font-size:12px; }
        .bh-install-modal-backdrop { padding:12px; align-items:end; }
        .bh-install-modal { max-height:calc(100dvh - 24px); border-radius:22px 22px 16px 16px; padding:18px; padding-bottom:calc(18px + env(safe-area-inset-bottom)); }
      }
      html, body { min-height:100%; background:#080b0f; }
      body { padding-bottom:env(safe-area-inset-bottom, 0px); }
    `;
    document.head.appendChild(style);
  }

  function getInstallInstructions() {
    if (isIOS()) {
      return [
        ["Open the Share menu", "Tap the Share button in Safari."],
        ["Add to Home Screen", "Choose Add to Home Screen, then confirm the app name ₿itHash Capital."],
        ["Open ₿itHash Capital", "Launch the new icon from your Home Screen. The app will open in its premium standalone view."]
      ];
    }
    if (isAndroid()) {
      return [
        ["Open your browser menu", "Tap the browser menu (⋮) while you are on this dashboard."],
        ["Install ₿itHash Capital", "Choose Install app or Add to Home screen, then confirm the installation."],
        ["Launch the app", "Open ₿itHash Capital from your phone's app/Home screen for the standalone experience."]
      ];
    }
    if (isWindows()) {
      return [
        ["Open the browser install menu", "In Chrome or Edge, use the Install icon in the address bar or the browser menu."],
        ["Install ₿itHash Capital", "Select Install ₿itHash Capital and confirm. No separate download is required."],
        ["Launch the app", "Open ₿itHash Capital from Windows Apps/Start for the standalone desktop experience."]
      ];
    }
    if (isMac()) {
      return [
        ["Use Chrome or Edge", "Open this dashboard in a current Chrome or Edge browser."],
        ["Install ₿itHash Capital", "Use the browser's Install ₿itHash Capital option from the address bar or menu."],
        ["Launch the app", "Open ₿itHash Capital from Launchpad or Applications for the standalone experience."]
      ];
    }
    return [
      ["Use an install-capable browser", "Open the dashboard in a current Chrome or Edge browser."],
      ["Install ₿itHash Capital", "Use the browser's Install option and confirm the app."],
      ["Launch the app", "Open ₿itHash Capital from your device's app launcher."]
    ];
  }

  function openInstallModal() {
    if (document.getElementById(MODAL_ID)) return;
    const backdrop = document.createElement("div");
    backdrop.id = MODAL_ID;
    backdrop.className = "bh-install-modal-backdrop";
    backdrop.innerHTML = `
      <section class="bh-install-modal" role="dialog" aria-modal="true" aria-labelledby="bh-install-heading">
        <div class="bh-install-modal-head">
          <div class="bh-install-modal-icon"><img src="${LOGO_URL}" alt="₿itHash Capital logo"></div>
          <div><h2 id="bh-install-heading">Install ₿itHash Capital</h2><p>Keep your mining dashboard one tap away with the standalone app experience.</p></div>
        </div>
        <div class="bh-install-steps">
          ${getInstallInstructions().map((step, index) => `
            <div class="bh-install-step">
              <div class="bh-install-step-num">${index + 1}</div>
              <div><strong>${escapeHtml(step[0])}</strong><span>${escapeHtml(step[1])}</span></div>
            </div>`).join("")}
        </div>
        <button type="button" class="bh-install-close" data-bh-install-close>Got it</button>
      </section>`;

    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop || event.target.closest("[data-bh-install-close]")) backdrop.remove();
    });
    document.body.appendChild(backdrop);
  }

  function findDashboardAnchor() {
    const selectors = [
      ".dashboard-header", ".page-header", ".dashboard-title", "header", ".main-content > *:first-child", "main > *:first-child"
    ];
    for (const selector of selectors) {
      const node = document.querySelector(selector);
      if (node) return node;
    }
    return document.body.firstElementChild || document.body;
  }

  function createInstallCard() {
    if (!isDashboard() || isStandalone() || document.getElementById(CARD_ID)) return;
    injectStyles();

    const anchor = findDashboardAnchor();
    const wrapper = document.createElement("div");
    wrapper.id = CARD_ID;
    wrapper.innerHTML = `
      <div class="bh-install-card" role="region" aria-label="₿itHash Capital app installation">
        <div class="bh-install-logo"><img src="${LOGO_URL}" alt="₿itHash Capital app logo"></div>
        <div class="bh-install-copy">
          <p class="bh-install-eyebrow">₿itHash Capital app</p>
          <h3 class="bh-install-title">Install the premium dashboard app</h3>
          <p class="bh-install-subtitle">Faster access to your mining dashboard, contracts and account.</p>
        </div>
        <button type="button" class="bh-install-action" data-bh-install-open>Install app</button>
      </div>`;

    const openButton = wrapper.querySelector("[data-bh-install-open]");
    openButton.addEventListener("click", openInstallModal);

    if (anchor === document.body.firstElementChild || anchor === document.body) {
      document.body.insertBefore(wrapper, document.body.firstChild);
    } else {
      anchor.insertAdjacentElement("afterend", wrapper);
    }
  }

  function removeInstallCardIfInstalled() {
    if (isStandalone()) {
      document.getElementById(CARD_ID)?.remove();
      document.getElementById(MODAL_ID)?.remove();
    }
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js", { scope: "/" }).catch((error) => {
        console.warn("₿itHash service worker registration failed.", error);
      });
    });
  }

  function init() {
    registerServiceWorker();

    if (isStandalone()) {
      reportInstalled("standalone_launch");
      return;
    }

    if (isDashboard()) {
      createInstallCard();
      window.addEventListener("appinstalled", () => {
        removeInstallCardIfInstalled();
        reportInstalled("appinstalled");
      });
    }

    const media = window.matchMedia("(display-mode: standalone)");
    const handleDisplayChange = () => {
      if (media.matches) {
        removeInstallCardIfInstalled();
        reportInstalled("display_mode_standalone");
      }
    };
    if (media.addEventListener) media.addEventListener("change", handleDisplayChange);
    else if (media.addListener) media.addListener(handleDisplayChange);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
