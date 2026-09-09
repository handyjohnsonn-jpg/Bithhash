(function () {
    "use strict";

    /* Start the shared language runtime before the page can visibly flash English. */
    (function loadBitHashI18n() {
        try {
            var stored = localStorage.getItem("bithhash_language") || localStorage.getItem("bithhash_language_pending");
            var language = stored;
            if (stored && stored.charAt(0) === "{") {
                try { language = JSON.parse(stored).language; } catch (_) {}
            }
            language = String(language || "en").toLowerCase().split("-")[0];
            if (language && language !== "en" && document.documentElement) {
                document.documentElement.classList.add("bithhash-translation-pending");
                var style = document.createElement("style");
                style.id = "bithhash-early-i18n-style";
                style.textContent = "html.bithhash-translation-pending body{visibility:hidden!important}.goog-te-banner-frame,.goog-te-banner-frame.skiptranslate{display:none!important}body{top:0!important}";
                (document.head || document.documentElement).appendChild(style);
            }
        } catch (_) {}

        if (window.__BITHHASH_I18N_LOADED__ || document.getElementById("bithhash-i18n-script")) return;
        const script = document.createElement("script");
        script.id = "bithhash-i18n-script";
        script.src = "/js/i18n.js";
        script.async = false;
        script.onload = function () {
            try {
                if (window.BithHashI18n && typeof window.BithHashI18n.initialize === "function") {
                    window.BithHashI18n.initialize();
                }
            } catch (_) {}
        };
        script.onerror = function () {
            try { document.documentElement.classList.remove("bithhash-translation-pending"); } catch (_) {}
        };
        (document.head || document.documentElement).appendChild(script);
    })();

    const TRACKING_ENDPOINT = "https://bithash-backend-hz1a.onrender.com/api/tracked";
    const VISITOR_STORAGE_KEY = "bithhash_visitor_id";
    let visitorId = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (!visitorId) {
        visitorId = createId();
        try { localStorage.setItem(VISITOR_STORAGE_KEY, visitorId); } catch (_) {}
    }
    const sessionId = createId();
    const pageStartedAt = Date.now();
    let queue = [];
    let sending = false;
    let sendTimer = null;

    const ALLOWED_EVENTS = new Set([
        "page_view", "page_exit", "button_click", "link_click", "form_start", "form_submit",
        "signup_started", "signup_submitted", "login_started", "login_submitted", "logout",
        "start_mining", "stop_mining", "claim_reward", "transaction_started", "transaction_completed",
        "deposit_started", "withdrawal_started", "settings_changed"
    ]);

    function createId() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
        return Date.now().toString(36) + "-" + Math.random().toString(36).substring(2);
    }
    function getPage() { return window.location.pathname || "/"; }
    function createEvent(eventName, data) {
        if (!ALLOWED_EVENTS.has(eventName)) return null;
        return { event:eventName, page:getPage(), timestamp:new Date().toISOString(), visitor_id:visitorId, session_id:sessionId, ...sanitizeData(data) };
    }
    function sanitizeData(data) {
        if (!data || typeof data !== "object") return {};
        const safe = {};
        const blockedNames = ["password","passwd","pass","private_key","privateKey","seed","seed_phrase","seedPhrase","mnemonic","secret","token","access_token","refresh_token","authorization","auth_token","credit_card","card_number","cvv"];
        for (const key of Object.keys(data)) {
            if (blockedNames.includes(key)) continue;
            const value = data[key];
            if (typeof value === "string" && value.length > 500) safe[key] = value.substring(0, 500);
            else if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") safe[key] = value;
        }
        return safe;
    }
    function track(eventName, data) {
        try {
            const event = createEvent(eventName, data || {});
            if (!event) return;
            queue.push(event);
            if (queue.length >= 10) { flush(); return; }
            scheduleFlush();
        } catch (_) {}
    }
    function scheduleFlush() {
        if (sendTimer !== null) return;
        sendTimer = setTimeout(function () { sendTimer = null; flush(); }, 1000);
    }
    async function flush() {
        if (sending || queue.length === 0) return;
        sending = true;
        const events = queue.splice(0, queue.length);
        try {
            const response = await fetch(TRACKING_ENDPOINT, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({events:events}), keepalive:true });
            if (!response.ok) throw new Error("Tracking server returned " + response.status);
        } catch (_) {
            queue.unshift(...events);
        } finally {
            sending = false;
            if (queue.length > 0) scheduleFlush();
        }
    }
    function flushOnExit() {
        const exitEvent = createEvent("page_exit", { duration_seconds:Math.round((Date.now() - pageStartedAt) / 1000) });
        if (exitEvent) queue.push(exitEvent);
        if (queue.length === 0) return;
        const payload = JSON.stringify({ events:queue });
        queue = [];
        if (navigator.sendBeacon) {
            try {
                if (navigator.sendBeacon(TRACKING_ENDPOINT, new Blob([payload], {type:"application/json"}))) return;
            } catch (_) {}
        }
        fetch(TRACKING_ENDPOINT, {method:"POST",headers:{"Content-Type":"application/json"},body:payload,keepalive:true}).catch(function () {});
    }
    function setupPageTracking() { track("page_view"); }
    function setupClickTracking() {
        document.addEventListener("click", function (event) {
            const element = event.target.closest("[data-track]");
            if (element) track("button_click", {element:element.dataset.track});
        });
        document.addEventListener("click", function (event) {
            const link = event.target.closest("a[data-track]");
            if (link) track("link_click", {element:link.dataset.track});
        });
    }
    function setupFormTracking() {
        document.addEventListener("submit", function (event) {
            const form = event.target;
            if (!form || form.tagName !== "FORM") return;
            track("form_submit", {form:form.dataset.track || form.id || form.getAttribute("name") || "unknown_form"});
        });
    }
    window.Tracker = {track:track, flush:flush};
    setupPageTracking();
    setupClickTracking();
    setupFormTracking();
    window.addEventListener("pagehide", flushOnExit);
})();
