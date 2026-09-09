(function () {
    "use strict";

    /*
     * ============================================================
     * BITHHASH CENTRAL ACTIVITY TRACKER
     * ============================================================
     *
     * This file is shared by all frontend pages.
     *
     * IMPORTANT:
     * Do NOT put passwords, private keys, seed phrases,
     * authentication tokens, wallet secrets, or raw form values
     * into tracking events.
     */

    /*
     * ============================================================
     * 1. CONFIGURATION
     * ============================================================
     *
     * CHANGE THIS URL to your real backend tracking endpoint.
     *
     * Example:
     *
     * const TRACKING_ENDPOINT =
     *     "https://api.example.com/api/track";
     */

    const TRACKING_ENDPOINT =
        "https://bithash-backend-hz1a.onrender.com/api/tracked";


    /*
     * ============================================================
     * 2. IDENTIFIERS
     * ============================================================
     */

    const VISITOR_STORAGE_KEY = "bithhash_visitor_id";

    let visitorId =
        localStorage.getItem(VISITOR_STORAGE_KEY);

    if (!visitorId) {
        visitorId = createId();

        try {
            localStorage.setItem(
                VISITOR_STORAGE_KEY,
                visitorId
            );
        } catch (error) {
            // Tracking must never break the website.
        }
    }

    const sessionId = createId();


    /*
     * ============================================================
     * 3. SESSION DATA
     * ============================================================
     */

    const pageStartedAt = Date.now();

    let queue = [];

    let sending = false;

    let sendTimer = null;


    /*
     * ============================================================
     * 4. EVENTS WE ALLOW
     * ============================================================
     */

    const ALLOWED_EVENTS = new Set([
        "page_view",
        "page_exit",

        "button_click",
        "link_click",

        "form_start",
        "form_submit",

        "signup_started",
        "signup_submitted",

        "login_started",
        "login_submitted",

        "logout",

        "start_mining",
        "stop_mining",

        "claim_reward",

        "transaction_started",
        "transaction_completed",

        "deposit_started",
        "withdrawal_started",

        "settings_changed"
    ]);


    /*
     * ============================================================
     * 5. CREATE UNIQUE ID
     * ============================================================
     */

    function createId() {

        if (
            window.crypto &&
            typeof window.crypto.randomUUID === "function"
        ) {
            return window.crypto.randomUUID();
        }

        return (
            Date.now().toString(36) +
            "-" +
            Math.random().toString(36).substring(2)
        );
    }


    /*
     * ============================================================
     * 6. CURRENT PAGE
     * ============================================================
     */

    function getPage() {

        return (
            window.location.pathname ||
            "/"
        );
    }


    /*
     * ============================================================
     * 7. CREATE EVENT OBJECT
     * ============================================================
     */

    function createEvent(eventName, data) {

        if (!ALLOWED_EVENTS.has(eventName)) {
            return null;
        }

        return {
            event: eventName,

            page: getPage(),

            timestamp:
                new Date().toISOString(),

            visitor_id: visitorId,

            session_id: sessionId,

            ...sanitizeData(data)
        };
    }


    /*
     * ============================================================
     * 8. SAFE DATA FILTER
     * ============================================================
     *
     * This prevents accidental collection of sensitive fields.
     */

    function sanitizeData(data) {

        if (!data || typeof data !== "object") {
            return {};
        }

        const safe = {};

        const blockedNames = [
            "password",
            "passwd",
            "pass",
            "private_key",
            "privateKey",
            "seed",
            "seed_phrase",
            "seedPhrase",
            "mnemonic",
            "secret",
            "token",
            "access_token",
            "refresh_token",
            "authorization",
            "auth_token",
            "credit_card",
            "card_number",
            "cvv"
        ];

        for (const key of Object.keys(data)) {

            if (
                blockedNames.includes(key)
            ) {
                continue;
            }

            const value = data[key];

            if (
                typeof value === "string" &&
                value.length > 500
            ) {
                safe[key] =
                    value.substring(0, 500);

                continue;
            }

            if (
                typeof value === "string" ||
                typeof value === "number" ||
                typeof value === "boolean"
            ) {
                safe[key] = value;
            }
        }

        return safe;
    }


    /*
     * ============================================================
     * 9. ADD EVENT TO QUEUE
     * ============================================================
     */

    function track(eventName, data) {

        try {

            const event =
                createEvent(
                    eventName,
                    data || {}
                );

            if (!event) {
                return;
            }

            queue.push(event);

            /*
             * Send immediately when queue gets large.
             */

            if (queue.length >= 10) {
                flush();
                return;
            }

            /*
             * Otherwise wait briefly so multiple
             * events can be sent together.
             */

            scheduleFlush();

        } catch (error) {

            /*
             * Tracking errors must NEVER break
             * the actual application.
             */

            console.warn(
                "BithHash tracker error:",
                error
            );
        }
    }


    /*
     * ============================================================
     * 10. SCHEDULE BATCH SEND
     * ============================================================
     */

    function scheduleFlush() {

        if (sendTimer !== null) {
            return;
        }

        sendTimer = setTimeout(
            function () {

                sendTimer = null;

                flush();

            },
            1000
        );
    }


    /*
     * ============================================================
     * 11. SEND EVENTS
     * ============================================================
     */

    async function flush() {

        if (
            sending ||
            queue.length === 0
        ) {
            return;
        }

        sending = true;

        const events =
            queue.splice(
                0,
                queue.length
            );

        try {

            const response =
                await fetch(
                    TRACKING_ENDPOINT,
                    {
                        method: "POST",

                        headers: {
                            "Content-Type":
                                "application/json"
                        },

                        body: JSON.stringify({
                            events: events
                        }),

                        keepalive: true
                    }
                );

            if (!response.ok) {
                throw new Error(
                    "Tracking server returned " +
                    response.status
                );
            }

        } catch (error) {

            /*
             * Put events back into the queue
             * if sending failed.
             */

            queue.unshift(...events);

            console.warn(
                "BithHash tracking request failed:",
                error
            );

        } finally {

            sending = false;

            /*
             * If something arrived while sending,
             * send it as another batch.
             */

            if (queue.length > 0) {
                scheduleFlush();
            }
        }
    }


    /*
     * ============================================================
     * 12. SEND EVENTS WHEN LEAVING PAGE
     * ============================================================
     */

    function flushOnExit() {

        /*
         * Add page duration.
         */

        const durationSeconds =
            Math.round(
                (Date.now() - pageStartedAt) / 1000
            );

        const exitEvent =
            createEvent(
                "page_exit",
                {
                    duration_seconds:
                        durationSeconds
                }
            );

        if (exitEvent) {
            queue.push(exitEvent);
        }

        if (queue.length === 0) {
            return;
        }

        const payload =
            JSON.stringify({
                events: queue
            });

        queue = [];


        /*
         * sendBeacon is useful when the browser
         * is navigating away.
         */

        if (
            navigator.sendBeacon
        ) {

            try {

                const blob =
                    new Blob(
                        [payload],
                        {
                            type:
                                "application/json"
                        }
                    );

                const sent =
                    navigator.sendBeacon(
                        TRACKING_ENDPOINT,
                        blob
                    );

                if (sent) {
                    return;
                }

            } catch (error) {
                // Fall through to fetch.
            }
        }


        /*
         * Fallback.
         */

        fetch(
            TRACKING_ENDPOINT,
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: payload,

                keepalive: true
            }
        ).catch(function () {});
    }


    /*
     * ============================================================
     * 13. AUTOMATIC PAGE TRACKING
     * ============================================================
     */

    function setupPageTracking() {

        track("page_view");
    }


    /*
     * ============================================================
     * 14. AUTOMATIC BUTTON TRACKING
     * ============================================================
     *
     * Only elements explicitly marked with
     *
     * data-track="something"
     *
     * are automatically tracked.
     */

    function setupClickTracking() {

        document.addEventListener(
            "click",
            function (event) {

                const element =
                    event.target.closest(
                        "[data-track]"
                    );

                if (!element) {
                    return;
                }

                const name =
                    element.dataset.track;

                track(
                    "button_click",
                    {
                        element: name
                    }
                );
            }
        );


        /*
         * Links with data-track are also recorded.
         */

        document.addEventListener(
            "click",
            function (event) {

                const link =
                    event.target.closest(
                        "a[data-track]"
                    );

                if (!link) {
                    return;
                }

                track(
                    "link_click",
                    {
                        element:
                            link.dataset.track
                    }
                );
            }
        );
    }


    /*
     * ============================================================
     * 15. FORM TRACKING
     * ============================================================
     */

    function setupFormTracking() {

        document.addEventListener(
            "submit",
            function (event) {

                const form =
                    event.target;

                if (
                    !form ||
                    form.tagName !== "FORM"
                ) {
                    return;
                }

                const formName =
                    form.dataset.track ||
                    form.id ||
                    form.getAttribute("name") ||
                    "unknown_form";

                track(
                    "form_submit",
                    {
                        form:
                            formName
                    }
                );
            }
        );
    }


    /*
     * ============================================================
     * 16. PUBLIC TRACKING API
     * ============================================================
     *
     * Your existing page JavaScript can call:
     *
     * Tracker.track("login_started");
     *
     * or:
     *
     * Tracker.track("transaction_started", {
     *     type: "deposit"
     * });
     *
     * DO NOT send sensitive information.
     */

    window.Tracker = {

        track: track,

        flush: flush

    };


    /*
     * ============================================================
     * 17. START TRACKER
     * ============================================================
     */

    setupPageTracking();

    setupClickTracking();

    setupFormTracking();


    /*
     * ============================================================
     * 18. PAGE EXIT
     * ============================================================
     */

    window.addEventListener(
        "pagehide",
        flushOnExit
    );

})();
