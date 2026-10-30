"""Adds the sign-in return link (com.infinitemindai.app://auth/...) to the generated Android MainActivity."""
import pathlib

manifest = pathlib.Path("android/app/src/main/AndroidManifest.xml")
xml = manifest.read_text()
if "com.infinitemindai.app" not in xml:
    filt = """<intent-filter>
            <action android:name="android.intent.action.VIEW" />
            <category android:name="android.intent.category.DEFAULT" />
            <category android:name="android.intent.category.BROWSABLE" />
            <data android:scheme="com.infinitemindai.app" android:host="auth" />
        </intent-filter>
        """
    i = xml.index("</activity>")
    manifest.write_text(xml[:i] + filt + xml[i:])
    print("deep link added")
