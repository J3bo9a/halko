// "My avoid list": allergies and foods people don't eat. Each item matches related forms in the main
// European ingredient languages (FR EN DE ES IT NL PT PL), plus Open Food Facts' language-neutral codes.
// Text is matched after HK.split(): accents removed and "sans gluten" / "glutenfrei" removed; phrases like "lait de coco" are handled per item (neutral),
// and "may contain" traces separated from the real ingredients.
import HK from './engine.js';

// name order: en, fr, de, es, it, nl, pt, pl, tr, ar, he, id
const L = ['en', 'fr', 'de', 'es', 'it', 'nl', 'pt', 'pl', 'tr', 'ar', 'he', 'id'];

export const CATALOG = [
  // ——— the 14 EU allergens ———
  { id: 'gluten', group: 'allergen', allergen: 'en:gluten',
    n: ['Gluten (wheat, barley, rye, oats)', 'Gluten (blé, orge, seigle, avoine)', 'Gluten (Weizen, Gerste, Roggen, Hafer)', 'Gluten (trigo, cebada, centeno, avena)', 'Glutine (frumento, orzo, segale, avena)', 'Gluten (tarwe, gerst, rogge, haver)', 'Glúten (trigo, cevada, centeio, aveia)', 'Gluten (pszenica, jęczmień, żyto, owies)', 'Gluten (buğday, arpa, çavdar, yulaf)', 'الغلوتين (القمح، الشعير، الجاودار، الشوفان)', 'גלוטן (חיטה, שעורה, שיפון, שיבולת שועל)', 'Gluten (gandum, jelai, gandum hitam, oat)'],
    re: 'gluten|glutine|glutenu|ble|bles|wheat|weizen\\w*|trigo|frumento|grano|tarwe\\w*|pszen\\w*|orge|barley|gerste\\w*|gersten\\w*|cebada|orzo|gerst|cevada|jeczmie\\w*|seigle|rye|roggen\\w*|centeno|segale|rogge|centeio|zyt\\w*|avoine|oats?|hafer\\w*|avena|haver\\w*|aveia|owies\\w*|owsian\\w*|epeautre|spelt|dinkel\\w*|espelta|farro|kamut|semolina|semoule|semola|seitan|malt|malz\\w*|malta',
    neutral: 'grano saraceno|ble noir|sarrasin|buckwheat|trigo sarraceno|boekweit|trigo mourisco|gryk\\w*|grechka' },
  { id: 'milk', group: 'allergen', allergen: 'en:milk',
    n: ['Milk & lactose', 'Lait & lactose', 'Milch & Laktose', 'Leche y lactosa', 'Latte e lattosio', 'Melk & lactose', 'Leite e lactose', 'Mleko i laktoza', 'Süt ve laktoz', 'الحليب واللاكتوز', 'חלב ולקטוז', 'Susu & laktosa'],
    re: 'lait|laits|milk|milch\\w*|\\w+milch\\w*|leche|latte|latti\\w*|melk\\w*|leite|mlek\\w*|mleczn\\w*|beurre|butter\\w*|mantequilla|burro|boter|manteiga|maslo|creme|cream|sahne|nata|natas|panna|room|smietan\\w*|fromages?|cheeses?|kase|\\w+kase|queso|formaggi\\w*|kaas|\\w+kaas|queijo|ser|sery|lactose|laktose|lattosio|lactosa|laktoz\\w*|lactoserum|whey|molke\\w*|suero|siero|wei|serwatk\\w*|casein\\w*|kasein\\w*|caseinat\\w*|yaourts?|yogh?urt|joghurt|yogur|iogurte|jogurt|ghee|quark|ricotta|mozzarella|mascarpone|emmental\\w*|cheddar|parmesan\\w*|parmigiano',
    neutral: "lait (de|d') ?(coco|amande|soja|avoine|riz|noisette|cajou)|(coconut|almond|soy|soya|oat|rice|cashew) (milk|cream|drink)|(kokos|mandel|hafer|soja|reis|nuss|cashew)(milch|drink|sahne)|(leche|bebida|nata) de (coco|almendras?|avena|soja|arroz)|(latte|bevanda|panna) di (cocco|mandorla|avena|soia|riso)|(kokos|amandel|haver|soja|rijst)(melk|drank|room)|(leite|bebida|natas?) de (coco|amendoa|aveia|soja|arroz)|(mleko|napoj) (kokosowe|migdalowe|owsiane|sojowe|ryzowe)|beurre (de|d') ?(cacao|karite|cacahuete|arachide|amande)|(cocoa|shea|peanut|nut|almond) butter|(kakao|erdnuss|shea|nuss)butter|manteca de (cacao|cacahuete)|burro di (cacao|arachidi)|(cacao|pinda)boter|manteiga de (cacau|amendoim)|maslo (kakaowe|orzechowe)|creme (de|d') ?(coco|marrons?)|fromage vegetal|vegan cheese" },
  { id: 'eggs', group: 'allergen', allergen: 'en:eggs',
    n: ['Eggs', 'Œufs', 'Eier', 'Huevo', 'Uova', 'Eieren', 'Ovos', 'Jaja', 'Yumurta', 'البيض', 'ביצים', 'Telur'],
    re: 'oeufs?|eggs?|eier|ei|eigelb|eiweiss\\w*|vollei\\w*|huevos?|uova|uovo|tuorlo|albume|eieren|eigeel|eiwit|ovos?|gema de ovo|jaj\\w*|zoltk\\w*|albumin\\w*|lysozym\\w*|e ?1105' },
  { id: 'peanuts', group: 'allergen', allergen: 'en:peanuts',
    n: ['Peanuts', 'Arachides', 'Erdnüsse', 'Cacahuetes', 'Arachidi', 'Pinda’s', 'Amendoim', 'Orzeszki ziemne', 'Yer fıstığı', 'الفول السوداني', 'בוטנים', 'Kacang tanah'],
    re: 'arachides?|cacahuetes?|peanuts?|erdnuss\\w*|mani|arachidi|arachid\\w*|pinda\\w*|amendoim|orzeszk\\w* ziemn\\w*|yer fistig\\w*' },
  { id: 'nuts', group: 'allergen', allergen: 'en:nuts',
    n: ['Tree nuts (almond, hazelnut, walnut…)', 'Fruits à coque (amande, noisette, noix…)', 'Schalenfrüchte (Mandel, Haselnuss, Walnuss…)', 'Frutos de cáscara (almendra, avellana, nuez…)', 'Frutta a guscio (mandorla, nocciola, noce…)', 'Noten (amandel, hazelnoot, walnoot…)', 'Frutos de casca rija (amêndoa, avelã, noz…)', 'Orzechy (migdały, laskowe, włoskie…)', 'Sert kabuklu yemişler (badem, fındık, ceviz…)', 'المكسرات (لوز، بندق، جوز…)', 'אגוזים (שקדים, אגוזי לוז, אגוזי מלך…)', 'Kacang pohon (almond, hazelnut, kenari…)'],
    re: 'fruits a coque|noix|noisettes?|amandes?|cajou|pistaches?|pecan\\w*|macadamia|nuts?|almonds?|hazelnuts?|walnuts?|cashews?|pistachios?|nuss|nusse|haselnuss\\w*|mandel\\w*|walnuss\\w*|cashew\\w*|pistazie\\w*|schalenfrucht\\w*|frutos de cascara|almendras?|avellanas?|nueces|nuez|anacardos?|pistachos?|frutta a guscio|mandorl\\w*|nocciol\\w*|noci|noce|anacardi|pistacchi\\w*|noten|amandel\\w*|hazelnoot\\w*|walnoot\\w*|cashewnoot\\w*|amendoas?|avelas?|nozes?|caju|orzech\\w*|migdal\\w*|laskow\\w*|nerkowc\\w*|pistacj\\w*|badem|findik|ceviz',
    neutral: 'noix de coco|noix de muscade|coconut|kokos\\w*|nuez moscada|noce moscata|muskat\\w*' },
  { id: 'soy', group: 'allergen', allergen: 'en:soybeans',
    n: ['Soy', 'Soja', 'Soja', 'Soja', 'Soia', 'Soja', 'Soja', 'Soja', 'Soya', 'الصويا', 'סויה', 'Kedelai'],
    re: 'soja|soy|soya|soia|sojow\\w*|soi|kedelai' },
  { id: 'fish', group: 'allergen', allergen: 'en:fish',
    n: ['Fish', 'Poisson', 'Fisch', 'Pescado', 'Pesce', 'Vis', 'Peixe', 'Ryby', 'Balık', 'السمك', 'דגים', 'Ikan'],
    re: 'poissons?|fish|fisch\\w*|pescados?|pesce|vis|peixe|ryb\\w*|saumon|salmon|lachs|salmone|zalm|salmao|losos\\w*|thon|tuna|thunfisch|atun|tonno|tonijn|atum|tunczyk|cabillaud|cod|kabeljau\\w*|bacalao|merluzzo|bacalhau|dorsz|sardines?|sardin\\w*|anchois|anchov\\w*|sardell\\w*|anchoas?|acciugh\\w*|ansjovis|anchovas?|hareng|herring|hering|arenque|aringa|haring|sledz\\w*|maquereau|mackerel|makrele|caballa|sgombro|makreel|cavala|makrel\\w*|truite|trout|forelle|trucha|trota|forel|truta|pstrag\\w*|colin|merlu|hake|seelachs|balik' },
  { id: 'crustaceans', group: 'allergen', allergen: 'en:crustaceans',
    n: ['Crustaceans (shrimp, crab, lobster)', 'Crustacés (crevette, crabe, homard)', 'Krebstiere (Garnele, Krabbe, Hummer)', 'Crustáceos (gamba, cangrejo, langosta)', 'Crostacei (gambero, granchio, aragosta)', 'Schaaldieren (garnaal, krab, kreeft)', 'Crustáceos (camarão, caranguejo, lagosta)', 'Skorupiaki (krewetki, kraby, homary)', 'Kabuklular (karides, yengeç, ıstakoz)', 'القشريات (روبيان، سلطعون، كركند)', 'סרטנים (שרימפס, סרטן, לובסטר)', 'Krustasea (udang, kepiting, lobster)'],
    re: 'crevettes?|shrimps?|prawns?|homards?|lobsters?|crabes?|crabs?|langoustines?|langoustes?|ecrevisses?|crayfish|crustaces|crustaceans?|garnele\\w*|krabben?|hummer|krebs\\w*|gambas?|langostinos?|camarones?|cangrejos?|langostas?|crustaceos?|gamber\\w*|granchi\\w*|aragost\\w*|crostacei|garnalen|krab|kreeft|schaaldieren|camarao|camaroes|caranguejos?|lagostas?|krewet\\w*|krab\\w*|homar\\w*|skorupiak\\w*|surimi|karides|udang' },
  { id: 'molluscs', group: 'allergen', allergen: 'en:molluscs',
    n: ['Molluscs (mussels, squid, oysters)', 'Mollusques (moules, calamars, huîtres)', 'Weichtiere (Muscheln, Tintenfisch, Austern)', 'Moluscos (mejillones, calamar, ostras)', 'Molluschi (cozze, calamari, ostriche)', 'Weekdieren (mosselen, inktvis, oesters)', 'Moluscos (mexilhões, lulas, ostras)', 'Mięczaki (małże, kalmary, ostrygi)', 'Yumuşakçalar (midye, kalamar, istiridye)', 'الرخويات (بلح البحر، حبار، محار)', 'רכיכות (מולים, קלמרי, צדפות)', 'Moluska (kerang, cumi, tiram)'],
    re: 'moules?|mussels?|huitres?|oysters?|calamars?|squids?|seiches?|poulpes?|octopus|escargots?|snails?|palourdes?|clams?|saint-jacques|scallops?|mollusques|molluscs?|\\w*muscheln?|austern?|tintenfisch\\w*|weichtier\\w*|schnecken?|mejillones?|ostras?|calamares?|pulpo|almejas?|moluscos?|cozze|ostriche|calamari|polpo|vongole|molluschi|mosselen|oesters?|inktvis|weekdieren|mexilho(es|ao)|lulas?|polvo|ameijoas?|malze|ostryg\\w*|kalmar\\w*|osmiornic\\w*|mieczak\\w*|midye|kalamar|cumi' },
  { id: 'celery', group: 'allergen', allergen: 'en:celery',
    n: ['Celery', 'Céleri', 'Sellerie', 'Apio', 'Sedano', 'Selderij', 'Aipo', 'Seler', 'Kereviz', 'الكرفس', 'סלרי', 'Seledri'],
    re: 'celeri|celery|celeriac|sellerie\\w*|apio|sedano|selderij|aipo|seler\\w*|kereviz|seledri' },
  { id: 'mustard', group: 'allergen', allergen: 'en:mustard',
    n: ['Mustard', 'Moutarde', 'Senf', 'Mostaza', 'Senape', 'Mosterd', 'Mostarda', 'Gorczyca / musztarda', 'Hardal', 'الخردل', 'חרדל', 'Mustard'],
    re: 'moutarde|mustard|senf\\w*|mostaza|senape|mosterd|mostarda|gorczyc\\w*|musztard\\w*|hardal' },
  { id: 'sesame', group: 'allergen', allergen: 'en:sesame-seeds',
    n: ['Sesame', 'Sésame', 'Sesam', 'Sésamo', 'Sesamo', 'Sesam', 'Sésamo', 'Sezam', 'Susam', 'السمسم', 'שומשום', 'Wijen'],
    re: 'sesame|sesam\\w*|ajonjoli|sezam\\w*|tahini|tahin|susam|wijen' },
  { id: 'sulphites', group: 'allergen', allergen: 'en:sulphur-dioxide-and-sulphites',
    n: ['Sulphites (E220–E228)', 'Sulfites (E220–E228)', 'Sulfite (E220–E228)', 'Sulfitos (E220–E228)', 'Solfiti (E220–E228)', 'Sulfieten (E220–E228)', 'Sulfitos (E220–E228)', 'Siarczyny (E220–E228)', 'Sülfitler (E220–E228)', 'الكبريتيت (E220–E228)', 'סולפיטים (E220–E228)', 'Sulfit (E220–E228)'],
    re: 'sulfites?|sulphites?|anhydride sulfureux|sulfur dioxide|sulphur dioxide|\\w*disulfit\\w*|metabisulfit\\w*|e ?22[0-8]|sulfit\\w*|schwefeldioxid|sulfitos?|anhidrido sulfuroso|solfiti|anidride solforosa|sulfiet\\w*|zwaveldioxide|dioxido de enxofre|siarczyn\\w*|dwutlenek siarki' },
  { id: 'lupin', group: 'allergen', allergen: 'en:lupin',
    n: ['Lupin', 'Lupin', 'Lupine', 'Altramuz', 'Lupino', 'Lupine', 'Tremoço', 'Łubin', 'Acı bakla', 'الترمس', 'תורמוס', 'Lupin'],
    re: 'lupin\\w*|altramuz\\w*|lupino|tremoc\\w*|lubin\\w*' },
  // ——— other foods people avoid ———
  { id: 'onion', group: 'food', tags: ['onion', 'shallot', 'spring-onion'],
    n: ['Onion (incl. shallot, spring onion)', 'Oignon (dont échalote, ciboule)', 'Zwiebel (inkl. Schalotte, Lauchzwiebel)', 'Cebolla (incl. chalota, cebolleta)', 'Cipolla (incl. scalogno, cipollotto)', 'Ui (incl. sjalot, lente-ui)', 'Cebola (incl. chalota, cebolinho)', 'Cebula (w tym szalotka, dymka)', 'Soğan (arpacık, taze soğan dahil)', 'البصل (يشمل الكراث الأندلسي والبصل الأخضر)', 'בצל (כולל שאלוט, בצל ירוק)', 'Bawang bombay (termasuk bawang merah, daun bawang)'],
    re: 'oignons?|echalotes?|ciboules?|onions?|shallots?|scallions?|zwiebel\\w*|schalotte\\w*|lauchzwiebel\\w*|cebollas?|cebolletas?|chalotas?|cipoll\\w*|scalogn\\w*|uien|ui|sjalot\\w*|cebolas?|cebolinhos?|cebul\\w*|szalotk\\w*|dymk\\w*|sogan|bawang bombay|bawang merah|daun bawang' },
  { id: 'garlic', group: 'food', tags: ['garlic'],
    n: ['Garlic', 'Ail', 'Knoblauch', 'Ajo', 'Aglio', 'Knoflook', 'Alho', 'Czosnek', 'Sarımsak', 'الثوم', 'שום', 'Bawang putih'],
    re: 'ail|aulx|garlic|knoblauch\\w*|ajo|ajos|aglio|knoflook|alho|czosn\\w*|sarimsak|bawang putih' },
  { id: 'palm', group: 'food', tags: ['palm-oil', 'palm-fat', 'palm-kernel-oil'],
    n: ['Palm oil', 'Huile de palme', 'Palmöl', 'Aceite de palma', 'Olio di palma', 'Palmolie', 'Óleo de palma', 'Olej palmowy', 'Palm yağı', 'زيت النخيل', 'שמן דקלים', 'Minyak sawit'],
    re: '(huile|graisse|matiere grasse) de palme|palmiste|palm oil|palm fat|palm kernel|palmol|palmfett|palmkern\\w*|(aceite|grasa) de palma|palmiste|(olio|grasso) di palma|palmolie|palmvet|(oleo|gordura) de palma|(olej|tluszcz) palmow\\w*|palm yag\\w*|minyak sawit|sawit' },
  { id: 'sugar', group: 'food',
    n: ['Added sugar & syrups', 'Sucres ajoutés et sirops', 'Zucker & Sirupe', 'Azúcar y jarabes', 'Zuccheri e sciroppi', 'Suiker & stropen', 'Açúcar e xaropes', 'Cukier i syropy', 'Şeker ve şuruplar', 'السكر المضاف والشراب', 'סוכר וסירופים', 'Gula & sirup'],
    re: 'sucres?|sugars?|zucker|azucar|zucchero|suiker|acucar|cukier|sirop\\w*|syrups?|sirup\\w*|jarabe\\w*|sciropp\\w*|stroop|xarope|syrop\\w*|glucose|fructose|dextrose|saccharose|sucrose|maltodextrin\\w*|seker|gula' },
  { id: 'sweeteners', group: 'food',
    n: ['Sweeteners (aspartame, sucralose…)', 'Édulcorants (aspartame, sucralose…)', 'Süßstoffe (Aspartam, Sucralose…)', 'Edulcorantes (aspartamo, sucralosa…)', 'Dolcificanti (aspartame, sucralosio…)', 'Zoetstoffen (aspartaam, sucralose…)', 'Edulcorantes (aspartame, sucralose…)', 'Słodziki (aspartam, sukraloza…)', 'Tatlandırıcılar (aspartam, sukraloz…)', 'المحليات (الأسبارتام، السكرالوز…)', 'ממתיקים (אספרטיים, סוכרלוז…)', 'Pemanis (aspartam, sukralosa…)'],
    re: 'edulcorants?|sweeteners?|sussstoff\\w*|edulcorantes?|dolcificant\\w*|zoetstof\\w*|slodzik\\w*|aspartam\\w*|e ?951|sucralos\\w*|sukraloz\\w*|e ?955|acesulfam\\w*|e ?950|saccharin\\w*|sacarin\\w*|e ?954|cyclamat\\w*|ciclamat\\w*|e ?952|steviol\\w*|stevia|e ?960|sorbitol|e ?420|maltitol|e ?965|xylitol|e ?967|erythritol|eritritol|e ?968|tatlandirici\\w*|pemanis' },
  { id: 'msg', group: 'food',
    n: ['MSG / glutamate (E620–E625)', 'Glutamate (E620–E625)', 'Glutamat (E620–E625)', 'Glutamato (E620–E625)', 'Glutammato (E620–E625)', 'Glutamaat (E620–E625)', 'Glutamato (E620–E625)', 'Glutaminian (E620–E625)', 'Glutamat (E620–E625)', 'الغلوتامات (E620–E625)', 'גלוטמט (E620–E625)', 'MSG / glutamat (E620–E625)'],
    re: 'glutamate?s?|glutamat\\w*|glutamato|glutammato|glutamaat|glutaminian\\w*|e ?62[0-5]|msg|micin' },
  { id: 'nitrites', group: 'food',
    n: ['Nitrites & nitrates (E249–E252)', 'Nitrites et nitrates (E249–E252)', 'Nitrite & Nitrate (E249–E252)', 'Nitritos y nitratos (E249–E252)', 'Nitriti e nitrati (E249–E252)', 'Nitrieten & nitraten (E249–E252)', 'Nitritos e nitratos (E249–E252)', 'Azotyny i azotany (E249–E252)', 'Nitrit ve nitratlar (E249–E252)', 'النتريت والنترات (E249–E252)', 'ניטריטים וניטרטים (E249–E252)', 'Nitrit & nitrat (E249–E252)'],
    re: 'nitrites?|nitrates?|nitrit\\w*|nitrat\\w*|nitriti|nitrati|nitriet\\w*|azotyn\\w*|azotan\\w*|e ?2(49|50|51|52)' },
  { id: 'colours', group: 'food',
    n: ['Food colourings (E100–E199)', 'Colorants (E100–E199)', 'Farbstoffe (E100–E199)', 'Colorantes (E100–E199)', 'Coloranti (E100–E199)', 'Kleurstoffen (E100–E199)', 'Corantes (E100–E199)', 'Barwniki (E100–E199)', 'Renklendiriciler (E100–E199)', 'الملونات (E100–E199)', 'צבעי מאכל (E100–E199)', 'Pewarna (E100–E199)'],
    re: 'colorants?|colou?rings?|farbstoff\\w*|colorantes?|coloranti|kleurstof\\w*|corantes?|barwnik\\w*|renklendirici\\w*|pewarna|e ?1[0-9][0-9][a-z]?' },
  { id: 'caffeine', group: 'food',
    n: ['Caffeine & coffee', 'Caféine et café', 'Koffein & Kaffee', 'Cafeína y café', 'Caffeina e caffè', 'Cafeïne & koffie', 'Cafeína e café', 'Kofeina i kawa', 'Kafein ve kahve', 'الكافيين والقهوة', 'קפאין וקפה', 'Kafein & kopi'],
    re: 'cafe|cafeine|coffee|caffeine|koffein\\w*|kaffee\\w*|cafeina|caffe|caffeina|koffie|cafeine|kofein\\w*|kawa|kawy|guarana|kahve|kafein|kopi' },
  { id: 'cocoa', group: 'food',
    n: ['Cocoa & chocolate', 'Cacao et chocolat', 'Kakao & Schokolade', 'Cacao y chocolate', 'Cacao e cioccolato', 'Cacao & chocolade', 'Cacau e chocolate', 'Kakao i czekolada', 'Kakao ve çikolata', 'الكاكاو والشوكولاتة', 'קקאו ושוקולד', 'Kakao & cokelat'],
    re: 'cacao|cocoa|kakao\\w*|cacau|chocolat\\w*|schokolad\\w*|cioccolat\\w*|chocola\\w*|czekolad\\w*|cikolata|cokelat' },
  { id: 'corn', group: 'food',
    n: ['Corn / maize', 'Maïs', 'Mais', 'Maíz', 'Mais', 'Maïs', 'Milho', 'Kukurydza', 'Mısır', 'الذرة', 'תירס', 'Jagung'],
    re: 'mais|corn|maize|maiz|granoturco|milho|kukurydz\\w*|misir|jagung|cornflour|polenta' },
  { id: 'tomato', group: 'food',
    n: ['Tomato', 'Tomate', 'Tomate', 'Tomate', 'Pomodoro', 'Tomaat', 'Tomate', 'Pomidor', 'Domates', 'الطماطم', 'עגבנייה', 'Tomat'],
    re: 'tomates?|tomato\\w*|tomaten?\\w*|pomodor\\w*|tomaat|pomidor\\w*|domates|tomat' },
  { id: 'chili', group: 'food',
    n: ['Chili & hot pepper', 'Piment', 'Chili & Peperoni', 'Guindilla y chile', 'Peperoncino', 'Chilipeper', 'Pimenta / malagueta', 'Chili / ostra papryka', 'Acı biber', 'الفلفل الحار', 'צ׳ילי / פלפל חריף', 'Cabai'],
    re: 'piments?|chili\\w*|chilli\\w*|cayenne|jalapeno|chipotle|guindilla|chiles?|peperoncin\\w*|malagueta|pimenta|ostra papryka|aci biber|cabai|harissa' },
  { id: 'mushrooms', group: 'food',
    n: ['Mushrooms', 'Champignons', 'Pilze', 'Setas / champiñones', 'Funghi', 'Paddenstoelen', 'Cogumelos', 'Grzyby', 'Mantar', 'الفطر', 'פטריות', 'Jamur'],
    re: 'champignons?|mushrooms?|pilz\\w*|setas|hongos|champinones|funghi|fungh?i|paddenstoel\\w*|cogumelos?|grzyb\\w*|pieczark\\w*|mantar|jamur' },
  { id: 'coconut', group: 'food',
    n: ['Coconut', 'Noix de coco', 'Kokosnuss', 'Coco', 'Cocco', 'Kokos', 'Coco', 'Kokos', 'Hindistan cevizi', 'جوز الهند', 'קוקוס', 'Kelapa'],
    re: 'noix de coco|coco|coconut|kokos\\w*|cocco|kelapa|hindistan cevizi' },
  { id: 'honey', group: 'food',
    n: ['Honey', 'Miel', 'Honig', 'Miel', 'Miele', 'Honing', 'Mel', 'Miód', 'Bal', 'العسل', 'דבש', 'Madu'],
    re: 'miel|honey|honig|miele|honing|mel|miod\\w*|madu' },
  { id: 'yeast', group: 'food',
    n: ['Yeast', 'Levure', 'Hefe', 'Levadura', 'Lievito', 'Gist', 'Levedura', 'Drożdże', 'Maya', 'الخميرة', 'שמרים', 'Ragi'],
    re: 'levures?|yeast|\\w*hefe\\w*|levadura|lievito|gist|levedura|fermento|drozdz\\w*|ragi' },
  { id: 'beef', group: 'food', tags: ['beef', 'bovine-gelatin', 'beef-fat'],
    n: ['Beef', 'Bœuf', 'Rind', 'Ternera / vacuno', 'Manzo', 'Rundvlees', 'Carne de vaca', 'Wołowina', 'Sığır eti', 'لحم البقر', 'בקר', 'Daging sapi'],
    re: 'boeuf|beef|bovin\\w*|rind|rinder\\w*|rinds\\w*|\\w*rindfleisch|ternera|vacuno|manzo|bovino|rund|rundvlees|runder\\w*|carne de vaca|wolow\\w*|sigir|sapi' }
];

export const NAME_LANGS = L;
export const itemName = (item, lang) => (item.n && (item.n[L.indexOf(lang)] || item.n[0])) || item.label || item.id;
export const byId = id => CATALOG.find(x => x.id === id);

const cache = {};
function regexFor(item) {
  if (cache[item.id]) return cache[item.id];
  let src = item.re;
  if (!src && item.label) { // custom ingredient typed by the user: match the word and simple plurals/compounds
    const w = HK.norm(item.label).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    src = w ? `\\w*${w}\\w*` : null;
  }
  const r = src ? { re: new RegExp('\\b(' + src + ')\\b'), neutral: item.neutral ? new RegExp('\\b(' + item.neutral + ')\\b', 'g') : null } : null;
  cache[item.id] = r;
  return r;
}
// OFF codes like "en:onion-powder" → "onion powder"
const tagText = list => HK.norm((list || []).filter(x => /^en:/.test(x)).map(x => x.slice(3).replace(/-/g, ' ')).join(', '));

/**
 * Check a product against the user's avoid list.
 * avoid: [{ id }] for catalogue items, or [{ id: 'custom:…', label }] for typed ingredients.
 * Returns [{ id, item, level: 'contains' | 'traces', word }].
 */
export function checkAvoid(product, text, avoid) {
  if (!avoid || !avoid.length || !product) return [];
  const { main, traces } = HK.split(text || '', true);
  const ingTags = tagText(product.ingredients_tags);
  const trTags = tagText(product.traces_tags);
  const allergens = product.allergens_tags || [];
  const traceAllergens = product.traces_tags || [];
  const out = [];
  for (const a of avoid) {
    const item = a.label ? { id: a.id, label: a.label } : byId(a.id);
    if (!item) continue;
    const r = regexFor(item);
    if (!r) continue;
    const clean = s => (r.neutral ? s.replace(r.neutral, ' ~ ') : s);
    const m = clean(main).match(r.re) || clean(ingTags).match(r.re);
    if (m || (item.allergen && allergens.includes(item.allergen))) { out.push({ id: a.id, item, level: 'contains', word: m ? m[0] : '' }); continue; }
    const tm = clean(traces).match(r.re) || clean(trTags).match(r.re);
    if (tm || (item.allergen && traceAllergens.includes(item.allergen))) out.push({ id: a.id, item, level: 'traces', word: tm ? tm[0] : '' });
  }
  return out;
}
