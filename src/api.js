// Open Food Facts client
const OFF = 'https://world.openfoodfacts.org';
const LANG_FIELDS = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt', 'pl', 'ar', 'tr', 'id', 'he', 'sv', 'da', 'cs', 'el', 'ro', 'hu'];
const FIELDS = ['code', 'product_name', 'brands', 'ingredients_text', 'ingredients_tags', 'traces_tags', 'allergens_tags', 'additives_tags', 'labels_tags', 'categories_tags', 'image_front_small_url', 'manufacturing_places', 'manufacturing_places_tags', 'emb_codes_tags',
  ...LANG_FIELDS.map(l => 'product_name_' + l), ...LANG_FIELDS.map(l => 'ingredients_text_' + l)].join(',');
const HEADERS = { 'User-Agent': 'Halko/1.6 (halal-kosher scanner)' };

// phone region (ISO code) → Open Food Facts country tag, for alternatives sold in the user's country
const COUNTRIES = { FR: 'france', DE: 'germany', ES: 'spain', IT: 'italy', NL: 'netherlands', BE: 'belgium', PT: 'portugal', PL: 'poland',
  AT: 'austria', CH: 'switzerland', GB: 'united-kingdom', IE: 'ireland', LU: 'luxembourg', DK: 'denmark', SE: 'sweden', NO: 'norway',
  FI: 'finland', CZ: 'czech-republic', SK: 'slovakia', HU: 'hungary', RO: 'romania', BG: 'bulgaria', GR: 'greece', HR: 'croatia',
  SI: 'slovenia', RS: 'serbia', BA: 'bosnia-and-herzegovina', AL: 'albania', MK: 'north-macedonia', ME: 'montenegro', LT: 'lithuania',
  LV: 'latvia', EE: 'estonia', CY: 'cyprus', MT: 'malta', IS: 'iceland', TR: 'turkey', MA: 'morocco', DZ: 'algeria', TN: 'tunisia' };
export const countryTag = region => (COUNTRIES[String(region || '').toUpperCase()] ? 'en:' + COUNTRIES[String(region).toUpperCase()] : null);

// fetch with a timeout so a weak supermarket signal never leaves the app spinning forever
async function getJSON(url, ms = 12000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    const res = await fetch(url, { headers: HEADERS, signal: ctrl ? ctrl.signal : undefined });
    if (!res.ok && res.status !== 404) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally { if (timer) clearTimeout(timer); }
}

export async function getProduct(code) {
  const j = await getJSON(`${OFF}/api/v2/product/${code}.json?fields=${FIELDS}`);
  return j && j.status === 1 && j.product ? { ...j.product, code } : null;
}

// certified alternatives in the same category — first from the user's country, then from anywhere
export async function getAlternatives(category, label, exclude, country) {
  const base = `${OFF}/api/v2/search?categories_tags=${encodeURIComponent(category)}&labels_tags=${label}&fields=code,product_name,brands,countries_tags&page_size=8&sort_by=unique_scans_n`;
  const clean = j => (j.products || []).filter(p => p.product_name && p.code !== exclude).slice(0, 6);
  if (country) {
    const local = clean(await getJSON(base + '&countries_tags=' + encodeURIComponent(country)));
    if (local.length) return local;
  }
  return clean(await getJSON(base));
}
