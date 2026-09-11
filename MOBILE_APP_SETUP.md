# BitHash Web + Progressive Web App

BitHash uses one production HTML/CSS/JavaScript frontend for the public website and an installable Progressive Web App (PWA). Android and iOS are intentionally served through the PWA rather than native store applications.

## Web / PWA

The production build automatically injects the official BitHash brand identity, `manifest.json`, the PWA install UI, and the production service worker into every HTML page. The PWA uses the same website account, backend API, live balances and transactions as the normal website.

The service worker intentionally does not cache authenticated pages, API responses, wallet traffic, balances, deposits, withdrawals or other financial data. Those remain network-backed.

Vercel runs the following production build sequence:

```bash
npm run prepare:brand && npm run security-build
```

The build output is served from `dist/`.

## Mobile policy

Android and iOS native download buttons are disabled in the web/PWA build. Mobile users are directed to the PWA installation experience instead.

On supported Chromium browsers, BitHash captures the browser's `beforeinstallprompt` event and presents a small premium install prompt at the top of the mobile viewport. The prompt is suppressed after installation and can be dismissed for seven days.

On iOS, where the browser does not expose `beforeinstallprompt`, the same top prompt provides the native Safari `Share -> Add to Home Screen` instructions. It is not displayed while the site is already running as a standalone PWA.

## Google authentication

Google Identity Services is configured for popup UX and FedCM button UX rather than the full-page redirect UX. The production build also applies the popup-safe COOP response header required for reliable cross-origin popup communication.

A web PWA cannot embed Google's account-selection page inside the site's own iframe because Google controls that authentication surface. The supported production approach is Google's popup/FedCM browser-mediated UI, which avoids navigating the BitHash page away from the application.

## Desktop

Windows and macOS desktop downloads may continue to be offered where configured. Android and iOS are not presented as native downloads because the PWA is the supported mobile application experience.

## Production requirements

Before release, verify the PWA on real Android Chrome and iOS Safari devices, including installation, launch from the home screen, service-worker updates, Google authentication, logout/login, wallet connections, deposits, withdrawals, contract purchasing, translations, deep links, account/security flows, and recovery from offline/poor-network conditions.
