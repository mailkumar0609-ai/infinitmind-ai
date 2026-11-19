"""Play Store settings for the generated Android project (run after `npx cap add android`).

- Targets Android 16 (API 36): Google Play requires it for new apps and updates from Nov 2026.
  Capacitor 7's template targets 35, so the compile/target SDK and the Android Gradle Plugin are raised here.
- Version: versionCode = VERSION_CODE (the GitHub run number, always increasing), versionName = VERSION_NAME.
- Signing: when ANDROID_KEYSTORE_FILE is set (release workflow), release builds are signed with the upload key.
  Passwords are read from the environment at build time and never written into files.
"""
import os
import pathlib
import re

root = pathlib.Path("android")


def patch(path: pathlib.Path, old: str, new: str, regex: bool = False) -> None:
    text = path.read_text()
    out = re.sub(old, new, text) if regex else text.replace(old, new)
    if out == text:
        raise SystemExit(f"release_config: pattern not found in {path}: {old}")
    path.write_text(out)


# 1. Android 16 (API 36)
patch(root / "variables.gradle", r"compileSdkVersion = \d+", "compileSdkVersion = 36", regex=True)
patch(root / "variables.gradle", r"targetSdkVersion = \d+", "targetSdkVersion = 36", regex=True)
patch(root / "build.gradle", r"com\.android\.tools\.build:gradle:[\d.]+", "com.android.tools.build:gradle:8.10.1", regex=True)
props = root / "gradle.properties"
if "suppressUnsupportedCompileSdk" not in props.read_text():
    props.write_text(props.read_text().rstrip() + "\nandroid.suppressUnsupportedCompileSdk=36\n")

# 2. Version
app = root / "app" / "build.gradle"
code = os.environ.get("VERSION_CODE", "1")
name = os.environ.get("VERSION_NAME", "1.0")
patch(app, r"versionCode \d+", f"versionCode {int(code)}", regex=True)
patch(app, r'versionName "[^"]*"', f'versionName "{name}"', regex=True)

# 3. Release signing (upload key) only when a keystore is provided
if os.environ.get("ANDROID_KEYSTORE_FILE"):
    signing = """
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_FILE"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS").trim()
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {"""
    patch(app, "\n    buildTypes {", signing, regex=False)
    patch(app, r"(release \{\s*\n\s*minifyEnabled false)", r"\1\n            signingConfig signingConfigs.release", regex=True)

print(f"release_config: API 36, versionCode {code}, versionName {name}, signed={bool(os.environ.get('ANDROID_KEYSTORE_FILE'))}")
