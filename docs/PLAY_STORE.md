# Google Play release (Android app)

The app is a Capacitor shell (`mobile/`) that opens https://www.infinitemindai.live. The Android project is generated in
GitHub Actions; `mobile/scripts/release_config.py` makes it target Android 16 (API 36), numbers each build and signs
release builds with the upload key.

## 1. Create the upload key (once, on your own computer)
Needs Java (the `keytool` command comes with it). In a terminal:

    keytool -genkeypair -v -keystore infinitemind-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000

It asks for a keystore password, your name/organisation (any honest values) and a key password (can be the same).
Keep `infinitemind-upload.jks` and both passwords safe (password manager + a backup copy of the file). If you lose them,
Play support can reset the upload key, but it takes days.

## 2. Add four GitHub secrets
Repository → Settings → Secrets and variables → Actions → New repository secret:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the file, base64-encoded: Windows PowerShell `[Convert]::ToBase64String([IO.File]::ReadAllBytes("infinitemind-upload.jks"))`, macOS/Linux `base64 -i infinitemind-upload.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | `upload` |
| `ANDROID_KEY_PASSWORD` | key password |

## 3. Build the bundle
GitHub → Actions → "Android Play Store bundle" → Run workflow. When it finishes, download the `.aab` from the run's
Artifacts. Each run gets a higher version code automatically.

## 4. Upload to Play Console
Create the app (package `com.infinitemindai.app`), turn on Play App Signing (Google keeps the app-signing key; ours is
the upload key), then Testing → Closed testing → create a release → upload the `.aab`. Closed test: at least 12 testers
opted in for 14 days in a row before applying for production (new personal accounts).
