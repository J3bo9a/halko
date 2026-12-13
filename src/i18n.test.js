// Every language must translate every English key, and every engine rule id must have a reason text.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'i18n.js'), 'utf8')
  .replace(/export const /g, 'const ').replace(/export function /g, 'function ')
  + '\nmodule.exports = { TXT, LANGS, pickLang, isRTL };';
const m = { exports: {} };
new Function('module', 'exports', src)(m, m.exports);
const { TXT, LANGS, pickLang } = m.exports;

const engineIds = [...fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8').matchAll(/id: '([a-z-]+)'/g)].map(x => x[1]);
let fail = 0;
const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? keys(v, p + k + '.') : [p + k]);
const get = (o, k) => k.split('.').reduce((a, b) => (a == null ? a : a[b]), o);
const enKeys = keys(TXT.en);
for (const { code } of LANGS) {
  const L = TXT[code];
  if (!L) { console.log('FAIL missing language', code); fail++; continue; }
  const missing = enKeys.filter(k => { const v = get(L, k); return v == null || v === ''; });
  const extra = keys(L).filter(k => get(TXT.en, k) == null);
  const noReason = [...new Set(engineIds)].filter(id => !L.reasons[id]);
  const badFn = typeof L.scans !== 'function' || !String(L.scans(3)).includes('3');
  if (missing.length || extra.length || noReason.length || badFn) {
    fail++; console.log('FAIL', code, { missing, extra, noReason, badFn });
  } else console.log('PASS', code.padEnd(3), `${enKeys.length} keys, ${new Set(engineIds).size} reasons`);
}
const cases = [['fr-FR', 'fr'], ['ar-MA', 'ar'], ['iw', 'he'], ['in', 'id'], ['ms-MY', 'id'], ['', 'en'], ['TR', 'tr'], ['it-IT', 'it'], ['nl-BE', 'nl'], ['pt-PT', 'pt'], ['pl', 'pl']];
const pl = new Function('module','exports', src)(m, m.exports);
const plScans = TXT.pl.scans;
if ([1,2,5,12,22,25].map(plScans).join('|') !== '1 skan|2 skany|5 skanów|12 skanów|22 skany|25 skanów') { fail++; console.log('FAIL Polish plurals', [1,2,5,12,22,25].map(plScans)); }
for (const [i, o] of cases) if (pickLang(i) !== o) { fail++; console.log('FAIL pickLang', i, pickLang(i), '!=', o); }
console.log(fail ? `\n${fail} failed` : '\nall languages complete');
process.exit(fail ? 1 : 0);
