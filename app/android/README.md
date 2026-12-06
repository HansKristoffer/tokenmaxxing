# Android companion

An Android 8+ app for playing your existing Tokenmaxxing account. It wraps the live `/play` game in an app-private
WebView and offers QR scanning, paste-code sign-in, reload and local sign-out. Computers keep collecting and syncing
tokens: the Android app reads no agent logs, runs no helper, creates no account and gets no device token.

## Connect your account

1. On a signed-in computer, open your player card and its Computers section.
2. Choose **Connect phone**. The QR and paste code work once and expire after two minutes.
3. On Android, choose **Scan** and scan that QR, or **Paste** and enter the code.
4. The phone gets its own game session, valid for up to 30 days, and opens your character.

The APK loads `https://tokenmaxxing.dk` by default. QR scanning uses Google Play services and may download its
scanner module on first use; the app asks for no camera permission. Paste works without Play services.

Signing out removes the session from this phone only; it is not revoked on the server and expires after 30 days.

## Build and install

Use JDK 21 and Android SDK platform 36 (set `ANDROID_HOME`, or create an ignored `local.properties` with
`sdk.dir`). From this directory:

```sh
./gradlew testDebugUnitTest lintDebug assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

On Windows, use `gradlew.bat`. The debug APK is signed with the build machine's development key and its
application ID ends in `.debug`; APKs built on different machines have different keys, so uninstall one before
installing another (that clears the sign-in). Release signing and Play Store publishing are not set up. CI does not
build the APK or run its tests: run the command above before merging Android changes.

To point it at another deployment (HTTPS only):

```sh
./gradlew assembleDebug -PserverUrl=https://your-test-deployment.example
```

## Security

The app accepts pairing URLs only from its own origin: lookalike hosts, credentials in URLs, HTTP, other ports and
executable schemes are refused, and pasted text and scanned QR codes go through the same validator (its JVM tests
cover the phishing cases). The pairing code rides in the URL fragment, is consumed by the web sign-in and removed
from history; QR images are generated in the web client. There is no JavaScript/native bridge; file and content
access, mixed content and third-party cookies are off, and so is app backup. The WebView keeps the session in its
private origin storage.
