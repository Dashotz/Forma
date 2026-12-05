# Building Forma for Android & Google Play Store (Windows Guide)

Unlike iOS (which requires a Mac), **Forma's Android `.aab` Play Store bundle can be built directly on Windows**.

`src-tauri/Cargo.toml` and `src-tauri/src/lib.rs` are already mobile-ready (`cdylib`, `mobile_entry_point`, desktop-only `single-instance`/`winreg` guards, and `get_platform_capabilities()` mobile UI adaptation).

---

## 1. Install Prerequisites on Windows

1. **Install [Android Studio](https://developer.android.com/studio)** (free).
2. Open Android Studio → **Settings → Languages & Frameworks → Android SDK**:
   - **SDK Platforms:** Install the latest Android SDK (e.g., API 35 / Android 15).
   - **SDK Tools:** Check **Android SDK Build-Tools**, **Android SDK Platform-Tools**, and **NDK (Side by side)**.
3. **Set Environment Variables** (Windows Search → *Edit environment variables for your account*):
   - `JAVA_HOME` = `C:\Program Files\Android\Android Studio\jbr`
   - `ANDROID_HOME` = `C:\Users\<YOU>\AppData\Local\Android\Sdk`
   - `NDK_HOME` = `C:\Users\<YOU>\AppData\Local\Android\Sdk\ndk\<version>`
4. **Add Rust Android targets** (in a new PowerShell window):
   ```powershell
   rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
   ```

---

## 2. Initialize & Build the Android App Bundle (`.aab`)

From `d:\converter`:

```powershell
# Generate the Android Gradle project under src-tauri/gen/android
npm run tauri android init

# Test on an Android emulator or USB-connected phone (with USB Debugging enabled)
npm run tauri android dev

# Build signed/unsigned release Android App Bundle (.aab) for Google Play Store
npm run tauri android build -- --aab
```

Release `.aab` output:
- `src-tauri/gen/android/app/build/outputs/bundle/universalRelease/app-universal-release.aab`

---

## 3. Supported Tools on Android (17 of 20 Pure-Rust Offline)

| Category | Status on Android | Notes |
| --- | --- | --- |
| PDF Merge, Split, Rotate, Organize, Compress, Watermark, Page Numbers, Protect/Unlock (AES-256), Images → PDF, Markdown → PDF | **Ready** | 100% pure Rust (`lopdf`), zero native dependencies. |
| Image Convert & Resize (13 input formats, 8 output formats) | **Ready** | 100% pure Rust (`image` + `resvg`). |
| PDF → Word, PDF → Excel, PDF → PowerPoint, CSV → Excel | **Ready** | Pure-Rust OOXML, `(X, Y)` spatial grid, and text-slide builder. |
| PDF → Images / OCR / Office → PDF | **Hidden on Android** | Uses Windows native APIs or desktop Office (`get_platform_capabilities` hides them automatically). |

---

## 4. Google Play Console Submission Checklist

1. **Google Play Developer Account:** $25 one-time individual registration.
2. **App Signing:** Enable **Google Play App Signing** (free; Google manages your release key).
3. **Privacy Policy URL:** Host [docs/site/privacy-policy.html](site/privacy-policy.html) on GitHub Pages and paste its URL into Play Console → *App content → Privacy policy*.
4. **Data Safety Form:** Select **No** for *"Does your app collect or share any of the required user data types?"* (Forma runs 100% offline with zero telemetry).
5. **Closed Testing:** New personal Play Console accounts require a 14-day closed test with 12 opted-in testers before production release.

