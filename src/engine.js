/* Halal & kosher rules engine. Works in the browser (window.HK) and Node (module.exports). */
(function (root) {
  const NO = 2, DOUBT = 1, OK = 0;

  // Strip accents, lowercase, unify punctuation.
  function norm(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[’`]/g, "'").replace(/_/g, ' ').replace(/\s+/g, ' ');
  }

  // Phrases that contain a trigger word but are harmless: replace before matching.
  const NEUTRAL = [
    /lait (de|d')\s?(coco|amande|soja|avoine|riz|noisette|cajou)/g,
    /(coconut|almond|soy|soya|oat|rice|cashew) (milk|cream|drink)/g,
    /creme (de|d')\s?(coco|marron|cassis|balsamique)/g,
    /beurre (de|d')\s?(cacao|karite|cacahuete|arachide|amande)/g,
    /(cocoa|shea|peanut|nut|almond|apple) butter/g,
    /\bmatiere grasse vegetale\b/g, /\bvegetable fat\b/g,
    /\bfromage vegetal\b/g, /\bvegan cheese\b/g,
    /\bpork[- ]free\b/g,
    // non-wine vinegars and brewer's yeast are not alcohol
    /\bvinaigre (de cidre|d'alcool|d'alcool coloree?|de malt|de riz|blanc|de xeres)\b/g,
    /\b(apple cider|cider|malt|spirit|rice|white|distilled|alcohol) vinegar\b/g,
    /\b(levure de biere|brewer'?s yeast)\b/g
  ];
  // "sans alcool", "without gelatin", "alcohol-free" → remove the negated word
  const NEGATION = [
    /\b(sans|without|free from|exempt de)\s+(?:ajout de |added |d'|de )?([a-z'-]+(?: de [a-z]+)?)/g,
    /\b([a-z]+)[- ]free\b/g,
    /\b0 ?% (alcool|alcohol)\b/g
  ];
  // "bière sans alcool" can still hold up to ~0.5–1.2% alcohol: flag before negations are stripped
  const NA_DRINK = /\b((biere|vin|cidre|beer|wine|cider|sangria)s? (sans alcool|desalcoolisee?|0[,.]0 ?%)|(alcohol[- ]free|non-alcoholic|dealcoholi[sz]ed) (beer|wine|cider)s?|(beer|wine|cider) (0[.,]0 ?%|alcohol[- ]free))\b/g;
  const TRACES = /(peut contenir|traces? (eventuelles? )?d|may contain|could contain|contains traces|fabrique dans un atelier|produced in a factory)/;

  // Each rule: id, regex on normalized text, halal/kosher levels [standard, strict],
  // reason text in EN/FR. `veg` = rule cancelled if a plant origin is written right after it.
  const R = [
    // ——— Forbidden for both ———
    { id: 'pork', re: /\b(gelatine (de )?porc|pork gelatine?|porc|porcine?|pork|swine|pig|cochon|lard|lardons?|saindoux|jambon|ham|bacon|pancetta|prosciutto|mortadell[ae]|coppa|guanciale)\b/,
      h: [NO, NO], k: [NO, NO], en: 'Pork or pork product', fr: 'Porc ou dérivé du porc' },
    { id: 'blood', re: /\b(sang|blood|boudin noir|black pudding)\b/,
      h: [NO, NO], k: [NO, NO], en: 'Blood', fr: 'Sang' },
    { id: 'pork-likely', re: /\b(saucisson|salami|chorizo|pepperoni|rillettes|andouillettes?|chipolatas?)\b/,
      h: [DOUBT, NO], k: [DOUBT, NO], en: 'Cured meat usually made with pork', fr: 'Charcuterie généralement à base de porc' },

    // ——— Alcohol & grape ———
    { id: 'na-drink', re: /\b(zzna)\b/,
      h: [DOUBT, NO], k: [OK, OK], en: 'Alcohol-free beer/wine — can still contain traces of alcohol (up to ~0.5–1.2%)', fr: "Bière/vin sans alcool — peut contenir un peu d'alcool (jusqu'à ~0,5–1,2 %)" },
    { id: 'wine-vinegar', re: /\b(vinaigre de vin|wine vinegar|vinaigre balsamique|balsamic vinegar)\b/,
      h: [OK, DOUBT], k: [DOUBT, DOUBT], en: 'Wine vinegar', fr: 'Vinaigre de vin' },
    { id: 'alcohol', generic: true, re: /\b(alcool|alcohol|ethanol|vin|vins|wine|biere|beer|rhum|rum|cognac|armagnac|brandy|whisky|whiskey|vodka|gin|liqueur|kirsch|calvados|champagne|porto|port wine|marsala|xeres|sherry|sake|cidre|cider|grand marnier|amaretto|cointreau)\b/,
      h: [NO, NO], k: [OK, OK], en: 'Alcohol', fr: 'Alcool', flavourDoubt: true },
    { id: 'grape-alc', generic: true, re: /\b(vin|vins|wine|cognac|armagnac|brandy|champagne|porto|port wine|marsala|xeres|sherry)\b/,
      h: [OK, OK], k: [DOUBT, NO], en: 'Wine or grape spirit — needs kosher supervision', fr: 'Vin ou eau-de-vie de raisin — doit être certifié casher' },
    { id: 'grape-juice', re: /\b(jus de raisin|mout de raisin|grape juice|grape must)\b/,
      h: [OK, OK], k: [DOUBT, DOUBT], en: 'Grape juice — needs kosher supervision', fr: 'Jus de raisin — doit être certifié casher' },

    // ——— Gelatin ———
    { id: 'gelatin-fish', re: /\b(gelatine de poisson|fish gelatine?)\b/,
      h: [OK, OK], k: [OK, DOUBT], en: 'Fish gelatin', fr: 'Gélatine de poisson', note: true },
    { id: 'gelatin-beef', re: /\b(gelatine (bovine|de boeuf)|beef gelatine?|bovine gelatine?)\b/,
      h: [DOUBT, DOUBT], k: [DOUBT, DOUBT], en: 'Beef gelatin — only OK if from a halal/kosher source', fr: 'Gélatine bovine — acceptable seulement si source halal/casher' },
    { id: 'gelatin', generic: true, re: /\b(gelatine?|e ?441)\b/,
      h: [DOUBT, NO], k: [DOUBT, NO], en: 'Gelatin of unknown animal origin (often pork)', fr: "Gélatine d'origine animale inconnue (souvent porc)" },

    // ——— Insects & shellac ———
    { id: 'carmine', re: /\b(e ?120|carmins?|carmine|cochenilles?|cochineal|acide carminique|carminic acid)\b/,
      h: [DOUBT, NO], k: [NO, NO], en: 'Carmine (E120) — made from insects', fr: "Carmin (E120) — extrait d'insectes" },
    { id: 'insects', re: /\b(insectes?|insects?|grillons?|crickets?|vers de farine|mealworms?)\b/,
      h: [DOUBT, NO], k: [NO, NO], en: 'Insects', fr: 'Insectes' },
    { id: 'shellac', re: /\b(e ?904|gomme laque|shellac)\b/,
      h: [OK, DOUBT], k: [OK, DOUBT], en: 'Shellac (E904) — insect resin, opinions differ', fr: "Gomme laque (E904) — résine d'insecte, avis divergents" },

    // ——— Seafood & fish ———
    { id: 'shellfish', re: /\b(crevettes?|shrimps?|prawns?|homards?|lobsters?|crabes?|crabs?|moules?|mussels?|huitres?|oysters?|calamars?|squids?|seiches?|cuttlefish|poulpes?|octopus|langoustines?|langoustes?|saint-jacques|scallops?|ecrevisses?|crayfish|crustaces|crustaceans?|mollusques|molluscs?|palourdes?|clams?|bulots?|surimi)\b/,
      h: [OK, DOUBT], k: [NO, NO], en: 'Shellfish / seafood without fins and scales', fr: 'Fruits de mer / crustacés' },
    { id: 'fish-nonkosher', re: /\b(anguilles?|eels?|requins?|sharks?|lottes?|monkfish|poisson-chat|catfish|silures?|raies?|skates?|esturgeons?|sturgeon|espadons?|swordfish)\b/,
      h: [OK, OK], k: [NO, NO], en: 'Fish without scales (not kosher)', fr: 'Poisson sans écailles (non casher)' },

    // ——— Meat (needs ritual slaughter) ———
    { id: 'meat', re: /\b(viandes?|meat|boeuf|beef|veau|veal|agneau|lamb|mouton|mutton|poulet|chicken|dinde|turkey|canard|duck|volailles?|poultry|lapin|rabbit|cheval|horse|gibier|game meat|extrait de viande|meat extract|bouillon de (boeuf|poulet|volaille)|graisse de (boeuf|canard|oie)|suif|tallow|merguez|kebab)\b/,
      h: [DOUBT, DOUBT], k: [DOUBT, DOUBT], en: 'Meat — must come from halal / kosher slaughter', fr: 'Viande — doit provenir d\'un abattage halal / casher' },
    { id: 'meat-nonkosher', re: /\b(lapin|rabbit|cheval|horse)\b/,
      h: [OK, OK], k: [NO, NO], en: 'Rabbit or horse (not kosher)', fr: 'Lapin ou cheval (non casher)' },
    { id: 'animal-fat', re: /\b(graisses? animales?|matieres? grasses? animales?|animal fats?|graisse d'origine animale)\b/,
      h: [DOUBT, NO], k: [DOUBT, NO], en: 'Animal fat of unknown origin', fr: "Graisse animale d'origine inconnue" },

    // ——— Dairy derived ———
    { id: 'rennet', re: /\b(presure|rennet|chymosine?)\b/,
      h: [DOUBT, DOUBT], k: [DOUBT, DOUBT], en: 'Rennet — may be from an animal', fr: "Présure — peut être d'origine animale" },
    { id: 'cheese', re: /\b(fromages?|cheeses?|mozzarella|emmental|cheddar|parmesan|parmigiano|comte|gouda|raclette|feta|mascarpone|ricotta|gruyere|edam|roquefort|camembert|brie)\b/,
      h: [OK, DOUBT], k: [DOUBT, DOUBT], en: 'Cheese — rennet source unknown', fr: 'Fromage — origine de la présure inconnue' },
    { id: 'whey', re: /\b(lactoserum|whey|petit-lait)\b/,
      h: [OK, DOUBT], k: [OK, DOUBT], en: 'Whey — by-product of cheese making', fr: 'Lactosérum — issu de la fabrication du fromage' },

    // ——— Additives that can be animal-derived ———
    { id: 'emulsifiers', veg: true, re: /\b(e ?47[0-57-9][a-f]?|e ?48[1-3]|e ?49[1-5]|e ?43[0-6]|mono ?- ?(et|and) ?diglycerides?|monoglycerides|diglycerides|esters? (lactiques|citriques|acetiques) des mono|stearoyl|polysorbates?|sorbitan)\b/,
      h: [DOUBT, DOUBT], k: [DOUBT, DOUBT], en: 'Emulsifier that can come from animal fat', fr: 'Émulsifiant pouvant provenir de graisse animale' },
    { id: 'glycerol', veg: true, re: /\b(e ?422|glycerol|glycerine?|glycerin)\b/,
      h: [DOUBT, DOUBT], k: [DOUBT, DOUBT], en: 'Glycerol (E422) — can be animal-derived', fr: "Glycérol (E422) — peut être d'origine animale" },
    { id: 'stearic', veg: true, re: /\b(e ?57[0-2]|acide stearique|stearic acid|stearates?)\b/,
      h: [DOUBT, DOUBT], k: [DOUBT, DOUBT], en: 'Stearic acid / stearate — can be animal-derived', fr: "Acide stéarique / stéarate — peut être d'origine animale" },
    { id: 'cysteine', re: /\b(e ?92[01]|l-? ?cysteine)\b/,
      h: [DOUBT, NO], k: [DOUBT, NO], en: 'L-cysteine — often from feathers or hair', fr: 'L-cystéine — souvent issue de plumes ou de poils' },
    { id: 'bone', re: /\b(e ?542|phosphate d'os|bone phosphate|bone char|charbon d'os)\b/,
      h: [DOUBT, NO], k: [DOUBT, NO], en: 'Bone phosphate (E542)', fr: "Phosphate d'os (E542)" },
    { id: 'nucleotides', re: /\b(e ?6(27|31|35)|inosinate|guanylate|ribonucleotides?)\b/,
      h: [OK, DOUBT], k: [OK, DOUBT], en: 'Flavour enhancer that can come from meat or fish', fr: 'Exhausteur de goût pouvant venir de viande ou poisson' },
    { id: 'flavour', re: /\b(aromes?|flavou?rings?|natural flavou?rs?|arome naturel|aromes naturels)\b/,
      h: [OK, DOUBT], k: [OK, DOUBT], en: 'Flavourings — carrier may contain alcohol or animal ingredients', fr: "Arômes — le support peut contenir de l'alcool ou des ingrédients animaux" }
  ];

  const DAIRY = /\b(lait|milk|beurre|butter|creme|cream|fromages?|cheeses?|lactoserum|whey|yaourts?|yogh?o?urts?|caseine?|caseinates?|lactose|ghee|mozzarella|emmental|cheddar|parmesan|mascarpone|ricotta)\b/;
  const FISH = /\b(poissons?|fish|saumon|salmon|thon|tuna|cabillaud|cod|sardines?|maquereau|mackerel|anchois|anchov(y|ies)|colin|hareng|herring|truite|trout)\b/;
  const PLANT_ORIGIN = /(vegeta|vegetable|plant|colza|rapeseed|tournesol|sunflower|palme?|palm|soja|soy|coco|non animal)/;

  const CERT = {
    h: /^(en|fr|ar):(halal|halal-certified|certifie-halal|.*-halal|halal-.*|muslim)$/,
    k: /^(en|fr|he):(kosher|kosher-certified|casher|cacher|kasher|.*-kosher|kosher-.*|orthodox-union-kosher|kosher-parve|kosher-dairy)$/
  };
  const ALC_CAT = /^en:(alcoholic-beverages|wines|red-wines|white-wines|beers|spirits|liqueurs|ciders|champagnes|sparkling-wines)$/;

  function prep(text) {
    let t = ' ' + norm(text) + ' ';
    t = t.replace(NA_DRINK, ' zzna ');
    NEUTRAL.forEach(re => { t = t.replace(re, ' ~ '); });
    NEGATION.forEach(re => { t = t.replace(re, ' ~ '); });
    return t;
  }

  function scanText(text, area, out) {
    if (!text) return;
    const spans = []; // text already explained by a more specific rule
    for (const r of R) {
      const g = new RegExp(r.re.source, 'g');
      let m;
      while ((m = g.exec(text))) {
        const s = m.index, e = s + m[0].length;
        if (r.generic && spans.some(([a, b]) => s < b && e > a)) continue;
        if (r.veg) {
          // "E471 (d'origine végétale)", "mono- et diglycérides d'acides gras végétaux"
          const after = text.slice(e, e + 45).split(/,\s(?![^(]*\))|;|\.\s/)[0];
          if (PLANT_ORIGIN.test(after)) continue;
        }
        if (!r.generic) spans.push([s, e]);
        const before = text.slice(Math.max(0, s - 22), s);
        out.push({ rule: r, word: m[0].trim(), area,
          flavour: !!r.flavourDoubt && /(arome|aroma|flavou?r)/.test(before) });
        break; // one hit per rule per area is enough
      }
    }
  }

  // product: Open Food Facts product object (or {ingredients_text})
  // opts: { strict: bool, lang: 'en'|'fr' }
  function analyze(product, opts) {
    opts = opts || {};
    const S = opts.strict ? 1 : 0, L = opts.lang === 'fr' ? 'fr' : 'en';
    const p = product || {};
    const raw = p.ingredients_text || p['ingredients_text_' + L] || p.ingredients_text_fr || p.ingredients_text_en || '';
    const additives = (p.additives_tags || []).map(a => a.replace(/^en:/, '').toUpperCase());
    const labels = p.labels_tags || [];
    const cats = p.categories_tags || [];

    const t = prep(raw);
    const cut = t.search(TRACES);
    const main = cut >= 0 ? t.slice(0, cut) : t;
    const traces = cut >= 0 ? t.slice(cut) : '';

    const hits = [];
    scanText(main, 'main', hits);
    scanText(traces, 'traces', hits);
    // additives listed by OFF but written only by name in the text
    if (additives.length) scanText(prep(additives.join(', ')), 'main', hits);

    const hasText = raw.trim().length > 0;
    const isAlcoholDrink = cats.some(c => ALC_CAT.test(c));
    const dairy = DAIRY.test(main), fish = FISH.test(main);
    const meat = hits.some(h => h.area === 'main' && (h.rule.id === 'meat' || h.rule.id === 'pork'));

    function verdict(key) {
      const certified = labels.some(l => CERT[key].test(l));
      const reasons = [];
      const seen = new Set();
      for (const h of hits) {
        let lvl = h.rule[key][S];
        if (lvl === OK && !h.rule.note) continue;
        if (h.flavour && lvl === NO) lvl = DOUBT;
        if (h.area === 'traces' && lvl === NO) lvl = DOUBT;
        const k = h.rule.id + h.area;
        if (seen.has(k)) continue; seen.add(k);
        reasons.push({ id: h.rule.id, level: lvl, word: h.word, traces: h.area === 'traces', flavour: !!h.flavour,
          why: h.rule[L] + (h.area === 'traces' ? (L === 'fr' ? ' (traces possibles)' : ' (may contain traces)') : '')
             + (h.flavour ? (L === 'fr' ? ' (dans un arôme)' : ' (in a flavouring)') : '') });
      }
      if (key === 'h' && isAlcoholDrink && !reasons.some(r => r.id === 'alcohol'))
        reasons.push({ id: 'alcohol-drink', level: NO, word: '', why: L === 'fr' ? 'Boisson alcoolisée' : 'Alcoholic drink' });
      if (key === 'k' && meat && dairy)
        reasons.push({ id: 'meat-dairy', level: NO, word: '', why: L === 'fr' ? 'Mélange viande et lait (interdit en cacherout)' : 'Meat mixed with dairy (forbidden under kashrut)' });
      if (key === 'k' && meat && fish)
        reasons.push({ id: 'meat-fish', level: DOUBT, word: '', why: L === 'fr' ? 'Viande et poisson ensemble' : 'Meat and fish together' });

      reasons.sort((a, b) => b.level - a.level);
      const worst = reasons.reduce((m, r) => Math.max(m, r.level), OK);
      let status;
      if (certified) status = 'certified';
      else if (!hasText && !reasons.length) status = 'unknown';
      else status = worst === NO ? 'no' : worst === DOUBT ? 'doubt' : 'ok';
      return { status, certified, reasons };
    }

    return { halal: verdict('h'), kosher: verdict('k'), hasIngredients: hasText };
  }

  const api = { analyze, norm, NO, DOUBT, OK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HK = api;
})(this);
