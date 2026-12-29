/* DAYFLOW V50: select an original AI illustration locally. No network service, upload or per-scan image generation. */
(()=>{
'use strict';
const rules=[
 ['pizza','Pizza',/pizza|fladenpizza|pinsa|calzone/],
 ['sushi','Sushi',/sushi|maki|nigiri|sashimi/],
 ['burger','Burger',/burger|cheeseburger|hamburger/],
 ['falafel','Falafel / Hummus',/falafel|hummus/],
 ['curry','Currygericht',/curry|masala|korma|dal\b|dahl|biryani/],
 ['pasta','Nudelgericht',/pasta|nudel|spaghetti|penne|linguine|tagliatelle|lasagne|rigatoni|ravioli|tortellini|gnocchi|macaroni|makaroni|carbonara/],
 ['salad','Salat',/salat|salad|tabbouleh|taboule/],
 ['stew','Suppe / Eintopf',/suppe|soup|eintopf|stew|gulasch|chili con carne|chili sin carne|ramen|minestrone/],
 ['sandwich','Sandwich / belegtes Brot',/sandwich|belegtes?\s*(brot|brotchen|baguette)|toastie|panini|club sandwich|wrap|doner|kebab|burrito/],
 ['yogurt','Joghurt / Frühstücksbowl',/joghurt|yogurt|yoghurt|skyr|quark|muesli|musli|porridge|haferflocken|oatmeal|granola/],
 ['eggs','Eiergericht',/ruhrei|spiegelei|omelett|omelet|scrambled eggs|shakshuka|eierspeise/],
 ['pastry','Gebäck',/croissant|geback|brioche|plunder|zimtschnecke|pain au chocolat/],
 ['dessert','Dessert / Kuchen',/dessert|kuchen|torte|cake|brownie|muffin|tiramisu|pudding|schokoladenkuchen/],
 ['coffee','Kaffeegetränk',/cappuccino|coffee|kaffee|latte macchiato|flat white|espresso/],
 ['fish','Fischgericht',/fisch|lachs|salmon|forelle|thunfisch|tuna|kabeljau|dorsch|seelachs|fischfilet|dorade|barsch|garnelen|shrimp|prawns|scampi/],
 ['steak','Fleischgericht',/steak|rind|beef|schwein|pork|schnitzel|kotelett|braten|rostbraten|filet mignon|frikadelle|hackbraten|meatball/],
 ['bowl','Bowl / Geflügelgericht',/bowl|hahnchen|huhn|chicken|geflugel|pute|turkey|reisgericht|reis mit gemuse|reispfanne|pok[eé]/],
 ['fruit','Obst / Nüsse',/obst|fruit|frucht|apfel|banana|banane|beere|nuss|nusse|nussen|mandeln|trauben|kiwi|aprikose|orange|melone/]
];
const normalize=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss');
function select(name,notes){
 const dish=normalize(name),ingredients=normalize(notes);
 // A dish name is more reliable than an ingredient. A named salad with chicken stays a salad.
 const match=rules.find(([, ,pattern])=>pattern.test(dish))||rules.find(([, ,pattern])=>pattern.test(ingredients));
 return match ? Object.freeze({id:match[0],label:match[1],src:'./foodscan-images/'+match[0]+'.webp'}) : null;
}
window.dayflowFoodSymbol=select;
})();
