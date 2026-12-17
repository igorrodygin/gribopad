// Coordinates start at the upper left. Level columns are written bottom first.
const COLS = 7, ROWS = 9, OPENING_COLUMN = 3;
const ACORN = 3, WIND_COST = 12, POP_MS = 600;
const randomKind = () => Math.floor(Math.random() * 3);
const emptyBoard = () => Array.from({length: ROWS}, () => Array(COLS).fill(null));

// 0, 1, 2 are mushrooms. A is a falling acorn. Par is a soft rating,
// never a hard move limit. The opening sequence makes each lesson repeatable.
const stages = [
  {name:'Первая поляна', goal:'picked', target:9, par:[5,10],
    floor:['11','2','10','2','20','1','022'], opening:'012021'},
  {name:'Лисья опушка', goal:2, target:6, par:[8,14],
    floor:['01','22','12','1','02','0','11'], opening:'120212'},
  {name:'Старый дуб', goal:'nuts', target:2, par:[4,9],
    floor:['0','0A','','2','1A','','1'], opening:'012201'},
  {name:'У ручья', goal:'score', target:220, par:[11,19],
    floor:['120','22','20','00','01','11','021'], opening:'0102'},
  {name:'Вересковый луг', goal:1, target:12, par:[14,24],
    floor:['011','12','11','2','21','1','021'], opening:'1102'},
  {name:'Лесной мост', goal:'nuts', target:4, par:[11,21],
    floor:['2A','2','12A','2','12A','0','0A'], opening:'2100'},
  {name:'Красные шляпки', goal:0, target:15, par:[22,32],
    floor:['1210','200','021','0','112','001','2120'], opening:'0021'},
  {name:'Еловая чаща', goal:'score', target:440, par:[25,37],
    floor:['2120','211','102','21','221','010','0121'], opening:'2012'},
  {name:'Домик лесника', goal:'nuts', target:6, par:[24,35],
    floor:['12A','1A','20A','2','11A','0A','02A'], opening:'120021'},
];

function findMatches(board) {
  const points = new Set();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const kind = board[y][x];
      if (kind === null || kind === ACORN) continue;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (board[y - dy]?.[x - dx] === kind) continue;
        let length = 1;
        while (board[y + length * dy]?.[x + length * dx] === kind) length++;
        if (length >= 3) {
          for (let i = 0; i < length; i++) points.add((y + i * dy) * COLS + x + i * dx);
        }
      }
    }
  }
  return [...points];
}

function settle(board, points) {
  for (const p of points) board[Math.floor(p / COLS)][p % COLS] = null;
  for (let x = 0; x < COLS; x++) {
    const survivors = board.map(row => row[x]).filter(kind => kind !== null);
    for (let y = ROWS - 1; y >= 0; y--) board[y][x] = survivors.pop() ?? null;
  }
}

function nextKind(g) {
  if (!g.level) return randomKind();
  if (!g.bag.length) {
    g.bag = [0,0,1,1,2,2];
    for (let i = g.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [g.bag[i], g.bag[j]] = [g.bag[j], g.bag[i]];
    }
  }
  return g.bag.shift();
}

function newRound(level = 0, teach = true) {
  const stage = stages[level - 1];
  const g = {level, board:emptyBoard(), bag:stage ? [...stage.opening].map(Number) : [],
    guiding:teach && level <= 1, swapped:false, turns:0, charge:0, winds:0, usingWind:false,
    score:0, picked:0, counts:[0,0,0], nuts:0, phase:'ready', hits:[], chain:0, clock:0};
  const first = nextKind(g);
  const floor = stage?.floor ?? ['21','0','10','1','20','2','012'];
  floor.forEach((column, x) => [...column].forEach((k, i) => {
    g.board[ROWS - 1 - i][x] = k === 'A' ? ACORN : (+k + (stage ? 0 : first)) % 3;
  }));
  g.piece = {x:OPENING_COLUMN, y:0, kind:first};
  g.next = nextKind(g);
  return g;
}

function progressOf(g) {
  if (!g.level) return g.picked;
  const {goal} = stages[g.level-1];
  return typeof goal === 'number' ? g.counts[goal] : g[goal];
}
function potentialStars(g) {
  if (!g.level) return 0;
  const [gold, silver] = stages[g.level-1].par;
  return g.turns <= gold ? 3 : g.turns <= silver ? 2 : 1;
}
function starsFor(g) {
  return g.phase === 'won' ? potentialStars(g) : 0;
}
function vacant(g, x, y) {
  return x >= 0 && x < COLS && y < ROWS && g.board[y][x] === null;
}
function landingRow(g, x = g.piece.x) {
  let y = g.piece.y;
  while (vacant(g, x, y + 1)) y++;
  return y;
}
// A direct throw must follow the same path as horizontal key presses.
function canReach(g, x) {
  if(!Number.isInteger(x) || x<0 || x>=COLS || g.phase!=='falling')return false;
  const dx=Math.sign(x-g.piece.x);
  for(let i=g.piece.x;i!==x;i+=dx)if(!vacant(g,i+dx,g.piece.y))return false;
  return true;
}
function move(g, direction) {
  if (g.phase === 'falling' && vacant(g, g.piece.x + direction, g.piece.y))
    g.piece.x += direction;
}
function swapNext(g) {
  if (g.phase !== 'falling' || g.guiding || g.swapped || g.next === g.piece.kind) return false;
  [g.next, g.piece.kind] = [g.piece.kind, g.next];
  g.swapped = true;
  return true;
}

function pop(g, hits, wind = false) {
  g.hits = hits;
  g.clock = 0;
  g.phase = 'popping';
  g.chain++;
  g.picked += hits.length;
  for (const p of hits) g.counts[g.board[Math.floor(p/COLS)][p%COLS]]++;
  if (!wind) g.charge = Math.min(WIND_COST, g.charge + hits.length);
  g.score += 10 * hits.length * g.chain;
}

function blowWind(g) {
  if (g.phase !== 'falling' || g.guiding || g.charge < WIND_COST) return false;
  const hits = [];
  for (let x=0; x<COLS; x++) {
    const kind = g.board[ROWS-1][x];
    if (kind !== null && kind !== ACORN) hits.push((ROWS-1)*COLS+x);
  }
  if (!hits.length) return false;
  g.charge = 0;
  g.winds++;
  g.usingWind = true;
  pop(g, hits, true);
  return true;
}

function resolveBoard(g) {
  // Deliver acorns before looking for cascades. Removing one can uncover another.
  while (g.board[ROWS-1].includes(ACORN)) {
    const nuts = [];
    g.board[ROWS-1].forEach((v,x) => { if (v === ACORN) nuts.push((ROWS-1)*COLS+x); });
    g.nuts += nuts.length;
    settle(g.board, nuts);
  }
  g.hits = findMatches(g.board);
  g.clock = 0;
  if (g.hits.length) return pop(g, g.hits);
  // Wait for the final cascade, even when an earlier wave reached the goal.
  if (g.level && progressOf(g) >= stages[g.level-1].target) {
    g.phase = 'won';
    return;
  }
  if (!g.usingWind) {
    g.piece = {x:OPENING_COLUMN, y:0, kind:g.next};
    g.next = nextKind(g);
    g.swapped = false;
  }
  g.usingWind = false;
  g.phase = vacant(g, g.piece.x, g.piece.y) ? 'falling' : 'over';
  g.chain = 0;
}

function step(g, hardDrop = false) {
  if (g.phase !== 'falling') return;
  if (g.guiding) {
    if (!hardDrop || g.piece.x !== OPENING_COLUMN) return;
    g.guiding = false;
  }
  if (hardDrop) g.piece.y = landingRow(g);
  if (vacant(g, g.piece.x, g.piece.y + 1)) {
    g.piece.y++;
    return;
  }
  g.turns++;
  g.board[g.piece.y][g.piece.x] = g.piece.kind;
  resolveBoard(g);
}
function advance(g, dt) {
  if (g.guiding || !['falling','popping'].includes(g.phase)) return;
  g.clock += dt;
  if (g.phase === 'popping' && g.clock >= POP_MS) {
    settle(g.board, g.hits);
    resolveBoard(g);
  } else if (g.phase === 'falling' && g.clock >= Math.max(360, 1100 - Math.floor(g.picked / 15) * 75)) {
    g.clock = 0;
    step(g);
  }
}
