# Build Nourvia for Android

## 1. Open the project

Extract the Android source archive and open the `NourviaAndroid` folder in Android Studio. Let Gradle sync dependencies from Google Maven and Maven Central.

| Requirement | Version |
| --- | --- |
| Java | JDK 17 or later. Android Studio’s bundled JDK is suitable. |
| Android SDK | Platform 35 and Build Tools 35.0.0 |
| Android Gradle Plugin | 8.7.3 |
| Gradle | 8.9, included through the Gradle wrapper |
| Minimum device version | Android 8.0 (API 26) |

## 2. Configure the backend

Set the desired mode in `android-config.json`. For Nourvia’s live backend, use the API Gateway base URL shown below. Rebuild the APK after making changes to this file.

```json
{
  "mode": "api",
  "apiUrl": "",
  "region": "",
  "novaEnabled": true
}

```

Use the API base URL without the `/docs` path. Optional `zoneClaim` and `orgClaim` keys are available if your backend uses them. Keep credentials, passwords, and access tokens outside the app config.

In `api` mode, `/partner-access/` opens live sign-in, `/register/` opens live registration, and the regular role routes require authentication. `/demo/` still opens the fictional role selector, and role links under `/demo/` stay in the local replay. Set `"mode": "mock"` to use the demo and account preview throughout the app.

## 3. Build and run the debug APK

The default Android build packages the static export in `prebuilt-web/`. Node.js is only needed when rebuilding the web interface. From the `NourviaAndroid` project root, run the command for your platform.

**Windows PowerShell**

```powershell
.\gradlew.bat :app:assembleDebug
```

**macOS or Linux**

```bash
./gradlew :app:assembleDebug
```

Find the APK at `app/build/outputs/apk/debug/app-debug.apk`. In Android Studio, select an emulator or connected device running Android 8.0 or later and choose **Run**.

## 4. Rebuild after changing the web interface

The editable Next.js source lives in `web/`. With Node.js 24 installed, run the following from `NourviaAndroid`:

```bash
cd web
npm ci
npm run typecheck
npm test
npm run build
cd ..
./gradlew :app:assembleDebug -PrebuildWeb=true
```

On Windows PowerShell, use `npm.cmd` for the npm commands and run the final build with `.\gradlew.bat :app:assembleDebug -PrebuildWeb=true`.

To use the new interface in future default builds, replace the contents of `prebuilt-web/` with the new `web/out/` export, excluding `config.json` and `sw.js`.

## 5. Verify the app on a device

1. Open **Launch Interactive Demo**, choose a role, and switch between workspaces. Check that demo activity works with the network off.
2. Turn the network on, sign in with a test account, and exercise the live workflow for its role. Include photo selection and upload, back navigation, and rotation.
3. Before release, validate all six roles against a test backend on a physical phone. Check low-memory devices, complete the privacy and security review, and generate a release-signed AAB in Android Studio.

### Verification reported with the supplied build

The web export compiled, TypeScript passed, and 71 tests passed, including three Android bridge tests. The API-mode mobile browser replay exercised the six-role demo without calls to the live API. Browser suites also covered authentication and mocked live requests across all six roles. The supplied debug APK was built with JDK 17 and Android SDK 35 using direct SDK tools because the Gradle plugin download was blocked in that workspace. Its debug signature was verified. Device installation and authenticated production transactions still need verification.
