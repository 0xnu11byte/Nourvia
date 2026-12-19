# Nourvia for Android

Nourvia is a hybrid Android app that packages the existing Next.js interface inside the APK. A Java Activity hosts it in Android WebView, with AndroidX WebKit for local assets and OkHttp for live API requests.

## Features

- Explore the **interactive demo** as a kitchen, donor, admin, volunteer, shelter, or recovery partner. The demo uses fictional data and shares replay state as you switch roles. It runs offline with bundled assets.
- Use **Partner sign-in** or **Register** to access the live Nourvia backend. Signed-in users get the workspace for their assigned role.
- Forecast kitchen demand, submit surplus and photo evidence, coordinate pickups and deliveries, and record material recovery. NOVA is available in the demo and where enabled on the live backend.

## Compatibility and installation

- **Android 8.0 or newer** (API 26+) with an up-to-date Android System WebView or Chrome. Maps and 3D visuals depend on device WebGL support.
- Install the separately supplied `Nourvia-1.1-live-debug.apk`. Android may ask you to allow installation from the app opening the APK. This debug-signed build is for testing.
- The APK starts in live API mode. Tap **Launch Interactive Demo** on the home page or **Explore demo** on partner sign-in to try the fictional workflow. Live features require an internet connection.

See [BUILD.md](BUILD.md) for Android Studio setup, build commands, and backend configuration.
