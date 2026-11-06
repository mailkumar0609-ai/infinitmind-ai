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

# Reminders from the outreach agent (on-phone notifications): Android 13+ asks the student first.
xml = manifest.read_text()
if "android.permission.POST_NOTIFICATIONS" not in xml:
    i = xml.index("<application")
    manifest.write_text(xml[:i] + '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    ' + xml[i:])
    print("notification permission added")
