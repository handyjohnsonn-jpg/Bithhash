# BitHash PWA + Mobile App

This project now uses the same HTML/CSS/JavaScript frontend for the website, installable PWA, and Capacitor Android/iOS applications.

## Web / PWA

The production security build automatically injects `manifest.json` and `pwa.js` into every HTML page. The service worker intentionally does not cache authenticated pages or API responses, so account balances, transactions, deposits, withdrawals, and other live data remain network-backed.

Vercel runs `npm run security-build` and serves `dist/`.

## Mobile prerequisites

Install Node.js, Android Studio + Android SDK for Android builds, and Xcode on macOS for iOS builds.

Install project dependencies:

```bash
npm install
```

Build the web/PWA output and synchronize Capacitor:

```bash
npm run mobile:sync
```

Add the native projects once:

```bash
npx cap add android
npx cap add ios
```

Then synchronize after web changes:

```bash
npm run mobile:sync
```

Open Android Studio:

```bash
npx cap open android
```

Open Xcode on macOS:

```bash
npx cap open ios
```

## Important architecture

The mobile application uses the same frontend assets and the same BitHash backend/API as the website. No second database or second application API is required.

Do not put production account data, balances, transaction responses, or private credentials into the service-worker cache.

Before store submission, test authentication, wallet connections, deposits, withdrawals, contract purchasing, translations, deep links, and all account/security flows on real Android and iOS devices.
