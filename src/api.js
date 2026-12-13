// Open Food Facts client
const OFF = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_fr,product_name_en,brands,ingredients_text,ingredients_text_fr,ingredients_text_en,additives_tags,labels_tags,categories_tags,image_front_small_url';
const HEADERS = { 'User-Agent': 'Halko/1.0 (halal-kosher scanner)' };

export async function getProduct(code) {
  const res = await fetch(`${OFF}/api/v2/product/${code}.json?fields=${FIELDS}`, { headers: HEADERS });
  const j = await res.json();
  return j && j.status === 1 && j.product ? { ...j.product, code } : null;
}

export async function getAlternatives(category, label, exclude) {
  const url = `${OFF}/api/v2/search?categories_tags=${encodeURIComponent(category)}&labels_tags=${label}&fields=code,product_name,brands&page_size=8&sort_by=unique_scans_n`;
  const res = await fetch(url, { headers: HEADERS });
  const j = await res.json();
  return (j.products || []).filter(p => p.product_name && p.code !== exclude).slice(0, 6);
}
