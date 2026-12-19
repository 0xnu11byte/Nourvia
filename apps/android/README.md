# Nourvia for Android

> **Overview:** Nourvia is a hybrid Android application that packages the existing Next.js interface directly inside the APK. A native Java `Activity` hosts the interface within an Android `WebView`, utilizing **AndroidX WebKit** to serve local bundled assets and **OkHttp** for live backend API communication.

## Core Features

* **Interactive Demo Mode:** Explore the platform as a **Kitchen**, **Donor**, **Admin**, **Volunteer**, **Shelter**, or **Recovery Partner**. The demo runs completely offline using bundled assets and fictional data, preserving shared replay state as you switch between roles.
* **Live Partner Access:** Use **Partner sign-in** or **Register** to connect to the live Nourvia backend and access the dedicated workspace for your assigned role.
* **End-to-End Operations:** Forecast kitchen demand, submit surplus food with photo evidence, coordinate pickups and deliveries, and log material recovery. **NOVA** is accessible both in the interactive demo and on supported live backend environments.

## Compatibility & Installation

### System Requirements
* **OS:** Android 8.0 or newer (`API 26+`)
* **Runtime:** An up-to-date **Android System WebView** or **Google Chrome**
* **Graphics:** Device **WebGL** support (required for maps and 3D visualizations)

### Setup Instructions
1. **Install the APK:** Sideload the separately supplied `Nourvia-1.0.0.apk`. If prompted by Android, allow installation from unknown sources for the app opening the file. *(Note: This is a debug-signed build intended for testing).*
2. **Choose Your Mode:**
   * **Live Mode (Default):** The app launches directly into live API mode, which requires an active internet connection.
   * **Offline Demo:** Tap **Launch Interactive Demo** on the home screen (or **Explore demo** on the partner sign-in screen) to test the simulated workflow offline.

---

*For Android Studio setup, build commands, and backend configuration details, see [BUILD.md](BUILD.md).*
