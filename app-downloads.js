(function () {
  "use strict";

  var DOWNLOADS = "https://www.bithashcapital.live/downloads";
  var LEGACY_IDS = [
    "bithash-native-app-card",
    "bithash-app-install-card",
    "bithash-app-install-modal"
  ];

  function removeLegacyInstallUI() {
    for (var i = 0; i < LEGACY_IDS.length; i += 1) {
      var element = document.getElementById(LEGACY_IDS[i]);
      if (element && element.parentNode) {
        element.parentNode.removeChild(element);
      }
    }
  }

  function removeDashboardInstallUI() {
    var path = window.location.pathname.toLowerCase();
    var dashboard = path === "/dashboard" || path === "/dashboard.html" || path.indexOf("/dashboard/") === 0;
    if (!dashboard) return;

    var selectors = [
      ".install-banner",
      ".pwa-install-banner",
      ".app-install-banner",
      "[id*=install][class*=app]"
    ];

    for (var i = 0; i < selectors.length; i += 1) {
      var nodes = document.querySelectorAll(selectors[i]);
      for (var j = 0; j < nodes.length; j += 1) {
        if (nodes[j] && nodes[j].parentNode) {
          nodes[j].parentNode.removeChild(nodes[j]);
        }
      }
    }
  }

  function addFooterDownloads() {
    var footer = document.querySelector("footer");
    if (!footer || document.getElementById("bithash-footer-app-downloads")) return;

    var row = document.createElement("div");
    row.id = "bithash-footer-app-downloads";
    row.style.cssText = "width:100%;margin:28px 0 8px;display:flex;flex-wrap:wrap;justify-content:center;gap:10px;box-sizing:border-box";

    var title = document.createElement("div");
    title.textContent = "Download BitHash Capital Native Apps";
    title.style.cssText = "width:100%;margin-bottom:4px;text-align:center;color:#d7ad57;font:800 11px/1.3 Arial,sans-serif;letter-spacing:.1em;text-transform:uppercase";
    row.appendChild(title);

    var apps = [
      ["Android APK", "BitHash-Capital-android.apk"],
      ["Android AAB", "BitHash-Capital-android.aab"],
      ["iPhone / iPad", "BitHash-Capital-ios-unsigned.zip"],
      ["Windows", "BitHash-Capital-windows.exe"],
      ["macOS", "BitHash-Capital-macos.dmg"]
    ];

    for (var i = 0; i < apps.length; i += 1) {
      var link = document.createElement("a");
      link.href = DOWNLOADS + "/" + apps[i][1];
      link.setAttribute("download", apps[i][1]);
      link.rel = "noopener";
      link.textContent = apps[i][0];
      link.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-width:150px;min-height:40px;padding:9px 12px;border:1px solid rgba(215,173,87,.3);border-radius:11px;background:#0d1218;color:#f7f9fc;text-decoration:none;font:800 11px/1 Arial,sans-serif;box-sizing:border-box";
      row.appendChild(link);
    }

    footer.appendChild(row);
  }

  function init() {
    removeLegacyInstallUI();
    removeDashboardInstallUI();
    addFooterDownloads();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
}());
