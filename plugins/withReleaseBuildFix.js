// Release build hardening for Halko (Android).
//  1. Code shrinking (R8) on, with the keep rules WorkManager/Room need. Without these rules the
//     app crashed on launch (v1.3–1.5.0), so they must stay.
//  2. No app-data backups or adb backups, and no plain-HTTP traffic.
//  3. Release signing with your own upload key when the CI secrets exist (falls back to the debug
//     key for test builds, which is how the test APKs have always been signed).
const fs = require('fs');
const path = require('path');
const { withGradleProperties, withAndroidManifest, withAppBuildGradle, withDangerousMod } = require('expo/config-plugins');

const KEEP_RULES = `
# ——— Halko: keep rules (added by plugins/withReleaseBuildFix.js) ———
# Room creates <Database>_Impl by name; WorkManager (used by Google ads / ML Kit) relies on it.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class * extends androidx.work.ListenableWorker { <init>(android.content.Context, androidx.work.WorkerParameters); }
-keep class androidx.startup.** { *; }
-keep class * implements androidx.startup.Initializer { <init>(); }
-keepattributes Signature, InnerClasses, EnclosingMethod, *Annotation*
# Expo modules are looked up by name at runtime
-keep class expo.modules.** { *; }
-keep class com.revenuecat.purchases.** { *; }
`;

module.exports = function withReleaseBuildFix(config) {
  config = withGradleProperties(config, cfg => {
    const set = (key, value) => {
      cfg.modResults = cfg.modResults.filter(p => !(p.type === 'property' && p.key === key));
      cfg.modResults.push({ type: 'property', key, value });
    };
    set('android.enableMinifyInReleaseBuilds', 'true');
    set('android.enableShrinkResourcesInReleaseBuilds', 'true');
    return cfg;
  });

  config = withDangerousMod(config, ['android', async cfg => {
    const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (!cur.includes('Halko: keep rules')) fs.writeFileSync(file, cur + '\n' + KEEP_RULES);
    return cfg;
  }]);

  config = withAndroidManifest(config, cfg => {
    const app = cfg.modResults.manifest.application[0];
    app.$['android:allowBackup'] = 'false';
    app.$['android:fullBackupContent'] = 'false';
    app.$['android:usesCleartextTraffic'] = 'false';
    cfg.modResults.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const replace = (app.$['tools:replace'] || '').split(',').filter(Boolean);
    for (const a of ['android:allowBackup', 'android:fullBackupContent', 'android:usesCleartextTraffic']) if (!replace.includes(a)) replace.push(a);
    app.$['tools:replace'] = replace.join(',');
    return cfg;
  });

  config = withAppBuildGradle(config, cfg => {
    let g = cfg.modResults.contents;
    if (!g.includes('HALKO_UPLOAD_STORE_FILE')) {
      g = g.replace(/signingConfigs\s*\{/, `signingConfigs {
        upload {
            if (System.getenv('HALKO_UPLOAD_STORE_FILE')) {
                storeFile file(System.getenv('HALKO_UPLOAD_STORE_FILE'))
                storePassword System.getenv('HALKO_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('HALKO_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('HALKO_UPLOAD_KEY_PASSWORD')
            }
        }`);
      // release: own key when provided, otherwise the debug key (test builds)
      g = g.replace(/(release\s*\{[^{}]*?)signingConfig signingConfigs\.debug/, `$1signingConfig System.getenv('HALKO_UPLOAD_STORE_FILE') ? signingConfigs.upload : signingConfigs.debug`);
    }
    cfg.modResults.contents = g;
    return cfg;
  });
  return config;
};
