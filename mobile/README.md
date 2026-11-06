# InfiniteMind AI — mobile app (Capacitor)

The Android (and later iOS) app is a native shell that opens the live app (`server.url` in `capacitor.config.json`),
with the InfiniteMind icon and splash. App updates = website updates; no store release needed for most changes.

- App id `com.infinitemindai.app` (permanent once published on Google Play).
- Icons/splash come from `assets/` (made from the logo) via `npm run assets`.
- Built by GitHub Actions: `.github/workflows/android.yml` → a test APK (debug-signed) as a downloadable artifact.
  Install on an Android phone: download the APK, allow "Install unknown apps" for the browser/WhatsApp, open it.
- Play Store release (later): a signed release bundle (.aab) with an upload key kept as GitHub secrets.

## Offline
If the app cannot reach the website (no internet at launch), the WebView shows `www/offline.html` (set by
`server.errorPath` in `capacitor.config.json`): an amber "You are offline" bar, a Try again button, and it opens the app
by itself when the connection returns. While a page is already open, the website's own amber bar and test-saving
(`src/app/OfflineSupport.tsx`) do the same job. Changing this file or the config needs a new APK (push to `mobile/**`).

## Reminders
The outreach agent's reminders (`src/lib/agents/outreach.ts`) reach the app as **on-phone notifications**
(`@capacitor/local-notifications`): when the app opens, Today asks `/api/nudge/schedule` for the next two days'
reminders (at the time this student usually studies, plus an evening streak reminder) and replaces the old ones, so a
finished mission cancels them. No Firebase account is needed. Android 13+ asks the student once
(`POST_NOTIFICATIONS`, added by `scripts/add_deeplink.py`). Needs a new APK (push to `mobile/**`).
