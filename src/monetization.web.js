// Web preview stand-ins: grey "Ad" placeholders so the layout can be seen, and test-mode Premium.
import { View, Text, Pressable } from 'react-native';
import { CONFIG } from './config';

let listener = null;
export async function initAds() { return true; }
export const canShowPrivacyOptions = () => false;
export async function showPrivacyOptions() {}

export function AdBanner() {
  return (
    <View style={{ height: 56, marginHorizontal: 16, borderRadius: 8, backgroundColor: '#d9dedc', alignItems: 'center', justifyContent: 'center' }} testID="ad-banner">
      <Text style={{ color: '#5b6766', fontSize: 12, fontWeight: '700' }}>Ad · placeholder (real ads appear in the installed app)</Text>
    </View>
  );
}
export async function showInterstitial() { if (listener) { listener(true); return true; } return false; }
export function registerInterstitialPreview(fn) { listener = fn; }

export const TEST_MODE = true; // the web preview is a demo: Premium can be tried freely
export const PURCHASES_AVAILABLE = false;
export async function initPurchases() {}
export async function getPlans() {
  const p = CONFIG.fallbackPrices;
  return { test: true, promo: null, plans: [{ id: 'yearly', price: p.yearly, trial: true }, { id: 'monthly', price: p.monthly }, { id: 'lifetime', price: p.lifetime }, { id: 'family', price: p.family, trial: true }] };
}
export async function buy() { return 'test'; }
export async function restore() { return null; }
