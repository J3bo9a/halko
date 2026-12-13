# Halko — Halal & kosher, in one scan

Android and iPhone app (Expo / React Native). Scan a food barcode, get a halal verdict and a kosher verdict, and see exactly which ingredient decided each one. English and French.

## What's inside

| Path | What it is |
| --- | --- |
| `App.js` | The app: home, camera scanner, result screens |
| `src/engine.js` | Halal & kosher rules (ingredients, E-numbers, certification labels, strict mode) |
| `src/engine.test.js` | 30 rule tests — run `npm test` |
| `src/i18n.js` | All English and French text, plus 6 offline example products |
| `src/api.js` | Open Food Facts lookups (product + certified alternatives) |
| `assets/` | App icon, Android adaptive icon, splash screen |
| `brand/` | Brand sheet, logo SVG, and the script that draws the icons |
| `app.json` | App name, bundle ID (`com.halko.app`), camera permission text |

## Download the Android app (built automatically)

Every push to `main` builds an installable APK with GitHub Actions (`.github/workflows/build-android.yml`):
**Actions → Build Android app → latest run → Artifacts → Halko-android**.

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
