// Stable bit positions in gribopad_trail_v1.
const awards = [
  ['Первый сбор','Собери три гриба в ряд.','basket'],
  ['В яблочко','Собери хотя бы четыре гриба одним совпадением.','sprite0'],
  ['Водопад','Вызови каскад с множителем ×2.','sprite1'],
  ['Под дубом','Доставь первый жёлудь на землю.','nut'],
  ['Попутный ветер','Очисти нижний ряд с помощью ветра.','wind'],
  ['Без промаха','Получи три звезды за уровень.','star'],
  ['Грибник','Набери 500 очков за одну партию в классике.','cup'],
  ['У цели','Пройди все девять полян.','map'],
  ['Золото леса','Собери все 27 звёзд.','medal']
];
const lessons = {move:1, swap:2, nuts:4, wind:8};
function earnedBy(g, stars) {
  const conditions = [
    g.picked >= 3,
    g.hits.length >= 4 && !(g.usingWind && g.chain === 1),
    g.chain >= 2, g.nuts > 0, g.winds > 0,
    stars.includes(3), !g.level && g.score >= 500,
    stars.every(n=>n>0), stars.every(n=>n===3)
  ];
  return conditions.reduce((bits,yes,i)=> yes ? bits | (1<<i) : bits, 0);
}
function currentLevel(trail) {
  const next = trail.stars.indexOf(0);
  return next === -1 ? stages.length : next+1;
}
function starCount(trail) {return trail.stars.reduce((a,b)=>a+b,0);}
function trackRound(g, trail) {
  if (g.phase === 'won') trail.stars[g.level-1] = Math.max(starsFor(g),trail.stars[g.level-1]);
  if (g.turns > 0) trail.lessons |= lessons.move;
  if (g.level === 2 && (g.swapped || g.turns > 0)) trail.lessons |= lessons.swap;
  if (g.level === 3 && g.turns > 0) trail.lessons |= lessons.nuts;
  if (g.winds > 0) trail.lessons |= lessons.wind;
  const earned = earnedBy(g,trail.stars);
  const unlocked = awards.filter((_,i)=> (earned & ~trail.awards) & (1<<i));
  trail.awards |= earned;
  return unlocked;
}
