(() => {
  "use strict";

  const APP_NAME = "₿itHash Capital";
  const API_URL = "https://bithash-backend-hz1a.onrender.com/api/installedapp";
  const APP_VERSION = "1.1.0";
  const LOGO_URL = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";
  const DEVICE_KEY = "bithash_install_device_id";
  const INSTALLED_KEY = "bithash_app_installed";
  const STYLE_ID = "bithash-app-install-styles";
  const CARD_ID = "bithash-app-install-card";
  const MODAL_ID = "bithash-app-install-modal";

  let deferredInstallPrompt = null;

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
    try { return localStorage.getItem("jwtToken") || sessionStorage.getItem("jwtToken") || ""; }
    catch (_) { return ""; }
  }

  function wasInstalledOnThisBrowser() {
    try { return localStorage.getItem(INSTALLED_KEY) === "1"; } catch (_) { return false; }
  }

  function markInstalledLocally() {
    try { localStorage.setItem(INSTALLED_KEY, "1"); } catch (_) {}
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

    try { details.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) {}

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
      if (!navigator.geolocation) return resolve({ permission: "unavailable" });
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
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
      );
    });
  }

  async function reportInstalled(reason) {
    if (!isStandalone()) return;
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
      if (response.ok) markInstalledLocally();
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
      html { min-height:100%; background:#080b0f !important; }
      body { min-height:100dvh; background:#080b0f !important; margin:0; padding-bottom:env(safe-area-inset-bottom,0px); overscroll-behavior-y:none; }
      body::after { content:""; position:fixed; left:0; right:0; bottom:0; height:env(safe-area-inset-bottom,0px); background:#080b0f; z-index:2147482000; pointer-events:none; }
      #${CARD_ID} { position:relative; width:100%; margin:18px 0 22px; box-sizing:border-box; z-index:20; }
      .bh-install-card { position:relative; overflow:hidden; display:flex; align-items:center; gap:16px; padding:16px 18px; border:1px solid var(--bh-install-border); border-radius:18px; background:linear-gradient(135deg,rgba(17,22,29,.99),rgba(8,11,15,.99)); box-shadow:0 14px 38px rgba(0,0,0,.22); }
      .bh-install-card::before { content:""; position:absolute; inset:0; pointer-events:none; background:radial-gradient(circle at 100% 0,rgba(215,173,87,.15),transparent 34%); }
      .bh-install-logo { position:relative; width:52px; height:52px; flex:0 0 52px; border-radius:14px; overflow:hidden; display:grid; place-items:center; background:#080b0f; border:1px solid rgba(215,173,87,.25); }
      .bh-install-logo img { width:100%; height:100%; object-fit:cover; display:block; }
      .bh-install-copy { position:relative; min-width:0; flex:1; }
      .bh-install-eyebrow { margin:0 0 4px; font-size:11px; font-weight:800; letter-spacing:.11em; text-transform:uppercase; color:var(--bh-install-accent); }
      .bh-install-title { margin:0; color:var(--bh-install-text); font-size:17px; line-height:1.25; font-weight:800; }
      .bh-install-subtitle { margin:4px 0 0; color:var(--bh-install-muted); font-size:13px; line-height:1.45; }
      .bh-install-action { position:relative; flex:0 0 auto; border:1px solid rgba(215,173,87,.40); border-radius:12px; background:#d7ad57; color:#0a0d11; padding:11px 15px; font:800 13px/1 inherit; cursor:pointer; box-shadow:0 8px 22px rgba(215,173,87,.18); transition:transform .16s ease,filter .16s ease; }
      .bh-install-action:hover { filter:brightness(1.06); transform:translateY(-1px); }
      .bh-install-action:active { transform:translateY(0); }
      .bh-install-modal-backdrop { position:fixed; inset:0; z-index:2147483001; display:grid; place-items:center; padding:20px; background:rgba(2,4,7,.74); backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px); box-sizing:border-box; }
      .bh-install-modal { width:min(520px,100%); max-height:min(760px,calc(100dvh - 40px)); overflow:auto; border:1px solid rgba(255,255,255,.11); border-radius:24px; background:#0b0f14; color:#f5f7fa; box-shadow:0 30px 90px rgba(0,0,0,.55); padding:22px; box-sizing:border-box; }
      .bh-install-modal-head { display:flex; align-items:center; gap:13px; margin-bottom:18px; }
      .bh-install-modal-icon { width:48px; height:48px; border-radius:14px; overflow:hidden; flex:0 0 48px; background:#080b0f; border:1px solid rgba(215,173,87,.25); }
      .bh-install-modal-icon img { width:100%; height:100%; object-fit:cover; }
      .bh-install-modal h2 { margin:0; font-size:20px; line-height:1.2; }
      .bh-install-modal p { margin:5px 0 0; color:#9ca7b5; font-size:13px; line-height:1.5; }
      .bh-install-steps { display:grid; gap:10px; margin:18px 0; }
      .bh-install-step { display:flex; gap:12px; align-items:flex-start; padding:13px; border-radius:14px; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07); }
      .bh-install-step-num { width:26px; height:26px; flex:0 0 26px; border-radius:50%; display:grid; place-items:center; background:rgba(215,173,87,.15); color:#d7ad57; font-size:12px; font-weight:900; }
      .bh-install-step strong { display:block; margin-bottom:3px; font-size:13px; }
      .bh-install-step span { color:#9ca7b5; font-size:12px; line-height:1.45; }
      .bh-install-primary { width:100%; padding:13px 14px; border:1px solid rgba(215,173,87,.42); border-radius:13px; background:#d7ad57; color:#0a0d11; font-weight:900; cursor:pointer; margin-bottom:9px; }
      .bh-install-close { width:100%; padding:12px 14px; border-radius:13px; border:1px solid rgba(255,255,255,.10); background:#151b23; color:#f5f7fa; font-weight:800; cursor:pointer; }
      .bh-install-status { display:none; margin:0 0 12px; padding:11px 12px; border-radius:12px; background:rgba(215,173,87,.08); border:1px solid rgba(215,173,87,.16); color:#d7ad57; font-size:12px; line-height:1.4; }
      .bh-install-status.show { display:block; }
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
      body.bh-standalone .loading-text { display:none !important; }
      body.bh-standalone .loading-logo { width:72px !important; height:72px !important; max-width:72px !important; max-height:72px !important; object-fit:contain !important; transform:none !important; }
      body.bh-standalone .loading-overlay { min-height:100dvh !important; height:100dvh !important; padding:0 !important; background:#080b0f !important; }
    `;
    document.head.appendChild(style);
  }

  function applyStandaloneShell() {
    if (!isStandalone()) return;
    document.body.classList.add("bh-standalone");
  }

  function instructionsForDevice() {
    if (isIOS()) return [
      ["Open Share", "Tap the Share button in Safari or your supported iPhone/iPad browser."],
      ["Add to Home Screen", "Choose Add to Home Screen and confirm the app name ₿itHash Capital."],
      ["Launch the app", "Open the new ₿itHash Capital icon from your Home Screen. It will run without browser chrome."]
    ];
    if (isAndroid()) return [
      ["Start from this dashboard", "Tap Install ₿itHash Capital below. The installation confirmation opens only after your tap."],
      ["Confirm installation", "Approve the device installation when the system asks you to install ₿itHash Capital."],
      ["Launch the app", "Open ₿itHash Capital from your phone's app launcher for the standalone experience."]
    ];
    if (isWindows()) return [
      ["Start from this dashboard", "Tap Install ₿itHash Capital below. The installation confirmation opens only after your tap."],
      ["Confirm installation", "Approve the Windows installation when the system asks you to install ₿itHash Capital."],
      ["Launch the app", "Open ₿itHash Capital from Windows Start for the standalone app experience."]
    ];
    if (isMac()) return [
      ["Start from this dashboard", "Use the in-app Install ₿itHash Capital action when your browser supports PWA installation."],
      ["Confirm installation", "Approve the installation confirmation shown by the browser after your tap."],
      ["Launch the app", "Open ₿itHash Capital from Applications or Launchpad for the standalone experience."]
    ];
    return [
      ["Start from this dashboard", "Use the in-app Install ₿itHash Capital action."],
      ["Confirm installation", "Approve the installation confirmation when your browser supports PWA installation."],
      ["Launch the app", "Open ₿itHash Capital from your device's app launcher."]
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
    const status = modal.querySelector(".bh-install-status");
    if (primary) {
      if (deferredInstallPrompt) {
        primary.style.display = "block";
        primary.textContent = "Install ₿itHash Capital";
      } else {
        primary.style.display = isIOS() ? "none" : "block";
        primary.textContent = "Installation options";
      }
    }
    if (status && deferredInstallPrompt) {
      status.textContent = "Your device is ready for the ₿itHash Capital installation. Nothing opens until you choose Install.";
      status.classList.add("show");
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
          <div><h2 id="bh-install-heading">Install ₿itHash Capital</h2><p>Your premium mining dashboard as a standalone app on this device.</p></div>
        </div>
        <div class="bh-install-status"></div>
        <div class="bh-install-steps">
          ${steps.map((step, index) => `<div class="bh-install-step"><div class="bh-install-step-num">${index + 1}</div><div><strong>${escapeHtml(step[0])}</strong><span>${escapeHtml(step[1])}</span></div></div>`).join("")}
        </div>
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
        deferredInstallPrompt = null;
        button.disabled = true;
        button.textContent = "Opening secure install…";
        try {
          promptEvent.prompt();
          const choice = await promptEvent.userChoice;
          if (choice && choice.outcome === "accepted") {
            setModalStatus("Installation accepted. ₿itHash Capital will now be added to this device.");
            markInstalledLocally();
            setTimeout(() => backdrop.remove(), 900);
          } else {
            button.disabled = false;
            button.textContent = "Install ₿itHash Capital";
            setModalStatus("Installation was not completed. You can try again from this dashboard.");
          }
        } catch (_) {
          button.disabled = false;
          button.textContent = "Install ₿itHash Capital";
          setModalStatus("This browser could not start the installation. Use the device installation steps shown above.");
        }
      } else {
        setModalStatus(isIOS()
          ? "On iPhone/iPad, use Share → Add to Home Screen to install ₿itHash Capital."
          : "Your browser has not exposed its install capability yet. Use the installation steps shown above.");
      }
    });

    document.body.appendChild(backdrop);
    renderModalBody();
  }

  function createInstallCard() {
    if (!isDashboard() || isStandalone() || wasInstalledOnThisBrowser() || document.getElementById(CARD_ID)) return;
    injectStyles();
    const anchor = document.querySelector(".dashboard-header, .page-header, .dashboard-title, main > *:first-child, .main-content > *:first-child") || document.body.firstElementChild || document.body;
    const wrapper = document.createElement("div");
    wrapper.id = CARD_ID;
    wrapper.innerHTML = `
      <div class="bh-install-card" role="region" aria-label="₿itHash Capital app installation">
        <div class="bh-install-logo"><img src="${LOGO_URL}" alt="₿itHash Capital app logo"></div>
        <div class="bh-install-copy">
          <p class="bh-install-eyebrow">₿itHash Capital app</p>
          <h3 class="bh-install-title">Install the ₿itHash Capital app</h3>
          <p class="bh-install-subtitle">A premium standalone dashboard for mining, hashpower contracts and your account.</p>
        </div>
        <button type="button" class="bh-install-action" data-bh-install-open>Install app</button>
      </div>`;
    wrapper.querySelector("[data-bh-install-open]").addEventListener("click", openInstallModal);
    if (anchor === document.body.firstElementChild || anchor === document.body) document.body.insertBefore(wrapper, document.body.firstChild);
    else anchor.insertAdjacentElement("afterend", wrapper);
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
    if (isStandalone() || wasInstalledOnThisBrowser()) return;
    deferredInstallPrompt = event;
    createInstallCard();
    renderModalBody();
  });

  window.addEventListener("appinstalled", () => {
    markInstalledLocally();
    removeInstallUI();
    reportInstalled("appinstalled");
  });

  function init() {
    injectStyles();
    applyStandaloneShell();
    registerServiceWorker();

    if (isStandalone()) {
      markInstalledLocally();
      reportInstalled("standalone_launch");
      return;
    }

    if (isDashboard() && !wasInstalledOnThisBrowser()) createInstallCard();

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
