export const TXT = {
  en: {
    tagline: 'Halal & kosher, in one scan.',
    scan: 'Scan a barcode', code: 'Or type the barcode', check: 'Check', paste: 'Paste an ingredient list',
    pastePh: 'Sugar, pork gelatin, flavourings…', checkIng: 'Check ingredients', try: 'Try an example',
    recent: 'Recent scans', strict: 'Strict mode', strictSub: 'Also flag ingredients scholars disagree on',
    halal: 'Halal', kosher: 'Kosher',
    st: { ok: 'No issues found', no: 'Not halal', doubt: 'Doubtful', certified: 'Certified', unknown: 'Unknown' },
    stK: { no: 'Not kosher' },
    hintOk: { h: 'No haram or doubtful ingredient in the list.', k: 'No non-kosher ingredient found. Most authorities still require a kosher symbol on the pack.' },
    hintCert: 'This product carries a certification label.',
    hintUnknown: 'No ingredient list on file. Check the pack, or paste the ingredients.',
    ingr: 'Ingredients', noIngr: 'No ingredient list available.', alt: 'Find certified alternatives',
    altTitle: 'Certified alternatives', altNone: 'No certified alternatives found in this category.',
    loading: 'Looking up product…', notFound: 'Product not found. Paste its ingredient list instead.',
    netErr: "Couldn't reach the product database. Check your connection.", badCode: 'Enter a barcode of 8 to 14 digits.',
    typed: 'Your ingredient list', sample: 'Example data', back: 'Back', close: 'Close',
    aim: 'Point at the barcode', camAsk: 'Halko needs the camera to scan barcodes.', camAllow: 'Allow camera',
    camDenied: 'Camera access is off. You can turn it on in your phone settings, or type the barcode.',
    disclaimer: 'Guidance only — not a religious ruling or certification. When in doubt, look for a recognised halal or kosher symbol. Product data: Open Food Facts (community data, may be incomplete).',
    scanAgain: 'Scan another'
  },
  fr: {
    tagline: 'Halal & casher, en un scan.',
    scan: 'Scanner un code-barres', code: 'Ou saisir le code-barres', check: 'Vérifier', paste: 'Coller une liste d’ingrédients',
    pastePh: 'Sucre, gélatine de porc, arômes…', checkIng: 'Vérifier les ingrédients', try: 'Essayer un exemple',
    recent: 'Derniers scans', strict: 'Mode strict', strictSub: 'Signaler aussi les ingrédients débattus',
    halal: 'Halal', kosher: 'Casher',
    st: { ok: 'Aucun problème', no: 'Non halal', doubt: 'Douteux', certified: 'Certifié', unknown: 'Inconnu' },
    stK: { no: 'Non casher' },
    hintOk: { h: 'Aucun ingrédient haram ou douteux.', k: 'Aucun ingrédient non casher. La plupart des autorités exigent tout de même un label casher.' },
    hintCert: 'Ce produit porte un label de certification.',
    hintUnknown: "Pas de liste d'ingrédients. Vérifiez l'emballage ou collez les ingrédients.",
    ingr: 'Ingrédients', noIngr: "Pas de liste d'ingrédients.", alt: 'Trouver des alternatives certifiées',
    altTitle: 'Alternatives certifiées', altNone: 'Aucune alternative certifiée dans cette catégorie.',
    loading: 'Recherche du produit…', notFound: 'Produit introuvable. Collez plutôt sa liste d’ingrédients.',
    netErr: 'Base produits injoignable. Vérifiez votre connexion.', badCode: 'Saisissez un code de 8 à 14 chiffres.',
    typed: 'Votre liste d’ingrédients', sample: 'Données d’exemple', back: 'Retour', close: 'Fermer',
    aim: 'Visez le code-barres', camAsk: 'Halko a besoin de la caméra pour scanner les codes-barres.', camAllow: 'Autoriser la caméra',
    camDenied: "L'accès à la caméra est désactivé. Activez-le dans les réglages, ou saisissez le code.",
    disclaimer: 'Indication seulement — pas un avis religieux ni une certification. En cas de doute, cherchez un label halal ou casher reconnu. Données : Open Food Facts (collaboratives, parfois incomplètes).',
    scanAgain: 'Scanner un autre'
  }
};

// Example products in Open Food Facts format — sample data, works offline
export const EXAMPLES = [
  { code: 'demo-1', product_name: 'Fruit gummies', brands: 'Example', ingredients_text: 'Sirop de glucose, sucre, gélatine de porc, dextrose, acidifiant : acide citrique, arômes, colorant : carmin', categories_tags: ['en:gummies'] },
  { code: 'demo-2', product_name: 'Ham & cheese pizza', brands: 'Example', ingredients_text: 'Farine de blé, sauce tomate, jambon cuit 15% (porc, sel), mozzarella 12% (lait, sel, présure), huile d’olive', categories_tags: ['en:pizzas'] },
  { code: 'demo-3', product_name: 'Mayonnaise', brands: 'Example', ingredients_text: "Huile de colza, eau, jaune d'œuf, vinaigre de vin, moutarde, sel", categories_tags: ['en:mayonnaises'] },
  { code: 'demo-4', product_name: 'Prawn crackers', brands: 'Example', ingredients_text: 'Amidon de tapioca, crevettes 10%, huile de tournesol, sel, sucre', categories_tags: ['en:crackers'] },
  { code: 'demo-5', product_name: 'Sandwich bread', brands: 'Example', ingredients_text: 'Farine de blé, eau, levure, sel, émulsifiant : E471, sucre', categories_tags: ['en:breads'] },
  { code: 'demo-6', product_name: 'Hazelnut spread', brands: 'Example', ingredients_text: 'Sucre, huile de palme, noisettes 13%, cacao maigre, lait écrémé en poudre, lécithine de soja', labels_tags: ['en:kosher-dairy'], categories_tags: ['en:hazelnut-spreads'] }
];
