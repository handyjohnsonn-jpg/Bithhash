(() => {
  "use strict";

  const APP_NAME = "₿itHash Capital";
  const APP_VERSION = "1.2.0";
  const API_URL = "https://bithash-backend-hz1a.onrender.com/api/installedapp";
  const LOGO_URL = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";
  const DEVICE_KEY = "bithash_install_device_id";
  const INSTALLED_KEY = "bithash_app_installed";
  const REPORTED_KEY = "bithash_app_install_reported_v2";
  const STYLE_ID = "bithash-app-install-styles";
  const CARD_ID = "bithash-app-install-card";
  const MODAL_ID = "bithash-app-install-modal";

  let deferredInstallPrompt = null;
  let installCheckComplete = false;
  let backendInstalled = false;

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

  const isNative = () => Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = () => /Android/i.test(navigator.userAgent);
  const isWindows = () => /Windows/i.test(navigator.userAgent);
  const isMac = () => /Macintosh|Mac OS X/i.test(navigator.userAgent) && !isIOS();

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function getDeviceId() {
    let id = null;
    try { id = localStorage.getItem(DEVICE_KEY); } catch (_) {}
    if (id) return id;
    try { id = crypto.randomUUID(); } catch (_) {
      id = "bh-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
    }
    try { localStorage.setItem(DEVICE_KEY, id); } catch (_) {}
    return id;
  }

  function getToken() {
    try { return localStorage.getItem("jwtToken") || sessionStorage.getItem("jwtToken") || ""; } catch (_) { return ""; }
  }

  function wasInstalledLocally() {
    try { return localStorage.getItem(INSTALLED_KEY) === "1"; } catch (_) { return false; }
  }

  function wasReportedLocally() {
    try { return localStorage.getItem(REPORTED_KEY) === "1"; } catch (_) { return false; }
  }

  function markInstalledLocally() {
    try { localStorage.setItem(INSTALLED_KEY, "1"); } catch (_) {}
  }

  function markReportedLocally() {
    try {
      localStorage.setItem(REPORTED_KEY, "1");
      localStorage.setItem(INSTALLED_KEY, "1");
    } catch (_) {}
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
      appRuntime: isNative() ? "capacitor" : (isStandalone() ? "standalone-web-app" : "browser"),
      userAgent: navigator.userAgent || "",
      language: navigator.language || "",
      timezone: "",
      screen: {
        width: window.screen?.width || null,
        height: window.screen?.height || null,
        pixelRatio: window.devicePixelRatio || 1
      }
    };

    try { details.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) {}

    const ua = navigator.userAgent || "";
    if (/Edg\//i.test(ua)) details.browser = "Microsoft Edge";
    else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) details.browser = "Google Chrome";
    else if (/Firefox\//i.test(ua)) details.browser = "Mozilla Firefox";
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) details.browser = "Apple Safari";

    if (navigator.userAgentData) {
      details.platform = navigator.userAgentData.platform || details.platform;
      try {
        const high = await navigator.userAgentData.getHighEntropyValues(["platformVersion", "architecture", "model", "uaFullVersion"]);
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
      if (!navigator.geolocation) return resolve({ permission: "unavailable" });
      navigator.geolocation.getCurrentPosition(
        (position) => resolve({
          permission: "granted",
          latitude: Number(position.coords.latitude.toFixed(7)),
          longitude: Number(position.coords.longitude.toFixed(7)),
          accuracyMeters: Math.round(position.coords.accuracy || 0)
        }),
        (error) => resolve({ permission: error && error.code === 1 ? "denied" : "unavailable" }),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
      );
    });
  }

  async function buildInstallPayload(eventName, reason) {
    const [device, location] = await Promise.all([getDeviceDetails(), getLocation()]);
    const now = new Date().toISOString();
    return {
      appName: APP_NAME,
      appVersion: APP_VERSION,
      source: isNative() ? "capacitor" : "pwa",
      event: eventName,
      reason: reason || "installed",
      installedAt: now,
      timestamp: now,
      deviceId: device.id,
      device,
      location,
      origin: window.location.origin,
      userAgent: navigator.userAgent || ""
    };
  }

  async function reportInstalled(reason) {
    if (wasReportedLocally()) return false;
    try {
      const payload = await buildInstallPayload("installed", reason);
      const token = getToken();
      const response = await fetch(API_URL, {
        method: "POST",
        mode: "cors",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload),
        keepalive: true
      });
      if (!response.ok) return false;
      markReportedLocally();
      return true;
    } catch (error) {
      console.warn("₿itHash app installation could not be reported yet.", error);
      return false;
    }
  }

  async function checkBackendInstallation() {
    if (isNative() || isStandalone()) return false;
    const token = getToken();
    if (!token) return false;
    try {
      const deviceId = encodeURIComponent(getDeviceId());
      const response = await fetch(`${API_URL}?event=check&deviceId=${deviceId}&appVersion=${encodeURIComponent(APP_VERSION)}`, {
        method: "GET",
        mode: "cors",
        credentials: "include",
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        cache: "no-store"
      });
      if (!response.ok) return false;
      const data = await response.json().catch(() => null);
      return Boolean(data && (data.installed === true || data.isInstalled === true || data.exists === true));
    } catch (_) {
      return false;
    }
  }

  async function detectAlreadyInstalled() {
    if (wasInstalledLocally() || isStandalone() || isNative()) {
      backendInstalled = true;
      installCheckComplete = true;
      return true;
    }

    try {
      if (typeof navigator.getInstalledRelatedApps === "function") {
        const related = await navigator.getInstalledRelatedApps();
        if (Array.isArray(related) && related.length) {
          backendInstalled = true;
          markInstalledLocally();
          installCheckComplete = true;
          return true;
        }
      }
    } catch (_) {}

    backendInstalled = await checkBackendInstallation();
    if (backendInstalled) markInstalledLocally();
    installCheckComplete = true;
    return backendInstalled;
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      :root { --bh-gold:#d7ad57; --bh-gold-soft:rgba(215,173,87,.16); --bh-bg:#080b0f; --bh-panel:#0d1218; --bh-panel-2:#111820; --bh-text:#f7f9fc; --bh-muted:#8e99a8; --bh-line:rgba(255,255,255,.09); }
      html { min-height:100%; background:var(--bh-bg) !important; }
      body { min-height:100dvh; margin:0; background:var(--bh-bg) !important; overscroll-behavior-y:none; padding-bottom:env(safe-area-inset-bottom,0px); -webkit-tap-highlight-color:transparent; }
      body::after { content:""; position:fixed; left:0; right:0; bottom:0; height:env(safe-area-inset-bottom,0px); background:var(--bh-bg); z-index:2147482000; pointer-events:none; }

      #${CARD_ID} { position:fixed; right:24px; bottom:24px; width:min(420px,calc(100vw - 32px)); z-index:2147482500; box-sizing:border-box; animation:bhInstallIn .34s cubic-bezier(.2,.8,.2,1); }
      .bh-install-card { position:relative; overflow:hidden; display:flex; align-items:center; gap:14px; padding:14px; border:1px solid var(--bh-line); border-radius:18px; background:linear-gradient(145deg,rgba(18,24,32,.98),rgba(8,11,15,.99)); box-shadow:0 20px 55px rgba(0,0,0,.38),0 0 0 1px rgba(215,173,87,.03); backdrop-filter:blur(18px); -webkit-backdrop-filter:blur(18px); }
      .bh-install-card::before { content:""; position:absolute; inset:-1px; pointer-events:none; background:radial-gradient(circle at 100% 0,rgba(215,173,87,.18),transparent 42%); }
      .bh-install-logo { position:relative; flex:0 0 50px; width:50px; height:50px; border-radius:14px; overflow:hidden; background:#080b0f; border:1px solid rgba(215,173,87,.28); box-shadow:0 7px 20px rgba(0,0,0,.25); }
      .bh-install-logo img { display:block; width:100%; height:100%; object-fit:cover; }
      .bh-install-copy { position:relative; min-width:0; flex:1; }
      .bh-install-eyebrow { margin:0 0 3px; color:var(--bh-gold); font-size:10px; line-height:1.2; font-weight:900; letter-spacing:.12em; text-transform:uppercase; }
      .bh-install-title { margin:0; color:var(--bh-text); font-size:15px; line-height:1.25; font-weight:800; }
      .bh-install-subtitle { margin:4px 0 0; color:var(--bh-muted); font-size:11px; line-height:1.4; }
      .bh-install-action { position:relative; flex:0 0 auto; border:0; border-radius:12px; padding:11px 13px; background:var(--bh-gold); color:#090c10; font:900 12px/1 Inter,sans-serif; cursor:pointer; box-shadow:0 9px 22px rgba(215,173,87,.20); transition:transform .16s ease,filter .16s ease; }
      .bh-install-action:hover { filter:brightness(1.06); transform:translateY(-1px); }
      .bh-install-action:active { transform:scale(.98); }

      .bh-install-modal-backdrop { position:fixed; inset:0; z-index:2147483001; display:grid; place-items:center; padding:20px; box-sizing:border-box; background:rgba(2,4,7,.78); backdrop-filter:blur(16px); -webkit-backdrop-filter:blur(16px); animation:bhFadeIn .18s ease; }
      .bh-install-modal { width:min(500px,100%); max-height:calc(100dvh - 40px); overflow:auto; padding:22px; box-sizing:border-box; border:1px solid var(--bh-line); border-radius:24px; background:linear-gradient(160deg,#10161e,#090d12); color:var(--bh-text); box-shadow:0 35px 100px rgba(0,0,0,.60); }
      .bh-install-modal-head { display:flex; align-items:center; gap:13px; margin-bottom:18px; }
      .bh-install-modal-icon { width:50px; height:50px; flex:0 0 50px; overflow:hidden; border-radius:15px; background:#080b0f; border:1px solid rgba(215,173,87,.28); }
      .bh-install-modal-icon img { width:100%; height:100%; object-fit:cover; display:block; }
      .bh-install-modal h2 { margin:0; font-size:20px; line-height:1.2; letter-spacing:-.02em; }
      .bh-install-modal p { margin:5px 0 0; color:var(--bh-muted); font-size:12px; line-height:1.5; }
      .bh-install-steps { display:grid; gap:9px; margin:17px 0; }
      .bh-install-step { display:flex; gap:11px; align-items:flex-start; padding:12px; border:1px solid rgba(255,255,255,.06); border-radius:14px; background:rgba(255,255,255,.032); }
      .bh-install-step-num { width:25px; height:25px; flex:0 0 25px; display:grid; place-items:center; border-radius:50%; background:var(--bh-gold-soft); color:var(--bh-gold); font-size:11px; font-weight:900; }
      .bh-install-step strong { display:block; margin-bottom:2px; font-size:12px; }
      .bh-install-step span { color:var(--bh-muted); font-size:11px; line-height:1.45; }
      .bh-install-status { display:none; margin:0 0 12px; padding:10px 11px; border-radius:12px; border:1px solid rgba(215,173,87,.16); background:rgba(215,173,87,.07); color:var(--bh-gold); font-size:11px; line-height:1.4; }
      .bh-install-status.show { display:block; }
      .bh-install-primary,.bh-install-close { width:100%; padding:12px 14px; border-radius:13px; font-weight:900; cursor:pointer; }
      .bh-install-primary { margin-bottom:8px; border:1px solid rgba(215,173,87,.42); background:var(--bh-gold); color:#090c10; }
      .bh-install-close { border:1px solid rgba(255,255,255,.09); background:#151c25; color:var(--bh-text); }
      @keyframes bhInstallIn { from { opacity:0; transform:translateY(12px) scale(.98); } to { opacity:1; transform:none; } }
      @keyframes bhFadeIn { from { opacity:0; } to { opacity:1; } }

      body.bh-standalone, body.bh-native { padding-bottom:env(safe-area-inset-bottom,0px) !important; }
      body.bh-standalone .loading-overlay, body.bh-native .loading-overlay { width:100vw !important; min-width:100vw !important; height:100dvh !important; min-height:100dvh !important; padding:0 !important; margin:0 !important; inset:0 !important; background:#080b0f !important; }
      body.bh-standalone .loading-logo, body.bh-native .loading-logo { width:72px !important; height:72px !important; max-width:72px !important; max-height:72px !important; object-fit:contain !important; transform:none !important; }
      body.bh-standalone .loading-text, body.bh-native .loading-text { display:none !important; }
      body.bh-standalone #${CARD_ID}, body.bh-native #${CARD_ID} { display:none !important; }

      @media (max-width:680px) {
        #${CARD_ID} { right:12px; left:12px; bottom:calc(76px + env(safe-area-inset-bottom,0px)); width:auto; }
        .bh-install-card { padding:12px; gap:11px; border-radius:16px; }
        .bh-install-logo { width:44px; height:44px; flex-basis:44px; border-radius:12px; }
        .bh-install-title { font-size:14px; }
        .bh-install-subtitle { font-size:10.5px; }
        .bh-install-action { padding:10px 11px; font-size:11px; }
        .bh-install-modal-backdrop { padding:10px; align-items:end; }
        .bh-install-modal { max-height:calc(100dvh - 20px); border-radius:22px 22px 15px 15px; padding:17px; padding-bottom:calc(17px + env(safe-area-inset-bottom)); }
      }
    `;
    document.head.appendChild(style);
  }

  function applyAppShell() {
    if (isStandalone()) document.body.classList.add("bh-standalone");
    if (isNative()) document.body.classList.add("bh-native");
  }

  function instructionsForDevice() {
    if (isIOS()) return [
      ["Open Share", "Use your browser's Share button."],
      ["Add to Home Screen", "Choose Add to Home Screen and confirm ₿itHash Capital."],
      ["Launch ₿itHash Capital", "Open the new app icon from your Home Screen for the standalone experience."]
    ];
    if (isAndroid()) return [
      ["Choose Install", "Tap Install ₿itHash Capital and wait for the device installation prompt."],
      ["Confirm", "Approve the installation when Android asks you to add ₿itHash Capital."],
      ["Launch", "Open ₿itHash Capital from your app launcher; browser controls stay outside the app."]
    ];
    if (isWindows()) return [
      ["Choose Install", "Tap Install ₿itHash Capital. Chrome or Edge will present the system app-install confirmation."],
      ["Confirm", "Approve the installation to add ₿itHash Capital to Windows."],
      ["Launch", "Open ₿itHash Capital from the Windows Start menu as a standalone application window."]
    ];
    if (isMac()) return [
      ["Choose Install", "Tap Install ₿itHash Capital. A supported browser will present its app-install confirmation."],
      ["Confirm", "Approve the installation to add ₿itHash Capital to macOS."],
      ["Launch", "Open ₿itHash Capital from Applications or Launchpad as a standalone app window."]
    ];
    return [
      ["Choose Install", "Tap Install ₿itHash Capital."],
      ["Confirm", "Approve the device's app-install confirmation."],
      ["Launch", "Open ₿itHash Capital from your app launcher."]
    ];
  }

  function setModalStatus(text) {
    const node = document.querySelector(`#${MODAL_ID} .bh-install-status`);
    if (!node) return;
    node.textContent = text;
    node.classList.add("show");
  }

  function renderModalBody() {
    const modal = document.getElementById(MODAL_ID);
    if (!modal) return;
    const primary = modal.querySelector("[data-bh-install-now]");
    if (!primary) return;
    if (deferredInstallPrompt) {
      primary.style.display = "block";
      primary.textContent = "Install ₿itHash Capital";
    } else if (isIOS()) {
      primary.style.display = "none";
    } else {
      primary.style.display = "block";
      primary.textContent = "Installation options";
    }
  }

  function openInstallModal() {
    if (document.getElementById(MODAL_ID)) return;
    const backdrop = document.createElement("div");
    backdrop.id = MODAL_ID;
    backdrop.className = "bh-install-modal-backdrop";
    const steps = instructionsForDevice();
    backdrop.innerHTML = `
      <section class="bh-install-modal" role="dialog" aria-modal="true" aria-labelledby="bh-install-heading">
        <div class="bh-install-modal-head">
          <div class="bh-install-modal-icon"><img src="${LOGO_URL}" alt="₿itHash Capital logo"></div>
          <div><h2 id="bh-install-heading">Install ₿itHash Capital</h2><p>Version ${APP_VERSION} · Built by ₿itHash Capital Team</p></div>
        </div>
        <div class="bh-install-status"></div>
        <div class="bh-install-steps">${steps.map((step, i) => `<div class="bh-install-step"><div class="bh-install-step-num">${i + 1}</div><div><strong>${escapeHtml(step[0])}</strong><span>${escapeHtml(step[1])}</span></div></div>`).join("")}</div>
        <button type="button" class="bh-install-primary" data-bh-install-now>Install ₿itHash Capital</button>
        <button type="button" class="bh-install-close" data-bh-install-close>Not now</button>
      </section>`;

    backdrop.addEventListener("click", async (event) => {
      if (event.target === backdrop || event.target.closest("[data-bh-install-close]")) {
        backdrop.remove();
        return;
      }
      const button = event.target.closest("[data-bh-install-now]");
      if (!button) return;

      if (deferredInstallPrompt) {
        const promptEvent = deferredInstallPrompt;
        button.disabled = true;
        button.textContent = "Opening install…";
        try {
          promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          deferredInstallPrompt = null;
          if (choice && choice.outcome === "accepted") {
            markInstalledLocally();
            setModalStatus("Installation accepted. ₿itHash Capital is being added to this device.");
            setTimeout(() => backdrop.remove(), 1000);
          } else {
            button.disabled = false;
            button.textContent = "Install ₿itHash Capital";
            setModalStatus("Installation was cancelled. You can try again from this dashboard.");
          }
        } catch (_) {
          button.disabled = false;
          button.textContent = "Install ₿itHash Capital";
          setModalStatus("This browser could not start the installation. Use the device installation option shown above.");
        }
      } else {
        setModalStatus(isIOS()
          ? "On iPhone/iPad, use Share → Add to Home Screen to install ₿itHash Capital."
          : "Your browser has not exposed its install capability yet. Use the device installation option shown above.");
      }
    });

    document.body.appendChild(backdrop);
    renderModalBody();
  }

  function createInstallCard() {
    if (!isDashboard() || isStandalone() || isNative() || backendInstalled || wasInstalledLocally() || document.getElementById(CARD_ID)) return;
    injectStyles();
    const wrapper = document.createElement("div");
    wrapper.id = CARD_ID;
    wrapper.innerHTML = `
      <div class="bh-install-card" role="region" aria-label="₿itHash Capital app installation">
        <div class="bh-install-logo"><img src="${LOGO_URL}" alt="₿itHash Capital app logo"></div>
        <div class="bh-install-copy"><p class="bh-install-eyebrow">₿itHash Capital app</p><h3 class="bh-install-title">Install the ₿itHash Capital app</h3><p class="bh-install-subtitle">Version ${APP_VERSION} · Premium standalone mining dashboard</p></div>
        <button type="button" class="bh-install-action" data-bh-install-open>Install</button>
      </div>`;
    wrapper.querySelector("[data-bh-install-open]").addEventListener("click", openInstallModal);
    document.body.appendChild(wrapper);
  }

  function removeInstallUI() {
    document.getElementById(CARD_ID)?.remove();
    document.getElementById(MODAL_ID)?.remove();
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js", { scope: "/" }).catch((error) => {
        console.warn("₿itHash service worker registration failed.", error);
      });
    });
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    if (isStandalone() || isNative() || backendInstalled || wasInstalledLocally()) return;
    deferredInstallPrompt = event;
    createInstallCard();
    renderModalBody();
  });

  window.addEventListener("appinstalled", () => {
    markInstalledLocally();
    removeInstallUI();
    // appinstalled can fire before display-mode changes, so reporting must not depend on standalone mode.
    setTimeout(() => reportInstalled("appinstalled"), 250);
  });

  function init() {
    injectStyles();
    applyAppShell();
    registerServiceWorker();

    if (isStandalone() || isNative()) {
      markInstalledLocally();
      reportInstalled(isNative() ? "native_app_first_launch" : "standalone_first_launch");
      return;
    }

    if (isDashboard()) {
      detectAlreadyInstalled().then((installed) => {
        if (installed) {
          removeInstallUI();
          return;
        }
        if (deferredInstallPrompt || !installCheckComplete) createInstallCard();
      });
    }

    const media = window.matchMedia("(display-mode: standalone)");
    const handleDisplayChange = () => {
      if (media.matches) {
        markInstalledLocally();
        removeInstallUI();
        reportInstalled("display_mode_standalone");
      }
    };
    if (media.addEventListener) media.addEventListener("change", handleDisplayChange);
    else if (media.addListener) media.addListener(handleDisplayChange);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
