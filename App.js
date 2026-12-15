import { useEffect, useRef, useState, useCallback, useMemo, memo } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Image, Switch, ActivityIndicator, StyleSheet, useColorScheme, Platform, KeyboardAvoidingView, BackHandler, Linking, Animated, Easing } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import { getLocales } from 'expo-localization';
import { useFonts, Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope';
import HK from './src/engine';
import { TXT, LANGS, pickLang, isRTL } from './src/i18n';
import { getProduct, getAlternatives, countryTag } from './src/api';
import { CONFIG } from './src/config';
import { initAds, AdBanner, showInterstitial, registerInterstitialPreview, canShowPrivacyOptions, showPrivacyOptions, initPurchases, getPlans, buy, restore, TEST_MODE } from './src/monetization';
import { OCR_AVAILABLE, photoToText } from './src/ocr';
import { CATALOG, itemName, checkAvoid } from './src/personal';
import { feel } from './src/feel';

SplashScreen.preventAutoHideAsync().catch(() => {});

// ——— Brand ———
const YELLOW = '#ffd84a';
const THEME_COLORS = { teal: '#0f3d3a', ocean: '#0b3c5d', plum: '#4a1942', charcoal: '#22262a' };
const THEMES = {
  light: { name: 'light', bg: '#f3f5f4', card: '#ffffff', ink: '#101418', mute: '#5b6766', line: '#dfe5e3', field: '#f4f6f5',
    ok: '#127a43', okb: '#e3f5ea', no: '#c0262d', nob: '#fde7e7', doubt: '#9a5b00', doubtb: '#fff3d6', certified: '#1f5fbf', certifiedb: '#e6efff', unknown: '#5b6766', unknownb: '#eef1f0' },
  dark: { name: 'dark', bg: '#0c1312', card: '#16201f', ink: '#e9efed', mute: '#9aa8a6', line: '#26322f', field: '#0c1312',
    ok: '#4fd18b', okb: '#123326', no: '#ff7a7f', nob: '#3a1719', doubt: '#ffc35c', doubtb: '#3a2c10', certified: '#8ab4ff', certifiedb: '#15233d', unknown: '#9aa8a6', unknownb: '#1c2725' }
};
const MAX_HISTORY = 200;
const MAX_SAVED = 300;

const store = {
  async get(k, d) { try { const v = await AsyncStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  async set(k, v) { try { await AsyncStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

// accent-insensitive matching so flagged words can be highlighted as printed on the pack
const FOLD = { a: '[aàâä]', e: '[eéèêë]', i: '[iîï]', o: '[oôöœ]', u: '[uùûü]', c: '[cç]' };
const fuzzy = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[aeiouc]/g, ch => FOLD[ch]).replace(/ /g, '\\s*');
function segments(raw, words) {
  const pats = [...new Set(words.filter(w => w && w.length > 2))].sort((a, b) => b.length - a.length).map(fuzzy);
  if (!pats.length) return [{ t: raw }];
  const whole = new RegExp('^(' + pats.join('|') + ')$', 'i');
  return raw.split(new RegExp('(' + pats.join('|') + ')', 'gi')).filter(Boolean).map(t => ({ t, m: whole.test(t) }));
}
function rawWord(raw, w) {
  if (!raw || !w) return w;
  const m = raw.match(new RegExp(fuzzy(w), 'i'));
  return m ? m[0] : w;
}
function ingText(p, lang) {
  if (!p) return '';
  const own = p.ingredients_text || p['ingredients_text_' + lang] || p.ingredients_text_fr || p.ingredients_text_en;
  if (own) return own;
  const k = Object.keys(p).find(k => k.startsWith('ingredients_text_') && p[k]);
  return k ? p[k] : '';
}
function productName(p, lang, t) {
  if (!p) return '';
  if (p.code === 'typed') return t.typed;
  const k = Object.keys(p).find(k => k.startsWith('product_name_') && p[k]);
  return p['product_name_' + lang] || p.product_name || p.product_name_fr || p.product_name_en || (k && p[k]) || p.code;
}
const isLocal = p => /^(typed|demo)/.test((p && p.code) || '');
// keep only what is needed to re-check a product offline
const snapshot = p => {
  const keep = {};
  for (const [k, v] of Object.entries(p)) if (/^(code|brands|product_name.*|ingredients_text.*|ingredients_tags|traces_tags|allergens_tags|additives_tags|labels_tags|categories_tags|image_front_small_url|manufacturing_places.*|emb_codes_tags)$/.test(k) && v) keep[k] = v;
  return keep;
};
function analyze(p, strict, lang, overrides) {
  return HK.analyze({ ...p, ingredients_text: ingText(p, lang) }, { strict, lang: lang === 'fr' ? 'fr' : 'en', overrides });
}
function reasonText(t, r) {
  return (t.reasons[r.id] || r.why) + (r.traces ? ' ' + t.traces : '') + (r.flavour ? ' ' + t.inFlavour : '') + (r.custom ? ' · ' + t.rules : '');
}
// a fingerprint of the recipe, to notice when a saved product changes its ingredients
function recipeHash(p) {
  const s = HK.norm(ingText(p, 'fr') + '|' + (p.additives_tags || []).join(',')).replace(/[^a-z0-9]/g, '');
  let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return s ? String(h) : '';
}
// Where the product was made: the manufacturing place, or the country of the packaging plant from its EMB code
const EMB = { fr: 'FR', de: 'DE', es: 'ES', it: 'IT', nl: 'NL', be: 'BE', pt: 'PT', pl: 'PL', at: 'AT', ch: 'CH', uk: 'GB', gb: 'GB', ie: 'IE', lu: 'LU', dk: 'DK', se: 'SE', fi: 'FI', cz: 'CZ', sk: 'SK', hu: 'HU', ro: 'RO', bg: 'BG', el: 'GR', gr: 'GR', hr: 'HR', si: 'SI', lt: 'LT', lv: 'LV', ee: 'EE', cy: 'CY', mt: 'MT', no: 'NO', tr: 'TR', ma: 'MA' };
const flag = cc => String.fromCodePoint(...[...cc].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
function countryName(cc, lang) {
  try { if (typeof Intl !== 'undefined' && Intl.DisplayNames) return new Intl.DisplayNames([lang], { type: 'region' }).of(cc); } catch (e) {}
  return cc;
}
function madeIn(p, t, lang) {
  if (!p) return null;
  if (p.manufacturing_places && String(p.manufacturing_places).trim()) return { label: t.madeIn, value: String(p.manufacturing_places).trim() };
  const tag = (p.emb_codes_tags || []).find(x => /^(emb[- ]|[a-z]{2}-)/.test(x));
  if (!tag) return null;
  const cc = /^emb/.test(tag) ? 'FR' : EMB[tag.slice(0, 2)];
  return cc ? { label: t.packedIn, value: `${flag(cc)} ${countryName(cc, lang)}` } : null;
}
function dateLabel(ts, t, lang) {
  const d = new Date(ts), now = new Date();
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff === 0) return t.today;
  if (diff === 1) return t.yesterday;
  try { return d.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }); }
  catch (e) { return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; }
}
const timeLabel = ts => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function App() {
  return <SafeAreaProvider><Main /></SafeAreaProvider>;
}

function Main() {
  const [fontsLoaded, fontError] = useFonts({ Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold });
  const fontsDone = fontsLoaded || !!fontError; // never stay stuck on the splash if fonts fail to load
  const scheme = useColorScheme();
  const C = THEMES[scheme === 'dark' ? 'dark' : 'light'];
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState('en');
  const [strict, setStrict] = useState(false);
  const [history, setHistory] = useState([]);
  const [saved, setSaved] = useState([]);
  const [list, setList] = useState([]);
  const [rules, setRules] = useState({});
  const [avoid, setAvoid] = useState([]);
  const [intro, setIntro] = useState(true);
  const [theme, setTheme] = useState('teal');
  const [premium, setPremium] = useState(false);
  const [scans, setScans] = useState(0);
  const [nudgeOff, setNudgeOff] = useState(false);
  const [adNudge, setAdNudge] = useState(false);
  const [webAd, setWebAd] = useState(false);
  const [toast, setToast] = useState(null);
  const [screen, setScreen] = useState('home');
  const [returnTo, setReturnTo] = useState('home');
  const [product, setProduct] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const lastAdAt = useRef(0);
  const t = TXT[lang];
  const rtl = isRTL(lang);
  const brand = THEME_COLORS[premium ? theme : 'teal'] || THEME_COLORS.teal;
  const s = useMemo(() => makeStyles(C, rtl, !!fontsLoaded, brand), [C, rtl, fontsLoaded, brand]);
  const overrides = premium ? rules : undefined;
  const avoidList = premium ? avoid : [];

  useEffect(() => {
    (async () => {
      let device = 'en';
      try { device = pickLang((getLocales()[0] || {}).languageCode); } catch (e) {}
      setLang(pickLang(await store.get('hk-lang', device)));
      setStrict(await store.get('hk-strict', false));
      const h = await store.get('hk-hist', []);
      setHistory(Array.isArray(h) ? h.map(x => ({ ts: x.ts || Date.now(), ...x })) : []);
      setSaved(await store.get('hk-saved', []));
      setList(await store.get('hk-list', []));
      setRules(await store.get('hk-rules', {}));
      setAvoid(await store.get('hk-avoid', []));
      setTheme(await store.get('hk-theme', 'teal'));
      setScans(await store.get('hk-scans', 0));
      setNudgeOff(await store.get('hk-nudge20', false));
      if (TEST_MODE) setPremium(await store.get('hk-premium-test', false));
      setReady(true);
    })();
    initPurchases(active => setPremium(active));
    registerInterstitialPreview(() => setWebAd(true));
  }, []);
  useEffect(() => { if (fontsDone && ready) SplashScreen.hideAsync().catch(() => {}); }, [fontsDone, ready]);
  // ads only for free users; Google's consent form appears first where the law requires it
  const adsStarted = useRef(false);
  useEffect(() => { if (ready && !premium && !adsStarted.current) { adsStarted.current = true; initAds(); } }, [ready, premium]);

  const flash = useCallback(m => { setToast(m); setTimeout(() => setToast(null), 2600); }, []);
  const go = useCallback((to, from) => { if (from) setReturnTo(from); setScreen(to); }, []);
  const needPremium = useCallback((fn, from) => (premium ? fn() : go('paywall', from || screen)), [premium, go, screen]);

  // full-screen ad: at most once every N scans, only when leaving a result (never between scan and verdict)
  const leaveResult = useCallback(async to => {
    setScreen(to);
    if (premium || scans === 0 || scans % CONFIG.interstitialEvery !== 0 || lastAdAt.current === scans) return;
    lastAdAt.current = scans;
    if (await showInterstitial()) setAdNudge(true);
  }, [premium, scans]);

  // Android hardware back button: step back inside the app instead of closing it
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (webAd) { setWebAd(false); return true; }
      if (screen === 'home') return false;
      if (screen === 'result') leaveResult(returnTo === 'history' || returnTo === 'saved' ? returnTo : 'home');
      else if (screen === 'loading') return true;
      else if (screen === 'rules' || (screen === 'language' && returnTo === 'settings')) setScreen('settings');
      else if (screen === 'paywall') setScreen(['result', 'settings', 'saved', 'rules', 'photo'].includes(returnTo) ? returnTo : 'home');
      else setScreen('home');
      return true;
    });
    return () => sub.remove();
  }, [screen, returnTo, leaveResult, webAd]);

  const changeLang = l => { setLang(l); store.set('hk-lang', l); };
  const changeStrict = v => { setStrict(v); store.set('hk-strict', v); };
  const changeTheme = v => { setTheme(v); store.set('hk-theme', v); };
  const changeRules = v => { setRules(v); store.set('hk-rules', v); };
  const changeAvoid = v => { setAvoid(v); store.set('hk-avoid', v); };
  const changePremiumTest = v => { if (!TEST_MODE) return; setPremium(v); store.set('hk-premium-test', v); };

  const saveHistory = useCallback(next => { store.set('hk-hist', next); return next; }, []);
  const removeHistory = useCallback(code => setHistory(h => saveHistory(h.filter(x => x.code !== code))), [saveHistory]);
  const clearHistory = useCallback(() => setHistory(() => saveHistory([])), [saveHistory]);
  const persistSaved = useCallback(next => { store.set('hk-saved', next); return next; }, []);
  const toggleSaved = useCallback(p => setSaved(cur => persistSaved(cur.some(x => x.code === p.code)
    ? cur.filter(x => x.code !== p.code)
    : [{ code: p.code, ts: Date.now(), product: snapshot(p), hash: recipeHash(p), changed: false }, ...cur].slice(0, MAX_SAVED))), [persistSaved]);
  const markSeen = useCallback(code => setSaved(cur => cur.some(x => x.code === code && x.changed) ? persistSaved(cur.map(x => x.code === code ? { ...x, changed: false } : x)) : cur), [persistSaved]);
  const persistList = useCallback(next => { store.set('hk-list', next); return next; }, []);
  const addToList = useCallback((text, code) => setList(cur => persistList([...cur, { id: String(Date.now()) + Math.random().toString(36).slice(2, 6), text, code: code || null, done: false }])), [persistList]);

  const show = useCallback((p, from = 'home') => {
    setProduct(p); setReturnTo(from); setScreen('result'); setMsg(null);
    if (!/^demo/.test(p.code || '')) setScans(n => { store.set('hk-scans', n + 1); return n + 1; });
    if (!isLocal(p)) {
      setHistory(h => saveHistory([{ code: p.code, ts: Date.now(), product: snapshot(p) }, ...h.filter(x => x.code !== p.code)].slice(0, MAX_HISTORY)));
      markSeen(p.code);
    }
  }, [saveHistory, markSeen]);

  const lookup = useCallback(async (raw, from = 'home') => {
    const code = String(raw || '').replace(/\D/g, '');
    if (code.length < 8 || code.length > 14) { setScreen('home'); return setMsg({ err: true, k: 'badCode' }); }
    setBusy(true); setMsg(null); setScreen('loading');
    try {
      const p = await getProduct(code);
      if (!p) { setScreen('home'); setMsg({ err: true, k: 'notFound', photo: true }); }
      else show(p, from);
    } catch (e) {
      // offline: fall back to a copy saved in history or saved products, if there is one
      const copy = [...saved, ...history].find(x => x.code === code && x.product);
      if (copy) show({ ...copy.product, code }, from);
      else { setScreen('home'); setMsg({ err: true, k: 'netErr', photo: true }); }
    }
    setBusy(false);
  }, [show, history, saved]);

  // Recipe-change alerts (Premium): once a day, re-check saved products against Open Food Facts
  useEffect(() => {
    if (!ready || !premium || !saved.length) return;
    (async () => {
      const last = await store.get('hk-recipe-check', 0);
      if (Date.now() - last < 24 * 3600 * 1000) return;
      await store.set('hk-recipe-check', Date.now());
      const updates = {};
      for (const item of saved.slice(0, 60)) {
        try {
          const p = await getProduct(item.code);
          if (!p) continue;
          const h = recipeHash(p);
          if (h && item.hash && h !== item.hash) updates[item.code] = { product: snapshot(p), hash: h, changed: true };
          else if (h && !item.hash) updates[item.code] = { hash: h };
        } catch (e) { break; } // offline: try again tomorrow
      }
      if (Object.keys(updates).length) setSaved(cur => persistSaved(cur.map(x => updates[x.code] ? { ...x, ...updates[x.code] } : x)));
    })();
  }, [ready, premium, saved.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fontsDone || !ready) return null;
  const introEl = intro ? <Intro s={s} onDone={() => setIntro(false)} /> : null;
  const ctx = { C, s, t, lang, rtl, brand, strict, overrides, avoid, avoidList, changeAvoid, premium, theme, rules, scans, nudgeOff, adNudge, saved, list,
    changeLang, changeStrict, changeTheme, changeRules, changePremiumTest, setPremium, setNudgeOff, setAdNudge, flash,
    history, removeHistory, clearHistory, toggleSaved, setSaved, persistSaved, setList, persistList, addToList,
    lookup, show, msg, busy, go, setScreen, needPremium, leaveResult, product, returnTo };
  return (
    <View style={{ flex: 1, backgroundColor: screen === 'scan' ? '#000' : C.bg, direction: rtl ? 'rtl' : 'ltr' }}>
      <StatusBar style={['home', 'scan', 'paywall'].includes(screen) || C.name === 'dark' ? 'light' : 'dark'} />
      <Screen key={screen === 'result' && product ? 'result-' + product.code : screen} bg={screen === 'scan' ? '#000' : C.bg}>
        {screen === 'home' && <Home {...ctx} />}
        {screen === 'scan' && <Scanner {...ctx} />}
        {screen === 'loading' && <Loading {...ctx} onBack={() => setScreen('home')} />}
        {screen === 'result' && product && <Result {...ctx} />}
        {screen === 'history' && <History {...ctx} />}
        {screen === 'language' && <LanguagePicker {...ctx} />}
        {screen === 'paywall' && <Paywall {...ctx} />}
        {screen === 'photo' && <Photo {...ctx} />}
        {screen === 'saved' && <Saved {...ctx} />}
        {screen === 'rules' && <Rules {...ctx} />}
        {screen === 'settings' && <Settings {...ctx} />}
      </Screen>
      {toast && <Toast s={s} text={toast} />}
      {introEl}
      {webAd && <WebAdOverlay s={s} t={t} onClose={() => setWebAd(false)} />}
    </View>
  );
}

// ——— Shared bits ———
// Every button: a soft press-in scale (and an optional haptic tap)
const ND = Platform.OS !== 'web';
function Press({ style, onPressIn, onPressOut, onPress, haptic, scaleTo = 0.97, disabled, ...rest }) {
  const v = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const to = x => Animated.spring(v, { toValue: x, useNativeDriver: ND, speed: 50, bounciness: x === 1 ? 6 : 0 }).start();
  const st = typeof style === 'function' ? style({ pressed }) : style;
  return (
    <Animated.View style={[flatOuter(st), { transform: [{ scale: v }] }]}>
      <Pressable {...rest} disabled={disabled} style={flatInner(st)}
        onPress={onPress ? e => { if (haptic) feel.tap(); onPress(e); } : undefined}
        onPressIn={e => { setPressed(true); if (!disabled) to(scaleTo); onPressIn && onPressIn(e); }}
        onPressOut={e => { setPressed(false); to(1); onPressOut && onPressOut(e); }} />
    </Animated.View>
  );
}
// layout props go on the animated wrapper, everything else on the button itself
const OUTER = ['position', 'top', 'bottom', 'left', 'right', 'start', 'end', 'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'marginStart', 'marginEnd', 'zIndex', 'width', 'minWidth', 'maxWidth'];
const flatOuter = st => { const f = StyleSheet.flatten(st) || {}; const o = {}; for (const k of OUTER) if (f[k] !== undefined) o[k] = f[k]; return o; };
const flatInner = st => {
  const f = { ...(StyleSheet.flatten(st) || {}) };
  for (const k of OUTER) delete f[k];
  if (f.flex !== undefined || f.width !== undefined) f.flexGrow = 1;
  return f;
};
// Screens slide up and fade in
function Screen({ children, bg }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start(); }, [v]);
  return <Animated.View style={{ flex: 1, backgroundColor: bg, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>{children}</Animated.View>;
}
// Things that appear one after another (verdict cards)
function Rise({ delay = 0, children, style }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 320, delay, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start(); }, [v, delay]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] }) }] }]}>{children}</Animated.View>;
}
function Toast({ s, text }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { v.setValue(0); Animated.spring(v, { toValue: 1, useNativeDriver: ND, speed: 18, bounciness: 8 }).start(); }, [text, v]);
  return (
    <Animated.View style={[s.toast, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]} pointerEvents="none" testID="toast">
      <Text style={s.toastTxt}>{text}</Text>
    </Animated.View>
  );
}
// Opening animation: picks up exactly where the native splash (yellow corners on teal) leaves off,
// pops the check mark in, shows the name, then the logo zooms toward you and reveals the app.
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);      // gentle settle, no bounce
const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
function Intro({ s, onDone }) {
  const pop = useRef(new Animated.Value(0)).current;    // check mark + logo appear
  const word = useRef(new Animated.Value(0)).current;   // "halko" below
  const zoom = useRef(new Animated.Value(0)).current;   // zoom-through + fade out
  useEffect(() => {
    const seq = Animated.sequence([
      Animated.delay(150),
      Animated.parallel([
        Animated.timing(pop, { toValue: 1, duration: 560, easing: EASE_OUT, useNativeDriver: ND }),
        Animated.timing(word, { toValue: 1, duration: 560, delay: 200, easing: EASE_OUT, useNativeDriver: ND })
      ]),
      Animated.delay(380),
      Animated.timing(zoom, { toValue: 1, duration: 760, easing: EASE_IN_OUT, useNativeDriver: ND })
    ]);
    const tick = setTimeout(() => feel.tap(), 320);
    seq.start(() => onDone());
    return () => { clearTimeout(tick); seq.stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const logoScale = Animated.multiply(
    pop.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
    zoom.interpolate({ inputRange: [0, 1], outputRange: [1, 5] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.intro, { opacity: zoom.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 1, 0] }) }]} testID="intro" pointerEvents="none">
      {/* same picture and size as the native splash, so the hand-off is invisible */}
      <Animated.Image source={require('./assets/splash-icon.png')} style={[s.introSplash, { opacity: pop.interpolate({ inputRange: [0, 0.75], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
      <Animated.Image source={require('./assets/logo.png')} style={[s.introLogo, { opacity: pop.interpolate({ inputRange: [0, 0.55], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: logoScale }] }]} />
      <Animated.Text style={[s.introWord, { opacity: Animated.multiply(word, zoom.interpolate({ inputRange: [0, 0.35], outputRange: [1, 0], extrapolate: 'clamp' })), transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>halko</Animated.Text>
    </Animated.View>
  );
}

// Loading placeholder shaped like the result page
function Loading({ C, s, t, rtl, onBack }) {
  const insets = useSafeAreaInsets();
  const v = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 650, useNativeDriver: ND }), Animated.timing(v, { toValue: 0.45, duration: 650, useNativeDriver: ND })]));
    a.start(); return () => a.stop();
  }, [v]);
  const B = ({ w, h, r = 10, style }) => <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: C.line }, style]} />;
  return (
    <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 20 }} testID="loading">
      <TopBar s={s} t={t} rtl={rtl} onBack={onBack} />
      <Animated.View style={{ opacity: v }}>
        <View style={[s.prod, { marginTop: 4 }]}>
          <B w={76} h={76} r={18} />
          <View style={{ flex: 1, gap: 10 }}><B w="80%" h={20} /><B w="50%" h={14} /></View>
        </View>
        {[0, 1].map(i => <View key={i} style={[s.verdict, { borderColor: C.line, backgroundColor: C.card, height: 132 }]}><B w={46} h={46} r={23} /><B w="60%" h={18} style={{ marginTop: 14 }} /></View>)}
      </Animated.View>
      <Text style={[s.sub, { textAlign: 'center', marginTop: 6 }]} accessibilityLiveRegion="polite">{t.loading}</Text>
    </View>
  );
}

function TopBar({ s, t, rtl, onBack, right }) {
  return (
    <View style={s.topBar}>
      <Press onPress={onBack} style={s.backBtn} accessibilityRole="button" accessibilityLabel={t.back} testID="back" hitSlop={8}>
        <Text style={s.backTxt}>{rtl ? '›' : '‹'} {t.back}</Text>
      </Press>
      {right}
    </View>
  );
}
const MARK = { no: '✕', doubt: '?', ok: '✓', certified: '✓', unknown: '–' };
function Dot({ C, s, status, label }) {
  return <View style={[s.dot, { backgroundColor: C[status] || C.mute }]}><Text style={s.dotTxt}>{(MARK[status] || '–') + ' ' + label}</Text></View>;
}
function Badge({ s, t }) { return <View style={s.pBadge}><Text style={s.pBadgeTxt}>{t.premiumBadge}</Text></View>; }
function ScanGlyph({ size = 22, height, color = '#101418', w = 3 }) {
  const a = Math.min(size, height || size) * 0.36;
  const corner = pos => <View style={[{ position: 'absolute', width: a, height: a, borderColor: color }, pos]} />;
  return (
    <View style={{ width: size, height: height || size, direction: 'ltr' }}>
      {corner({ top: 0, left: 0, borderTopWidth: w, borderLeftWidth: w, borderTopLeftRadius: 4 })}
      {corner({ top: 0, right: 0, borderTopWidth: w, borderRightWidth: w, borderTopRightRadius: 4 })}
      {corner({ bottom: 0, left: 0, borderBottomWidth: w, borderLeftWidth: w, borderBottomLeftRadius: 4 })}
      {corner({ bottom: 0, right: 0, borderBottomWidth: w, borderRightWidth: w, borderBottomRightRadius: 4 })}
    </View>
  );
}
function BannerSlot({ s, t, premium }) {
  if (premium) return null;
  const report = () => Linking.openURL(`mailto:${CONFIG.supportEmail}?subject=${encodeURIComponent('Halko — ad report')}&body=${encodeURIComponent('Describe the ad (what it showed, when):\n')}`).catch(() => {});
  return (
    <View style={{ marginTop: 18 }}>
      <AdBanner />
      {CONFIG.supportEmail ? <Press onPress={report} accessibilityRole="button" style={{ alignSelf: 'center', padding: 8 }} testID="report-ad"><Text style={s.smallLink}>{t.reportAd}</Text></Press> : null}
    </View>
  );
}
function WebAdOverlay({ s, t, onClose }) {
  return (
    <View style={s.adOverlay} testID="interstitial">
      <Text style={{ color: '#fff', fontSize: 16, textAlign: 'center' }}>Ad · placeholder{'\n'}(a full-screen ad appears here in the installed app)</Text>
      <Press onPress={onClose} style={s.adClose} accessibilityRole="button" accessibilityLabel={t.close} testID="interstitial-close"><Text style={{ color: '#fff', fontSize: 18, fontWeight: '400' }}>✕</Text></Press>
    </View>
  );
}
function HistoryRow({ C, s, t, lang, strict, overrides, avoidList, item, onOpen, onDelete, showTime }) {
  const p = item.product;
  const r = useMemo(() => (p ? analyze(p, strict, lang, overrides) : null), [p, strict, lang, overrides]);
  const h = r ? r.halal.status : item.h || 'unknown', k = r ? r.kosher.status : item.k || 'unknown';
  const name = p ? productName(p, lang, t) : item.name || item.code;
  const hits = useMemo(() => (p && avoidList && avoidList.length ? checkAvoid(p, ingText(p, lang), avoidList) : []), [p, lang, avoidList]);
  const avoidHit = hits.some(x => x.level === 'contains') ? 'no' : hits.length ? 'doubt' : null;
  return (
    <View style={s.histRow}>
      <Press style={s.histMain} onPress={onOpen} accessibilityRole="button" testID={'hist-' + item.code}>
        {p && p.image_front_small_url ? <Image source={{ uri: p.image_front_small_url }} style={s.thumb} resizeMode="contain" /> : <View style={[s.thumb, s.thumbEmpty]}><Text style={s.thumbLetter}>{(name || '?').trim().charAt(0).toUpperCase()}</Text></View>}
        <View style={{ flex: 1 }}>
          <Text style={s.histName} numberOfLines={1}>{name}</Text>
          <Text style={s.sub} numberOfLines={1}>{[p && p.brands, showTime ? timeLabel(item.ts) : null].filter(Boolean).join(' · ')}</Text>
          <View style={s.dots}>
            <Dot C={C} s={s} status={h} label={t.halal} /><Dot C={C} s={s} status={k} label={t.kosher} />
            {avoidHit ? <View style={[s.dot, { backgroundColor: C[avoidHit] }]}><Text style={s.dotTxt}>⚠ {t.avoidTag}</Text></View> : null}
            {item.changed ? <View style={[s.dot, { backgroundColor: YELLOW }]}><Text style={[s.dotTxt, { color: '#101418' }]}>{t.changed}</Text></View> : null}
          </View>
        </View>
      </Press>
      {onDelete && <Press onPress={onDelete} style={s.delBtn} accessibilityRole="button" accessibilityLabel={t.delete + ' ' + name} testID={'del-' + item.code} hitSlop={6}><Text style={s.delTxt}>✕</Text></Press>}
    </View>
  );
}
function Nudge({ s, t, text, onGo, onClose, testID }) {
  return (
    <View style={s.nudge} testID={testID}>
      <Text style={s.nudgeTxt}>{text}</Text>
      <View style={[s.row, { marginTop: 10 }]}>
        <Press onPress={onGo} style={s.nudgeBtn} accessibilityRole="button"><Text style={s.nudgeBtnTxt}>{t.getPremium}</Text></Press>
        <Press onPress={onClose} style={s.nudgeGhost} accessibilityRole="button"><Text style={s.nudgeGhostTxt}>{t.dismiss}</Text></Press>
      </View>
    </View>
  );
}

// ——— Home ———
function Home(props) {
  const { C, s, t, lang, rtl, brand, strict, overrides, avoidList, premium, changeStrict, history, saved, scans, nudgeOff, setNudgeOff, adNudge, setAdNudge, lookup, show, msg, busy, go, needPremium } = props;
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [ing, setIng] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const current = LANGS.find(l => l.code === lang);
  const changed = premium ? saved.filter(x => x.changed).length : 0;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
        <View style={[s.hero, { paddingTop: insets.top + 14 }]} testID="hero">
          <View style={s.heroGlowA} pointerEvents="none" /><View style={s.heroGlowB} pointerEvents="none" />
          <View style={s.heroTop}>
            <View style={s.brandRow}>
              <Image source={require('./assets/logo.png')} style={s.logo} />
              <Text style={s.word} accessibilityRole="header">halko</Text>
              {premium ? <Badge s={s} t={t} /> : null}
            </View>
            <View style={s.heroBtns}>
              <Press onPress={() => go('history', 'home')} style={s.pill} accessibilityRole="button" testID="history-btn" accessibilityLabel={t.history}><Text style={s.pillTxt}>{t.history}</Text></Press>
              <Press onPress={() => go('settings', 'home')} style={s.iconBtn} accessibilityRole="button" testID="settings-btn" accessibilityLabel={t.settings} hitSlop={4}>
                <Image source={require('./assets/gear.png')} style={s.iconImg} />
              </Press>
            </View>
          </View>
          <Text style={s.tagline}>{t.tagline}</Text>
          <Text style={s.taglineSub}>{t.heroSub}</Text>
          <Press haptic style={s.scanBtn} onPress={() => go('scan', 'home')} accessibilityRole="button" testID="scan-btn">
            <ScanGlyph />
            <Text style={s.scanTxt}>{t.scan}</Text>
          </Press>
          <View style={[s.row, { marginTop: 10 }]}>
            <Press style={s.heroAlt} onPress={() => needPremium(() => go('photo', 'home'), 'home')} accessibilityRole="button" testID="photo-btn">
              <Text style={s.heroAltTxt} numberOfLines={2}>{t.photo}</Text>{!premium ? <Badge s={s} t={t} /> : null}
            </Press>
            <Press style={s.heroAlt} onPress={() => needPremium(() => go('saved', 'home'), 'home')} accessibilityRole="button" testID="saved-btn">
              <Text style={s.heroAltTxt} numberOfLines={2}>{t.saved}</Text>{!premium ? <Badge s={s} t={t} /> : null}
            </Press>
          </View>
        </View>

        <View style={s.body}>
          {changed > 0 && (
            <Press onPress={() => go('saved', 'home')} style={[s.nudge, { backgroundColor: YELLOW }]} accessibilityRole="button" testID="changed-banner">
              <Text style={[s.nudgeTxt, { color: '#101418' }]}>{t.changedBanner(changed)} ›</Text>
            </Press>
          )}
          {!premium && adNudge && <Nudge s={s} t={t} text={t.removeAds} onGo={() => { setAdNudge(false); go('paywall', 'home'); }} onClose={() => setAdNudge(false)} testID="ad-nudge" />}
          {!premium && !adNudge && scans >= 20 && !nudgeOff && <Nudge s={s} t={t} text={t.nudge20} onGo={() => go('paywall', 'home')} onClose={() => { setNudgeOff(true); store.set('hk-nudge20', true); }} testID="nudge20" />}

          <View style={s.card}>
            <Text style={s.label}>{t.code}</Text>
            <View style={s.row}>
              <TextInput value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="3017620422003" placeholderTextColor={C.mute}
                style={[s.input, { flex: 1, minWidth: 0, textAlign: rtl ? 'right' : 'left' }]} onSubmitEditing={() => lookup(code)} returnKeyType="search" testID="code-input" accessibilityLabel={t.code} />
              <Press haptic style={s.btnDark} onPress={() => lookup(code)} accessibilityRole="button" testID="check-btn" disabled={busy}>
                {busy ? <ActivityIndicator color={C.bg} /> : <Text style={s.btnDarkTxt}>{t.check}</Text>}
              </Press>
            </View>
            {msg && <Text style={[s.msg, msg.err && { color: C.no }]} accessibilityLiveRegion="polite" testID="msg">{t[msg.k]}</Text>}
            {msg && msg.photo && (
              <Press onPress={() => needPremium(() => go('photo', 'home'), 'home')} style={[s.btn, { marginTop: 10, flexDirection: 'row', gap: 8 }]} accessibilityRole="button" testID="notfound-photo">
                <Text style={s.btnTxt}>{t.notFoundPhoto}</Text>{!premium ? <Badge s={s} t={t} /> : null}
              </Press>
            )}
            <Press onPress={() => setPasteOpen(o => !o)} style={s.disclose} accessibilityRole="button" accessibilityState={{ expanded: pasteOpen }} testID="paste-toggle">
              <Text style={s.discloseTxt}>{t.paste}  {pasteOpen ? '−' : '+'}</Text>
            </Press>
            {pasteOpen && <>
              <TextInput value={ing} onChangeText={setIng} multiline placeholder={t.pastePh} placeholderTextColor={C.mute} style={[s.input, s.area]} testID="ing-input" />
              <Press style={[s.btn, { marginTop: 8 }]} onPress={() => ing.trim() && show({ code: 'typed', ingredients_text: ing.trim() })} accessibilityRole="button" testID="ing-btn">
                <Text style={s.btnTxt}>{t.checkIng}</Text>
              </Press>
            </>}
          </View>

          {!premium && (
            <Press onPress={() => go('paywall', 'home')} style={[s.premiumCard]} accessibilityRole="button" testID="premium-card">
              <View style={{ flex: 1 }}>
                <Text style={s.premiumCardTitle}>{t.premiumTitle}</Text>
                <Text style={s.premiumCardSub}>{t.premiumSub}</Text>
              </View>
              <Text style={s.premiumCardGo}>{rtl ? '‹' : '›'}</Text>
            </Press>
          )}

          {history.length > 0 && <>
            <View style={s.sectionRow}>
              <Text style={[s.section, { marginTop: 0, marginBottom: 0 }]}>{t.recent}</Text>
              <Press onPress={() => go('history', 'home')} accessibilityRole="button" testID="see-all" hitSlop={8}><Text style={s.link}>{t.seeAll} ({history.length})</Text></Press>
            </View>
            <View style={{ gap: 8 }}>
              {history.slice(0, 3).map(x => (
                <HistoryRow key={x.code} C={C} s={s} t={t} lang={lang} strict={strict} overrides={overrides} avoidList={avoidList} item={x}
                  onOpen={() => (x.product ? show({ ...x.product, code: x.code }) : lookup(x.code))} />
              ))}
            </View>
          </>}

          <View style={{ height: 20 }} />
          <BannerSlot s={s} t={t} premium={premium} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ——— History page ———
const FILTERS = ['all', 'noH', 'noK', 'doubt', 'ok'];
function History({ C, s, t, lang, rtl, strict, overrides, avoidList, premium, history, removeHistory, clearHistory, show, lookup, setScreen }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [confirm, setConfirm] = useState(false);
  const rows = useMemo(() => history.map(x => {
    const r = x.product ? analyze(x.product, strict, lang, overrides) : null;
    return { x, h: r ? r.halal.status : x.h || 'unknown', k: r ? r.kosher.status : x.k || 'unknown',
      name: x.product ? productName(x.product, lang, t) : x.name || x.code, brand: (x.product && x.product.brands) || '' };
  }), [history, strict, lang, t, overrides]);
  const shown = rows.filter(r => {
    const needle = q.trim().toLowerCase();
    if (needle && !(`${r.name} ${r.brand} ${r.x.code}`.toLowerCase().includes(needle))) return false;
    if (filter === 'noH') return r.h === 'no';
    if (filter === 'noK') return r.k === 'no';
    if (filter === 'doubt') return r.h === 'doubt' || r.k === 'doubt';
    if (filter === 'ok') return ['ok', 'certified'].includes(r.h) && ['ok', 'certified'].includes(r.k);
    return true;
  });
  const groups = [];
  for (const r of shown) {
    const label = dateLabel(r.x.ts, t, lang);
    if (!groups.length || groups[groups.length - 1].label !== label) groups.push({ label, items: [] });
    groups[groups.length - 1].items.push(r);
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled">
        <TopBar s={s} t={t} rtl={rtl} onBack={() => setScreen('home')} right={history.length ? (
          <Press onPress={() => setConfirm(true)} style={s.ghostBtn} accessibilityRole="button" testID="clear-all"><Text style={[s.ghostTxt, { color: C.no }]}>{t.clearAll}</Text></Press>) : null} />
        <Text style={s.pageTitle} accessibilityRole="header">{t.history}</Text>
        <Text style={[s.sub, { marginBottom: 12 }]}>{t.scans(history.length)}</Text>
        {history.length === 0 ? (
          <View style={[s.card, s.empty]}><ScanGlyph size={48} color={C.mute} w={4} /><Text style={[s.sub, { textAlign: 'center', marginTop: 14 }]}>{t.histEmpty}</Text></View>
        ) : <>
          <TextInput value={q} onChangeText={setQ} placeholder={t.search} placeholderTextColor={C.mute} style={[s.input, { marginBottom: 10 }]} testID="hist-search" accessibilityLabel={t.search} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingEnd: 16 }} style={{ marginBottom: 6, flexGrow: 0 }}>
            {FILTERS.map(f => (
              <Press key={f} onPress={() => setFilter(f)} style={[s.chip, filter === f && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: filter === f }} testID={'filter-' + f}>
                <Text style={[s.chipTxt, filter === f && s.chipTxtOn]}>{t.filters[f]}</Text>
              </Press>
            ))}
          </ScrollView>
          {!shown.length && <Text style={[s.sub, { marginTop: 18 }]} testID="no-match">{t.histNoMatch}</Text>}
          {groups.map(g => (
            <View key={g.label}>
              <Text style={s.groupLabel}>{g.label}</Text>
              <View style={{ gap: 8 }}>
                {g.items.map(({ x }) => (
                  <HistoryRow key={x.code} C={C} s={s} t={t} lang={lang} strict={strict} overrides={overrides} avoidList={avoidList} item={x} showTime
                    onOpen={() => (x.product ? show({ ...x.product, code: x.code }, 'history') : lookup(x.code, 'history'))}
                    onDelete={() => removeHistory(x.code)} />
                ))}
              </View>
            </View>
          ))}
        </>}
        <BannerSlot s={s} t={t} premium={premium} />
      </ScrollView>
      {confirm && (
        <View style={s.overlay} testID="confirm">
          <View style={s.dialog}>
            <Text style={s.h3}>{t.clearAll}</Text>
            <Text style={[s.sub, { marginVertical: 10 }]}>{t.clearConfirm}</Text>
            <View style={[s.row, { justifyContent: 'flex-end' }]}>
              <Press onPress={() => setConfirm(false)} style={s.btn} accessibilityRole="button" testID="confirm-cancel"><Text style={s.btnTxt}>{t.cancel}</Text></Press>
              <Press onPress={() => { clearHistory(); setConfirm(false); }} style={[s.btn, { backgroundColor: C.no, borderColor: C.no }]} accessibilityRole="button" testID="confirm-delete"><Text style={[s.btnTxt, { color: '#fff' }]}>{t.delete}</Text></Press>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

// ——— Language picker ———
function LanguagePicker({ s, t, lang, rtl, changeLang, setScreen, returnTo }) {
  const insets = useSafeAreaInsets();
  const back = () => setScreen(returnTo === 'settings' ? 'settings' : 'home');
  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }}>
      <TopBar s={s} t={t} rtl={rtl} onBack={back} />
      <Text style={s.pageTitle} accessibilityRole="header">{t.language}</Text>
      <View style={[s.card, { padding: 0, marginTop: 12 }]}>
        {LANGS.map((l, i) => (
          <Press key={l.code} onPress={() => { changeLang(l.code); back(); }} style={[s.langRow, i > 0 && s.langSep]}
            accessibilityRole="radio" accessibilityState={{ selected: lang === l.code }} testID={'lang-' + l.code}>
            <Text style={[s.langName, { writingDirection: l.rtl ? 'rtl' : 'ltr' }]}>{l.name}</Text>
            {lang === l.code ? <Text style={s.langCheck}>✓</Text> : null}
          </Press>
        ))}
      </View>
    </ScrollView>
  );
}

// ——— Camera scanner ———
function Scanner({ t, brand, lookup, setScreen }) {
  const insets = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const done = useRef(false);
  const onScan = ({ data }) => {
    if (done.current || !data) return;
    done.current = true;
    feel.success();
    lookup(data);
  };
  const line = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(line, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.quad), useNativeDriver: ND }),
      Animated.timing(line, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.quad), useNativeDriver: ND })]));
    a.start(); return () => a.stop();
  }, [line]);
  const close = (
    <Press onPress={() => setScreen('home')} style={[sc.round, { top: insets.top + 10, left: 16 }]} accessibilityRole="button" accessibilityLabel={t.close} testID="scan-close">
      <Text style={sc.roundTxt}>✕</Text>
    </Press>
  );
  if (!perm) return <View style={sc.full} />;
  if (!perm.granted) return (
    <View style={[sc.full, sc.center, { padding: 28, backgroundColor: brand }]}>
      <ScanGlyph size={64} color={YELLOW} w={6} />
      <Text style={sc.ask}>{perm.canAskAgain ? t.camAsk : t.camDenied}</Text>
      {perm.canAskAgain
        ? <Press style={sc.allow} onPress={requestPerm} accessibilityRole="button" testID="cam-allow"><Text style={sc.allowTxt}>{t.camAllow}</Text></Press>
        : <Press style={sc.allow} onPress={() => Linking.openSettings().catch(() => {})} accessibilityRole="button"><Text style={sc.allowTxt}>{t.openSettings}</Text></Press>}
      {close}
    </View>
  );
  return (
    <View style={sc.full}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={onScan} />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={[sc.dim, { flex: 1 }]} />
        <View style={{ flexDirection: 'row', height: FRAME_H }}>
          <View style={[sc.dim, { flex: 1 }]} />
          <View style={{ width: FRAME_W, height: FRAME_H }}>
            <ScanGlyph size={FRAME_W} height={FRAME_H} color={YELLOW} w={5} />
            <Animated.View style={[sc.line, { transform: [{ translateY: line.interpolate({ inputRange: [0, 1], outputRange: [14, FRAME_H - 16] }) }] }]} />
          </View>
          <View style={[sc.dim, { flex: 1 }]} />
        </View>
        <View style={[sc.dim, { flex: 1.15, alignItems: 'center' }]}><Text style={sc.aim}>{t.aim}</Text></View>
      </View>
      {close}
      <Press onPress={() => setTorch(v => !v)} style={[sc.round, sc.torch, { bottom: insets.bottom + 28 }, torch && { backgroundColor: YELLOW }]}
        accessibilityRole="switch" accessibilityState={{ checked: torch }} accessibilityLabel={t.torch} testID="torch">
        <Text style={[sc.torchTxt, torch && { color: '#101418' }]}>{t.torch}</Text>
      </Press>
    </View>
  );
}
const FRAME_W = 280, FRAME_H = 176;
const sc = StyleSheet.create({
  dim: { backgroundColor: 'rgba(0,0,0,.52)' },
  line: { position: 'absolute', left: 18, right: 18, height: 2, borderRadius: 1, backgroundColor: YELLOW, shadowColor: YELLOW, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
  full: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  aim: { color: '#fff', fontWeight: '600', fontSize: 16, marginTop: 26, textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 6, textAlign: 'center', paddingHorizontal: 20 },
  round: { position: 'absolute', minWidth: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,.55)', alignItems: 'center', justifyContent: 'center' },
  roundTxt: { color: '#fff', fontSize: 18 },
  torch: { alignSelf: 'center', paddingHorizontal: 22, height: 50, borderRadius: 25 },
  torchTxt: { color: '#fff', fontWeight: '600', fontSize: 15 },
  ask: { color: '#fff', fontWeight: '600', fontSize: 18, textAlign: 'center', marginVertical: 22, lineHeight: 26 },
  allow: { backgroundColor: YELLOW, borderRadius: 14, paddingHorizontal: 22, minHeight: 52, justifyContent: 'center' },
  allowTxt: { fontWeight: '700', fontSize: 16, color: '#101418' }
});

// ——— Result ———
function Result(props) {
  const { C, s, t, lang, rtl, strict, overrides, avoidList, premium, product: p, leaveResult, lookup, go, returnTo, saved, list, toggleSaved, addToList, needPremium, flash } = props;
  const insets = useSafeAreaInsets();
  const r = useMemo(() => analyze(p, strict, lang, overrides), [p, strict, lang, overrides]);
  const raw = useMemo(() => ingText(p, lang), [p, lang]);
  const hits = useMemo(() => checkAvoid(p, raw, avoidList), [p, raw, avoidList]);
  // one haptic as the verdict lands: worst of halal / kosher / avoid list
  useEffect(() => {
    const all = [r.halal.status, r.kosher.status];
    if (all.includes('no') || hits.some(x => x.level === 'contains')) feel.error();
    else if (all.includes('doubt') || hits.length) feel.warn();
    else if (all.some(x => x === 'ok' || x === 'certified')) feel.success();
  }, [p.code]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = [...r.halal.reasons, ...r.kosher.reasons].filter(x => x.level > 0).map(x => x.word).concat(hits.map(x => x.word));
  const meta = [p.brands, !isLocal(p) ? p.code : '', /^demo/.test(p.code || '') ? t.sample : ''].filter(Boolean).join(' · ');
  const origin = madeIn(p, t, lang);
  const [alts, setAlts] = useState(null);
  const [altErr, setAltErr] = useState(false);
  const altLabel = ['no', 'doubt'].includes(r.halal.status) ? 'en:halal' : 'en:kosher';
  const needAlt = ['no', 'doubt'].some(x => r.halal.status === x || r.kosher.status === x) && (p.categories_tags || []).length && !isLocal(p);
  const isSaved = saved.some(x => x.code === p.code);
  const name = productName(p, lang, t);
  const inList = list.some(x => (p.code && !isLocal(p) && x.code === p.code) || x.text === name);
  const back = returnTo === 'history' || returnTo === 'saved' ? returnTo : 'home';
  useEffect(() => { setAlts(null); setAltErr(false); }, [p.code]);
  const loadAlts = async () => {
    setAlts('loading'); setAltErr(false);
    let region = null;
    try { region = (getLocales()[0] || {}).regionCode; } catch (e) {}
    try { setAlts(await getAlternatives(p.categories_tags.slice(-1)[0], altLabel, p.code, countryTag(region))); } catch (e) { setAlts(null); setAltErr(true); }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }}>
      <TopBar s={s} t={t} rtl={rtl} onBack={() => leaveResult(back)} right={
        <Press onPress={() => leaveResult('scan')} style={s.againBtn} accessibilityRole="button" testID="scan-again"><ScanGlyph size={16} w={2.5} /><Text style={s.againTxt}>{t.scanAgain}</Text></Press>} />

      <View style={s.prod}>
        {p.image_front_small_url
          ? <View style={s.prodTile}><Image source={{ uri: p.image_front_small_url }} style={s.prodImg} resizeMode="contain" /></View>
          : <View style={[s.prodTile, s.prodTileEmpty]}><Text style={s.prodLetter}>{(name || '?').trim().charAt(0).toUpperCase()}</Text></View>}
        <View style={{ flex: 1 }}>
          <Text style={s.prodName} testID="prod-name">{name}</Text>
          {meta ? <Text style={s.sub}>{meta}</Text> : null}
          {origin ? <Text style={s.origin} testID="made-in">{origin.label}: <Text style={s.strong}>{origin.value}</Text></Text> : null}
        </View>
      </View>

      {!/^demo/.test(p.code || '') ? (
        <View style={[s.row, { marginBottom: 12 }]}>
          {!isLocal(p) && (
            <Press onPress={() => needPremium(() => { toggleSaved(p); flash(isSaved ? t.delete : t.savedDone); }, 'result')} style={[s.actBtn, isSaved && s.actOn]} accessibilityRole="button" accessibilityState={{ selected: isSaved }} testID="save-btn">
              <Text style={[s.actTxt, isSaved && s.actTxtOn]}>{isSaved ? '★ ' + t.savedDone : '☆ ' + t.save}</Text>{!premium ? <Badge s={s} t={t} /> : null}
            </Press>
          )}
          <Press onPress={() => needPremium(() => { if (!inList) { addToList(name, isLocal(p) ? null : p.code); flash(t.inList); } }, 'result')} style={[s.actBtn, inList && s.actOn]} accessibilityRole="button" testID="list-btn">
            <Text style={[s.actTxt, inList && s.actTxtOn]}>{inList ? '✓ ' + t.inList : '+ ' + t.addToList}</Text>{!premium ? <Badge s={s} t={t} /> : null}
          </Press>
        </View>
      ) : null}

      {avoidList.length > 0 && <Rise><AvoidCard C={C} s={s} t={t} lang={lang} raw={raw} hits={hits} /></Rise>}
      <Rise delay={60}><Verdict C={C} s={s} t={t} k="h" v={r.halal} raw={raw} /></Rise>
      <Rise delay={140}><Verdict C={C} s={s} t={t} k="k" v={r.kosher} raw={raw} kosherType={r.kosherType} premium={premium} onLocked={() => go('paywall', 'result')} /></Rise>

      <View style={[s.card, { marginTop: 12 }]}>
        <Text style={s.h3}>{t.ingr}</Text>
        {raw ? <Text style={s.ingr} testID="ingr">{segments(raw, words).map((g, i) => g.m
          ? <Text key={i} style={s.mark}>{g.t}</Text> : <Text key={i}>{g.t}</Text>)}</Text>
          : <Text style={s.sub}>{t.noIngr}</Text>}
      </View>

      {needAlt ? <View style={{ marginTop: 12 }}>
        {alts === null && <Press style={s.btn} onPress={loadAlts} accessibilityRole="button" testID="alt-btn"><Text style={s.btnTxt}>{t.alt}</Text></Press>}
        {alts === 'loading' && <ActivityIndicator color={C.ink} />}
        {altErr && <Text style={[s.msg, { color: C.no }]}>{t.netErr}</Text>}
        {Array.isArray(alts) && <>
          <Text style={s.section}>{t.altTitle} · {altLabel === 'en:halal' ? t.halal : t.kosher}</Text>
          {alts.length ? <View style={{ gap: 8 }}>{alts.slice(0, premium ? 6 : 1).map(x => (
            <Press key={x.code} style={s.altRow} onPress={() => lookup(x.code)} accessibilityRole="button" testID={'alt-' + x.code}>
              <Text style={s.histName} numberOfLines={1}>{x.product_name}{x.brands ? ` · ${x.brands}` : ''}</Text>
              <Text style={[s.btnTxt, { color: C.mute }]}>{rtl ? '‹' : '›'}</Text>
            </Press>
          ))}
            {!premium && alts.length > 1 && (
              <Press onPress={() => go('paywall', 'result')} style={[s.altRow, { justifyContent: 'center', gap: 8 }]} accessibilityRole="button" testID="alts-more">
                <Text style={[s.btnTxt]}>+{alts.length - 1}</Text><Badge s={s} t={t} />
              </Press>
            )}
          </View> : <Text style={s.sub}>{t.altNone}</Text>}
        </>}
      </View> : null}

      <Text style={[s.sub, { marginTop: 18, fontSize: 13 }]}>{t.disclaimer}</Text>
      <BannerSlot s={s} t={t} premium={premium} />
    </ScrollView>
  );
}

function AvoidCard({ C, s, t, lang, raw, hits }) {
  const bad = hits.some(x => x.level === 'contains');
  if (!hits.length) return <Text style={[s.avoidOk, { color: C.ok }]} testID="avoid-ok">✓ {t.avoidOk}</Text>;
  const st = bad ? 'no' : 'doubt';
  return (
    <View style={[s.verdict, { borderColor: C[st], backgroundColor: C[st + 'b'] }]} testID="avoid-card">
      <View style={s.vHead}>
        <View style={[s.vIcon, { backgroundColor: C[st] }]}><Text style={s.vIconTxt}>!</Text></View>
        <View style={{ flex: 1 }}><Text style={s.vLabel}>{t.avoidTitle}</Text><Text style={[s.vStatus, { color: C[st], fontSize: 19, lineHeight: 26 }]}>{bad ? t.contains : t.mayContain}</Text></View>
      </View>
      {hits.map((x, i) => (
        <View key={i} style={[s.reason, i === 0 && { borderTopWidth: 0 }]}>
          <View style={[s.badge, { backgroundColor: x.level === 'contains' ? C.no : C.doubt }]}><Text style={s.badgeTxt}>{x.level === 'contains' ? '✕' : '?'}</Text></View>
          <Text style={s.reasonTxt}><Text style={s.strong}>{x.level === 'contains' ? t.contains : t.mayContain}: {itemName(x.item, lang)}</Text>{x.word && HK.norm(rawWord(raw, x.word)) !== HK.norm(itemName(x.item, lang)) ? ' — ' + rawWord(raw, x.word) : ''}</Text>
        </View>
      ))}
      <Text style={[s.sub, { marginTop: 6, fontSize: 12 }]}>{t.avoidWarn}</Text>
    </View>
  );
}

function Verdict({ C, s, t, k, v, raw, kosherType, premium, onLocked }) {
  const label = k === 'h' ? t.halal : t.kosher;
  const st = (k === 'k' && t.stK[v.status]) || t.st[v.status];
  const color = C[v.status], bg = C[v.status + 'b'];
  const flagged = v.reasons.filter(x => x.level > 0);
  const hint = v.status === 'certified' ? t.hintCert : v.status === 'unknown' ? t.hintUnknown : !flagged.length ? t.hintOk[k] : null;
  return (
    <View style={[s.verdict, { borderColor: color, backgroundColor: bg }]} testID={'verdict-' + k}>
      <View style={s.vHead}>
        <View style={[s.vIcon, { backgroundColor: color }]}><Text style={s.vIconTxt}>{MARK[v.status] || '–'}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.vLabel}>{label}</Text>
          <Text style={[s.vStatus, { color }]}>{st}</Text>
        </View>
      </View>
      {hint && <Text style={s.sub}>{hint}</Text>}
      {k === 'k' && kosherType && kosherType !== 'unknown' ? (premium
        ? <Text style={s.kType} testID="kosher-type">{t.kType}: <Text style={s.strong}>{t.kTypes[kosherType]}</Text></Text>
        : <Press onPress={onLocked} style={s.kLocked} accessibilityRole="button" testID="kosher-type-locked"><Text style={s.kLockedTxt}>🔒 {t.kLocked}</Text></Press>) : null}
      {v.status !== 'unknown' && v.reasons.map((x, i) => (
        <View key={i} style={s.reason}>
          <View style={[s.badge, { backgroundColor: x.level === 2 ? C.no : x.level === 1 ? C.doubt : C.ok }]}>
            <Text style={s.badgeTxt}>{x.level === 2 ? '✕' : x.level === 1 ? '?' : '✓'}</Text>
          </View>
          <Text style={s.reasonTxt}>{x.word ? <Text style={s.strong}>{rawWord(raw, x.word)} — </Text> : null}{reasonText(t, x)}</Text>
        </View>
      ))}
    </View>
  );
}

// ——— Paywall ———
const PLAN_ORDER = ['yearly', 'monthly', 'lifetime', 'family'];
function Paywall({ C, s, t, brand, premium, setPremium, changePremiumTest, setScreen, returnTo, flash }) {
  const insets = useSafeAreaInsets();
  const [info, setInfo] = useState(null);
  const [sel, setSel] = useState('yearly');
  const [working, setWorking] = useState(false);
  useEffect(() => { getPlans().then(setInfo); }, []);
  const back = () => setScreen(['result', 'settings', 'saved', 'rules', 'photo'].includes(returnTo) ? returnTo : 'home');
  const plans = info ? [...info.plans].sort((a, b) => PLAN_ORDER.indexOf(a.id) - PLAN_ORDER.indexOf(b.id)) : [];
  const plan = plans.find(p => p.id === sel) || plans[0];
  const sub = p => p.id === 'yearly' ? `${t.perYear} · ${t.saveP(CONFIG.yearlySavingPercent)}` : p.id === 'monthly' ? t.perMonth : p.id === 'lifetime' ? t.once : t.familySub;
  const purchase = async () => {
    if (!plan) return;
    setWorking(true);
    const res = await buy(plan);
    setWorking(false);
    if (res === 'ok') { setPremium(true); flash(t.welcome); back(); }
    else if (res === 'test') { changePremiumTest(true); flash(t.welcome); back(); }
    else if (res === 'error') flash(t.buyErr);
  };
  const doRestore = async () => {
    setWorking(true); const r = await restore(); setWorking(false);
    if (r) { setPremium(true); flash(t.restored); back(); } else flash(t.nothingRestore);
  };
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}>
      <View style={[s.payHero, { paddingTop: insets.top + 10 }]}>
        <Press onPress={back} style={s.payClose} accessibilityRole="button" accessibilityLabel={t.close} testID="paywall-close"><Text style={{ color: '#fff', fontSize: 20, fontWeight: '400' }}>✕</Text></Press>
        <Text style={s.payTitle} accessibilityRole="header">{t.premiumTitle}</Text>
        <Text style={s.paySub}>{premium ? t.premiumActive : t.premiumSub}</Text>
      </View>
      <View style={s.body}>
        {info && info.test && <Text style={s.testMode} testID="test-mode">{t.testMode}</Text>}
        {info && info.unavailable && !premium && <Text style={s.testMode} testID="soon">{t.soon}</Text>}
        {info && info.promo ? <View style={[s.nudge, { backgroundColor: YELLOW }]}><Text style={[s.nudgeTxt, { color: '#101418' }]}>{info.promo}</Text></View> : null}
        <View style={[s.card, { gap: 10 }]}>
          {Object.keys(t.benefits).map(k => <Text key={k} style={s.benefit}><Text style={{ color: C.ok }}>✓  </Text>{t.benefits[k]}</Text>)}
        </View>
        {!premium && <>
          {!info && <ActivityIndicator color={C.ink} style={{ marginTop: 20 }} />}
          <View style={{ gap: 10, marginTop: 14 }} accessibilityRole="radiogroup">
            {plans.map(p => (
              <Press key={p.id} onPress={() => { feel.select(); setSel(p.id); }} style={[s.plan, sel === p.id && { borderColor: brand, borderWidth: 2.5 }]} accessibilityRole="radio" accessibilityState={{ selected: sel === p.id }} testID={'plan-' + p.id}>
                <View style={[s.radio, sel === p.id && { borderColor: brand }]}>{sel === p.id ? <View style={[s.radioDot, { backgroundColor: brand }]} /> : null}</View>
                <View style={{ flex: 1 }}>
                  <Text style={s.planName}>{t.plans[p.id]}{p.trial ? <Text style={s.planTrial}>  {t.trial(CONFIG.trialDays)}</Text> : null}</Text>
                  <Text style={s.sub}>{sub(p)}</Text>
                </View>
                <Text style={s.planPrice}>{p.price}</Text>
              </Press>
            ))}
          </View>
          {!(info && info.unavailable) && <Press haptic onPress={purchase} disabled={working || !plan} style={[s.scanBtn, { marginTop: 16 }]} accessibilityRole="button" testID="buy-btn">
            {working ? <ActivityIndicator color="#101418" /> : <Text style={s.scanTxt}>{plan && plan.trial ? t.ctaTrial : t.cta}</Text>}
          </Press>}
          <Press onPress={doRestore} style={{ alignSelf: 'center', padding: 12 }} accessibilityRole="button" testID="restore-btn"><Text style={s.link}>{t.restore}</Text></Press>
          <Text style={[s.sub, { fontSize: 12, textAlign: 'center' }]}>{t.cancelAnytime}</Text>
        </>}
      </View>
    </ScrollView>
  );
}

// ——— Photo of ingredients (Premium) ———
function Photo({ C, s, t, rtl, show, setScreen }) {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState({ busy: false, text: '', err: null });
  const run = async src => {
    setState({ busy: true, text: '', err: null });
    const r = await photoToText(src);
    if (r.text) setState({ busy: false, text: r.text, err: null });
    else setState({ busy: false, text: '', err: r.error === 'cancelled' ? null : r.error === 'permission' ? t.photoPerm : r.error === 'unsupported' ? t.photoWeb : t.readFail });
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled">
        <TopBar s={s} t={t} rtl={rtl} onBack={() => setScreen('home')} />
        <Text style={s.pageTitle} accessibilityRole="header">{t.photoTitle}</Text>
        <Text style={[s.sub, { marginTop: 6, marginBottom: 14 }]}>{t.photoHelp}</Text>
        {!OCR_AVAILABLE && <Text style={s.testMode} testID="photo-web">{t.photoWeb}</Text>}
        <Press onPress={() => run('camera')} disabled={state.busy || !OCR_AVAILABLE} style={[s.scanBtn, !OCR_AVAILABLE && { opacity: 0.5 }]} accessibilityRole="button" testID="take-photo">
          <ScanGlyph /><Text style={s.scanTxt}>{t.takePhoto}</Text>
        </Press>
        <Press onPress={() => run('library')} disabled={state.busy || !OCR_AVAILABLE} style={[s.btn, { marginTop: 10 }, !OCR_AVAILABLE && { opacity: 0.5 }]} accessibilityRole="button" testID="from-gallery">
          <Text style={s.btnTxt}>{t.fromGallery}</Text>
        </Press>
        {state.busy && <View style={[s.row, { marginTop: 16, alignItems: 'center' }]}><ActivityIndicator color={C.ink} /><Text style={s.msg}>{t.reading}</Text></View>}
        {state.err && <Text style={[s.msg, { color: C.no }]} testID="photo-err">{state.err}</Text>}
        {state.text ? <View style={[s.card, { marginTop: 16 }]}>
          <Text style={s.label}>{t.readCheck}</Text>
          <TextInput value={state.text} onChangeText={v => setState(x => ({ ...x, text: v }))} multiline style={[s.input, s.area, { minHeight: 160 }]} testID="photo-text" />
          <Press style={[s.btn, { marginTop: 10 }]} onPress={() => state.text.trim() && show({ code: 'typed', ingredients_text: state.text.trim() })} accessibilityRole="button" testID="photo-check">
            <Text style={s.btnTxt}>{t.checkIng}</Text>
          </Press>
        </View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ——— Saved products & shopping list (Premium) ———
function Saved(props) {
  const { C, s, t, lang, rtl, strict, overrides, avoidList, saved, setSaved, persistSaved, list, setList, persistList, addToList, show, setScreen } = props;
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('saved');
  const [item, setItem] = useState('');
  const add = () => { if (item.trim()) { addToList(item.trim()); setItem(''); } };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled">
        <TopBar s={s} t={t} rtl={rtl} onBack={() => setScreen('home')} />
        <Text style={s.pageTitle} accessibilityRole="header">{t.saved}</Text>
        <View style={[s.seg, { marginVertical: 12 }]}>
          {['saved', 'list'].map(k => (
            <Press key={k} onPress={() => setTab(k)} style={[s.segBtn, tab === k && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} testID={'tab-' + k}>
              <Text style={[s.segTxt, tab === k && s.segTxtOn]}>{k === 'saved' ? `${t.savedDone} (${saved.length})` : `${t.list} (${list.filter(x => !x.done).length})`}</Text>
            </Press>
          ))}
        </View>
        {tab === 'saved' ? (saved.length ? <View style={{ gap: 8 }}>
          {saved.map(x => <HistoryRow key={x.code} C={C} s={s} t={t} lang={lang} strict={strict} overrides={overrides} avoidList={avoidList} item={x}
            onOpen={() => show({ ...x.product, code: x.code }, 'saved')} onDelete={() => setSaved(cur => persistSaved(cur.filter(y => y.code !== x.code)))} />)}
        </View> : <Text style={s.sub} testID="saved-empty">{t.savedEmpty}</Text>) : <>
          <View style={s.row}>
            <TextInput value={item} onChangeText={setItem} placeholder={t.listPh} placeholderTextColor={C.mute} style={[s.input, { flex: 1 }]} onSubmitEditing={add} returnKeyType="done" testID="list-input" />
            <Press onPress={add} style={s.btn} accessibilityRole="button" testID="list-add"><Text style={s.btnTxt}>{t.add}</Text></Press>
          </View>
          {!list.length && <Text style={[s.sub, { marginTop: 14 }]} testID="list-empty">{t.listEmpty}</Text>}
          <View style={{ gap: 8, marginTop: 12 }}>
            {list.map(x => (
              <View key={x.id} style={s.histRow}>
                <Press onPress={() => setList(cur => persistList(cur.map(y => y.id === x.id ? { ...y, done: !y.done } : y)))} style={[s.histMain, { minHeight: 52 }]} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} testID={'li-' + x.text}>
                  <View style={[s.check, x.done && { backgroundColor: C.ok, borderColor: C.ok }]}>{x.done ? <Text style={{ color: '#fff' }}>✓</Text> : null}</View>
                  <Text style={[s.histName, x.done && { textDecorationLine: 'line-through', color: C.mute }]}>{x.text}</Text>
                </Press>
                <Press onPress={() => setList(cur => persistList(cur.filter(y => y.id !== x.id)))} style={s.delBtn} accessibilityRole="button" accessibilityLabel={t.delete}><Text style={s.delTxt}>✕</Text></Press>
              </View>
            ))}
          </View>
          {list.some(x => x.done) && <Press onPress={() => setList(cur => persistList(cur.filter(y => !y.done)))} style={{ alignSelf: 'flex-start', paddingVertical: 12 }} accessibilityRole="button" testID="clear-checked"><Text style={s.link}>{t.clearChecked}</Text></Press>}
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ——— My rules (Premium): start empty, add with + and search ———
const CHOICES = ['default', 'ok', 'no'];
function Rules({ C, s, t, lang, rtl, brand, rules, changeRules, avoid, changeAvoid, setScreen }) {
  const insets = useSafeAreaInsets();
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const set = (id, key, v) => {
    const next = { ...rules, [id]: { ...(rules[id] || {}) } };
    if (v === 'default') delete next[id][key]; else next[id][key] = v;
    changeRules(next);
  };
  const removeDebated = id => { const next = { ...rules }; delete next[id]; changeRules(next); };
  const label = v => (v === 'ok' ? t.ruleAllow : v === 'no' ? t.ruleAvoid : t.ruleDefault);
  const debatedIds = Object.keys(rules).filter(id => HK.DEBATED.includes(id));
  const nothing = !avoid.length && !debatedIds.length;

  if (picking) {
    const needle = HK.norm(q).trim();
    const match = (...names) => !needle || names.some(n => HK.norm(n || '').includes(needle));
    const taken = new Set(avoid.map(a => a.id));
    const groups = [
      { title: t.catAllergy, items: CATALOG.filter(x => x.group === 'allergen' && !taken.has(x.id) && match(itemName(x, lang), itemName(x, 'en'), x.id)).map(x => ({ key: x.id, name: itemName(x, lang), add: () => changeAvoid([...avoid, { id: x.id }]) })) },
      { title: t.catFood, items: CATALOG.filter(x => x.group === 'food' && !taken.has(x.id) && match(itemName(x, lang), itemName(x, 'en'), x.id)).map(x => ({ key: x.id, name: itemName(x, lang), add: () => changeAvoid([...avoid, { id: x.id }]) })) },
      { title: t.catDebated, items: HK.DEBATED.filter(id => !rules[id] && match(t.reasons[id], TXT.en.reasons[id], id)).map(id => ({ key: id, name: t.reasons[id], add: () => changeRules({ ...rules, [id]: { h: 'no', k: 'no' } }) })) }
    ].filter(g => g.items.length);
    const exact = q.trim().length >= 2 && !CATALOG.some(x => HK.norm(itemName(x, lang)) === needle) && !avoid.some(a => a.label && HK.norm(a.label) === needle);
    const addCustom = () => { const label = q.trim(); changeAvoid([...avoid, { id: 'custom:' + HK.norm(label).replace(/\s+/g, '-'), label }]); setQ(''); setPicking(false); };
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled">
          <TopBar s={s} t={t} rtl={rtl} onBack={() => { setPicking(false); setQ(''); }} right={
            <Press onPress={() => { setPicking(false); setQ(''); }} style={s.ghostBtn} accessibilityRole="button" testID="picker-done"><Text style={s.ghostTxt}>{t.done}</Text></Press>} />
          <Text style={s.pageTitle} accessibilityRole="header">{t.addRule}</Text>
          <TextInput value={q} onChangeText={setQ} placeholder={t.searchIngr} placeholderTextColor={C.mute} autoFocus style={[s.input, { marginTop: 12 }]} testID="rule-search" accessibilityLabel={t.searchIngr} returnKeyType="done" onSubmitEditing={() => exact && addCustom()} />
          {exact && (
            <Press onPress={addCustom} style={[s.pickRow, { marginTop: 12, borderColor: brand }]} accessibilityRole="button" testID="add-custom">
              <Text style={[s.pickPlus, { color: brand }]}>+</Text>
              <View style={{ flex: 1 }}><Text style={s.histName}>{t.addCustom(q.trim())}</Text><Text style={s.sub}>{t.customNote}</Text></View>
            </Press>
          )}
          {groups.map(g => (
            <View key={g.title}>
              <Text style={s.groupLabel}>{g.title}</Text>
              <View style={{ gap: 6 }}>
                {g.items.map(it => (
                  <Press key={it.key} onPress={() => { it.add(); setQ(''); }} style={s.pickRow} accessibilityRole="button" testID={'pick-' + it.key}>
                    <Text style={[s.pickPlus, { color: brand }]}>+</Text><Text style={[s.histName, { flex: 1 }]}>{it.name}</Text>
                  </Press>
                ))}
              </View>
            </View>
          ))}
          {!groups.length && !exact && <Text style={[s.sub, { marginTop: 16 }]} testID="no-results">{t.noResults}</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }}>
      <TopBar s={s} t={t} rtl={rtl} onBack={() => setScreen('settings')} right={!nothing ? (
        <Press onPress={() => { changeRules({}); changeAvoid([]); }} style={s.ghostBtn} accessibilityRole="button" testID="rules-reset"><Text style={[s.ghostTxt, { color: C.no }]}>{t.resetRules}</Text></Press>) : null} />
      <Text style={s.pageTitle} accessibilityRole="header">{t.rules}</Text>
      <Text style={[s.sub, { marginTop: 6, marginBottom: 14 }]}>{t.rulesSub}</Text>
      <Press onPress={() => setPicking(true)} style={({ pressed }) => [s.scanBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button" testID="add-rule">
        <Text style={[s.scanTxt, { fontSize: 24, lineHeight: 26 }]}>+</Text><Text style={s.scanTxt}>{t.addRule}</Text>
      </Press>
      {nothing && <Text style={[s.sub, { marginTop: 18, textAlign: 'center' }]} testID="rules-empty">{t.rulesEmpty}</Text>}

      {avoid.length > 0 && <>
        <Text style={s.section}>{t.avoidSection}</Text>
        <View style={{ gap: 8 }}>
          {avoid.map(a => {
            const item = a.label ? a : CATALOG.find(x => x.id === a.id);
            if (!item) return null;
            return (
              <View key={a.id} style={s.histRow} testID={'avoid-' + a.id}>
                <View style={[s.histMain, { minHeight: 52 }]}>
                  <View style={[s.badge, { backgroundColor: C.no }]}><Text style={s.badgeTxt}>✕</Text></View>
                  <View style={{ flex: 1 }}><Text style={s.histName}>{a.label || itemName(item, lang)}</Text>{a.label ? <Text style={s.sub}>{t.customNote}</Text> : null}</View>
                </View>
                <Press onPress={() => changeAvoid(avoid.filter(x => x.id !== a.id))} style={s.delBtn} accessibilityRole="button" accessibilityLabel={t.remove} testID={'remove-' + a.id}><Text style={s.delTxt}>✕</Text></Press>
              </View>
            );
          })}
        </View>
      </>}

      {debatedIds.length > 0 && <>
        <Text style={s.section}>{t.debatedSection}</Text>
        <View style={{ gap: 10 }}>
          {debatedIds.map(id => (
            <View key={id} style={s.card} testID={'rule-' + id}>
              <View style={[s.row, { alignItems: 'flex-start' }]}>
                <Text style={[s.h3, { flex: 1, marginBottom: 8 }]}>{t.reasons[id]}</Text>
                <Press onPress={() => removeDebated(id)} style={[s.delBtn, { marginTop: -10 }]} accessibilityRole="button" accessibilityLabel={t.remove} testID={'remove-' + id}><Text style={s.delTxt}>✕</Text></Press>
              </View>
              {['h', 'k'].map(key => {
                const cur = (rules[id] && rules[id][key]) || 'default';
                return (
                  <View key={key} style={s.ruleRow}>
                    <Text style={[s.sub, { width: 70 }]}>{key === 'h' ? t.halal : t.kosher}</Text>
                    <View style={[s.seg, { flex: 1 }]}>
                      {CHOICES.map(v => (
                        <Press key={v} onPress={() => set(id, key, v)} style={[s.segBtn, cur === v && { backgroundColor: v === 'no' ? C.no : v === 'ok' ? C.ok : brand }]}
                          accessibilityRole="radio" accessibilityState={{ selected: cur === v }} testID={`rule-${id}-${key}-${v}`}>
                          <Text style={[s.segTxt, cur === v && { color: '#fff' }]} numberOfLines={1}>{label(v)}</Text>
                        </Press>
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </>}
    </ScrollView>
  );
}

// ——— Premium & settings ———
function Settings({ C, s, t, rtl, lang, brand, strict, changeStrict, premium, theme, changeTheme, changePremiumTest, setPremium, go, setScreen, flash, needPremium }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const doRestore = async () => { setBusy(true); const r = await restore(); setBusy(false); if (r) { setPremium(true); flash(t.restored); } else flash(t.nothingRestore); };
  const current = LANGS.find(l => l.code === lang);
  const chev = <Text style={[s.sub, { fontSize: 20 }]}>{rtl ? '‹' : '›'}</Text>;
  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 20 }}>
      <TopBar s={s} t={t} rtl={rtl} onBack={() => setScreen('home')} />
      <Text style={s.pageTitle} accessibilityRole="header">{t.settings}</Text>

      <Text style={s.groupLabel}>{t.general}</Text>
      <View style={[s.card, { padding: 0 }]}>
        <Press onPress={() => go('language', 'settings')} style={s.setItem} accessibilityRole="button" testID="lang-btn">
          <Text style={[s.h3, { flex: 1, marginBottom: 0 }]}>{t.language}</Text>
          <Text style={s.sub}>{current ? current.name : ''}</Text>{chev}
        </Press>
        <View style={[s.setItem, s.langSep]}>
          <View style={{ flex: 1 }}><Text style={s.h3}>{t.strict}</Text><Text style={s.sub}>{t.strictSub}</Text></View>
          <Switch value={strict} onValueChange={changeStrict} trackColor={{ true: brand, false: C.line }} thumbColor={strict ? YELLOW : '#fff'} testID="strict" accessibilityLabel={t.strict} />
        </View>
      </View>

      <Text style={s.groupLabel}>{t.premiumTitle}</Text>
      {!premium && (
        <Press onPress={() => go('paywall', 'settings')} style={[s.premiumCard, { marginTop: 0, marginBottom: 10 }]} accessibilityRole="button" testID="settings-get">
          <View style={{ flex: 1 }}><Text style={s.premiumCardTitle}>{t.getPremium}</Text><Text style={s.premiumCardSub}>{t.premiumSub}</Text></View>
          <Text style={s.premiumCardGo}>{rtl ? '‹' : '›'}</Text>
        </Press>
      )}
      <View style={[s.card, { padding: 0 }]}>
        {premium && <View style={s.setItem}><Text style={[s.h3, { flex: 1, marginBottom: 0 }]}>{t.premiumActive}</Text><Badge s={s} t={t} /></View>}
        <Press onPress={() => needPremium(() => go('rules', 'settings'), 'settings')} style={[s.setItem, premium && s.langSep]} accessibilityRole="button" testID="rules-btn">
          <View style={{ flex: 1 }}><Text style={s.h3}>{t.rules}</Text><Text style={s.sub} numberOfLines={2}>{t.rulesSub}</Text></View>
          {!premium ? <Badge s={s} t={t} /> : chev}
        </Press>
        <View style={[s.setItem, s.langSep, { flexDirection: 'column', alignItems: 'stretch' }]}>
          <View style={[s.row, { alignItems: 'center', marginBottom: 12 }]}><Text style={[s.h3, { flex: 1, marginBottom: 0 }]}>{t.theme}</Text>{!premium ? <Badge s={s} t={t} /> : null}</View>
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            {Object.keys(THEME_COLORS).map(k => (
              <Press key={k} onPress={() => needPremium(() => changeTheme(k), 'settings')} style={[s.themeChip, (premium ? theme : 'teal') === k && { borderColor: C.ink }]} accessibilityRole="radio" accessibilityState={{ selected: theme === k }} testID={'theme-' + k}>
                <View style={[s.swatch, { backgroundColor: THEME_COLORS[k] }]} /><Text style={s.chipTxt}>{t.themeNames[k]}</Text>
              </Press>
            ))}
          </View>
        </View>
      </View>

      <View style={[s.card, { padding: 0, marginTop: 20 }]}>
        <Press onPress={doRestore} disabled={busy} style={s.setItem} accessibilityRole="button" testID="settings-restore"><Text style={[s.h3, { flex: 1, marginBottom: 0 }]}>{t.restore}</Text>{busy ? <ActivityIndicator color={C.mute} /> : chev}</Press>
        {canShowPrivacyOptions() && <Press onPress={showPrivacyOptions} style={[s.setItem, s.langSep]} accessibilityRole="button"><Text style={[s.h3, { flex: 1, marginBottom: 0 }]}>{t.privacyAds}</Text>{chev}</Press>}
      </View>

      {TEST_MODE && (
        <View style={[s.card, s.setRow, { borderStyle: 'dashed', marginTop: 20 }]}>
          <View style={{ flex: 1 }}><Text style={s.h3}>Test Premium</Text><Text style={s.sub}>{t.testMode}</Text></View>
          <Switch value={premium} onValueChange={changePremiumTest} testID="test-premium" />
        </View>
      )}
      <Text style={[s.sub, { marginTop: 24, fontSize: 12, textAlign: 'center' }]}>Halko 1.6.2</Text>
    </ScrollView>
  );
}

// Styles depend on theme, text direction, whether Manrope loaded, and the brand colour (Premium themes).
// Arabic and Hebrew use the phone's own font (Manrope has no Arabic/Hebrew letters).
function makeStyles(C, rtl, manrope, brand) {
  const useBrandFont = manrope && !rtl;
  // x = titles (bold), b = labels & buttons (semibold), m = body (regular/medium)
  const FAM = { x: 'Manrope_700Bold', b: 'Manrope_600SemiBold', m: 'Manrope_500Medium', r: 'Manrope_400Regular' };
  const WT = { x: '700', b: '600', m: '400', r: '400' };
  const f = w => (useBrandFont ? { fontFamily: FAM[w] || FAM.m } : { fontWeight: WT[w] || '400' });
  const tx = { textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' };
  const dark = C.name === 'dark';
  const lift = (o = 1) => dark ? {} : Platform.select({
    web: { boxShadow: `0 ${2 * o}px ${10 * o}px rgba(16,40,36,${0.05 * o}), 0 1px 2px rgba(16,40,36,.04)` },
    ios: { shadowColor: '#102824', shadowOpacity: 0.06 * o, shadowRadius: 10 * o, shadowOffset: { width: 0, height: 3 * o } },
    default: { elevation: o }
  });
  return StyleSheet.create({
    hero: { backgroundColor: brand, paddingHorizontal: 20, paddingBottom: 22, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
    heroGlowA: { position: 'absolute', width: 320, height: 320, borderRadius: 160, backgroundColor: 'rgba(255,255,255,.06)', top: -150, right: -110 },
    heroGlowB: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,216,74,.07)', bottom: -120, left: -70 },
    heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    heroBtns: { flexDirection: 'row', gap: 6 },
    logo: { width: 40, height: 40, borderRadius: 10 },
    word: { color: '#fff', fontFamily: manrope ? 'Manrope_700Bold' : undefined, fontWeight: manrope ? undefined : '700', fontSize: 24, letterSpacing: -0.3 },
    pill: { minHeight: 38, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.14)' },
    pillTxt: { color: '#fff', fontSize: 14, ...f('m') },
    iconBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.12)' },
    iconImg: { width: 20, height: 20, tintColor: '#fff' },
    tagline: { color: '#fff', fontSize: 26, lineHeight: rtl ? 38 : 32, marginTop: 28, letterSpacing: rtl ? 0 : -0.4, ...f('x'), ...tx },
    taglineSub: { color: 'rgba(255,255,255,.72)', fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 22, ...f('r'), ...tx },
    scanBtn: { backgroundColor: YELLOW, borderRadius: 18, minHeight: 62, ...Platform.select({ web: { boxShadow: '0 8px 24px rgba(255,216,74,.28)' }, ios: { shadowColor: YELLOW, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } }, default: { elevation: 3 } }), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 },
    scanTxt: { fontSize: 17, color: '#101418', ...f('x') },
    heroAlt: { flex: 1, minHeight: 56, borderRadius: 14, backgroundColor: 'rgba(255,255,255,.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,.14)', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 8 },
    heroAltTxt: { color: '#fff', fontSize: 14, textAlign: 'center', ...f('m') },
    pBadge: { backgroundColor: YELLOW, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
    pBadgeTxt: { color: '#101418', fontSize: 9, letterSpacing: 0.4, ...f('b') },
    body: { paddingHorizontal: 20, paddingTop: 24 },
    card: { backgroundColor: C.card, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: dark ? C.line : 'rgba(16,40,36,.06)', ...lift() },
    label: { color: C.mute, fontSize: 13, marginBottom: 10, ...f('m'), ...tx },
    row: { flexDirection: 'row', gap: 8 },
    input: { minHeight: 50, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 12, backgroundColor: C.field, color: C.ink, fontSize: 16, ...f('m'), ...tx },
    area: { minHeight: 100, paddingTop: 12, textAlignVertical: 'top', marginTop: 4 },
    btnDark: { minHeight: 50, borderRadius: 14, backgroundColor: C.ink, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
    btnDarkTxt: { color: C.bg, fontSize: 15, ...f('b') },
    btn: { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
    btnTxt: { color: C.ink, fontSize: 15, ...f('b') },
    msg: { color: C.mute, marginTop: 10, fontSize: 15, ...f('m'), ...tx },
    disclose: { minHeight: 40, justifyContent: 'center', marginTop: 6, marginBottom: -8, alignSelf: 'flex-start' },
    discloseTxt: { color: C.mute, fontSize: 14, ...f('m'), ...tx },
    strictRow: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
    h3: { color: C.ink, fontSize: 16, marginBottom: 2, ...f('b'), ...tx },
    sub: { color: C.mute, fontSize: 14, lineHeight: rtl ? 22 : 20, ...f('r'), ...tx },
    section: { color: C.ink, fontSize: 17, marginTop: 28, marginBottom: 12, ...f('b'), ...tx },
    sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 28, marginBottom: 12 },
    link: { color: brand, fontSize: 14, ...f('b') },
    smallLink: { color: C.mute, fontSize: 12, textDecorationLine: 'underline', ...f('m') },
    footLink: { paddingVertical: 6 },
    chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 12, minHeight: 42, paddingHorizontal: 14, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 8 },
    chipOn: { backgroundColor: brand, borderColor: brand },
    chipTxt: { color: C.ink, fontSize: 14, ...f('m') },
    chipTxtOn: { color: '#fff' },
    histRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: dark ? C.line : 'rgba(16,40,36,.06)', borderRadius: 18, ...lift() },
    histMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, minHeight: 64 },
    thumb: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
    thumbLetter: { color: brand, fontSize: 18, ...f('x') },
    thumbEmpty: { backgroundColor: dark ? C.field : brand + '14', borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
    histName: { color: C.ink, fontSize: 15, flex: 1, ...f('b'), ...tx },
    dots: { flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' },
    dot: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
    dotTxt: { color: '#fff', fontSize: 12, ...f('m') },
    delBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: 4 },
    delTxt: { color: C.mute, fontSize: 16 },
    check: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
    groupLabel: { color: C.mute, fontSize: 12, marginTop: 20, marginBottom: 8, letterSpacing: 0.6, textTransform: 'uppercase', ...f('b'), ...tx },
    empty: { alignItems: 'center', paddingVertical: 36, marginTop: 8 },
    pageTitle: { color: C.ink, fontSize: 28, lineHeight: rtl ? 40 : 34, letterSpacing: rtl ? 0 : -0.4, ...f('x'), ...tx },
    ghostBtn: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
    ghostTxt: { fontSize: 15, ...f('m') },
    overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
    dialog: { backgroundColor: C.card, borderRadius: 18, padding: 20, width: '100%', maxWidth: 420 },
    langRow: { minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    setItem: { minHeight: 58, paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
    langSep: { borderTopWidth: 1, borderTopColor: C.line },
    langName: { color: C.ink, fontSize: 16, ...f('m') },
    langCheck: { color: C.ok, fontSize: 18 },
    altRow: { backgroundColor: C.card, borderWidth: 1, borderColor: dark ? C.line : 'rgba(16,40,36,.06)', borderRadius: 16, ...lift(), minHeight: 54, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, minHeight: 44 },
    backBtn: { minHeight: 44, justifyContent: 'center', paddingEnd: 12 },
    backTxt: { color: C.ink, fontSize: 16, ...f('m') },
    againBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: YELLOW, borderRadius: 12, minHeight: 40, paddingHorizontal: 14 },
    againTxt: { color: '#101418', fontSize: 14, ...f('b') },
    prod: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 16 },
    prodTile: { width: 80, height: 80, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: dark ? C.line : 'rgba(16,40,36,.06)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...lift() },
    prodTileEmpty: { backgroundColor: dark ? C.card : brand + '14' },
    prodLetter: { color: brand, fontSize: 30, ...f('x') },
    prodImg: { width: 70, height: 70 },
    prodName: { color: C.ink, fontSize: 22, lineHeight: 28, letterSpacing: rtl ? 0 : -0.3, ...f('x'), ...tx },
    origin: { color: C.ink, fontSize: 14, marginTop: 4, ...f('m'), ...tx },
    actBtn: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
    actOn: { backgroundColor: brand, borderColor: brand },
    actTxt: { color: C.ink, fontSize: 14, ...f('m') },
    actTxtOn: { color: '#fff' },
    verdict: { borderRadius: 22, borderWidth: 1.5, padding: 18, marginBottom: 12 },
    vHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 6 },
    vIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
    vIconTxt: { color: '#fff', fontSize: 22, lineHeight: 26, ...f('x') },
    vLabel: { color: C.mute, fontSize: 13, ...f('m'), ...tx },
    vStatus: { fontSize: 22, lineHeight: rtl ? 34 : 28, marginTop: 1, letterSpacing: rtl ? 0 : -0.3, ...f('x'), ...tx },
    kType: { color: C.ink, fontSize: 15, marginBottom: 6, ...f('m'), ...tx },
    kLocked: { alignSelf: 'flex-start', borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 6 },
    kLockedTxt: { color: C.ink, fontSize: 13, ...f('m') },
    reason: { flexDirection: 'row', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line, alignItems: 'flex-start' },
    badge: { width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    badgeTxt: { color: '#fff', fontSize: 12 },
    reasonTxt: { flex: 1, color: C.ink, fontSize: 15, lineHeight: rtl ? 23 : 21, ...f('r'), ...tx },
    strong: { ...f('b') },
    ingr: { color: C.ink, fontSize: 15, lineHeight: 23, marginTop: 4, ...f('r'), textAlign: 'left', writingDirection: 'ltr' },
    mark: { backgroundColor: YELLOW, color: '#101418', ...f('m') },
    nudge: { backgroundColor: brand, borderRadius: 16, padding: 14, marginBottom: 12 },
    nudgeTxt: { color: '#fff', fontSize: 15, lineHeight: 21, ...f('m'), ...tx },
    nudgeBtn: { backgroundColor: YELLOW, borderRadius: 10, minHeight: 40, paddingHorizontal: 14, justifyContent: 'center' },
    nudgeBtnTxt: { color: '#101418', fontSize: 14, ...f('b') },
    nudgeGhost: { minHeight: 40, paddingHorizontal: 10, justifyContent: 'center' },
    nudgeGhostTxt: { color: '#fff', fontSize: 14, ...f('m') },
    premiumCard: { marginTop: 16, borderRadius: 20, padding: 18, backgroundColor: brand, overflow: 'hidden', ...lift(2), flexDirection: 'row', alignItems: 'center', gap: 12 },
    premiumCardTitle: { color: YELLOW, fontSize: 16, ...f('b'), ...tx },
    premiumCardSub: { color: 'rgba(255,255,255,.8)', fontSize: 14, marginTop: 2, ...f('r'), ...tx },
    premiumCardGo: { color: YELLOW, fontSize: 24 },
    payHero: { backgroundColor: brand, paddingHorizontal: 20, paddingBottom: 26, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
    payClose: { alignSelf: 'flex-end', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    payTitle: { color: YELLOW, fontSize: 30, lineHeight: rtl ? 42 : 36, letterSpacing: rtl ? 0 : -0.5, ...f('x'), ...tx },
    paySub: { color: 'rgba(255,255,255,.8)', fontSize: 16, marginTop: 6, ...f('r'), ...tx },
    benefit: { color: C.ink, fontSize: 15, lineHeight: 21, ...f('r'), ...tx },
    plan: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, ...lift(), padding: 14, minHeight: 66 },
    radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
    radioDot: { width: 11, height: 11, borderRadius: 6 },
    planName: { color: C.ink, fontSize: 16, ...f('b'), ...tx },
    planTrial: { color: C.ok, fontSize: 13, ...f('m') },
    planPrice: { color: C.ink, fontSize: 16, ...f('b') },
    testMode: { backgroundColor: C.doubtb, color: C.doubt, borderRadius: 10, padding: 10, marginBottom: 12, fontSize: 13, ...f('m'), ...tx },
    seg: { flexDirection: 'row', backgroundColor: C.field, borderRadius: 12, padding: 3, borderWidth: 1, borderColor: C.line },
    segBtn: { minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, flex: 1 },
    segOn: { backgroundColor: brand },
    segTxt: { color: C.ink, fontSize: 13, ...f('b') },
    segTxtOn: { color: '#fff' },
    pickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderWidth: 1, borderColor: dark ? C.line : 'rgba(16,40,36,.06)', borderRadius: 16, ...lift(), minHeight: 52, paddingHorizontal: 14, paddingVertical: 8 },
    pickPlus: { fontSize: 24, fontWeight: '800', width: 22, textAlign: 'center' },
    avoidOk: { fontSize: 14, marginBottom: 10, ...f('b'), ...tx },
    ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
    setRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    themeChip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 2, borderColor: C.line, borderRadius: 12, paddingHorizontal: 10, minHeight: 42 },
    swatch: { width: 22, height: 22, borderRadius: 11 },
    intro: { backgroundColor: THEME_COLORS.teal, alignItems: 'center', justifyContent: 'center', zIndex: 50 },
    introSplash: { position: 'absolute', width: 200, height: 200 },
    introLogo: { width: 200, height: 200 },
    introWord: { position: 'absolute', top: '50%', marginTop: 84, color: '#fff', fontSize: 30, letterSpacing: -0.4, ...f('x') },
    toast: { position: 'absolute', bottom: 44, alignSelf: 'center', backgroundColor: 'rgba(16,20,24,.94)', borderRadius: 999, paddingHorizontal: 22, paddingVertical: 13, maxWidth: '90%', ...Platform.select({ web: { boxShadow: '0 10px 30px rgba(0,0,0,.25)' }, default: { elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } } }) },
    toastTxt: { color: '#fff', fontSize: 14, textAlign: 'center', ...f('m') },
    adOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: '#20262a', alignItems: 'center', justifyContent: 'center', padding: 30 },
    adClose: { position: 'absolute', top: 40, right: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,.2)', alignItems: 'center', justifyContent: 'center' }
  });
}
