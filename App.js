import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Image, Switch, ActivityIndicator, StyleSheet, useColorScheme, Platform, KeyboardAvoidingView, BackHandler, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SplashScreen from 'expo-splash-screen';
import { getLocales } from 'expo-localization';
import { useFonts, Manrope_500Medium, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import HK from './src/engine';
import { TXT, LANGS, EXAMPLES, pickLang, isRTL } from './src/i18n';
import { getProduct, getAlternatives, countryTag } from './src/api';

SplashScreen.preventAutoHideAsync().catch(() => {});

// ——— Brand ———
const BRAND = { teal: '#0f3d3a', deep: '#0a2b29', yellow: '#ffd84a', mint: '#cfe3df' };
const THEMES = {
  light: { name: 'light', bg: '#f4f6f5', card: '#ffffff', ink: '#101418', mute: '#5b6766', line: '#dfe5e3', field: '#f4f6f5',
    ok: '#127a43', okb: '#e3f5ea', no: '#c0262d', nob: '#fde7e7', doubt: '#9a5b00', doubtb: '#fff3d6', certified: '#1f5fbf', certifiedb: '#e6efff', unknown: '#5b6766', unknownb: '#eef1f0' },
  dark: { name: 'dark', bg: '#0c1312', card: '#16201f', ink: '#e9efed', mute: '#9aa8a6', line: '#26322f', field: '#0c1312',
    ok: '#4fd18b', okb: '#123326', no: '#ff7a7f', nob: '#3a1719', doubt: '#ffc35c', doubtb: '#3a2c10', certified: '#8ab4ff', certifiedb: '#15233d', unknown: '#9aa8a6', unknownb: '#1c2725' }
};
const MAX_HISTORY = 200;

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
// keep only what is needed to re-check a product offline from the history page
const snapshot = p => {
  const keep = {};
  for (const [k, v] of Object.entries(p)) if (/^(code|brands|product_name.*|ingredients_text.*|additives_tags|labels_tags|categories_tags|image_front_small_url)$/.test(k) && v) keep[k] = v;
  return keep;
};
function analyze(p, strict, lang) {
  return HK.analyze({ ...p, ingredients_text: ingText(p, lang) }, { strict, lang: lang === 'fr' ? 'fr' : 'en' });
}
function reasonText(t, r) {
  return (t.reasons[r.id] || r.why) + (r.traces ? ' ' + t.traces : '') + (r.flavour ? ' ' + t.inFlavour : '');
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
  const [fontsLoaded, fontError] = useFonts({ Manrope_500Medium, Manrope_700Bold, Manrope_800ExtraBold });
  const fontsDone = fontsLoaded || !!fontError; // never stay stuck on the splash if fonts fail to load
  const scheme = useColorScheme();
  const C = THEMES[scheme === 'dark' ? 'dark' : 'light'];
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState('en');
  const [strict, setStrict] = useState(false);
  const [history, setHistory] = useState([]);
  const [screen, setScreen] = useState('home');
  const [returnTo, setReturnTo] = useState('home');
  const [product, setProduct] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const t = TXT[lang];
  const rtl = isRTL(lang);
  const s = useMemo(() => makeStyles(C, rtl, !!fontsLoaded), [C, rtl, fontsLoaded]);

  useEffect(() => {
    (async () => {
      let device = 'en';
      try { device = pickLang((getLocales()[0] || {}).languageCode); } catch (e) {}
      setLang(pickLang(await store.get('hk-lang', device)));
      setStrict(await store.get('hk-strict', false));
      const h = await store.get('hk-hist', []);
      setHistory(Array.isArray(h) ? h.map(x => ({ ts: x.ts || Date.now(), ...x })) : []);
      setReady(true);
    })();
  }, []);
  useEffect(() => { if (fontsDone && ready) SplashScreen.hideAsync().catch(() => {}); }, [fontsDone, ready]);

  const go = useCallback((to, from) => { if (from) setReturnTo(from); setScreen(to); }, []);

  // Android hardware back button: step back inside the app instead of closing it
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'home') return false;
      if (screen === 'result') setScreen(returnTo === 'history' ? 'history' : 'home');
      else setScreen('home');
      return true;
    });
    return () => sub.remove();
  }, [screen, returnTo]);

  const changeLang = l => { setLang(l); store.set('hk-lang', l); };
  const changeStrict = v => { setStrict(v); store.set('hk-strict', v); };

  const saveHistory = useCallback(next => { store.set('hk-hist', next); return next; }, []);
  const removeHistory = useCallback(code => setHistory(h => saveHistory(h.filter(x => x.code !== code))), [saveHistory]);
  const clearHistory = useCallback(() => setHistory(() => saveHistory([])), [saveHistory]);

  const show = useCallback((p, from = 'home') => {
    setProduct(p); setReturnTo(from); setScreen('result'); setMsg(null);
    if (!isLocal(p)) {
      setHistory(h => saveHistory([{ code: p.code, ts: Date.now(), product: snapshot(p) }, ...h.filter(x => x.code !== p.code)].slice(0, MAX_HISTORY)));
    }
  }, [saveHistory]);

  const lookup = useCallback(async (raw, from = 'home') => {
    const code = String(raw || '').replace(/\D/g, '');
    if (code.length < 8 || code.length > 14) { setScreen('home'); return setMsg({ err: true, k: 'badCode' }); }
    setBusy(true); setMsg({ k: 'loading' });
    try {
      const p = await getProduct(code);
      if (!p) { setScreen('home'); setMsg({ err: true, k: 'notFound' }); }
      else show(p, from);
    } catch (e) {
      // offline: fall back to the copy saved in history, if there is one
      const saved = history.find(x => x.code === code && x.product);
      if (saved) show({ ...saved.product, code }, from);
      else { setScreen('home'); setMsg({ err: true, k: 'netErr' }); }
    }
    setBusy(false);
  }, [show, history]);

  if (!fontsDone || !ready) return null;
  const ctx = { C, s, t, lang, rtl, strict, changeLang, changeStrict, history, removeHistory, clearHistory, lookup, show, msg, busy, go, setScreen, product, returnTo };
  return (
    <View style={{ flex: 1, backgroundColor: screen === 'scan' ? '#000' : C.bg, direction: rtl ? 'rtl' : 'ltr' }}>
      <StatusBar style={screen === 'home' || screen === 'scan' || C.name === 'dark' ? 'light' : 'dark'} />
      {screen === 'home' && <Home {...ctx} />}
      {screen === 'scan' && <Scanner {...ctx} />}
      {screen === 'result' && product && <Result {...ctx} />}
      {screen === 'history' && <History {...ctx} />}
      {screen === 'language' && <LanguagePicker {...ctx} />}
    </View>
  );
}

// ——— Shared bits ———
function TopBar({ s, t, rtl, onBack, right }) {
  return (
    <View style={s.topBar}>
      <Pressable onPress={onBack} style={s.backBtn} accessibilityRole="button" accessibilityLabel={t.back} testID="back" hitSlop={8}>
        <Text style={s.backTxt}>{rtl ? '›' : '‹'} {t.back}</Text>
      </Pressable>
      {right}
    </View>
  );
}
// status tag: colour plus a mark, so a red "Halal" tag can't be misread as "halal"
const MARK = { no: '✕', doubt: '?', ok: '✓', certified: '✓', unknown: '–' };
function Dot({ C, s, status, label }) {
  return <View style={[s.dot, { backgroundColor: C[status] || C.mute }]}><Text style={s.dotTxt}>{(MARK[status] || '–') + ' ' + label}</Text></View>;
}
// four scan corners drawn with views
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
function HistoryRow({ C, s, t, lang, strict, item, onOpen, onDelete, showTime }) {
  const p = item.product;
  const r = p ? analyze(p, strict, lang) : null;
  const h = r ? r.halal.status : item.h || 'unknown', k = r ? r.kosher.status : item.k || 'unknown';
  const name = p ? productName(p, lang, t) : item.name || item.code;
  return (
    <View style={s.histRow}>
      <Pressable style={s.histMain} onPress={onOpen} accessibilityRole="button" testID={'hist-' + item.code}>
        {p && p.image_front_small_url ? <Image source={{ uri: p.image_front_small_url }} style={s.thumb} resizeMode="contain" /> : <View style={[s.thumb, s.thumbEmpty]}><ScanGlyph size={18} color={C.mute} w={2} /></View>}
        <View style={{ flex: 1 }}>
          <Text style={s.histName} numberOfLines={1}>{name}</Text>
          <Text style={s.sub} numberOfLines={1}>{[p && p.brands, showTime ? timeLabel(item.ts) : null].filter(Boolean).join(' · ')}</Text>
          <View style={s.dots}><Dot C={C} s={s} status={h} label={t.halal} /><Dot C={C} s={s} status={k} label={t.kosher} /></View>
        </View>
      </Pressable>
      {onDelete && <Pressable onPress={onDelete} style={s.delBtn} accessibilityRole="button" accessibilityLabel={t.delete + ' ' + name} testID={'del-' + item.code} hitSlop={6}><Text style={s.delTxt}>✕</Text></Pressable>}
    </View>
  );
}

// ——— Home ———
function Home({ C, s, t, lang, rtl, strict, changeStrict, history, lookup, show, msg, busy, go }) {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [ing, setIng] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const current = LANGS.find(l => l.code === lang);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
        <View style={[s.hero, { paddingTop: insets.top + 14 }]}>
          <View style={s.heroTop}>
            <View style={s.brandRow}>
              <Image source={require('./assets/logo.png')} style={s.logo} />
              <Text style={s.word} accessibilityRole="header">halko</Text>
            </View>
            <View style={s.heroBtns}>
              <Pressable onPress={() => go('history', 'home')} style={s.pill} accessibilityRole="button" testID="history-btn" accessibilityLabel={t.history}>
                <Text style={s.pillTxt}>{t.history}</Text>
              </Pressable>
              <Pressable onPress={() => go('language', 'home')} style={s.pill} accessibilityRole="button" testID="lang-btn" accessibilityLabel={t.language}>
                <Text style={s.pillTxt}>{lang.toUpperCase()} ▾</Text>
              </Pressable>
            </View>
          </View>
          <Text style={s.tagline}>{t.tagline}</Text>
          <Pressable style={({ pressed }) => [s.scanBtn, pressed && { opacity: 0.85 }]} onPress={() => go('scan', 'home')} accessibilityRole="button" testID="scan-btn">
            <ScanGlyph />
            <Text style={s.scanTxt}>{t.scan}</Text>
          </Pressable>
        </View>

        <View style={s.body}>
          <View style={s.card}>
            <Text style={s.label}>{t.code}</Text>
            <View style={s.row}>
              <TextInput value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="3017620422003" placeholderTextColor={C.mute}
                style={[s.input, { flex: 1, textAlign: rtl ? 'right' : 'left' }]} onSubmitEditing={() => lookup(code)} returnKeyType="search" testID="code-input" accessibilityLabel={t.code} />
              <Pressable style={s.btn} onPress={() => lookup(code)} accessibilityRole="button" testID="check-btn" disabled={busy}>
                {busy ? <ActivityIndicator color={C.ink} /> : <Text style={s.btnTxt}>{t.check}</Text>}
              </Pressable>
            </View>
            {msg && <Text style={[s.msg, msg.err && { color: C.no }]} accessibilityLiveRegion="polite" testID="msg">{t[msg.k]}</Text>}

            <Pressable onPress={() => setPasteOpen(o => !o)} style={s.disclose} accessibilityRole="button" accessibilityState={{ expanded: pasteOpen }} testID="paste-toggle">
              <Text style={s.discloseTxt}>{pasteOpen ? '▾' : rtl ? '◂' : '▸'}  {t.paste}</Text>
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
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingEnd: 16 }}>
            {EXAMPLES.map(p => (
              <Pressable key={p.code} style={s.chip} onPress={() => show(p)} accessibilityRole="button" testID={p.code}>
                <Text style={s.chipTxt}>{p.product_name}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {history.length > 0 && <>
            <View style={s.sectionRow}>
              <Text style={[s.section, { marginTop: 0, marginBottom: 0 }]}>{t.recent}</Text>
              <Pressable onPress={() => go('history', 'home')} accessibilityRole="button" testID="see-all" hitSlop={8}><Text style={s.link}>{t.seeAll} ({history.length})</Text></Pressable>
            </View>
            <View style={{ gap: 8 }}>
              {history.slice(0, 3).map(x => (
                <HistoryRow key={x.code} C={C} s={s} t={t} lang={lang} strict={strict} item={x}
                  onOpen={() => (x.product ? show({ ...x.product, code: x.code }) : lookup(x.code))} />
              ))}
            </View>
          </>}
          <Text style={[s.sub, { marginTop: 22, fontSize: 12 }]}>{current ? current.name : ''} · Halko 1.2</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ——— History page ———
const FILTERS = ['all', 'noH', 'noK', 'doubt', 'ok'];
function History({ C, s, t, lang, rtl, strict, history, removeHistory, clearHistory, show, lookup, setScreen }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [confirm, setConfirm] = useState(false);
  const rows = useMemo(() => history.map(x => {
    const r = x.product ? analyze(x.product, strict, lang) : null;
    return { x, h: r ? r.halal.status : x.h || 'unknown', k: r ? r.kosher.status : x.k || 'unknown',
      name: x.product ? productName(x.product, lang, t) : x.name || x.code, brand: (x.product && x.product.brands) || '' };
  }), [history, strict, lang, t]);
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
          <Pressable onPress={() => setConfirm(true)} style={s.ghostBtn} accessibilityRole="button" testID="clear-all"><Text style={[s.ghostTxt, { color: C.no }]}>{t.clearAll}</Text></Pressable>) : null} />
        <Text style={s.pageTitle} accessibilityRole="header">{t.history}</Text>
        <Text style={[s.sub, { marginBottom: 12 }]}>{t.scans(history.length)}</Text>

        {history.length === 0 ? (
          <View style={[s.card, s.empty]}>
            <ScanGlyph size={48} color={C.mute} w={4} />
            <Text style={[s.sub, { textAlign: 'center', marginTop: 14 }]}>{t.histEmpty}</Text>
          </View>
        ) : <>
          <TextInput value={q} onChangeText={setQ} placeholder={t.search} placeholderTextColor={C.mute} style={[s.input, { marginBottom: 10 }]} testID="hist-search" accessibilityLabel={t.search} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingEnd: 16 }} style={{ marginBottom: 6, flexGrow: 0 }}>
            {FILTERS.map(f => (
              <Pressable key={f} onPress={() => setFilter(f)} style={[s.chip, filter === f && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: filter === f }} testID={'filter-' + f}>
                <Text style={[s.chipTxt, filter === f && s.chipTxtOn]}>{t.filters[f]}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {!shown.length && <Text style={[s.sub, { marginTop: 18 }]} testID="no-match">{t.histNoMatch}</Text>}
          {groups.map(g => (
            <View key={g.label}>
              <Text style={s.groupLabel}>{g.label}</Text>
              <View style={{ gap: 8 }}>
                {g.items.map(({ x }) => (
                  <HistoryRow key={x.code} C={C} s={s} t={t} lang={lang} strict={strict} item={x} showTime
                    onOpen={() => (x.product ? show({ ...x.product, code: x.code }, 'history') : lookup(x.code, 'history'))}
                    onDelete={() => removeHistory(x.code)} />
                ))}
              </View>
            </View>
          ))}
        </>}
      </ScrollView>

      {confirm && (
        <View style={s.overlay} testID="confirm">
          <View style={s.dialog}>
            <Text style={s.h3}>{t.clearAll}</Text>
            <Text style={[s.sub, { marginVertical: 10 }]}>{t.clearConfirm}</Text>
            <View style={[s.row, { justifyContent: 'flex-end' }]}>
              <Pressable onPress={() => setConfirm(false)} style={s.btn} accessibilityRole="button" testID="confirm-cancel"><Text style={s.btnTxt}>{t.cancel}</Text></Pressable>
              <Pressable onPress={() => { clearHistory(); setConfirm(false); }} style={[s.btn, { backgroundColor: C.no, borderColor: C.no }]} accessibilityRole="button" testID="confirm-delete"><Text style={[s.btnTxt, { color: '#fff' }]}>{t.delete}</Text></Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

// ——— Language picker ———
function LanguagePicker({ s, t, lang, rtl, changeLang, setScreen }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }}>
      <TopBar s={s} t={t} rtl={rtl} onBack={() => setScreen('home')} />
      <Text style={s.pageTitle} accessibilityRole="header">{t.language}</Text>
      <View style={[s.card, { padding: 0, marginTop: 12 }]}>
        {LANGS.map((l, i) => (
          <Pressable key={l.code} onPress={() => { changeLang(l.code); setScreen('home'); }} style={[s.langRow, i > 0 && s.langSep]}
            accessibilityRole="radio" accessibilityState={{ selected: lang === l.code }} testID={'lang-' + l.code}>
            <Text style={[s.langName, { writingDirection: l.rtl ? 'rtl' : 'ltr' }]}>{l.name}</Text>
            {lang === l.code ? <Text style={s.langCheck}>✓</Text> : null}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

// ——— Camera scanner ———
function Scanner({ s, t, lookup, setScreen }) {
  const insets = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const done = useRef(false);
  const onScan = ({ data }) => {
    if (done.current || !data) return;
    done.current = true;
    lookup(data);
  };
  const close = (
    <Pressable onPress={() => setScreen('home')} style={[sc.round, { top: insets.top + 10, left: 16 }]} accessibilityRole="button" accessibilityLabel={t.close} testID="scan-close">
      <Text style={sc.roundTxt}>✕</Text>
    </Pressable>
  );
  if (!perm) return <View style={sc.full} />;
  if (!perm.granted) return (
    <View style={[sc.full, sc.center, { padding: 28, backgroundColor: BRAND.teal }]}>
      <ScanGlyph size={64} color={BRAND.yellow} w={6} />
      <Text style={sc.ask}>{perm.canAskAgain ? t.camAsk : t.camDenied}</Text>
      {perm.canAskAgain
        ? <Pressable style={sc.allow} onPress={requestPerm} accessibilityRole="button" testID="cam-allow"><Text style={sc.allowTxt}>{t.camAllow}</Text></Pressable>
        : <Pressable style={sc.allow} onPress={() => Linking.openSettings().catch(() => {})} accessibilityRole="button"><Text style={sc.allowTxt}>{t.openSettings}</Text></Pressable>}
      {close}
    </View>
  );
  return (
    <View style={sc.full}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
        onBarcodeScanned={onScan} />
      <View style={[StyleSheet.absoluteFill, sc.center]} pointerEvents="none">
        <ScanGlyph size={270} height={170} color={BRAND.yellow} w={6} />
        <Text style={sc.aim}>{t.aim}</Text>
      </View>
      {close}
      <Pressable onPress={() => setTorch(v => !v)} style={[sc.round, sc.torch, { bottom: insets.bottom + 28 }, torch && { backgroundColor: BRAND.yellow }]}
        accessibilityRole="switch" accessibilityState={{ checked: torch }} accessibilityLabel={t.torch} testID="torch">
        <Text style={[sc.torchTxt, torch && { color: '#101418' }]}>{t.torch}</Text>
      </Pressable>
    </View>
  );
}
const sc = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center' },
  aim: { color: '#fff', fontWeight: '700', fontSize: 17, marginTop: 24, textShadowColor: 'rgba(0,0,0,.6)', textShadowRadius: 6, textAlign: 'center', paddingHorizontal: 20 },
  round: { position: 'absolute', minWidth: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,.55)', alignItems: 'center', justifyContent: 'center' },
  roundTxt: { color: '#fff', fontSize: 20, fontWeight: '700' },
  torch: { alignSelf: 'center', paddingHorizontal: 22, height: 50, borderRadius: 25 },
  torchTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  ask: { color: '#fff', fontWeight: '700', fontSize: 18, textAlign: 'center', marginVertical: 22, lineHeight: 26 },
  allow: { backgroundColor: BRAND.yellow, borderRadius: 14, paddingHorizontal: 22, minHeight: 52, justifyContent: 'center' },
  allowTxt: { fontWeight: '800', fontSize: 17, color: '#101418' }
});

// ——— Result ———
function Result({ C, s, t, lang, rtl, strict, product: p, setScreen, lookup, go, returnTo }) {
  const insets = useSafeAreaInsets();
  const r = analyze(p, strict, lang);
  const raw = ingText(p, lang);
  const words = [...r.halal.reasons, ...r.kosher.reasons].filter(x => x.level > 0).map(x => x.word);
  const meta = [p.brands, !isLocal(p) ? p.code : '', /^demo/.test(p.code || '') ? t.sample : ''].filter(Boolean).join(' · ');
  const [alts, setAlts] = useState(null);
  const [altErr, setAltErr] = useState(false);
  const altLabel = ['no', 'doubt'].includes(r.halal.status) ? 'en:halal' : 'en:kosher';
  const needAlt = ['no', 'doubt'].some(x => r.halal.status === x || r.kosher.status === x) && (p.categories_tags || []).length && !isLocal(p);
  useEffect(() => { setAlts(null); setAltErr(false); }, [p.code]);
  const loadAlts = async () => {
    setAlts('loading'); setAltErr(false);
    let region = null;
    try { region = (getLocales()[0] || {}).regionCode; } catch (e) {}
    try { setAlts(await getAlternatives(p.categories_tags.slice(-1)[0], altLabel, p.code, countryTag(region))); } catch (e) { setAlts(null); setAltErr(true); }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32, paddingHorizontal: 16 }}>
      <TopBar s={s} t={t} rtl={rtl} onBack={() => setScreen(returnTo === 'history' ? 'history' : 'home')} right={
        <Pressable onPress={() => go('scan', 'home')} style={s.againBtn} accessibilityRole="button" testID="scan-again"><ScanGlyph size={16} w={2.5} /><Text style={s.againTxt}>{t.scanAgain}</Text></Pressable>} />

      <View style={s.prod}>
        {p.image_front_small_url ? <Image source={{ uri: p.image_front_small_url }} style={s.prodImg} resizeMode="contain" /> : null}
        <View style={{ flex: 1 }}>
          <Text style={s.prodName} testID="prod-name">{productName(p, lang, t)}</Text>
          {meta ? <Text style={s.sub}>{meta}</Text> : null}
        </View>
      </View>

      <Verdict C={C} s={s} t={t} k="h" v={r.halal} raw={raw} />
      <Verdict C={C} s={s} t={t} k="k" v={r.kosher} raw={raw} />

      <View style={[s.card, { marginTop: 12 }]}>
        <Text style={s.h3}>{t.ingr}</Text>
        {raw ? <Text style={s.ingr} testID="ingr">{segments(raw, words).map((g, i) => g.m
          ? <Text key={i} style={s.mark}>{g.t}</Text> : <Text key={i}>{g.t}</Text>)}</Text>
          : <Text style={s.sub}>{t.noIngr}</Text>}
      </View>

      {needAlt ? <View style={{ marginTop: 12 }}>
        {alts === null && <Pressable style={s.btn} onPress={loadAlts} accessibilityRole="button" testID="alt-btn"><Text style={s.btnTxt}>{t.alt}</Text></Pressable>}
        {alts === 'loading' && <ActivityIndicator color={C.ink} />}
        {altErr && <Text style={[s.msg, { color: C.no }]}>{t.netErr}</Text>}
        {Array.isArray(alts) && <>
          <Text style={s.section}>{t.altTitle} · {altLabel === 'en:halal' ? t.halal : t.kosher}</Text>
          {alts.length ? <View style={{ gap: 8 }}>{alts.map(x => (
            <Pressable key={x.code} style={s.altRow} onPress={() => lookup(x.code)} accessibilityRole="button">
              <Text style={s.histName} numberOfLines={1}>{x.product_name}{x.brands ? ` · ${x.brands}` : ''}</Text>
              <Text style={[s.btnTxt, { color: C.mute }]}>{rtl ? '‹' : '›'}</Text>
            </Pressable>
          ))}</View> : <Text style={s.sub}>{t.altNone}</Text>}
        </>}
      </View> : null}

      <Text style={[s.sub, { marginTop: 18, fontSize: 13 }]}>{t.disclaimer}</Text>
    </ScrollView>
  );
}

function Verdict({ C, s, t, k, v, raw }) {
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
          <Text style={s.reasonTxt}>{x.word ? <Text style={s.strong}>{rawWord(raw, x.word)} — </Text> : null}{reasonText(t, x)}</Text>
        </View>
      ))}
    </View>
  );
}

// Styles depend on theme, text direction, and whether Manrope loaded.
// Arabic and Hebrew use the phone's own font (Manrope has no Arabic/Hebrew letters).
function makeStyles(C, rtl, manrope) {
  const useBrandFont = manrope && !rtl;
  const f = w => (useBrandFont ? { fontFamily: w === 'x' ? 'Manrope_800ExtraBold' : w === 'b' ? 'Manrope_700Bold' : 'Manrope_500Medium' }
    : { fontWeight: w === 'x' ? '800' : w === 'b' ? '700' : '400' });
  const tx = { textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' };
  return StyleSheet.create({
    hero: { backgroundColor: BRAND.teal, paddingHorizontal: 20, paddingBottom: 24, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
    heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    heroBtns: { flexDirection: 'row', gap: 6 },
    logo: { width: 40, height: 40, borderRadius: 10 },
    word: { color: '#fff', fontFamily: manrope ? 'Manrope_800ExtraBold' : undefined, fontWeight: manrope ? undefined : '800', fontSize: 30, letterSpacing: -0.5 },
    pill: { minHeight: 38, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.14)' },
    pillTxt: { color: '#fff', fontSize: 14, ...f('b') },
    tagline: { color: '#fff', fontSize: 32, lineHeight: rtl ? 44 : 36, marginTop: 26, marginBottom: 22, letterSpacing: rtl ? 0 : -0.6, ...f('x'), ...tx },
    scanBtn: { backgroundColor: BRAND.yellow, borderRadius: 16, minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
    scanTxt: { fontSize: 18, color: '#101418', ...f('x') },
    body: { paddingHorizontal: 16, paddingTop: 16 },
    card: { backgroundColor: C.card, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: C.line },
    label: { color: C.mute, fontSize: 14, marginBottom: 8, ...f('b'), ...tx },
    row: { flexDirection: 'row', gap: 8 },
    input: { minHeight: 50, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, backgroundColor: C.field, color: C.ink, fontSize: 16, ...f('m'), ...tx },
    area: { minHeight: 100, paddingTop: 12, textAlignVertical: 'top', marginTop: 4 },
    btn: { minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
    btnTxt: { color: C.ink, fontSize: 16, ...f('x') },
    msg: { color: C.mute, marginTop: 10, fontSize: 15, ...f('m'), ...tx },
    disclose: { minHeight: 44, justifyContent: 'center', marginTop: 8 },
    discloseTxt: { color: C.ink, fontSize: 16, ...f('b'), ...tx },
    strictRow: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
    h3: { color: C.ink, fontSize: 16, marginBottom: 2, ...f('x'), ...tx },
    sub: { color: C.mute, fontSize: 14, lineHeight: rtl ? 22 : 20, ...f('m'), ...tx },
    section: { color: C.ink, fontSize: 18, marginTop: 22, marginBottom: 10, ...f('x'), ...tx },
    sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 10 },
    link: { color: C.ink, fontSize: 15, textDecorationLine: 'underline', ...f('b') },
    chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 12, minHeight: 42, paddingHorizontal: 14, justifyContent: 'center' },
    chipOn: { backgroundColor: BRAND.teal, borderColor: BRAND.teal },
    chipTxt: { color: C.ink, fontSize: 14, ...f('b') },
    chipTxtOn: { color: '#fff' },
    histRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14 },
    histMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, minHeight: 64 },
    thumb: { width: 46, height: 46, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
    thumbEmpty: { backgroundColor: C.field, alignItems: 'center', justifyContent: 'center' },
    histName: { color: C.ink, fontSize: 15, flex: 1, ...f('b'), ...tx },
    dots: { flexDirection: 'row', gap: 6, marginTop: 4 },
    dot: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
    dotTxt: { color: '#fff', fontSize: 12, ...f('b') },
    delBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: 4 },
    delTxt: { color: C.mute, fontSize: 16, fontWeight: '700' },
    groupLabel: { color: C.mute, fontSize: 13, marginTop: 16, marginBottom: 8, ...f('x'), ...tx },
    empty: { alignItems: 'center', paddingVertical: 36, marginTop: 8 },
    pageTitle: { color: C.ink, fontSize: 30, lineHeight: rtl ? 40 : 34, ...f('x'), ...tx },
    ghostBtn: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
    ghostTxt: { fontSize: 15, ...f('b') },
    overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
    dialog: { backgroundColor: C.card, borderRadius: 18, padding: 20, width: '100%', maxWidth: 420 },
    langRow: { minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    langSep: { borderTopWidth: 1, borderTopColor: C.line },
    langName: { color: C.ink, fontSize: 17, fontWeight: '600' },
    langCheck: { color: C.ok, fontSize: 20, fontWeight: '800' },
    altRow: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, minHeight: 54, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, minHeight: 44 },
    backBtn: { minHeight: 44, justifyContent: 'center', paddingEnd: 12 },
    backTxt: { color: C.ink, fontSize: 17, ...f('b') },
    againBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: BRAND.yellow, borderRadius: 12, minHeight: 40, paddingHorizontal: 14 },
    againTxt: { color: '#101418', fontSize: 14, ...f('x') },
    prod: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
    prodImg: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line },
    prodName: { color: C.ink, fontSize: 24, lineHeight: 30, ...f('x'), ...tx },
    verdict: { borderRadius: 18, borderWidth: 2, padding: 16, marginBottom: 12 },
    vLabel: { color: C.mute, fontSize: 14, ...f('b'), ...tx },
    vStatus: { fontSize: 28, lineHeight: rtl ? 40 : 32, marginTop: 2, marginBottom: 8, ...f('x'), ...tx },
    reason: { flexDirection: 'row', gap: 8, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line, alignItems: 'flex-start' },
    badge: { width: 22, height: 22, borderRadius: 6, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    badgeTxt: { color: '#fff', fontSize: 12, fontWeight: '800' },
    reasonTxt: { flex: 1, color: C.ink, fontSize: 15, lineHeight: rtl ? 23 : 21, ...f('m'), ...tx },
    strong: { ...f('x') },
    ingr: { color: C.ink, fontSize: 15, lineHeight: 23, marginTop: 4, ...f('m'), textAlign: 'left', writingDirection: 'ltr' },
    mark: { backgroundColor: BRAND.yellow, color: '#101418', ...f('b') }
  });
}
