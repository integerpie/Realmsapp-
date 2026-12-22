# Realms of the Ethnosphere

Global interactive kingdom and ethnolinguistic world simulation merging Realmap's living sandbox engine with the 1,994-region Ethnosphere Atlas.

## Automated Site & Signed APK Workflow

Every push to `main` runs `.github/workflows/site-and-apk.yml`:

1. **Web Site (`deploy-site`)**: Builds the Vite bundle and publishes `dist/` to the `gh-pages` branch (and also deploys via GitHub Pages workflow mode if enabled).
2. **Signed Android APK (`build-signed-apk`)**: Wraps the built game with Capacitor (`com.integerpie.realmsethnosphere`), increments `versionCode` automatically (`github.run_number`), and signs the release APK using a persistent keystore.
   - If `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` secrets are set, it uses them.
   - Otherwise, on the first run it automatically generates a persistent 2048-bit RSA keystore, stores it in a private draft GitHub Release (`internal-signing-keystore`), and reuses that exact same key on every future run so Android updates install cleanly without uninstalling.
   - Both the **self-contained single HTML page** (works offline with embedded world data) and the **signed APK** are attached to each GitHub Release, along with direct download links and the live GitHub Pages URL.
