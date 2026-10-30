# InfiniteMind AI — mobile app (Capacitor)

The Android (and later iOS) app is a native shell that opens the live app (`server.url` in `capacitor.config.json`),
with the InfiniteMind icon and splash. App updates = website updates; no store release needed for most changes.

- App id `com.infinitemindai.app` (permanent once published on Google Play).
- Icons/splash come from `assets/` (made from the logo) via `npm run assets`.
- Built by GitHub Actions: `.github/workflows/android.yml` → a test APK (debug-signed) as a downloadable artifact.
  Install on an Android phone: download the APK, allow "Install unknown apps" for the browser/WhatsApp, open it.
- Play Store release (later): a signed release bundle (.aab) with an upload key kept as GitHub secrets.
