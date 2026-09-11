(() => {
  "use strict";
  const LOGO = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";
  const DISMISS = "bithash_pwa_prompt_dismissed";
  let deferred = null;

  const mobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
  const ios = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = () => window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone === true;
  const dismissed = () => { try { return Number(localStorage.getItem(DISMISS) || 0) > Date.now(); } catch (_) { return false; } };
  const close = () => document.getElementById("bithash-pwa-prompt")?.remove();

  async function alreadyInstalled() {
    if (standalone()) return true;
    try {
      if (typeof navigator.getInstalledRelatedApps === "function") {
        const apps = await navigator.getInstalledRelatedApps();
        return Array.isArray(apps) && apps.length > 0;
      }
    } catch (_) {}
    return false;
  }

  async function render() {
    if (!mobile() || dismissed() || document.getElementById("bithash-pwa-prompt") || await alreadyInstalled()) return;
    const style = document.createElement("style");
    style.id = "bithash-pwa-prompt-style";
    style.textContent = `#bithash-pwa-prompt{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);left:12px;right:12px;z-index:2147483000;display:flex;justify-content:center;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.bh-pwa-prompt{width:min(560px,100%);display:flex;align-items:center;gap:10px;padding:10px 11px;border:1px solid rgba(215,173,87,.3);border-radius:16px;background:rgba(10,14,19,.97);box-shadow:0 15px 42px rgba(0,0,0,.44);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}.bh-pwa-logo{width:42px;height:42px;flex:0 0 42px;border-radius:12px;object-fit:cover;border:1px solid rgba(215,173,87,.3)}.bh-pwa-copy{min-width:0;flex:1}.bh-pwa-title{margin:0;color:#f7f9fc;font-size:12.5px;font-weight:800}.bh-pwa-text{margin:3px 0 0;color:#929cab;font-size:10px;line-height:1.35}.bh-pwa-install{border:0;border-radius:11px;padding:10px 12px;background:#d7ad57;color:#090c10;font:800 11px/1 Inter,system-ui,sans-serif;white-space:nowrap}.bh-pwa-dismiss{border:0;background:transparent;color:#8e99a8;font-size:18px;padding:5px;cursor:pointer}@media(max-width:430px){.bh-pwa-prompt{gap:8px}.bh-pwa-logo{width:38px;height:38px;flex-basis:38px}.bh-pwa-text{font-size:9.5px}.bh-pwa-install{padding:9px 10px}}
`;
    document.head.appendChild(style);
    const root = document.createElement("div");
    root.id = "bithash-pwa-prompt";
    root.innerHTML = `<div class="bh-pwa-prompt" role="dialog" aria-label="Install BitHash Capital"><img class="bh-pwa-logo" src="${LOGO}" alt="₿itHash Capital logo"><div class="bh-pwa-copy"><p class="bh-pwa-title">Install ₿itHash Capital</p><p class="bh-pwa-text">Use BitHash like a premium app, with the same website account.</p></div><button class="bh-pwa-install" type="button">Install</button><button class="bh-pwa-dismiss" type="button" aria-label="Dismiss">×</button></div>`;
    document.body.appendChild(root);
    root.querySelector(".bh-pwa-dismiss").onclick = () => { try { localStorage.setItem(DISMISS, String(Date.now() + 7 * 86400000)); } catch (_) {} close(); };
    root.querySelector(".bh-pwa-install").onclick = async () => {
      if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch (_) {} deferred = null; close(); return; }
      if (ios()) root.querySelector(".bh-pwa-text").textContent = "Safari: tap Share, then Add to Home Screen.";
    };
  }

  function register() {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register("/service-worker.js", { scope: "/" }).catch(() => {});
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault(); deferred = event;
    if (mobile() && !standalone() && !dismissed()) setTimeout(() => render(), 1200);
  });
  window.addEventListener("appinstalled", () => { deferred = null; close(); });
  document.addEventListener("DOMContentLoaded", () => { register(); if (mobile() && ios() && !standalone() && !dismissed()) setTimeout(() => render(), 1600); }, { once: true });
})();
