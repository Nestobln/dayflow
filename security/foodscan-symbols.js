/* DAYFLOW: conservative local AI illustration fallback. No network or per-scan costs. */
(()=>{
'use strict';
const normalize=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/ß/g,'ss').replace(/[-–—]/g,' ').replace(/\s+/g,' ').trim();
// Match the actual illustration, not a broad food category or single ingredient.
const rules=[
 ['pizza','Pizza Margherita',/^pizza margherita$/],
 ['pasta','Penne mit Tomatensauce',/^penne mit tomaten(sauce|sosse)( und parmesan)?$/],
 ['bowl','Hähnchen mit Reis und Avocado',/^hahnchen mit reis und avocado$/],
 ['salad','Kichererbsen-Gemüsesalat',/^(kichererbsen gemusesalat|gemusesalat mit kichererbsen)$/],
 ['stew','Rindereintopf mit Kartoffeln und Möhren',/^rind(er)?eintopf mit kartoffeln und (mohren|karotten)$/],
 ['yogurt','Joghurt mit Beeren und Haferflocken',/^joghurt mit beeren und haferflocken$/],
 ['fish','Lachsfilet mit Reis und Gemüse',/^lachs(filet)? mit reis und gemuse$/],
 ['steak','Rindersteak mit Kartoffeln und Spargel',/^rind(er)?steak mit kartoffeln und spargel$/],
 ['fruit','Obstteller mit Nüssen',/^obstteller mit nussen$/],
 ['burger','Cheeseburger mit Pommes',/^cheeseburger mit pommes$/],
 ['sandwich','Club-Sandwich mit Pute und Bacon',/^club sandwich mit pute und (bacon|speck)$/],
 ['eggs','Rührei mit Toast',/^ruhrei mit toast$/],
 ['curry','Gemüsecurry mit Kichererbsen und Reis',/^gemusecurry mit kichererbsen und reis$/],
 ['sushi','Gemischte Sushi-Platte',/^gemischte sushi platte$/],
 ['falafel','Falafel mit Hummus, Brot und Salat',/^falafel mit hummus,? brot und salat$/],
 ['dessert','Schokoladentorte mit Beeren',/^schokoladentorte mit beeren$/],
 ['coffee','Cappuccino',/^cappuccino$/],
 ['pastry','Croissant mit Obst',/^croissant mit obst$/]
];
function select(name,...details){
 const dish=normalize(name);
 const match=rules.find(([, ,pattern])=>pattern.test(dish));
 // Additional descriptions must independently identify the same pictured meal.
 // Do not guess missing ingredients or override a contradictory description.
 if(!match||details.some(value=>{const detail=normalize(value);return detail&&!match[2].test(detail)}))return null;
 return Object.freeze({id:match[0],label:match[1],src:'./foodscan-images/'+match[0]+'.webp'});
}
window.dayflowFoodSymbol=select;
})();
