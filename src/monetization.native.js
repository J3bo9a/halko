// Ads (Google AdMob) and Premium purchases (RevenueCat) on Android and iPhone.
import { Platform, View } from 'react-native';
import mobileAds, { AdsConsent, BannerAd, BannerAdSize, InterstitialAd, AdEventType, TestIds } from 'react-native-google-mobile-ads';
import Purchases from 'react-native-purchases';
import { CONFIG } from './config';

const OS = Platform.OS === 'ios' ? 'ios' : 'android';
const unit = (kind, test) => CONFIG.adUnits[OS][kind] || test;
// non-personalised ads only: halal/kosher interest can reveal religion, so no ad profiling
const REQUEST = { requestNonPersonalizedAdsOnly: true };

let adsReady = false;
let consentFormAvailable = false;

// ——— Ads ———
export async function initAds() {
  try {
    const info = await AdsConsent.gatherConsent(); // shows Google's consent form in the EU/UK when required
    consentFormAvailable = info.privacyOptionsRequirementStatus === 'REQUIRED';
    if (!info.canRequestAds) return false;
    await mobileAds().initialize();
    adsReady = true;
    preloadInterstitial();
    return true;
  } catch (e) { return false; }
}
export const canShowPrivacyOptions = () => consentFormAvailable;
export async function showPrivacyOptions() { try { await AdsConsent.showPrivacyOptionsForm(); } catch (e) {} }

export function AdBanner() {
  if (!adsReady) return null;
  return (
    <View style={{ alignItems: 'center', minHeight: 50 }}>
      <BannerAd unitId={unit('banner', TestIds.ADAPTIVE_BANNER)} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} requestOptions={REQUEST} />
    </View>
  );
}

let interstitial = null, interstitialLoaded = false;
function preloadInterstitial() {
  if (!adsReady) return;
  interstitial = InterstitialAd.createForAdRequest(unit('interstitial', TestIds.INTERSTITIAL), REQUEST);
  interstitialLoaded = false;
  interstitial.addAdEventListener(AdEventType.LOADED, () => { interstitialLoaded = true; });
  interstitial.addAdEventListener(AdEventType.CLOSED, () => preloadInterstitial());
  interstitial.addAdEventListener(AdEventType.ERROR, () => { interstitialLoaded = false; });
  interstitial.load();
}
// returns true if an ad was shown
export async function showInterstitial() {
  if (!adsReady || !interstitial || !interstitialLoaded) return false;
  try { await interstitial.show(); return true; } catch (e) { return false; }
}
export function registerInterstitialPreview() {} // only used by the web preview

// ——— Premium purchases ———
const KEY = OS === 'ios' ? CONFIG.revenueCatKeyIos : CONFIG.revenueCatKeyAndroid;
// Free test unlock: only in test builds that have no store key. Never in a store build.
export const TEST_MODE = !KEY && CONFIG.testBuild;
export const PURCHASES_AVAILABLE = !!KEY;
let configured = false;

export async function initPurchases(onChange) {
  if (!KEY) return;
  try {
    // Trusted entitlements: RevenueCat signs its answers, so a proxy or a fake server can't hand out Premium.
    Purchases.configure({ apiKey: KEY, entitlementVerificationMode: Purchases.ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL });
    configured = true;
    Purchases.addCustomerInfoUpdateListener(info => onChange(isActive(info)));
    onChange(isActive(await Purchases.getCustomerInfo()));
  } catch (e) {}
}
// Premium only when the entitlement is active AND its signature didn't fail verification.
const isActive = info => {
  const e = info && info.entitlements && info.entitlements.active && info.entitlements.active[CONFIG.entitlement];
  if (!e || !e.isActive) return false;
  const v = e.verification || (info.entitlements && info.entitlements.verification);
  return v !== Purchases.VERIFICATION_RESULT.FAILED;
};

// Plans: from RevenueCat's current offering when connected, otherwise test plans
export async function getPlans() {
  if (TEST_MODE) return { test: true, promo: null, plans: testPlans() };
  if (!configured) return { test: false, promo: null, plans: [], unavailable: true };
  try {
    const off = (await Purchases.getOfferings()).current;
    if (!off) return { test: false, promo: null, plans: [] };
    const pick = (id, pkg) => pkg ? { id, price: pkg.product.priceString, trial: !!(pkg.product.introPrice && pkg.product.introPrice.price === 0), pkg } : null;
    const family = off.availablePackages.find(p => /family/i.test(p.identifier));
    const plans = [pick('yearly', off.annual), pick('monthly', off.monthly), pick('lifetime', off.lifetime), pick('family', family)].filter(Boolean);
    const promo = off.metadata && (off.metadata.promo_text || off.metadata.promo) || null; // seasonal offers set in RevenueCat
    return { test: false, promo, plans };
  } catch (e) { return { test: false, promo: null, plans: [], error: true }; }
}
function testPlans() {
  const p = CONFIG.fallbackPrices;
  return [{ id: 'yearly', price: p.yearly, trial: true }, { id: 'monthly', price: p.monthly }, { id: 'lifetime', price: p.lifetime }, { id: 'family', price: p.family, trial: true }];
}
// returns 'ok' | 'cancelled' | 'error' | 'test'
export async function buy(plan) {
  if (TEST_MODE) return 'test';
  if (!plan.pkg) return 'error';
  try {
    const r = await Purchases.purchasePackage(plan.pkg);
    return isActive(r.customerInfo) ? 'ok' : 'error';
  } catch (e) { return e && e.userCancelled ? 'cancelled' : 'error'; }
}
// returns true if Premium was found
export async function restore() {
  if (TEST_MODE || !configured) return null;
  try { return isActive(await Purchases.restorePurchases()); } catch (e) { return false; }
}

