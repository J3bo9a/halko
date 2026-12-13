// Open Food Facts client
const OFF = 'https://world.openfoodfacts.org';
const LANG_FIELDS = ['fr', 'en', 'ar', 'es', 'de', 'tr', 'id', 'he', 'it', 'nl'];
const FIELDS = ['code', 'product_name', 'brands', 'ingredients_text', 'additives_tags', 'labels_tags', 'categories_tags', 'image_front_small_url',
  ...LANG_FIELDS.map(l => 'product_name_' + l), ...LANG_FIELDS.map(l => 'ingredients_text_' + l)].join(',');
const HEADERS = { 'User-Agent': 'Halko/1.1 (halal-kosher scanner)' };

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

export async function getAlternatives(category, label, exclude) {
  const j = await getJSON(`${OFF}/api/v2/search?categories_tags=${encodeURIComponent(category)}&labels_tags=${label}&fields=code,product_name,brands&page_size=8&sort_by=unique_scans_n`);
  return (j.products || []).filter(p => p.product_name && p.code !== exclude).slice(0, 6);
}
