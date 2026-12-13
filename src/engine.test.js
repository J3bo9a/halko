// Tests on product records shaped like Open Food Facts API responses.
const HK = require('./engine.js');
const T = [
  // name, product, opts, expected halal, expected kosher, [reason ids that must appear]
  ['Pork-gelatin sweets', { ingredients_text: 'Sirop de glucose, sucre, gélatine de porc, dextrose, acidifiant : acide citrique, arômes, colorants : E120, E100' }, {}, 'no', 'no', ['pork', 'carmine']],
  ['Hazelnut spread', { ingredients_text: 'Sucre, huile de palme, noisettes 13%, cacao maigre 7,4%, lait écrémé en poudre 6,6%, lactosérum en poudre, émulsifiants : lécithines [soja], vanilline', labels_tags: ['en:kosher-dairy'] }, {}, 'ok', 'certified', []],
  ['Ham & cheese pizza', { ingredients_text: 'Farine de blé, sauce tomate, jambon cuit 15% (jambon de porc, sel, dextrose), mozzarella 12% (lait, sel, présure, ferments)' }, {}, 'no', 'no', ['pork', 'meat-dairy']],
  ['Beef lasagne', { ingredients_text: 'Pâtes (blé, œufs), viande de bœuf 18%, béchamel (lait, beurre, farine), emmental' }, {}, 'doubt', 'no', ['meat', 'meat-dairy']],
  ['Halal beef lasagne', { ingredients_text: 'Pâtes, viande de bœuf halal 18%, béchamel (lait, beurre)', labels_tags: ['en:halal'] }, {}, 'certified', 'no', []],
  ['Mayonnaise (wine vinegar)', { ingredients_text: "Huile de colza, eau, jaune d'œuf, vinaigre de vin, sel, moutarde" }, {}, 'ok', 'doubt', ['wine-vinegar']],
  ['Mayonnaise strict', { ingredients_text: "Huile de colza, eau, jaune d'œuf, vinaigre de vin, sel" }, { strict: true }, 'doubt', 'doubt', ['wine-vinegar']],
  ['Spirit-vinegar pickles', { ingredients_text: "Cornichons, eau, vinaigre d'alcool, sel, arômes naturels" }, {}, 'ok', 'ok', []],
  ['Alcohol-free beer', { ingredients_text: "Bière sans alcool (eau, malt d'orge, houblon)", categories_tags: ['en:beverages', 'en:non-alcoholic-beverages'] }, {}, 'doubt', 'ok', ['na-drink']],
  ['Lager (no ingredients)', { ingredients_text: '', categories_tags: ['en:beverages', 'en:alcoholic-beverages', 'en:beers'] }, {}, 'no', 'unknown', ['alcohol-drink']],
  ['Rum cake', { ingredients_text: 'Farine, sucre, œufs, raisins secs, rhum 4%, beurre' }, {}, 'no', 'ok', ['alcohol']],
  ['Rum flavour', { ingredients_text: 'Sucre, farine, arôme naturel de rhum, levure' }, {}, 'doubt', 'ok', ['alcohol']],
  ['Shrimp chips', { ingredients_text: 'Amidon de tapioca, crevettes 10%, huile de palme, sel' }, {}, 'ok', 'no', ['shellfish']],
  ['Traces of crustaceans', { ingredients_text: 'Saumon 98%, sel. Peut contenir des traces de crustacés.' }, {}, 'ok', 'doubt', ['shellfish']],
  ['Coconut milk curry', { ingredients_text: 'Lait de coco 40%, poulet 25%, curry, beurre de cacahuète' }, {}, 'doubt', 'doubt', ['meat']],
  ['Bread E471 unknown', { ingredients_text: 'Farine de blé, eau, levure, sel, émulsifiant : E471, agent de traitement : acide ascorbique' }, {}, 'doubt', 'doubt', ['emulsifiers']],
  ['Bread E471 vegetable', { ingredients_text: "Farine de blé, eau, émulsifiant : mono- et diglycérides d'acides gras (d'origine végétale), sel" }, {}, 'ok', 'ok', []],
  ['OFF additive tag only', { ingredients_text: 'Farine, sucre, émulsifiant, sel', additives_tags: ['en:e471', 'en:e322'] }, {}, 'doubt', 'doubt', ['emulsifiers']],
  ['Fish gelatin', { ingredients_text: 'Sucre, gélatine de poisson, acide citrique' }, {}, 'ok', 'ok', []],
  ['Gelatin-free yogurt', { ingredients_text: 'Lait, fraises 10%, sucre. Sans gélatine.' }, {}, 'ok', 'ok', []],
  ['Plain gelatin dessert', { ingredients_text: 'Lait, sucre, gélatine, arôme vanille' }, {}, 'doubt', 'doubt', ['gelatin']],
  ['English: bacon crisps', { ingredients_text: 'Potatoes, sunflower oil, bacon flavour (contains pork), salt' }, { lang: 'en' }, 'no', 'no', ['pork']],
  ['English: chicken & cheese', { ingredients_text: 'Chicken (40%), cheddar cheese (milk), wheat flour' }, {}, 'doubt', 'no', ['meat-dairy']],
  ['Shellac sweets standard', { ingredients_text: 'Sucre, cacao, agent d\'enrobage : gomme laque' }, {}, 'ok', 'ok', []],
  ['Shellac sweets strict', { ingredients_text: 'Sucre, cacao, agent d\'enrobage : gomme laque' }, { strict: true }, 'doubt', 'doubt', ['shellac']],
  ['Eel', { ingredients_text: 'Anguille fumée 95%, sel' }, {}, 'ok', 'no', ['fish-nonkosher']],
  ['Champagne sauce', { ingredients_text: 'Crème, champagne 5%, beurre' }, {}, 'no', 'doubt', ['alcohol', 'grape-alc']],
  ['Saucisson', { ingredients_text: 'Saucisson sec, sel' }, {}, 'doubt', 'doubt', ['pork-likely']],
  ['Real bread, spaced E471 name', { ingredients_text: "Farine complète de blé 63%, eau, huile de colza, sucre, levure, gluten de blé, sel, émulsifiant: mono - et diglycérides d'acides gras, conservateur: propionate de calcium. Traces éventuelles de soja." }, {}, 'doubt', 'doubt', ['emulsifiers']],
  ['Real bread via OFF data', { ingredients_text: "Farine complète de blé 63%, eau, huile de colza, sucre, levure, gluten de blé, sel, farine de blé 0,6%, émulsifiant: mono - et diglycérides d'acides gras, conservateur: propionate de calcium, agent de traitement de la farine: acide ascorbique. Traces éventuelles de soja.", additives_tags: ['en:e282', 'en:e300', 'en:e471'], labels_tags: ['en:no-palm-oil'] }, {}, 'doubt', 'doubt', ['emulsifiers']],
  // ——— German ———
  ['DE gummies, gelatin', { ingredients_text: 'Glukosesirup, Zucker, Gelatine, Dextrose, Säuerungsmittel: Citronensäure, Aromen, Überzugsmittel: Bienenwachs' }, {}, 'doubt', 'doubt', ['gelatin']],
  ['DE pork gelatin compound', { ingredients_text: 'Zucker, Glukosesirup, Schweinegelatine, Säuerungsmittel' }, {}, 'no', 'no', ['pork']],
  ['DE salami', { ingredients_text: 'Schweinefleisch, Speck, Salz, Gewürze, Dextrose' }, {}, 'no', 'no', ['pork']],
  ['DE pickles spirit vinegar (trap)', { ingredients_text: 'Gurken, Wasser, Branntweinessig, Zucker, Salz, Senfsaat' }, {}, 'ok', 'ok', []],
  ['DE white wine cream', { ingredients_text: 'Sahne, Weißwein 8%, Zucker, Stärke' }, {}, 'no', 'doubt', ['alcohol', 'grape-alc']],
  ['DE alcohol-free beer', { ingredients_text: 'Alkoholfreies Bier (Wasser, Gerstenmalz, Hopfen)' }, {}, 'doubt', 'ok', ['na-drink']],
  ['DE cheese noodles with bacon', { ingredients_text: 'Weizenmehl, Eier, Emmentaler (Milch, Salz, Lab), Speck 10%' }, {}, 'no', 'no', ['pork', 'meat-dairy']],
  ['DE beef + cheese burger', { ingredients_text: 'Rindfleisch 60%, Cheddar-Käse (Milch, Salz, mikrobielles Lab), Brötchen' }, {}, 'doubt', 'no', ['meat', 'meat-dairy']],
  ['DE without gelatin (negation)', { ingredients_text: 'Joghurt (Milch), Erdbeeren 10%, Zucker. Ohne Gelatine.' }, {}, 'ok', 'ok', []],
  ['DE traces of crustaceans', { ingredients_text: 'Lachs 98%, Salz. Kann Spuren von Krebstieren enthalten.' }, {}, 'ok', 'doubt', ['shellfish']],
  ['DE E471 plant-based', { ingredients_text: 'Weizenmehl, Wasser, Emulgator: Mono- und Diglyceride von Speisefettsäuren (pflanzlich), Hefe' }, {}, 'ok', 'ok', []],
  ['DE E471 unknown', { ingredients_text: 'Weizenmehl, Wasser, Emulgator: Mono- und Diglyceride von Speisefettsäuren, Hefe' }, {}, 'doubt', 'doubt', ['emulsifiers']],
  ['DE coconut milk curry (trap)', { ingredients_text: 'Kokosmilch, Hähnchenbrust 30%, Currypaste' }, {}, 'doubt', 'doubt', ['meat']],
  // ——— Spanish ———
  ['ES lard pastry', { ingredients_text: 'Harina de trigo, agua, manteca de cerdo, sal' }, {}, 'no', 'no', ['pork']],
  ['ES prawns', { ingredients_text: 'Gambas 60%, aceite de oliva, ajo, sal' }, {}, 'ok', 'no', ['shellfish']],
  ['ES dessert gelatin', { ingredients_text: 'Leche, azúcar, gelatina, aroma' }, {}, 'doubt', 'doubt', ['gelatin']],
  ['ES bread brewer\'s yeast (trap)', { ingredients_text: 'Harina de trigo, agua, levadura de cerveza, sal' }, {}, 'ok', 'ok', []],
  ['ES alcohol-free beer', { ingredients_text: 'Cerveza sin alcohol (agua, malta de cebada, lúpulo)' }, {}, 'doubt', 'ok', ['na-drink']],
  ['ES chicken + cheese', { ingredients_text: 'Pollo 40%, queso (leche, cuajo, sal), tortilla de trigo' }, {}, 'doubt', 'no', ['meat', 'meat-dairy']],
  ['ES traces crustaceans', { ingredients_text: 'Atún, aceite de oliva, sal. Puede contener trazas de crustáceos.' }, {}, 'ok', 'doubt', ['shellfish']],
  // ——— Italian ———
  ['IT lard flatbread', { ingredients_text: 'Farina di grano tenero, acqua, strutto 8%, sale' }, {}, 'no', 'no', ['pork']],
  ['IT fish gelatin sweets', { ingredients_text: 'Zucchero, sciroppo di glucosio, gelatina di pesce, acido citrico' }, {}, 'ok', 'ok', []],
  ['IT marsala cream', { ingredients_text: 'Panna, vino Marsala 10%, zucchero, tuorlo d\'uovo' }, {}, 'no', 'doubt', ['alcohol']],
  ['IT bread lievito di birra (trap)', { ingredients_text: 'Farina di grano tenero tipo 0, acqua, lievito di birra, sale, olio extravergine di oliva' }, {}, 'ok', 'ok', []],
  ['IT wine vinegar', { ingredients_text: 'Olio di semi di girasole, acqua, aceto di vino, tuorlo d\'uovo, sale' }, {}, 'ok', 'doubt', ['wine-vinegar']],
  ['IT ham', { ingredients_text: 'Prosciutto cotto (carne di suino, sale, destrosio)' }, {}, 'no', 'no', ['pork']],
  ['IT chocolate cocoa butter (trap)', { ingredients_text: 'Zucchero, burro di cacao, latte intero in polvere, pasta di cacao, emulsionante: lecitina di soia' }, {}, 'ok', 'ok', []],
  // ——— Dutch ———
  ['NL pork sausage', { ingredients_text: 'Varkensvlees 80%, zout, specerijen' }, {}, 'no', 'no', ['pork']],
  ['NL shrimp salad + vinegar (trap)', { ingredients_text: 'Garnalen 40%, mayonaise (raapzaadolie, eigeel, azijn, zout)' }, {}, 'ok', 'no', ['shellfish']],
  ['NL chicken + cheese', { ingredients_text: 'Kip 30%, kaas (melk, zout, stremsel), tarwemeel' }, {}, 'doubt', 'no', ['meat', 'meat-dairy']],
  // ——— Portuguese ———
  ['PT pork', { ingredients_text: 'Carne de porco 85%, sal, alho, pimentão' }, {}, 'no', 'no', ['pork']],
  ['PT shrimp', { ingredients_text: 'Camarão 50%, arroz, água, sal' }, {}, 'ok', 'no', ['shellfish']],
  ['PT port wine', { ingredients_text: 'Açúcar, vinho do Porto 15%, natas' }, {}, 'no', 'doubt', ['alcohol', 'grape-alc']],
  // ——— Polish ———
  ['PL pork', { ingredients_text: 'Mięso wieprzowe 85%, sól, przyprawy' }, {}, 'no', 'no', ['pork']],
  ['PL pork gelatin', { ingredients_text: 'Cukier, syrop glukozowy, żelatyna wieprzowa, aromaty' }, {}, 'no', 'no', ['pork']],
  ['PL gelatin', { ingredients_text: 'Cukier, syrop glukozowy, żelatyna, kwas cytrynowy' }, {}, 'doubt', 'doubt', ['gelatin']],
  ['PL dairy only', { ingredients_text: 'Mleko, śmietana, cukier, skrobia' }, {}, 'ok', 'ok', []],
  ['PL traces shellfish', { ingredients_text: 'Łosoś 95%, sól. Może zawierać skorupiaki.' }, {}, 'ok', 'doubt', ['shellfish']],
  ['PL alcohol-free beer', { ingredients_text: 'Piwo bezalkoholowe (woda, słód jęczmienny, chmiel)' }, {}, 'doubt', 'ok', ['na-drink']],
  // ——— Any language via Open Food Facts ingredient codes ———
  ['Swedish text, OFF codes say pork', { ingredients_text: 'Socker, fläskkött, salt', ingredients_tags: ['en:sugar', 'en:pork', 'en:salt'] }, {}, 'no', 'no', ['pork']],
  ['Greek text, OFF codes say gelatin', { ingredients_text: 'Ζάχαρη, ζελατίνη', ingredients_tags: ['en:sugar', 'en:gelatin'] }, {}, 'doubt', 'doubt', ['gelatin']],
  ['OFF trace codes', { ingredients_text: 'Kalakeitto', ingredients_tags: ['en:fish', 'en:potato'], traces_tags: ['en:crustaceans'] }, {}, 'ok', 'doubt', ['shellfish']],
  ['OFF codes only, no text', { ingredients_tags: ['en:chicken', 'en:cheese', 'en:milk'] }, {}, 'doubt', 'no', ['meat', 'meat-dairy']],
  ['Halal label in German', { ingredients_text: 'Rindfleisch, Salz', labels_tags: ['de:halal'] }, {}, 'certified', 'doubt', []],
  ['Kosher label in Dutch', { ingredients_text: 'Suiker, cacao', labels_tags: ['nl:koosjer'] }, {}, 'ok', 'certified', []],
  ['DE round-grain rice (trap)', { ingredients_text: 'Rundkornreis, Wasser' }, {}, 'ok', 'ok', []],
  ['Origin Perú (trap)', { ingredients_text: 'Café 100% arábica. Origen: Perú.' }, {}, 'ok', 'ok', []],
  ['No ingredients', { product_name: 'Mystery' }, {}, 'unknown', 'unknown', []],
  ['French reasons', { ingredients_text: 'Gélatine de porc' }, { lang: 'fr' }, 'no', 'no', ['pork']]
];
// My rules (overrides)
T.push(['Override: allow E471', { ingredients_text: 'Farine, eau, émulsifiant : E471' }, { overrides: { emulsifiers: { h: 'ok', k: 'ok' } } }, 'ok', 'ok', []]);
T.push(['Override: avoid shellac', { ingredients_text: "Sucre, cacao, agent d'enrobage : gomme laque" }, { overrides: { shellac: { h: 'no' } } }, 'no', 'ok', ['shellac']]);
T.push(['Override: allow shellfish for halal only', { ingredients_text: 'Crevettes, sel' }, { strict: true, overrides: { shellfish: { h: 'ok' } } }, 'ok', 'no', ['shellfish']]);
T.push(['Override never hides pork', { ingredients_text: 'Gélatine de porc' }, { overrides: { gelatin: { h: 'ok', k: 'ok' } } }, 'no', 'no', ['pork']]);
let pass = 0, fail = 0;
for (const [name, p, o, eh, ek, ids] of T) {
  const r = HK.analyze(p, o);
  const got = [...r.halal.reasons, ...r.kosher.reasons].map(x => x.id);
  const missing = ids.filter(i => !got.includes(i));
  const ok = r.halal.status === eh && r.kosher.status === ek && !missing.length;
  ok ? pass++ : fail++;
  if (!ok || process.argv[2] === '-v') console.log((ok ? 'PASS ' : 'FAIL ') + name.padEnd(28), 'halal', r.halal.status.padEnd(9), 'kosher', r.kosher.status.padEnd(9), ok ? '' : `expected ${eh}/${ek} ids ${ids} got ${got}`);
}
// kosher type
const KT = [['Lait, sucre', 'dairy'], ['Poulet, sel', 'meat'], ['Poulet, crème', 'meat-dairy'], ['Saumon, sel', 'fish'], ['Sucre, cacao', 'pareve'], ['', 'unknown']];
for (const [txt, want] of KT) { const got = HK.analyze({ ingredients_text: txt }).kosherType; if (got === want) pass++; else { fail++; console.log('FAIL kosherType', txt, got, '!=', want); } }
if (HK.analyze({ ingredients_text: 'Sucre, cacao', labels_tags: ['en:kosher-dairy'] }).kosherType === 'dairy') pass++; else { fail++; console.log('FAIL kosherType label'); }
const fr = HK.analyze({ ingredients_text: 'Gélatine de porc' }, { lang: 'fr' }).halal.reasons[0].why;
console.log('FR reason:', fr);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
