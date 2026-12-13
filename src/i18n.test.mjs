// Every language must translate every English key, every engine rule needs a reason text in every language,
// and every text function must work. Run with: node src/i18n.test.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { TXT, LANGS, pickLang } = await import('./i18n.js');

const engineIds = [...new Set([...[...fs.readFileSync(path.join(here, 'engine.js'), 'utf8').matchAll(/id: '([a-z-]+)'/g)].map(x => x[1]), 'alcohol-drink', 'meat-dairy', 'meat-fish'])];
let fail = 0;
const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? keys(v, p + k + '.') : [p + k]);
const get = (o, k) => k.split('.').reduce((a, b) => (a == null ? a : a[b]), o);
const enKeys = keys(TXT.en);
const fns = enKeys.filter(k => typeof get(TXT.en, k) === 'function');
for (const { code } of LANGS) {
  const L = TXT[code];
  if (!L) { console.log('FAIL missing language', code); fail++; continue; }
  const missing = enKeys.filter(k => { const v = get(L, k); return v == null || v === ''; });
  const extra = keys(L).filter(k => get(TXT.en, k) == null);
  const noReason = engineIds.filter(id => !L.reasons[id]);
  const badFn = fns.filter(k => { const f = get(L, k); return typeof f !== 'function' || !String(f(3)).includes('3'); });
  if (missing.length || extra.length || noReason.length || badFn.length) { fail++; console.log('FAIL', code, { missing, extra, noReason, badFn }); }
  else console.log('PASS', code.padEnd(3), `${enKeys.length} texts, ${engineIds.length} reasons`);
}
const cases = [['fr-FR', 'fr'], ['ar-MA', 'ar'], ['iw', 'he'], ['in', 'id'], ['ms-MY', 'id'], ['', 'en'], ['TR', 'tr'], ['it-IT', 'it'], ['nl-BE', 'nl'], ['pt-PT', 'pt'], ['pl', 'pl'], ['sv', 'en']];
for (const [i, o] of cases) if (pickLang(i) !== o) { fail++; console.log('FAIL pickLang', i, pickLang(i), '!=', o); }
const pl = [1, 2, 5, 12, 22, 25].map(TXT.pl.scans).join('|');
if (pl !== '1 skan|2 skany|5 skanów|12 skanów|22 skany|25 skanów') { fail++; console.log('FAIL Polish plurals', pl); }
console.log(fail ? `\n${fail} failed` : '\nall languages complete');
process.exit(fail ? 1 : 0);
