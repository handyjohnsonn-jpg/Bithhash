(function () {
  "use strict";

  function removeById(id) {
    var element = document.getElementById(id);
    if (element && element.parentNode) {
      element.parentNode.removeChild(element);
    }
  }

  function removeDashboardInstallUI() {
    var path = window.location.pathname.toLowerCase();
    if (path !== "/dashboard" && path !== "/dashboard.html" && path.indexOf("/dashboard/") !== 0) {
      return;
    }

    removeById("bithash-native-app-card");
    removeById("bithash-app-install-card");
    removeById("bithash-app-install-modal");
  }

  function init() {
    removeById("bithash-native-app-card");
    removeById("bithash-app-install-card");
    removeById("bithash-app-install-modal");
    removeDashboardInstallUI();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}());
