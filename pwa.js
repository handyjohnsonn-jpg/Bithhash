(() => {
  "use strict";

  const register = () => {
    if (!("serviceWorker" in navigator)) return;

    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js", { scope: "/" })
        .catch(() => {
          // PWA support is optional; the website continues normally if it fails.
        });
    });
  };

  register();
})();
