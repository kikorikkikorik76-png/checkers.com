// Движок шашек: работает и в браузере, и в воркере, и в Node
(function (root) {
'use strict';
const VARIANTS = {
  russian:       {name:'Русские',        size:8,  rows:3, flying:true,  backCap:true,  maxCap:false, promo:'continue', first:1},
  international: {name:'Международные', size:10, rows:4, flying:true,  backCap:true,  maxCap:true,  promo:'end',      first:1},
  brazilian:     {name:'Бразильские',    size:8,  rows:3, flying:true,  backCap:true,  maxCap:true,  promo:'end',      first:1},
  english:       {name:'Английские',     size:8,  rows:3, flying:false, backCap:false, maxCap:false, promo:'stop',     first:-1},
  giveaway:      {name:'Поддавки',       size:8,  rows:3, flying:true,  backCap:true,  maxCap:false, promo:'continue', first:1, giveaway:true},
};
const DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];

function create(variant = 'russian') {
  const v = VARIANTS[variant], n = v.size, board = new Array(n*n).fill(0);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if ((r+c)%2) {
    if (r < v.rows) board[r*n+c] = -1; else if (r >= n-v.rows) board[r*n+c] = 1;
  }
  return {variant, board, turn: v.first, quiet: 0};
}
const clone = s => ({variant:s.variant, board:s.board.slice(), turn:s.turn, quiet:s.quiet});
const lastRow = (n, side) => side > 0 ? 0 : n-1;

function captures(s, from, out) {
  const v = VARIANTS[s.variant], n = v.size, b = s.board, piece = b[from], side = Math.sign(piece);
  b[from] = 0;
  const taken = [], path = [from];
  (function walk(pos, king, promoted) {
    let extended = false;
    const r = (pos/n)|0, c = pos%n;
    for (const [dr,dc] of DIRS) {
      if (!king && !v.backCap && dr !== -side) continue;
      let y = r+dr, x = c+dc;
      if (king && v.flying) while (y>=0&&y<n&&x>=0&&x<n&&b[y*n+x]===0) { y+=dr; x+=dc; }
      if (y<0||y>=n||x<0||x>=n) continue;
      const mid = y*n+x;
      if (Math.sign(b[mid]) !== -side || taken.includes(mid)) continue;
      y+=dr; x+=dc;
      const lands = [];
      while (y>=0&&y<n&&x>=0&&x<n&&b[y*n+x]===0) { lands.push(y*n+x); if (!(king && v.flying)) break; y+=dr; x+=dc; }
      if (!lands.length) continue;
      taken.push(mid);
      // дамка обязана встать там, откуда можно бить дальше
      let allowed = lands;
      if (king && v.flying && lands.length > 1) {
        const go = lands.filter(l => canCapture(b, n, l, side, dr, dc, taken));
        if (go.length) allowed = go;
      }
      for (const to of allowed) {
        extended = true; path.push(to);
        let k = king, p = promoted;
        const reach = !king && ((to/n)|0) === lastRow(n, side);
        if (reach && v.promo === 'continue') { k = true; p = true; }
        if (reach && v.promo === 'stop') out.push({path:path.slice(), caps:taken.slice(), promo:true});
        else walk(to, k, p);
        path.pop();
      }
      taken.pop();
    }
    if (!extended && taken.length) {
      const end = ((pos/n)|0) === lastRow(n, side);
      out.push({path:path.slice(), caps:taken.slice(), promo: promoted || (Math.abs(piece)===1 && end)});
    }
  })(from, Math.abs(piece) === 2, false);
  b[from] = piece;
}
function canCapture(b, n, pos, side, pr, pc, taken) {
  for (const [dr,dc] of DIRS) {
    if (dr*pr + dc*pc !== 0) continue; // только повороты
    let y = ((pos/n)|0)+dr, x = pos%n+dc;
    while (y>=0&&y<n&&x>=0&&x<n&&b[y*n+x]===0) { y+=dr; x+=dc; }
    if (y<0||y>=n||x<0||x>=n) continue;
    const m = y*n+x;
    if (Math.sign(b[m]) !== -side || taken.includes(m)) continue;
    y+=dr; x+=dc;
    if (y>=0&&y<n&&x>=0&&x<n&&b[y*n+x]===0) return true;
  }
  return false;
}

function moves(s) {
  const v = VARIANTS[s.variant], n = v.size, b = s.board, side = s.turn;
  let caps = [];
  for (let i = 0; i < b.length; i++) if (Math.sign(b[i]) === side) captures(s, i, caps);
  if (caps.length) {
    if (v.maxCap) { const m = Math.max(...caps.map(c => c.caps.length)); caps = caps.filter(c => c.caps.length === m); }
    return caps;
  }
  const out = [];
  for (let i = 0; i < b.length; i++) {
    if (Math.sign(b[i]) !== side) continue;
    const king = Math.abs(b[i]) === 2, r = (i/n)|0, c = i%n;
    for (const [dr,dc] of DIRS) {
      if (!king && dr !== -side) continue;
      let y = r+dr, x = c+dc;
      while (y>=0&&y<n&&x>=0&&x<n&&b[y*n+x]===0) {
        out.push({path:[i, y*n+x], caps:[], promo: !king && y === lastRow(n, side)});
        if (!(king && v.flying)) break;
        y+=dr; x+=dc;
      }
    }
  }
  return out;
}

function apply(s, m) {
  const t = clone(s), b = t.board, from = m.path[0], piece = b[from];
  b[from] = 0;
  for (const c of m.caps) b[c] = 0;
  b[m.path[m.path.length-1]] = m.promo ? 2*Math.sign(piece) : piece;
  t.quiet = (m.caps.length || Math.abs(piece) === 1) ? 0 : s.quiet+1;
  t.turn = -s.turn;
  return t;
}
const key = s => s.board.join('') + s.turn;

// null = игра идёт; 1 белые, -1 чёрные, 0 ничья
function result(s, history) {
  if (!moves(s).length) return VARIANTS[s.variant].giveaway ? s.turn : -s.turn;
  if (s.quiet >= 30) return 0;
  if (history) { const k = key(s); if (history.filter(h => h === k).length >= 3) return 0; }
  return null;
}

function squareName(variant, i) {
  const n = VARIANTS[variant].size, r = (i/n)|0, c = i%n;
  if (n === 8 && variant !== 'english') return 'abcdefgh'[c] + (n-r);
  return String(Math.floor(i/2)+1);
}
const moveName = (variant, m) => m.caps.length
  ? m.path.map(i => squareName(variant, i)).join(':')
  : m.path.map(i => squareName(variant, i)).join('-');

/* ───── ИИ ───── */
const WIN = 100000;
const DEFAULT_STYLE = {king:300, advance:4, center:5, back:12, mobility:2, edge:2};
function evaluate(s, st = DEFAULT_STYLE) {
  const v = VARIANTS[s.variant], n = v.size, b = s.board;
  let score = 0;
  for (let i = 0; i < b.length; i++) {
    const p = b[i]; if (!p) continue;
    const side = Math.sign(p), r = (i/n)|0, c = i%n;
    let val;
    if (Math.abs(p) === 2) val = v.flying ? st.king : 160;
    else {
      const adv = side > 0 ? n-1-r : r;
      val = 100 + adv*st.advance + (adv === 0 ? st.back : 0);
    }
    if (r >= 2 && r < n-2 && c >= 2 && c < n-2) val += st.center;
    if (c === 0 || c === n-1) val += st.edge;
    // поддержка сзади
    const br = r+side;
    if (br>=0 && br<n && ((c>0 && Math.sign(b[br*n+c-1])===side) || (c<n-1 && Math.sign(b[br*n+c+1])===side))) val += st.mobility;
    score += side*val;
  }
  score *= s.turn;
  return v.giveaway ? -score : score;
}

function search(state, opts = {}) {
  const maxDepth = opts.depth || 8, deadline = Date.now() + (opts.time || 1500), st = Object.assign({}, DEFAULT_STYLE, opts.style);
  const tt = new Map(); let nodes = 0, stop = false;
  function nega(s, depth, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true;
    if (stop) return 0;
    const list = moves(s);
    if (!list.length) return VARIANTS[s.variant].giveaway ? WIN-ply : -WIN+ply;
    if (s.quiet >= 30) return 0;
    const forced = list[0].caps.length > 0;
    if ((depth <= 0 && !forced) || ply > 40) return evaluate(s, st);
    const k = key(s), e = tt.get(k), a0 = alpha;
    if (e && e.d >= depth) {
      if (e.f === 0) return e.v;
      if (e.f === 1) alpha = Math.max(alpha, e.v); else beta = Math.min(beta, e.v);
      if (alpha >= beta) return e.v;
    }
    if (e && e.m < list.length) list.unshift(list.splice(e.m, 1)[0]);
    let best = -Infinity, bi = 0;
    for (let i = 0; i < list.length; i++) {
      const val = -nega(apply(s, list[i]), depth - (list.length === 1 ? 0 : 1), -beta, -alpha, ply+1);
      if (stop) return 0;
      if (val > best) { best = val; bi = i; }
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }
    // индекс хода в исходном порядке
    let orig = bi;
    if (e && e.m < list.length) orig = bi === 0 ? e.m : (bi <= e.m ? bi-1 : bi);
    tt.set(k, {d:depth, v:best, f: best <= a0 ? 2 : best >= beta ? 1 : 0, m:orig});
    return best;
  }
  const root_ = moves(state);
  let scored = root_.map(m => ({move:m, score:0})), reached = 0;
  for (let d = 1; d <= maxDepth && scored.length; d++) {
    const cur = [];
    let alpha = -Infinity;
    for (const {move} of scored) {
      // multiPV: точные оценки всех ходов (нужно ботам, разбору и задачам)
      const val = -nega(apply(state, move), d-1, -Infinity, opts.multi ? Infinity : -alpha, 1);
      if (stop) break;
      cur.push({move, score:val}); alpha = Math.max(alpha, val);
    }
    if (stop) break;
    scored = cur.sort((a,b) => b.score - a.score); reached = d;
    if (Math.abs(scored[0].score) > WIN-100 && !opts.multi) break;
  }
  return {best: scored[0] && scored[0].move, score: scored[0] ? scored[0].score : -WIN, moves: scored, depth: reached, nodes};
}

const api = {VARIANTS, create, clone, moves, apply, key, result, squareName, moveName, evaluate, search, WIN};
if (typeof module !== 'undefined') module.exports = api; else root.Checkers = api;
})(typeof self !== 'undefined' ? self : this);
