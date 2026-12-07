// Coordinates start at the upper left. A column settles towards the last row.
const COLS = 7;
const ROWS = 9;
const OPENING_COLUMN = 3;
const randomKind = () => Math.floor(Math.random() * 3);
const emptyBoard = () => Array.from({length: ROWS}, () => Array(COLS).fill(null));

function findMatches(board) {
  const points = new Set();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const kind = board[y][x];
      if (kind === null) continue;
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

function newRound() {
  const board = emptyBoard();
  // The opening gap is one column to the right of the first mushroom.
  const floor = [[2, 1], [0], [1, 0], [1], [2, 0], [2], [0, 1, 2]];
  const first = randomKind();
  floor.forEach((column, x) => column.forEach((kind, i) => board[ROWS - 1 - i][x] = (kind + first) % 3));
  return {board, guiding:true, piece:{x:OPENING_COLUMN - 1, y:0, kind:first}, next:randomKind(), score:0, picked:0,
    phase:'ready', hits:[], chain:0, clock:0};
}

function vacant(g, x, y) {
  return x >= 0 && x < COLS && y < ROWS && g.board[y][x] === null;
}
function landingRow(g) {
  let y = g.piece.y;
  while (vacant(g, g.piece.x, y + 1)) y++;
  return y;
}
function move(g, direction) {
  if (g.phase === 'falling' && vacant(g, g.piece.x + direction, g.piece.y))
    g.piece.x += direction;
}
function resolveBoard(g) {
  g.hits = findMatches(g.board);
  g.clock = 0;
  if (g.hits.length) {
    g.phase = 'popping';
    g.chain++;
    g.picked += g.hits.length;
    g.score += 10 * g.hits.length * g.chain;
    return;
  }
  g.piece = {x:3, y:0, kind:g.next};
  g.next = randomKind();
  g.phase = vacant(g, 3, 0) ? 'falling' : 'over';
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
  g.board[g.piece.y][g.piece.x] = g.piece.kind;
  resolveBoard(g);
}
function advance(g, dt) {
  if (g.guiding || !['falling','popping'].includes(g.phase)) return;
  g.clock += dt;
  if (g.phase === 'popping' && g.clock >= 600) {
    settle(g.board, g.hits);
    resolveBoard(g);
  } else if (g.phase === 'falling' && g.clock >= Math.max(360, 1100 - Math.floor(g.picked / 15) * 75)) {
    g.clock = 0;
    step(g);
  }
}
