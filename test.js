const assert = require('assert'), C = require('./public/engine.js'), B = require('./public/bots.js');
const perft = (s, d) => d === 0 ? 1 : C.moves(s).reduce((a, m) => a + perft(C.apply(s, m), d-1), 0);
// эталонные значения perft
assert.deepStrictEqual([1,2,3,4,5,6].map(d => perft(C.create('english'), d)), [7,49,302,1469,7361,36768]);
assert.deepStrictEqual([1,2,3,4,5].map(d => perft(C.create('international'), d)), [9,81,658,4265,27117]);
assert.deepStrictEqual([1,2,3,4,5,6].map(d => perft(C.create('russian'), d)), [7,49,302,1469,7482,37986]);
assert.strictEqual(B.bot(5).name, B.bot(5).name);
assert(B.bot(999999).rating > B.bot(0).rating);
for (const v of Object.keys(C.VARIANTS)) {
  let s = C.create(v);
  for (let i = 0; i < 300 && C.result(s) === null; i++) s = C.apply(s, C.search(s, {depth:2}).best);
}
console.log('все тесты прошли');
// каждая задача проигрывается по правилам
global.window = {}; require('./public/puzzles.js');
for (const p of window.PUZZLES) {
  let s = {variant:'russian', board:[...p.b].map(c => 'BbxwW'.indexOf(c)-2), turn:p.t, quiet:0};
  for (const path of p.s) { const m = C.moves(s).find(x => x.path.join('-') === path); assert(m, 'плохая задача'); s = C.apply(s, m); }
}
console.log('задач проверено:', window.PUZZLES.length);
