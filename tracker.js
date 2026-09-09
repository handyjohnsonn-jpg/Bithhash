(function () {
    "use strict";

    /* Load the shared frontend language runtime on every page that uses tracker.js. */
    (function loadBitHashI18n() {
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
            } catch (error) {
                console.warn("[BitHash i18n] Initialization failed:", error);
            }
        };
        script.onerror = function () {
            console.warn("[BitHash i18n] Shared language runtime could not be loaded.");
        };
        (document.head || document.documentElement).appendChild(script);
    })();

    const TRACKING_ENDPOINT =
        "https://bithash-backend-hz1a.onrender.com/api/tracked";

    const VISITOR_STORAGE_KEY = "bithhash_visitor_id";
    let visitorId = localStorage.getItem(VISITOR_STORAGE_KEY);

    if (!visitorId) {
        visitorId = createId();
        try { localStorage.setItem(VISITOR_STORAGE_KEY, visitorId); } catch (error) {}
    }

    const sessionId = createId();
    const pageStartedAt = Date.now();
    let queue = [];
    let sending = false;
    let sendTimer = null;

    const ALLOWED_EVENTS = new Set([
        "page_view", "page_exit", "button_click", "link_click",
        "form_start", "form_submit", "signup_started", "signup_submitted",
        "login_started", "login_submitted", "logout", "start_mining", "stop_mining",
        "claim_reward", "transaction_started", "transaction_completed",
        "deposit_started", "withdrawal_started", "settings_changed"
    ]);

    function createId() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
        return Date.now().toString(36) + "-" + Math.random().toString(36).substring(2);
    }

    function getPage() { return window.location.pathname || "/"; }

    function createEvent(eventName, data) {
        if (!ALLOWED_EVENTS.has(eventName)) return null;
        return {
            event: eventName,
            page: getPage(),
            timestamp: new Date().toISOString(),
            visitor_id: visitorId,
            session_id: sessionId,
            ...sanitizeData(data)
        };
    }

    function sanitizeData(data) {
        if (!data || typeof data !== "object") return {};
        const safe = {};
        const blockedNames = [
            "password", "passwd", "pass", "private_key", "privateKey", "seed",
            "seed_phrase", "seedPhrase", "mnemonic", "secret", "token", "access_token",
            "refresh_token", "authorization", "auth_token", "credit_card", "card_number", "cvv"
        ];
        for (const key of Object.keys(data)) {
            if (blockedNames.includes(key)) continue;
            const value = data[key];
            if (typeof value === "string" && value.length > 500) { safe[key] = value.substring(0, 500); continue; }
            if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") safe[key] = value;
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
        } catch (error) {
            console.warn("BithHash tracker error:", error);
        }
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
            const response = await fetch(TRACKING_ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ events: events }),
                keepalive: true
            });
            if (!response.ok) throw new Error("Tracking server returned " + response.status);
        } catch (error) {
            queue.unshift(...events);
            console.warn("BithHash tracking request failed:", error);
        } finally {
            sending = false;
            if (queue.length > 0) scheduleFlush();
        }
    }

    function flushOnExit() {
        const durationSeconds = Math.round((Date.now() - pageStartedAt) / 1000);
        const exitEvent = createEvent("page_exit", { duration_seconds: durationSeconds });
        if (exitEvent) queue.push(exitEvent);
        if (queue.length === 0) return;
        const payload = JSON.stringify({ events: queue });
        queue = [];
        if (navigator.sendBeacon) {
            try {
                const blob = new Blob([payload], { type: "application/json" });
                if (navigator.sendBeacon(TRACKING_ENDPOINT, blob)) return;
            } catch (error) {}
        }
        fetch(TRACKING_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
            keepalive: true
        }).catch(function () {});
    }

    function setupPageTracking() { track("page_view"); }

    function setupClickTracking() {
        document.addEventListener("click", function (event) {
            const element = event.target.closest("[data-track]");
            if (!element) return;
            track("button_click", { element: element.dataset.track });
        });

        document.addEventListener("click", function (event) {
            const link = event.target.closest("a[data-track]");
            if (!link) return;
            track("link_click", { element: link.dataset.track });
        });
    }

    function setupFormTracking() {
        document.addEventListener("submit", function (event) {
            const form = event.target;
            if (!form || form.tagName !== "FORM") return;
            const formName = form.dataset.track || form.id || form.getAttribute("name") || "unknown_form";
            track("form_submit", { form: formName });
        });
    }

    window.Tracker = { track: track, flush: flush };

    setupPageTracking();
    setupClickTracking();
    setupFormTracking();
    window.addEventListener("pagehide", flushOnExit);
})();
