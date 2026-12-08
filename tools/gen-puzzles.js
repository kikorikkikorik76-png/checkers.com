// Генератор задач: играет случайные партии и ищет позиции с единственным выигрывающим ударом
const C = require('../public/engine.js'), {rng} = require('../public/bots.js'), fs = require('fs');
const val = s => s.board.reduce((a,p) => a + Math.sign(p)*(Math.abs(p)===2?3:p?1:0), 0) * s.turn;
const out = [], seen = new Set(), r = rng(+process.argv[3] || 2026), t0 = Date.now(), budget = +process.argv[2] || 420000;
while (Date.now()-t0 < budget && out.length < 1500) {
  let s = C.create('russian');
  for (let ply = 0; ply < 90; ply++) {
    const ms = C.moves(s); if (!ms.length || s.quiet >= 30) break;
    if (ply > 7 && ms.length > 2 && !ms[0].caps.length && !seen.has(C.key(s))) {
      seen.add(C.key(s));
      // быстрый отсев, затем точная проверка
      const f = C.search(s, {depth:3, multi:true}).moves;
      const q = f[0].score > 150 && f[0].score - f[1].score > 120 ? C.search(s, {depth:7, multi:true, time:3000}) : null, [a,b] = q ? q.moves : [{score:0},{score:0}];
      if (a.score > 170 && b.score < 60 && a.score-b.score > 170) {
        // решение: ходы, пока выигрыш материала не реализован
        let t = s, line = [], start = val(s);
        for (let i = 0; i < 11; i++) {
          const x = C.search(t, {depth:7, time:2000}); if (!x.best) break;
          line.push(x.best.path.join('-')); t = C.apply(t, x.best);
          const mine = i%2 === 0, gain = mine ? -val(t) - start : val(t) - start;
          if (!C.moves(t).length || (!mine && gain >= 1 && !C.moves(t)[0]?.caps.length)) break;
        }
        const mine = t.turn === s.turn, gain = (mine ? val(t) : -val(t)) - start;
        if (line.length >= 3 && (gain >= 1 || !C.moves(t).length)) {
          out.push({b: s.board.map(p => 'BbxwW'[p+2]).join(''), t: s.turn, s: line, r: 500 + line.length*130 + Math.min(600, ms.length*40)});
          break;
        }
      }
    }
    const q = r() < 0.3 ? null : C.search(s, {depth:2});
    s = C.apply(s, q ? q.best : ms[Math.floor(r()*ms.length)]);
  }
}
out.sort((a,b) => a.r-b.r);
fs.writeFileSync(process.argv[4] || __dirname+'/../public/puzzles.js', 'window.PUZZLES=' + JSON.stringify(out) + ';\n');
console.log('задач:', out.length);
