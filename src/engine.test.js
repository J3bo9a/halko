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
  ['No ingredients', { product_name: 'Mystery' }, {}, 'unknown', 'unknown', []],
  ['French reasons', { ingredients_text: 'Gélatine de porc' }, { lang: 'fr' }, 'no', 'no', ['pork']]
];
let pass = 0, fail = 0;
for (const [name, p, o, eh, ek, ids] of T) {
  const r = HK.analyze(p, o);
  const got = [...r.halal.reasons, ...r.kosher.reasons].map(x => x.id);
  const missing = ids.filter(i => !got.includes(i));
  const ok = r.halal.status === eh && r.kosher.status === ek && !missing.length;
  ok ? pass++ : fail++;
  if (!ok || process.argv[2] === '-v') console.log((ok ? 'PASS ' : 'FAIL ') + name.padEnd(28), 'halal', r.halal.status.padEnd(9), 'kosher', r.kosher.status.padEnd(9), ok ? '' : `expected ${eh}/${ek} ids ${ids} got ${got}`);
}
const fr = HK.analyze({ ingredients_text: 'Gélatine de porc' }, { lang: 'fr' }).halal.reasons[0].why;
console.log('FR reason:', fr);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
