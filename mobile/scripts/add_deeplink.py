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

# The AI teacher's voice in class (Android WebView has no web speech): the phone's own text-to-speech and speech
# recognition plugins. The student is asked once for the microphone, only when they tap Speak / Raise hand.
xml = manifest.read_text()
if "android.permission.RECORD_AUDIO" not in xml:
    i = xml.index("<application")
    manifest.write_text(xml[:i] + '<uses-permission android:name="android.permission.RECORD_AUDIO" />\n    ' + xml[i:])
    print("microphone permission added")
# Android 11+ only lets the app see the phone's speech engines when it declares them
xml = manifest.read_text()
if "android.intent.action.TTS_SERVICE" not in xml:
    queries = """<queries>
        <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>
        <intent><action android:name="android.speech.RecognitionService" /></intent>
    </queries>
    """
    i = xml.index("<application")
    manifest.write_text(xml[:i] + queries + xml[i:])
    print("speech engine queries added")
