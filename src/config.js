// ——— Halko money settings ———
// Fill these in when your accounts are ready. While a value is empty, the app uses safe defaults:
//  • AdMob ad units: Google's official TEST ads (never earn money, never get you banned)
//  • RevenueCat keys: in TEST builds only, Premium can be switched on for free to try it.
//    In store builds without a key, Premium simply can't be bought yet (never free).
export const CONFIG = {
  // Set by CI for the test APKs (EXPO_PUBLIC_TEST_BUILD=1). Store builds leave it unset,
  // so the free "Test Premium" switch does not exist in anything you publish.
  testBuild: process.env.EXPO_PUBLIC_TEST_BUILD === '1',

  // RevenueCat (https://app.revenuecat.com) → Project → API keys → public SDK keys
  revenueCatKeyAndroid: '',
  revenueCatKeyIos: '',
  entitlement: 'premium', // the entitlement id you create in RevenueCat

  // AdMob (https://apps.admob.com) → Apps → Ad units. Leave '' to use Google test ads.
  // The AdMob *app* IDs go in app.json under the react-native-google-mobile-ads plugin.
  adUnits: {
    android: { banner: '', interstitial: '' },
    ios: { banner: '', interstitial: '' }
  },
  interstitialEvery: 5, // at most one full-screen ad every N scans, shown after leaving a result

  // Where "Report this ad" sends its e-mail. Leave '' to hide the button.
  supportEmail: '',

  // Prices shown while RevenueCat isn't connected (the stores show the real, local price once it is)
  fallbackPrices: { monthly: '€2.99', yearly: '€19.99', lifetime: '€49.00', family: '€29.99' },
  yearlySavingPercent: 44,
  trialDays: 7
};
