// Avoid-list matching on realistic ingredient lists. Run: node src/personal.test.mjs
const { checkAvoid, CATALOG, itemName, NAME_LANGS } = await import('./personal.js');
let pass = 0, fail = 0;
const ids = r => r.map(x => x.id + ':' + x.level).sort().join(',');
const T = [
  // [label, product, text, avoid ids, expected "id:level" list]
  ['FR onion', {}, 'Tomates 60%, oignons 10%, huile d’olive, sel', ['onion'], 'onion:contains'],
  ['FR shallot = onion family', {}, 'Crème, échalotes, vin blanc', ['onion'], 'onion:contains'],
  ['DE onion powder', {}, 'Kartoffeln, Sonnenblumenöl, Zwiebelpulver, Salz', ['onion'], 'onion:contains'],
  ['ES onion', {}, 'Tomate, cebolla en polvo, ajo', ['onion', 'garlic'], 'garlic:contains,onion:contains'],
  ['PL onion + garlic', {}, 'Mięso, cebula, czosnek, sól', ['onion', 'garlic'], 'garlic:contains,onion:contains'],
  ['NL onion', {}, 'Rijst, ui, wortel', ['onion'], 'onion:contains'],
  ['OFF code only', { ingredients_tags: ['en:potato', 'en:onion-powder'] }, 'Pommes de terre, épices', ['onion'], 'onion:contains'],
  ['No onion', {}, 'Farine de blé, eau, sel, levure', ['onion'], ''],
  ['Fruit is not ui', {}, 'Fruit, sugar', ['onion'], ''],
  ['Celery traces', {}, 'Bouillon de légumes. Peut contenir des traces de céleri.', ['celery'], 'celery:traces'],
  ['Coconut milk is not milk', {}, 'Lait de coco 60%, eau, curry', ['milk', 'coconut'], 'coconut:contains'],
  ['Cocoa butter is not milk', {}, 'Sucre, beurre de cacao, pâte de cacao, lécithine de soja', ['milk', 'cocoa', 'soy'], 'cocoa:contains,soy:contains'],
  ['Milk chocolate', {}, 'Sucre, beurre de cacao, lait entier en poudre', ['milk'], 'milk:contains'],
  ['Lactose-free milk is still milk', {}, 'Lait sans lactose, vitamine D', ['milk'], 'milk:contains'],
  ['Wheat', {}, 'Farine de blé, eau, sel', ['gluten'], 'gluten:contains'],
  ['Gluten-free', {}, 'Farine de riz, fécule de pomme de terre. Sans gluten.', ['gluten'], ''],
  ['Buckwheat is not wheat', {}, 'Farine de sarrasin (blé noir), eau, sel', ['gluten'], ''],
  ['DE buckwheat', {}, 'Buchweizenmehl, Wasser', ['gluten'], ''],
  ['DE oats', {}, 'Haferflocken, Rosinen', ['gluten'], 'gluten:contains'],
  ['glutenfrei', {}, 'Reismehl, Wasser. Glutenfrei.', ['gluten'], ''],
  ['Coconut is not a tree nut', {}, 'Noix de coco râpée, sucre', ['nuts'], ''],
  ['Nutmeg is not a nut', {}, 'Lait, noix de muscade', ['nuts'], ''],
  ['Hazelnuts', {}, 'Sucre, noisettes 13%, cacao', ['nuts'], 'nuts:contains'],
  ['Nut traces', {}, 'Chocolat noir. Peut contenir des traces de fruits à coque.', ['nuts'], 'nuts:traces'],
  ['DE nut traces', {}, 'Zucker, Kakao. Kann Spuren von Haselnüssen enthalten.', ['nuts'], 'nuts:traces'],
  ['Allergen code only', { allergens_tags: ['en:sesame-seeds'] }, 'Pain', ['sesame'], 'sesame:contains'],
  ['Trace code only', { traces_tags: ['en:peanuts'] }, 'Biscuit', ['peanuts'], 'peanuts:traces'],
  ['Peanut butter is peanuts, not milk', {}, 'Peanut butter, bread', ['peanuts', 'milk'], 'peanuts:contains'],
  ['Sweeteners', {}, 'Eau, arômes, édulcorants : aspartame, acésulfame K', ['sweeteners'], 'sweeteners:contains'],
  ['Sulphites', {}, 'Raisins secs, conservateur : anhydride sulfureux', ['sulphites'], 'sulphites:contains'],
  ['Palm oil', {}, 'Sucre, huile de palme, noisettes', ['palm'], 'palm:contains'],
  ['DE palm fat', {}, 'Zucker, Palmfett, Haselnüsse', ['palm'], 'palm:contains'],
  ['IT egg', {}, 'Farina, uova 20%, sale', ['eggs'], 'eggs:contains'],
  ['Custom: carrot', {}, 'Carottes 30%, petits pois', [{ id: 'custom:carotte', label: 'Carotte' }], 'custom:carotte:contains'],
  ['Custom: not present', {}, 'Petits pois, eau', [{ id: 'custom:carotte', label: 'carotte' }], ''],
  ['Custom multi-word', {}, 'Eau, sirop d’agave, sel', [{ id: 'custom:agave', label: 'sirop d agave' }], ''],
  ['Fish', {}, 'Riz, saumon fumé, aneth', ['fish'], 'fish:contains'],
  ['Shrimp', {}, 'Crevettes 40%, mayonnaise', ['crustaceans'], 'crustaceans:contains'],
  ['MSG', {}, 'Sel, exhausteur de goût : glutamate monosodique', ['msg'], 'msg:contains'],
  ['Nitrites', {}, 'Porc, sel, conservateur : nitrite de sodium', ['nitrites'], 'nitrites:contains'],
  ['Beef', {}, 'Viande de bœuf 90%, sel', ['beef'], 'beef:contains'],
  ['Mustard DE', {}, 'Wasser, Senfsaat, Essig', ['mustard'], 'mustard:contains'],
  ['Empty list', {}, 'Oignons', [], '']
];
for (const [name, p, text, avoid, want] of T) {
  const got = ids(checkAvoid(p, text, avoid.map(a => typeof a === 'string' ? { id: a } : a)));
  if (got === want) pass++; else { fail++; console.log('FAIL', name, '| got:', got || '(none)', '| want:', want || '(none)'); }
}
// every catalogue item has a name in all 12 languages and a working pattern
for (const it of CATALOG) {
  if (it.n.length !== NAME_LANGS.length || it.n.some(x => !x)) { fail++; console.log('FAIL names', it.id, it.n.length); } else pass++;
  try { new RegExp('\\b(' + it.re + ')\\b'); pass++; } catch (e) { fail++; console.log('FAIL regex', it.id, e.message); }
}
if (itemName(CATALOG.find(x => x.id === 'onion'), 'fr').startsWith('Oignon')) pass++; else { fail++; console.log('FAIL itemName'); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
