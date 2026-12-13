import { useEffect, useRef, useState, useCallback } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Image, Switch, ActivityIndicator, StyleSheet, useColorScheme, Platform, KeyboardAvoidingView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts, Manrope_500Medium, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import HK from './src/engine';
import { TXT, EXAMPLES } from './src/i18n';
import { getProduct, getAlternatives } from './src/api';

SplashScreen.preventAutoHideAsync().catch(() => {});

// ——— Brand ———
const BRAND = { teal: '#0f3d3a', deep: '#0a2b29', yellow: '#ffd84a', mint: '#cfe3df' };
const THEMES = {
  light: { bg: '#f4f6f5', card: '#ffffff', ink: '#101418', mute: '#5b6766', line: '#dfe5e3', field: '#f4f6f5',
    ok: '#127a43', okb: '#e3f5ea', no: '#c0262d', nob: '#fde7e7', doubt: '#9a5b00', doubtb: '#fff3d6', certified: '#1f5fbf', certifiedb: '#e6efff', unknown: '#5b6766', unknownb: '#eef1f0' },
  dark: { bg: '#0c1312', card: '#16201f', ink: '#e9efed', mute: '#9aa8a6', line: '#26322f', field: '#0c1312',
    ok: '#4fd18b', okb: '#123326', no: '#ff7a7f', nob: '#3a1719', doubt: '#ffc35c', doubtb: '#3a2c10', certified: '#8ab4ff', certifiedb: '#15233d', unknown: '#9aa8a6', unknownb: '#1c2725' }
};
const F = { m: 'Manrope_500Medium', b: 'Manrope_700Bold', x: 'Manrope_800ExtraBold' };

const store = {
  async get(k, d) { try { const v = await AsyncStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  async set(k, v) { try { await AsyncStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

// accent-insensitive split of the ingredient text so flagged words can be highlighted
const FOLD = { a: '[aàâä]', e: '[eéèêë]', i: '[iîï]', o: '[oôöœ]', u: '[uùûü]', c: '[cç]' };
const fuzzy = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[aeiouc]/g, ch => FOLD[ch]).replace(/ /g, '\\s*');
function segments(raw, words) {
  const pats = [...new Set(words.filter(w => w && w.length > 2))].sort((a, b) => b.length - a.length).map(fuzzy);
  if (!pats.length) return [{ t: raw }];
  const re = new RegExp('(' + pats.join('|') + ')', 'gi');
  return raw.split(re).filter(Boolean).map(t => ({ t, m: new RegExp('^(' + pats.join('|') + ')$', 'i').test(t) }));
}
function rawWord(raw, w) {
  if (!raw || !w) return w;
  const m = raw.match(new RegExp(fuzzy(w), 'i'));
  return m ? m[0] : w;
}
const ingText = (p, lang) => p.ingredients_text || p['ingredients_text_' + lang] || p.ingredients_text_fr || p.ingredients_text_en || '';
const isLocal = p => /^(typed|demo)/.test(p.code || '');

export default function App() {
  return <SafeAreaProvider><Main /></SafeAreaProvider>;
}

function Main() {
  const [fontsLoaded] = useFonts({ Manrope_500Medium, Manrope_700Bold, Manrope_800ExtraBold });
  const scheme = useColorScheme();
  const C = THEMES[scheme === 'dark' ? 'dark' : 'light'];
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState('en');
  const [strict, setStrict] = useState(false);
  const [history, setHistory] = useState([]);
  const [screen, setScreen] = useState('home');
  const [product, setProduct] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const t = TXT[lang];

  useEffect(() => {
    (async () => {
      const deviceFr = (Intl.DateTimeFormat().resolvedOptions().locale || '').startsWith('fr');
      setLang(await store.get('hk-lang', deviceFr ? 'fr' : 'en'));
      setStrict(await store.get('hk-strict', false));
      setHistory(await store.get('hk-hist', []));
      setReady(true);
    })();
  }, []);
  useEffect(() => { if (fontsLoaded && ready) SplashScreen.hideAsync().catch(() => {}); }, [fontsLoaded, ready]);

  const changeLang = l => { setLang(l); store.set('hk-lang', l); };
  const changeStrict = v => { setStrict(v); store.set('hk-strict', v); };

  const show = useCallback(p => {
    setProduct(p); setScreen('result'); setMsg(null);
    if (!isLocal(p)) {
      const r = HK.analyze(p, { strict, lang });
      setHistory(h => {
        const next = [{ code: p.code, name: p.product_name || p.code, h: r.halal.status, k: r.kosher.status }, ...h.filter(x => x.code !== p.code)].slice(0, 30);
        store.set('hk-hist', next); return next;
      });
    }
  }, [strict, lang]);

  const lookup = useCallback(async raw => {
    const code = String(raw || '').replace(/\D/g, '');
    if (code.length < 8 || code.length > 14) { setScreen('home'); return setMsg({ err: true, k: 'badCode' }); }
    setBusy(true); setMsg({ k: 'loading' });
    try {
      const p = await getProduct(code);
      if (!p) { setScreen('home'); setMsg({ err: true, k: 'notFound' }); }
      else show(p);
    } catch (e) { setScreen('home'); setMsg({ err: true, k: 'netErr' }); }
    setBusy(false);
  }, [show]);

  if (!fontsLoaded || !ready) return null;
  const ctx = { C, t, lang, strict, changeLang, changeStrict, history, lookup, show, msg, busy, setScreen, product };
  return (
    <View style={{ flex: 1, backgroundColor: screen === 'scan' ? '#000' : C.bg }}>
      <StatusBar style={screen === 'result' && scheme !== 'dark' ? 'dark' : 'light'} />
      {screen === 'home' && <Home {...ctx} />}
      {screen === 'scan' && <Scanner {...ctx} />}
      {screen === 'result' && product && <Result {...ctx} />}
    </View>
  );
}

// ——— Home ———
function Home({ C, t, lang, strict, changeLang, changeStrict, history, lookup, show, msg, busy, setScreen }) {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [ing, setIng] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const s = styles(C);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <View style={[s.hero, { paddingTop: insets.top + 14 }]}>
          <View style={s.heroTop}>
            <View style={s.brandRow}>
              <Image source={require('./assets/logo.png')} style={s.logo} accessibilityIgnoresInvertColors />
              <Text style={s.word} accessibilityRole="header">halko</Text>
            </View>
            <View style={s.seg} accessibilityRole="radiogroup">
              {['en', 'fr'].map(l => (
                <Pressable key={l} onPress={() => changeLang(l)} style={[s.segBtn, lang === l && s.segOn]} accessibilityRole="radio" accessibilityState={{ selected: lang === l }}>
                  <Text style={[s.segTxt, lang === l && s.segTxtOn]}>{l.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Text style={s.tagline}>{t.tagline}</Text>
          <Pressable style={({ pressed }) => [s.scanBtn, pressed && { opacity: 0.85 }]} onPress={() => setScreen('scan')} accessibilityRole="button" testID="scan-btn">
            <ScanGlyph />
            <Text style={s.scanTxt}>{t.scan}</Text>
          </Pressable>
        </View>

        <View style={s.body}>
          <View style={s.card}>
            <Text style={s.label}>{t.code}</Text>
            <View style={s.row}>
              <TextInput value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="3017620422003" placeholderTextColor={C.mute}
                style={[s.input, { flex: 1 }]} onSubmitEditing={() => lookup(code)} returnKeyType="search" testID="code-input" accessibilityLabel={t.code} />
              <Pressable style={s.btn} onPress={() => lookup(code)} accessibilityRole="button" testID="check-btn">
                {busy ? <ActivityIndicator color={C.ink} /> : <Text style={s.btnTxt}>{t.check}</Text>}
              </Pressable>
            </View>
            {msg && <Text style={[s.msg, msg.err && { color: C.no }]} accessibilityLiveRegion="polite" testID="msg">{t[msg.k]}</Text>}

            <Pressable onPress={() => setPasteOpen(o => !o)} style={s.disclose} accessibilityRole="button" accessibilityState={{ expanded: pasteOpen }} testID="paste-toggle">
              <Text style={s.discloseTxt}>{pasteOpen ? '▾' : '▸'}  {t.paste}</Text>
            </Pressable>
            {pasteOpen && <>
              <TextInput value={ing} onChangeText={setIng} multiline placeholder={t.pastePh} placeholderTextColor={C.mute} style={[s.input, s.area]} testID="ing-input" />
              <Pressable style={[s.btn, { marginTop: 8 }]} onPress={() => ing.trim() && show({ code: 'typed', ingredients_text: ing.trim() })} accessibilityRole="button" testID="ing-btn">
                <Text style={s.btnTxt}>{t.checkIng}</Text>
              </Pressable>
            </>}
          </View>

          <View style={[s.card, s.strictRow]}>
            <View style={{ flex: 1 }}>
              <Text style={s.h3}>{t.strict}</Text>
              <Text style={s.sub}>{t.strictSub}</Text>
            </View>
            <Switch value={strict} onValueChange={changeStrict} trackColor={{ true: BRAND.teal, false: C.line }} thumbColor={strict ? BRAND.yellow : '#fff'} testID="strict" accessibilityLabel={t.strict} />
          </View>

          <Text style={s.section}>{t.try}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
            {EXAMPLES.map(p => (
              <Pressable key={p.code} style={s.chip} onPress={() => show(p)} accessibilityRole="button" testID={p.code}>
                <Text style={s.chipTxt}>{p.product_name}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {history.length > 0 && <>
            <Text style={s.section}>{t.recent}</Text>
            <View style={{ gap: 8 }}>
              {history.map(x => (
                <Pressable key={x.code} style={s.hist} onPress={() => lookup(x.code)} accessibilityRole="button">
                  <Text style={[s.histName]} numberOfLines={1}>{x.name}</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Dot C={C} status={x.h} label={t.halal} />
                    <Dot C={C} status={x.k} label={t.kosher} />
                  </View>
                </Pressable>
              ))}
            </View>
          </>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Dot({ C, status, label }) {
  return <View style={{ backgroundColor: C[status] || C.mute, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
    <Text style={{ color: '#fff', fontFamily: F.b, fontSize: 12 }}>{label}</Text></View>;
}

// four scan corners, drawn with views (small glyph for the button)
function ScanGlyph({ size = 22, height, color = '#101418', w = 3 }) {
  const a = Math.min(size, height || size) * 0.36;
  const corner = (pos) => <View style={[{ position: 'absolute', width: a, height: a, borderColor: color }, pos]} />;
  return (
    <View style={{ width: size, height: height || size }}>
      {corner({ top: 0, left: 0, borderTopWidth: w, borderLeftWidth: w, borderTopLeftRadius: 4 })}
      {corner({ top: 0, right: 0, borderTopWidth: w, borderRightWidth: w, borderTopRightRadius: 4 })}
      {corner({ bottom: 0, left: 0, borderBottomWidth: w, borderLeftWidth: w, borderBottomLeftRadius: 4 })}
      {corner({ bottom: 0, right: 0, borderBottomWidth: w, borderRightWidth: w, borderBottomRightRadius: 4 })}
    </View>
  );
}

// ——— Camera scanner ———
function Scanner({ t, lookup, setScreen }) {
  const insets = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const done = useRef(false);
  const onScan = ({ data }) => {
    if (done.current || !data) return;
    done.current = true;
    lookup(data);
  };
  const close = (
    <Pressable onPress={() => setScreen('home')} style={[sc.close, { top: insets.top + 10 }]} accessibilityRole="button" accessibilityLabel={t.close}>
      <Text style={sc.closeTxt}>✕</Text>
    </Pressable>
  );
  if (!perm) return <View style={sc.full} />;
  if (!perm.granted) return (
    <View style={[sc.full, sc.center, { padding: 28, backgroundColor: BRAND.teal }]}>
      <ScanGlyph size={64} color={BRAND.yellow} w={6} />
      <Text style={sc.ask}>{perm.canAskAgain ? t.camAsk : t.camDenied}</Text>
      {perm.canAskAgain && <Pressable style={sc.allow} onPress={requestPerm} accessibilityRole="button"><Text style={sc.allowTxt}>{t.camAllow}</Text></Pressable>}
      {close}
    </View>
  );
  return (
    <View style={sc.full}>
      <CameraView style={StyleSheet.absoluteFill} facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={onScan} />
      <View style={[StyleSheet.absoluteFill, sc.center]} pointerEvents="none">
        <ScanGlyph size={270} height={170} color={BRAND.yellow} w={6} />
        <Text style={sc.aim}>{t.aim}</Text>
      </View>
      {close}
    </View>
  );
}
const sc = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  aim: { color: '#fff', fontFamily: F.b, fontSize: 17, marginTop: 24, textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 6 },
  close: { position: 'absolute', left: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,.55)', alignItems: 'center', justifyContent: 'center' },
  closeTxt: { color: '#fff', fontSize: 20, fontFamily: F.b },
  ask: { color: '#fff', fontFamily: F.b, fontSize: 18, textAlign: 'center', marginVertical: 22, lineHeight: 26 },
  allow: { backgroundColor: BRAND.yellow, borderRadius: 14, paddingHorizontal: 22, minHeight: 52, justifyContent: 'center' },
  allowTxt: { fontFamily: F.x, fontSize: 17, color: '#101418' }
});

// ——— Result ———
function Result({ C, t, lang, strict, product: p, setScreen, lookup, show }) {
  const insets = useSafeAreaInsets();
  const s = styles(C);
  const r = HK.analyze(p, { strict, lang });
  const raw = ingText(p, lang);
  const words = [...r.halal.reasons, ...r.kosher.reasons].filter(x => x.level > 0).map(x => x.word);
  const name = p['product_name_' + lang] || p.product_name || p.product_name_fr || p.product_name_en || (p.code === 'typed' ? t.typed : p.code);
  const meta = [p.brands, !isLocal(p) ? p.code : '', /^demo/.test(p.code || '') ? t.sample : ''].filter(Boolean).join(' · ');
  const [alts, setAlts] = useState(null);
  const [altErr, setAltErr] = useState(false);
  const altLabel = ['no', 'doubt'].includes(r.halal.status) ? 'en:halal' : 'en:kosher';
  const needAlt = ['no', 'doubt'].some(x => r.halal.status === x || r.kosher.status === x) && (p.categories_tags || []).length && !isLocal(p);
  useEffect(() => { setAlts(null); setAltErr(false); }, [p.code]);
  const loadAlts = async () => {
    setAlts('loading');
    try { setAlts(await getAlternatives(p.categories_tags.slice(-1)[0], altLabel, p.code)); } catch (e) { setAlts(null); setAltErr(true); }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }}>
      <View style={s.topBar}>
        <Pressable onPress={() => setScreen('home')} style={s.backBtn} accessibilityRole="button" testID="back"><Text style={s.backTxt}>‹ {t.back}</Text></Pressable>
        <Pressable onPress={() => setScreen('scan')} style={s.againBtn} accessibilityRole="button"><ScanGlyph size={16} w={2.5} /><Text style={s.againTxt}>{t.scanAgain}</Text></Pressable>
      </View>

      <View style={s.prod}>
        {p.image_front_small_url ? <Image source={{ uri: p.image_front_small_url }} style={s.prodImg} resizeMode="contain" /> : null}
        <View style={{ flex: 1 }}>
          <Text style={s.prodName} testID="prod-name">{name}</Text>
          {meta ? <Text style={s.sub}>{meta}</Text> : null}
        </View>
      </View>

      <Verdict C={C} t={t} k="h" v={r.halal} raw={raw} />
      <Verdict C={C} t={t} k="k" v={r.kosher} raw={raw} />

      <View style={[s.card, { marginTop: 12 }]}>
        <Text style={s.h3}>{t.ingr}</Text>
        {raw ? <Text style={s.ingr} testID="ingr">{segments(raw, words).map((g, i) => g.m
          ? <Text key={i} style={s.mark}>{g.t}</Text> : <Text key={i}>{g.t}</Text>)}</Text>
          : <Text style={s.sub}>{t.noIngr}</Text>}
      </View>

      {needAlt ? <View style={{ marginTop: 12 }}>
        {alts === null && <Pressable style={s.btn} onPress={loadAlts} accessibilityRole="button"><Text style={s.btnTxt}>{t.alt}</Text></Pressable>}
        {alts === 'loading' && <ActivityIndicator color={C.ink} />}
        {altErr && <Text style={[s.msg, { color: C.no }]}>{t.netErr}</Text>}
        {Array.isArray(alts) && <>
          <Text style={s.section}>{t.altTitle} · {altLabel === 'en:halal' ? t.halal : t.kosher}</Text>
          {alts.length ? alts.map(x => (
            <Pressable key={x.code} style={s.hist} onPress={() => lookup(x.code)} accessibilityRole="button">
              <Text style={s.histName} numberOfLines={1}>{x.product_name}{x.brands ? ` · ${x.brands}` : ''}</Text>
              <Text style={[s.btnTxt, { color: C.mute }]}>›</Text>
            </Pressable>
          )) : <Text style={s.sub}>{t.altNone}</Text>}
        </>}
      </View> : null}

      <Text style={[s.sub, { marginTop: 18, fontSize: 13 }]}>{t.disclaimer}</Text>
    </ScrollView>
  );
}

function Verdict({ C, t, k, v, raw }) {
  const s = styles(C);
  const label = k === 'h' ? t.halal : t.kosher;
  const st = (k === 'k' && t.stK[v.status]) || t.st[v.status];
  const color = C[v.status], bg = C[v.status + 'b'];
  const flagged = v.reasons.filter(x => x.level > 0);
  const hint = v.status === 'certified' ? t.hintCert : v.status === 'unknown' ? t.hintUnknown : !flagged.length ? t.hintOk[k] : null;
  return (
    <View style={[s.verdict, { borderColor: color, backgroundColor: bg }]} testID={'verdict-' + k}>
      <Text style={s.vLabel}>{label}</Text>
      <Text style={[s.vStatus, { color }]}>{st}</Text>
      {hint && <Text style={s.sub}>{hint}</Text>}
      {v.status !== 'unknown' && v.reasons.map((x, i) => (
        <View key={i} style={s.reason}>
          <View style={[s.badge, { backgroundColor: x.level === 2 ? C.no : x.level === 1 ? C.doubt : C.ok }]}>
            <Text style={s.badgeTxt}>{x.level === 2 ? '✕' : x.level === 1 ? '?' : '✓'}</Text>
          </View>
          <Text style={s.reasonTxt}>{x.word ? <Text style={{ fontFamily: F.x }}>{rawWord(raw, x.word)} — </Text> : null}{x.why}</Text>
        </View>
      ))}
    </View>
  );
}

const cache = new Map();
function styles(C) {
  if (cache.has(C)) return cache.get(C);
  const s = StyleSheet.create({
    hero: { backgroundColor: BRAND.teal, paddingHorizontal: 20, paddingBottom: 24, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
    heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    logo: { width: 40, height: 40, borderRadius: 10 },
    word: { color: '#fff', fontFamily: F.x, fontSize: 30, letterSpacing: -0.5 },
    seg: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,.12)', borderRadius: 12, padding: 3 },
    segBtn: { minWidth: 44, minHeight: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
    segOn: { backgroundColor: '#fff' },
    segTxt: { color: '#fff', fontFamily: F.b },
    segTxtOn: { color: BRAND.teal },
    tagline: { color: '#fff', fontFamily: F.x, fontSize: 32, lineHeight: 36, marginTop: 26, marginBottom: 22, letterSpacing: -0.6 },
    scanBtn: { backgroundColor: BRAND.yellow, borderRadius: 16, minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
    scanTxt: { fontFamily: F.x, fontSize: 18, color: '#101418' },
    body: { paddingHorizontal: 16, paddingTop: 16 },
    card: { backgroundColor: C.card, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: C.line },
    label: { fontFamily: F.b, color: C.mute, fontSize: 14, marginBottom: 8 },
    row: { flexDirection: 'row', gap: 8 },
    input: { minHeight: 50, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, backgroundColor: C.field, color: C.ink, fontFamily: F.m, fontSize: 16 },
    area: { minHeight: 100, paddingTop: 12, textAlignVertical: 'top', marginTop: 4 },
    btn: { minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
    btnTxt: { fontFamily: F.x, color: C.ink, fontSize: 16 },
    msg: { fontFamily: F.m, color: C.mute, marginTop: 10, fontSize: 15 },
    disclose: { minHeight: 44, justifyContent: 'center', marginTop: 8 },
    discloseTxt: { fontFamily: F.b, color: C.ink, fontSize: 16 },
    strictRow: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
    h3: { fontFamily: F.x, color: C.ink, fontSize: 16, marginBottom: 2 },
    sub: { fontFamily: F.m, color: C.mute, fontSize: 14, lineHeight: 20 },
    section: { fontFamily: F.x, color: C.ink, fontSize: 18, marginTop: 22, marginBottom: 10 },
    chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 12, minHeight: 42, paddingHorizontal: 14, justifyContent: 'center' },
    chipTxt: { fontFamily: F.b, color: C.ink, fontSize: 14 },
    hist: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, minHeight: 54, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 0 },
    histName: { fontFamily: F.b, color: C.ink, fontSize: 15, flex: 1 },
    topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    backBtn: { minHeight: 44, justifyContent: 'center', paddingRight: 12 },
    backTxt: { fontFamily: F.b, color: C.ink, fontSize: 17 },
    againBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: BRAND.yellow, borderRadius: 12, minHeight: 40, paddingHorizontal: 14 },
    againTxt: { fontFamily: F.x, color: '#101418', fontSize: 14 },
    prod: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
    prodImg: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
    prodName: { fontFamily: F.x, color: C.ink, fontSize: 24, lineHeight: 28 },
    verdict: { borderRadius: 18, borderWidth: 2, padding: 16, marginBottom: 12 },
    vLabel: { fontFamily: F.b, color: C.mute, fontSize: 14 },
    vStatus: { fontFamily: F.x, fontSize: 28, lineHeight: 32, marginTop: 2, marginBottom: 8 },
    reason: { flexDirection: 'row', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line, alignItems: 'flex-start' },
    badge: { width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    badgeTxt: { color: '#fff', fontFamily: F.x, fontSize: 12 },
    reasonTxt: { flex: 1, fontFamily: F.m, color: C.ink, fontSize: 15, lineHeight: 21 },
    ingr: { fontFamily: F.m, color: C.ink, fontSize: 15, lineHeight: 23, marginTop: 4 },
    mark: { backgroundColor: BRAND.yellow, color: '#101418', fontFamily: F.b }
  });
  cache.set(C, s);
  return s;
}
