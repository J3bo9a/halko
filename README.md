# Halko — Halal & kosher, in one scan

Android and iPhone app (Expo / React Native). Scan a food barcode, get a halal verdict and a kosher verdict, and see exactly which ingredient decided each one.

**Works across Europe:** the ingredient rules read French, English, German, Spanish, Italian, Dutch, Portuguese and Polish, and also use Open Food Facts' language-neutral ingredient codes, so packs in other languages are covered too. Certified alternatives are searched in the phone's own country first.

**App languages (12):** English, Français, Deutsch, Español, Italiano, Nederlands, Português, Polski, Türkçe, العربية, עברית, Bahasa Indonesia (Arabic and Hebrew lay out right-to-left). The app starts in the phone's language and can be switched from the home screen.

**History:** every scanned product is saved on the phone (up to 200), with search, filters (not halal / not kosher / doubtful / no issues), dates, delete and clear-all. Saved products re-open offline and are re-checked with the current settings.

## What's inside

| Path | What it is |
| --- | --- |
| `App.js` | The app: home, camera scanner, result screens |
| `src/engine.js` | Halal & kosher rules (ingredients, E-numbers, certification labels, strict mode) |
| `src/engine.test.js` | 79 rule tests, incl. real ingredient lists in 8 languages and false-alarm traps |
| `src/i18n.test.js` | Checks every language has every text and every verdict reason — `npm test` runs both |
| `src/i18n.js` | All app text in 12 languages, plus 6 offline example products |
| `src/api.js` | Open Food Facts lookups (product + certified alternatives) |
| `assets/` | App icon, Android adaptive icon, splash screen |
| `brand/` | Brand sheet, logo SVG, and the script that draws the icons |
| `app.json` | App name, bundle ID (`com.halko.app`), camera permission text |

## Download the Android app (built automatically)

Every push to `main` builds an installable APK with GitHub Actions (`.github/workflows/build-android.yml`):
**Actions → Build Android app → latest run → Artifacts → Halko-android**.

The newest APK is also saved on the `apk` branch of this repo (one file, replaced on every build).

To make a release with the APK attached: `git tag v1.0.0 && git push --tags` — the APK appears under **Releases**.

This APK is signed with a test key: fine for installing on your own phones and testers' phones, not for Google Play (use `eas build` below for store builds).

## Run it on your phone

1. Install **Node.js** (LTS) from nodejs.org.
2. In this folder: `npm install`
3. Install the build tool and sign in (free Expo account at expo.dev):
   `npm install -g eas-cli` then `eas login`
4. **Android** — build an installable APK in Expo's cloud (no Android Studio needed):
   `eas build -p android --profile preview`
   When it finishes you get a link/QR code; open it on your Android phone to install.
5. **iPhone** — needs an Apple Developer account (paid yearly):
   `eas build -p ios --profile preview` (follow the prompts to register your device).

> Quick preview without building: `npx expo start`, then open the QR code with the **Expo Go** app. Expo Go only runs the newest Expo SDK; if it says the project is incompatible, run `npx expo install expo@latest --fix` first.

## Publish to the stores

- Google Play: `eas build -p android --profile production` then `eas submit -p android`
- App Store: `eas build -p ios --profile production` then `eas submit -p ios`

Both stores require a **privacy policy URL**. Halko stores scan history and settings only on the phone and sends barcodes to Open Food Facts to look products up.

## Change the brand

- Name / bundle ID: `app.json` (`name`, `ios.bundleIdentifier`, `android.package`)
- Colours: `BRAND` and `THEMES` at the top of `App.js`
- Icons: edit `brand/make_assets.py`, run `python3 brand/make_assets.py`, copy the PNGs into `assets/`

## Important

Verdicts are guidance from ingredient lists, not religious rulings or certification. Have the rules in `src/engine.js` reviewed by someone qualified in halal and kashrut before charging for the app. Product data comes from Open Food Facts (open data, ODbL licence — credit them in the app and store listing, as the result screen already does).

## Add a language

Copy the `en` block in `src/i18n.js`, translate it, add the code to `LANGS` (with `rtl: true` for right-to-left scripts), and run `npm test` — it fails until every text is translated.

## Security (v1.6)

- **Premium can't be switched on for free in store builds.** The "Test Premium" switch only exists in test APKs (CI sets `EXPO_PUBLIC_TEST_BUILD=1` on `main`); tagged `v*` releases are built without it. With no RevenueCat key, a store build shows "coming soon" instead of unlocking.
- **Trusted entitlements:** RevenueCat responses are signature-checked; a tampered answer never grants Premium. Premium status is never read from phone storage in store builds.
- **No backups, no plain HTTP:** `allowBackup=false` (allergy lists and history can't be pulled off the phone with adb or cloud backup) and cleartext traffic is blocked.
- **Code shrinking (R8) on** with the keep rules WorkManager needs, plus Hermes bytecode — the app is smaller and harder to read or patch.
- **No accounts, no server:** history, rules and allergies stay on the phone. Only the barcode is sent to Open Food Facts.
- **Your own signing key:** add the secrets `HALKO_UPLOAD_KEYSTORE_BASE64`, `HALKO_UPLOAD_STORE_PASSWORD`, `HALKO_UPLOAD_KEY_ALIAS`, `HALKO_UPLOAD_KEY_PASSWORD` and CI signs with it (and builds a Play Store `.aab` for `v*` tags).

## My rules (v1.4)

Premium users tap **+ Add rule**, search, and pick from 33 ingredients (the 14 EU allergens plus foods like onion, garlic, palm oil, sweeteners, caffeine) or type their own. Matches show as *Contains* or *May contain* above the halal/kosher verdicts. Debated halal/kosher ingredients (E471, gelatine, alcohol flavourings…) can be added the same way and set to Allow or Avoid. Catalogue: `src/personal.js`, tests: `src/personal.test.mjs`.

## Money: ads + Halko Premium (v1.3)

**Free version:** every feature that existed before, unlimited, with ads — a banner at the bottom of home, result and history, and a full-screen ad at most once every 5 scans, shown only when leaving a result (never between scan and verdict). Ads are **non-personalised only** (halal/kosher use can reveal religion, a protected category under GDPR).

**Premium:** no ads · ingredient photos (on-device text reading, works offline) · My rules (allow/avoid debated ingredients) · kosher type (meat / dairy / pareve) · saved products with daily recipe-change checks · shopping list · 4 themes · all certified alternatives.

Until you connect real accounts the app runs safely: **Google test ads** and **test-mode purchases** (Premium unlocks without payment; a "Test Premium" switch appears in Premium & settings).

### 1. AdMob (ads)
1. Create an account at apps.admob.com, add the Android and iOS apps.
2. Put the two **App IDs** in `app.json` → `react-native-google-mobile-ads` plugin (`androidAppId`, `iosAppId`).
3. Create a **Banner** and an **Interstitial** ad unit per platform and paste their IDs into `src/config.js` → `adUnits`.
4. In AdMob → *Blocking controls → Sensitive categories*, block: Alcohol, Gambling, Dating, Sexual & suggestive, plus any other you dislike. Block unwanted advertisers as reports come in.
5. In AdMob → *Privacy & messaging*, create the **GDPR (European regulations) message** and set *Non-personalised ads* for the EEA, UK and Switzerland. The app shows that consent form on first launch.
6. Put your support e-mail in `src/config.js` → `supportEmail` to show the "Report this ad" link.

### 2. RevenueCat + stores (Premium)
1. In **Google Play Console** create: subscription `premium_yearly` (base plan yearly, **7-day free trial** offer), subscription `premium_monthly`, in-app product `premium_lifetime` (one-time), subscription `premium_family_yearly` (7-day trial). Set prices per country there (Play suggests local prices).
2. Same in **App Store Connect** (turn on *Family Sharing* for the family subscription).
3. In **RevenueCat**: add both apps, create the entitlement `premium`, attach all four products, and make an offering with packages **Annual**, **Monthly**, **Lifetime** and a custom package whose id contains `family`.
4. Paste the public SDK keys into `src/config.js` (`revenueCatKeyAndroid`, `revenueCatKeyIos`). Test mode switches off automatically.
5. **Seasonal offers** (Ramadan, Passover, Black Friday): in RevenueCat, give the offering a metadata field `promo_text` (e.g. "Ramadan offer: first year −50%") and attach discounted offers in the stores; the paywall shows the banner automatically. **Win-back offers** for people who cancel are set up in Play Console / App Store Connect.

### Not built yet
- **Offline product packs** (needs a place to host monthly country files).
- **Refer-a-friend** (needs a small server to track invites; store promo codes can be used by hand meanwhile).
- **Alternative app icons** (themes change the app's colours, not the home-screen icon).
