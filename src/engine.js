/* Halal & kosher rules engine. Works in the browser (window.HK) and Node (module.exports). */
(function (root) {
  const NO = 2, DOUBT = 1, OK = 0;

  // Strip accents, lowercase, unify punctuation.
  function norm(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/œ/g, 'oe').replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/đ/g, 'd').replace(/ı/g, 'i')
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
    /\b(levure de biere|brewer'?s yeast)\b/g,
    // same traps in other European languages
    /\b(kokos|mandel|hafer|soja|reis|nuss|cashew)(milch|drink|sahne)\b/g, /\b(kakao|erdnuss|shea|nuss)butter\b/g,
    /\b(leche|bebida|nata) de (coco|almendras?|avena|soja|arroz)\b/g, /\bmanteca de cacao\b/g, /\bmantequilla de (cacahuete|mani)\b/g,
    /\b(latte|bevanda|panna) di (cocco|mandorla|avena|soia|riso)\b/g, /\bburro di (cacao|arachidi)\b/g,
    /\b(kokos|amandel|haver|soja|rijst)(melk|drank|room)\b/g, /\b(cacao|pinda)boter\b/g,
    /\b(leite|bebida|natas?) de (coco|amendoa|aveia|soja|arroz)\b/g, /\bmanteiga de (cacau|amendoim)\b/g,
    /\b(mleko|napoj) (kokosowe|migdalowe|owsiane|sojowe|ryzowe)\b/g, /\bmaslo (kakaowe|orzechowe)\b/g,
    /\b(branntwein|tafel|sprit|apfel|reis|malz|kraeuter|krauter)essig\b/g, /\b(vinagre|aceto) (de alcohol|di alcol|de manzana|di mele|de sidra|de arroz|di riso|de alcool|de maca)\b/g,
    /\b(appel|natuur|alcohol)?azijn\b/g, /\bocet (spirytusowy|jablkowy|ryzowy)\b/g,
    /\b(bierhefe|levadura de cerveza|lievito di birra|biergist|levedura de cerveja|fermento de cerveja|drozdze piwne)\b/g,
    /\b(mikrobielles|vegetarisches|pflanzliches) lab\b/g, /\b(microbial|vegetarian) rennet\b/g, /\b(presure|coagulant) (microbienne?|vegetale?)\b/g,
    /\b(cuajo|caglio|coalho|stremsel|podpuszczka) (microbiano|microbico|vegetal|vegetale|microbiele?|mikrobiologiczna)\b/g,
    /\b(fromage|queso|formaggio|kaas|queijo|ser|kase) (vegano|vegan|vegetal|vegetale|vegetaal|weganski)\b/g
  ];
  // "sans alcool", "without gelatin", "alcohol-free" → remove the negated word
  const NEGATION = [
    /\b(sans|without|free from|exempt de)\s+(?:ajout de |added |d'|de )?([a-z'-]+(?: de [a-z]+)?)/g,
    /\b([a-z]+)[- ]free\b/g,
    /\b0 ?% (alcool|alcohol)\b/g,
    /\b(ohne|sin|senza|zonder|sem|bez)\s+(?:zusatz von |zugesetzte?n? |anadir |anadido |aggiunta di |aggiunt[oi] |toegevoegde? |adicao de |adicionad[oa] |dodatku )?([a-z'-]+)/g,
    /\b([a-z]+)frei\b/g
  ];
  // "bière sans alcool" can still hold up to ~0.5–1.2% alcohol: flag before negations are stripped
  const NA_DRINK = /\b((biere|vin|cidre|beer|wine|cider|sangria)s? (sans alcool|desalcoolisee?|0[,.]0 ?%)|(alcohol[- ]free|non[- ]alcoholic|dealcoholi[sz]ed) (beer|wine|cider)s?|(beer|wine|cider) (0[.,]0 ?%|alcohol[- ]free)|alkoholfreie?s? (bier|wein|weissbier)|(bier|wein),? alkoholfrei|(cerveza|vino|sidra) (sin alcohol|0[,.]0)|(birra|vino) analcolic[oa]|alcoholvrije? (bier|wijn)|(cerveja|vinho) sem alcool|(piwo|wino) bezalkoholowe)\b/g;
  const TRACES = /(peut contenir|traces? (eventuelles? )?d|may contain|could contain|contains traces|fabrique dans un atelier|produced in a factory|kann spuren|spuren von|enthalt moglicherweise|kann .{0,40}enthalten|puede contener|trazas de|puo contenere|tracce di|kan sporen|sporen van|kan .{0,30}bevatten|pode conter|vestigios de|moze zawierac|sladowe ilosci)/;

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


  const EXTRA = {
    pork: '\\b(schwein\\w*|\\w+schweine?\\w*|speck|\\w+speck|schinken|\\w+schinken|schmalz|cerdo|porcino|jamon|tocino|panceta|maiale|suin[oa]|strutto|lardo|varken\\w*|spek|reuzel|porco|suino|banha|presunto|toucinho|wieprz\\w*|smalec|boczek|szynk\\w*)\\b',
    blood: '\\b(blut\\w*|sangre|sangue|bloed|krew)\\b',
    'pork-likely': '\\b(salame|salchichon|fuet|sobrasada|mortadela|kielbas\\w*|\\w*wurst|salsicce?|chourico|worst)\\b',
    'wine-vinegar': '\\b(\\w*weinessig|vinagre de (vino|vinho|jerez)|aceto (di vino|balsamico)|wijnazijn|ocet winny|vinagre balsamico)\\b',
    alcohol: '\\b(alkohol(?!frei)\\w*|ethylalkohol|wein|(?!schw)\\w+wein|bier|\\w+bier|weinbrand|branntwein|likor|vino|cerveza|ron|licor|alcol|birra|liquore|wijn|likeur|vinho|cerveja|wino|piwo|likier|spirytus|wodka|sidra|sidro|prosecco|sekt|cava)\\b',
    'grape-alc': '\\b(wein|(?!schw)\\w+wein|weinbrand|vino|wijn|vinho|wino|prosecco|sekt|cava)\\b',
    'grape-juice': '\\b(traubensaft\\w*|traubenmost|zumo de uva|mosto de uva|succo d\'uva|mosto d\'uva|druivensap|sumo de uva|sok winogronowy|soku winogronowego)\\b',
    'gelatin-fish': '\\b(fischgelatine|gelatina (de pescado|di pesce|de peixe)|visgelatine|zelatyna rybna)\\b',
    'gelatin-beef': '\\b(rind(er)?gelatine|gelatina (bovina|de (res|vacuno|bovino|vaca))|rundergelatine|zelatyna wolowa)\\b',
    gelatin: '\\b(gelatina|zelatyna|\\w+gelatine)\\b',
    carmine: '\\b(karmin\\w*|cochenille|carminio|karmijn|cochonilha|koszenila)\\b',
    insects: '\\b(insekten\\w*|insectos?|insetti|insecten|insetos?|owad\\w*|mehlwurm\\w*|grillen)\\b',
    shellac: '\\b(schellack|goma laca|gommalacca|schellak|szelak)\\b',
    shellfish: '\\b(garnele\\w*|krabben?|\\w*muscheln?|hummer|tintenfisch\\w*|krebstier\\w*|weichtier\\w*|gambas?|langostinos?|camarones?|mejillones?|calamares?|pulpo|almejas?|mariscos?|crustaceos?|moluscos?|gamber(i|etti)|cozze|vongole|calamari|polpo|frutti di mare|crostacei|molluschi|garnalen|mosselen|inktvis|kreeft|schaaldieren|weekdieren|camarao|camaroes|mexilho(es|ao)|lulas?|polvo|krewet\\w*|malze|kalmar\\w*|skorupiak\\w*|mieczak\\w*)\\b',
    'fish-nonkosher': '\\b(aal|anguila|anguilla|paling|enguia|wegorz|tiburon|squalo|haai|tubarao|rekin|wels|siluro|meerval|seeteufel)\\b',
    meat: '\\b(\\w*fleisch\\w*|rind|rinder\\w*|rinds\\w*|huhn|huhner\\w*|hahnchen\\w*|huhnchen\\w*|pute\\w*|truthahn|ente|lamm\\w*|kalb\\w*|geflugel\\w*|kaninchen|pferd\\w*|carne|ternera|vacuno|pollo|pavo|pato|cordero|conejo|caballo|manzo|tacchino|anatra|agnello|vitello|coniglio|cavallo|vlees\\w*|rund|rundvlees|runder\\w*|kip|kippen\\w*|kalkoen|eend|konijn|paard\\w*|frango|borrego|cordeiro|vitela|coelho|cavalo|mieso|miesa|wolow\\w*|kurczak\\w*|kurcz\\w*|indyk\\w*|kaczk\\w*|jagniec\\w*|cielec\\w*|drob(iu|iowe?|iowa|iowy)?|krolik\\w*|konin\\w*)\\b',
    'meat-nonkosher': '\\b(kaninchen|pferd\\w*|conejo|caballo|coniglio|cavallo|konijn|paard\\w*|coelho|cavalo|krolik\\w*|konin\\w*)\\b',
    'animal-fat': '\\b(tierische[sn]? fett\\w*|fett,? tierisch|grasas? animal(es)?|grass[oi] animal[ei]|dierlijke? vet\\w*|gorduras? anima(l|is)|tluszcz zwierzecy|rindertalg|talg|sebo|sego)\\b',
    rennet: '\\b(lab|tierisches lab|kalberlab|cuajo|caglio|stremsel|coalho|podpuszczk\\w*)\\b',
    cheese: '\\b(kase|\\w+kase|queso|formaggio|formaggi|kaas|\\w+kaas|queijo|ser|sery|grana padano|pecorino|manchego|gorgonzola)\\b',
    whey: '\\b(molke\\w*|suero( lacteo| de leche)?|siero( di latte)?|wei|weipoeder|soro (de leite|lacteo)|serwatk\\w*)\\b',
    emulsifiers: '\\b(mono\\w*[ -]+(et|and|und|y|e|en|i)[ -]+di ?gl[iy]cer[iy]d\\w*|(mono|di)gl[iy]cer[iy]d\\w*)',
    glycerol: '\\b(glycerin\\w*|glicerin\\w*|glicerol\\w*)\\b',
    stearic: '\\b(stearin\\w*|acido (estearico|stearico)|stearinezuur|kwas stearynowy|stearat\\w*|estearato|stearato)\\b',
    cysteine: '\\b(l-? ?c[iy]ste[i]?n[ae]?|cystein|cisteina)\\b',
    bone: '\\b(knochen\\w*|fosfato de (hueso|osso)|fosfato d\'osso|beenderfosfaat|fosforan kostny)\\b',
    flavour: '\\b(aromen|aroma|aromas|aromi|aromat\\w*)\\b'
  };
  for (const r of R) if (EXTRA[r.id]) r.re = new RegExp(r.re.source + '|' + EXTRA[r.id]);

  const DAIRY = /\b(milch\w*|sahne|kase|\w+kase|quark|joghurt|leche|nata|mantequilla|queso|yogur|latte|panna|burro|formaggio|yogurt|melk\w*|room|boter|kaas|\w+kaas|leite|manteiga|queijo|iogurte|mlek\w*|smietan\w*|maslo|jogurt|lait|milk|beurre|butter|creme|cream|fromages?|cheeses?|lactoserum|whey|yaourts?|yogh?o?urts?|caseine?|caseinates?|lactose|ghee|mozzarella|emmental|cheddar|parmesan|mascarpone|ricotta)\b/;
  const FISH = /\b(fisch\w*|lachs|thunfisch|kabeljau|pescado|atun|bacalao|pesce|tonno|salmone|merluzzo|vis|zalm|tonijn|kabeljauw|peixe|atum|salmao|bacalhau|ryb\w*|losos\w*|tunczyk|dorsz|anchoas?|acciughe|sardell\w*|poissons?|fish|saumon|salmon|thon|tuna|cabillaud|cod|sardines?|maquereau|mackerel|anchois|anchov(y|ies)|colin|hareng|herring|truite|trout)\b/;
  const PLANT_ORIGIN = /(pflanz|plantaard|roslin|bitkisel|vegeta|vegetable|plant|colza|rapeseed|tournesol|sunflower|palme?|palm|soja|soy|coco|non animal)/;

  const CERT = {
    h: /^[a-z]{2}:(halal|helal|halal-certified|certifie-halal|.*-halal|halal-.*|muslim)$/,
    k: /^[a-z]{2}:(kosher|koscher|koosjer|koszern\w*|kosher-certified|casher|cacher|kasher|.*-kosher|kosher-.*|orthodox-union-kosher|kosher-parve|kosher-dairy)$/
  };
  const ALC_CAT = /^en:(alcoholic-beverages|wines|red-wines|white-wines|beers|spirits|liqueurs|ciders|champagnes|sparkling-wines)$/;

  function prep(text, keepNeutral) {
    let t = ' ' + norm(text) + ' ';
    t = t.replace(NA_DRINK, ' zzna ');
    if (!keepNeutral) NEUTRAL.forEach(re => { t = t.replace(re, ' ~ '); });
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
  // opts: { strict: bool, lang: 'en'|'fr', overrides: { [ruleId]: { h?: 'ok'|'no', k?: 'ok'|'no' } } }
  function analyze(product, opts) {
    opts = opts || {};
    const OV = opts.overrides || {};
    const override = (id, key, lvl) => {
      const o = OV[id] && OV[id][key];
      return o === 'ok' ? OK : o === 'no' ? NO : lvl;
    };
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
    // OFF's language-neutral ingredient codes ("en:pork-gelatin"): catch packs in languages the word lists miss
    const tagText = list => prep((list || []).filter(x => /^en:/.test(x)).map(x => x.slice(3).replace(/-/g, ' ')).join(', '));
    const ingTags = tagText(p.ingredients_tags);
    if (ingTags.trim()) scanText(ingTags, 'main', hits);
    const traceTags = tagText(p.traces_tags);
    if (traceTags.trim()) scanText(traceTags, 'traces', hits);

    const hasText = raw.trim().length > 0 || (p.ingredients_tags || []).length > 0;
    const isAlcoholDrink = cats.some(c => ALC_CAT.test(c));
    const dairy = DAIRY.test(main) || DAIRY.test(ingTags), fish = FISH.test(main) || FISH.test(ingTags);
    const meat = hits.some(h => h.area === 'main' && (h.rule.id === 'meat' || h.rule.id === 'pork'));

    function verdict(key) {
      const certified = labels.some(l => CERT[key].test(l));
      const reasons = [];
      const seen = new Set();
      for (const h of hits) {
        const base = h.rule[key][S];
        let lvl = override(h.rule.id, key, base);
        const userSet = lvl !== base;
        if (lvl === OK && (!h.rule.note || userSet)) continue;
        if (h.flavour && lvl === NO) lvl = DOUBT;
        if (h.area === 'traces' && lvl === NO) lvl = DOUBT;
        const k = h.rule.id + h.area;
        if (seen.has(k)) continue; seen.add(k);
        reasons.push({ id: h.rule.id, level: lvl, word: h.word, traces: h.area === 'traces', flavour: !!h.flavour, custom: userSet,
          why: h.rule[L] + (h.area === 'traces' ? (L === 'fr' ? ' (traces possibles)' : ' (may contain traces)') : '')
             + (h.flavour ? (L === 'fr' ? ' (dans un arôme)' : ' (in a flavouring)') : '') });
      }
      const extra = (id, lvl, why) => { const l = override(id, key, lvl); if (l > OK) reasons.push({ id, level: l, word: '', why, custom: l !== lvl }); };
      if (key === 'h' && isAlcoholDrink && !reasons.some(r => r.id === 'alcohol'))
        extra('alcohol-drink', NO, L === 'fr' ? 'Boisson alcoolisée' : 'Alcoholic drink');
      if (key === 'k' && meat && dairy)
        extra('meat-dairy', NO, L === 'fr' ? 'Mélange viande et lait (interdit en cacherout)' : 'Meat mixed with dairy (forbidden under kashrut)');
      if (key === 'k' && meat && fish)
        extra('meat-fish', DOUBT, L === 'fr' ? 'Viande et poisson ensemble' : 'Meat and fish together');

      reasons.sort((a, b) => b.level - a.level);
      const worst = reasons.reduce((m, r) => Math.max(m, r.level), OK);
      let status;
      if (certified) status = 'certified';
      else if (!hasText && !reasons.length) status = 'unknown';
      else status = worst === NO ? 'no' : worst === DOUBT ? 'doubt' : 'ok';
      return { status, certified, reasons };
    }

    // kosher category: meat (fleishig), dairy (milchig) or pareve — from labels first, then ingredients
    let kosherType;
    if (labels.some(l => /:kosher-dairy$|:kosher-milchig$/.test(l))) kosherType = 'dairy';
    else if (labels.some(l => /:kosher-(parve|pareve)$/.test(l))) kosherType = 'pareve';
    else if (labels.some(l => /:kosher-meat$|:kosher-fleishig$/.test(l))) kosherType = 'meat';
    else if (meat && dairy) kosherType = 'meat-dairy';
    else if (meat) kosherType = 'meat';
    else if (dairy) kosherType = 'dairy';
    else if (fish) kosherType = 'fish';
    else kosherType = hasText ? 'pareve' : 'unknown';

    return { halal: verdict('h'), kosher: verdict('k'), hasIngredients: hasText, kosherType };
  }

  // rules people most often disagree on — the ones "My rules" lets users change
  const DEBATED = ['emulsifiers', 'glycerol', 'stearic', 'flavour', 'gelatin-beef', 'gelatin-fish', 'shellac', 'carmine', 'insects', 'wine-vinegar',
    'na-drink', 'rennet', 'cheese', 'whey', 'nucleotides', 'shellfish', 'cysteine', 'bone', 'meat', 'grape-juice'];
  // normalised text split into main ingredients and "may contain" traces (negations and harmless phrases removed)
  // keepNeutral: leave phrases like "lait de coco" in place (the avoid list handles them per item)
  function split(text, keepNeutral) {
    const t = prep(text, keepNeutral);
    const cut = t.search(TRACES);
    return cut >= 0 ? { main: t.slice(0, cut), traces: t.slice(cut) } : { main: t, traces: '' };
  }
  const api = { analyze, norm, split, NO, DOUBT, OK, DEBATED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HK = api;
})(this);
