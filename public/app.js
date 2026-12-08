'use strict';
const C = Checkers, $ = (q, el = document) => el.querySelector(q);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => new Date().toLocaleDateString('sv');

/* ───── Профиль ───── */
const DEF = {name:'Игрок', rating:800, puzzle:800, games:0, wins:0, losses:0, draws:0, streak:0, best:0, solved:0, rush:0, beaten:[], ach:[], archive:[], days:[], quests:{}, theme:'green', sound:true, coords:true, ladder:0, fav:[], xp:0};
let P = {...DEF};
try { P = {...DEF, ...JSON.parse(localStorage.getItem('ck') || '{}')}; } catch {}
const save = () => { try { localStorage.setItem('ck', JSON.stringify(P)); } catch {} };
function toast(t) { const el = $('#toast'); el.textContent = t; el.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => el.className = '', 2200); }

const ACH = [
  ['first','Первая победа',()=>P.wins>=1], ['w10','10 побед',()=>P.wins>=10], ['w100','100 побед',()=>P.wins>=100],
  ['s3','Серия 3',()=>P.best>=3], ['s10','Серия 10',()=>P.best>=10], ['p1','Первая задача',()=>P.solved>=1],
  ['p50','50 задач',()=>P.solved>=50], ['p500','500 задач',()=>P.solved>=500], ['r10','Штурм: 10',()=>P.rush>=10],
  ['b10','10 разных ботов',()=>P.beaten.length>=10], ['b100','100 разных ботов',()=>P.beaten.length>=100],
  ['r1200','Рейтинг 1200',()=>P.rating>=1200], ['r2000','Рейтинг 2000',()=>P.rating>=2000],
  ['d7','7 дней игры',()=>P.days.length>=7], ['g100','100 партий',()=>P.games>=100], ['l10','Лестница: 10',()=>P.ladder>=10],
];
const QUESTS = [['win','Выиграй 3 партии',3,50], ['solve','Реши 5 задач',5,40], ['play','Сыграй 5 партий',5,30]];
function quest(id) {
  if (P.quests.day !== today()) P.quests = {day:today()};
  const q = QUESTS.find(q => q[0] === id); P.quests[id] = (P.quests[id] || 0) + 1;
  if (P.quests[id] === q[2]) { P.xp += q[3]; toast('Квест выполнен: +' + q[3] + ' XP'); }
}
function progress() {
  if (!P.days.includes(today())) P.days.push(today());
  for (const [id, name, ok] of ACH) if (!P.ach.includes(id) && ok()) { P.ach.push(id); toast('🏆 ' + name); }
  save();
}

/* ───── Звук ───── */
let actx;
function beep(freq, dur = .07) {
  if (!P.sound) return;
  try {
    actx = actx || new AudioContext();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; o.type = 'triangle'; g.gain.setValueAtTime(.15, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + dur);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch {}
}

/* ───── ИИ в воркере ───── */
let worker, seq = 0; const pending = new Map();
function think(state, opts) {
  if (!worker) { worker = new Worker('worker.js'); worker.onmessage = e => { const f = pending.get(e.data.id); pending.delete(e.data.id); f && f(e.data.res); }; }
  return new Promise(ok => { pending.set(++seq, ok); worker.postMessage({id:seq, state, opts}); });
}

/* ───── Доска ───── */
function Board(el, {onMove, canMove, flip = false, onSquare} = {}) {
  const api = {state:null, last:null, hint:[], flip};
  let sel = [];
  const prefixed = () => C.moves(api.state).filter(m => sel.every((x, i) => m.path[i] === x));
  api.draw = () => {
    const s = api.state, n = C.VARIANTS[s.variant].size;
    const nexts = sel.length ? prefixed().map(m => m.path[sel.length]) : [];
    el.className = 'board'; el.style.gridTemplateColumns = `repeat(${n},1fr)`;
    // во время серии боёв показываем шашку на промежуточном поле
    const b = s.board.slice();
    if (sel.length > 1) { b[sel[sel.length-1]] = b[sel[0]]; b[sel[0]] = 0; }
    let html = '';
    for (let k = 0; k < n*n; k++) {
      const i = api.flip ? n*n-1-k : k, dark = (((i/n)|0) + i%n) % 2, p = b[i];
      const cls = ['sq', dark && 'd', api.last && api.last.path.includes(i) && 'last', sel.includes(i) && 'sel', nexts.includes(i) && 'to', api.hint.includes(i) && 'hint'].filter(Boolean).join(' ');
      const moved = api.last && api.last.path[api.last.path.length-1] === i;
      html += `<div class="${cls}" data-i="${i}">${dark && P.coords ? `<small>${C.squareName(s.variant, i)}</small>` : ''}${p ? `<div class="pc ${p>0?'w':'b'} ${Math.abs(p)===2?'k':''} ${moved?'moved':''}"></div>` : ''}</div>`;
    }
    el.innerHTML = html;
  };
  el.onclick = e => {
    const sq = e.target.closest('.sq'); if (!sq) return;
    const i = +sq.dataset.i;
    if (onSquare) return onSquare(i);
    if (canMove && !canMove()) return;
    if (sel.length) {
      const list = prefixed().filter(m => m.path[sel.length] === i);
      if (list.length) {
        sel.push(i);
        const done = list.find(m => m.path.length === sel.length);
        if (done) { sel = []; api.hint = []; return onMove(done); }
        return api.draw();
      }
    }
    const ms = C.moves(api.state);
    if (ms.some(m => m.path[0] === i)) sel = [i];
    else { sel = []; if (ms[0] && ms[0].caps.length && Math.sign(api.state.board[i]) === api.state.turn) toast('Бить обязательно!'); }
    api.draw();
  };
  api.set = (state, last = null) => { api.state = state; api.last = last; sel = []; api.hint = []; api.draw(); };
  return api;
}
const sound = m => beep(m.caps.length ? 180 : m.promo ? 660 : 330, m.caps.length ? .15 : .07);

/* ───── Маршруты ───── */
const PAGES = [['home','🏠 Главная'],['play','♟ Играть'],['bots','🤖 Боты'],['online','🌐 Онлайн'],['puzzles','🧩 Задачи'],['rush','⚡ Штурм'],['learn','🎓 Уроки'],['analysis','🔍 Анализ'],['editor','✏️ Редактор'],['archive','📚 Партии'],['profile','👤 Профиль']];
const VIEWS = {};
let cleanup = [], epoch = 0;
function route() {
  cleanup.forEach(f => f()); cleanup = []; epoch++;
  const [page, ...args] = location.hash.slice(1).split('/');
  const p = VIEWS[page] ? page : 'home';
  $('#nav').innerHTML = '<h1>⛀ Checkers.com</h1>' + PAGES.map(([id, n]) => `<a href="#${id}" class="${id===p?'on':''}">${n}</a>`).join('');
  document.body.dataset.theme = P.theme;
  VIEWS[p]($('#main'), ...args);
  window.scrollTo(0, 0);
}
const variantSelect = (id, val = 'russian') => `<select id="${id}">${Object.entries(C.VARIANTS).map(([k, v]) => `<option value="${k}" ${k===val?'selected':''}>${v.name}</option>`).join('')}</select>`;
const botCard = b => `<button class="card" data-bot="${b.id}"><div class="player"><div class="ava" style="background:hsl(${b.hue},45%,35%)">${b.face}</div><div><b>${b.name}</b><span class="dim">${b.rating} · ${b.style} · №${b.id+1}${P.beaten.includes(b.id)?' ✅':''}</span></div></div></button>`;
const botNear = rating => Bots.bot(Math.max(0, Math.min(Bots.TOTAL-1, Math.floor((rating-150)/2500*Bots.TOTAL) + Math.floor(Math.random()*4000))));
const dayNum = () => Math.floor(new Date(today()).getTime() / 864e5);

VIEWS.home = el => {
  const bd = Bots.bot((dayNum()*104729) % Bots.TOTAL);
  el.innerHTML = `<h2>Привет, ${esc(P.name)}!</h2>
  <div class="grid">
    <div class="card" onclick="location.hash='profile'"><span class="dim">Рейтинг</span><div class="big">${P.rating}</div>Задачи: ${P.puzzle}</div>
    <div class="card" onclick="location.hash='profile'"><span class="dim">Серия побед</span><div class="big">🔥 ${P.streak}</div>Рекорд: ${P.best}</div>
    <div class="card" id="quick"><span class="dim">Быстрая игра</span><div class="big">▶</div>Соперник твоего уровня</div>
    <div class="card" onclick="location.hash='puzzles/daily'"><span class="dim">Задача дня</span><div class="big">🧩</div>${today()}</div>
    <div class="card" onclick="location.hash='play/ladder'"><span class="dim">Лестница</span><div class="big">🪜 ${P.ladder+1}</div>100 ступеней всё сильнее</div>
  </div>
  <h3>Бот дня</h3><div class="grid">${botCard(bd)}</div>
  <h3>Квесты на сегодня</h3>${QUESTS.map(([id, n, need, xp]) => { const v = P.quests.day === today() ? Math.min(need, P.quests[id] || 0) : 0; return `<div>${n} — ${v}/${need} (+${xp} XP)<div class="bar"><i style="width:${v/need*100}%"></i></div></div>`; }).join('')}`;
  $('#quick').onclick = () => location.hash = 'play/' + botNear(P.rating).id;
  el.querySelectorAll('[data-bot]').forEach(b => b.onclick = () => location.hash = 'play/' + b.dataset.bot);
};

VIEWS.bots = el => {
  let page = 0, level = '';
  el.innerHTML = `<h2>1 000 000 ботов</h2><div class="row"><input id="num" type="number" min="1" max="1000000" placeholder="№ бота"><button id="go">Найти</button><button id="rnd">🎲 Случайный</button>
  <select id="lvl"><option value="">Все уровни</option>${[200,600,1000,1400,1800,2200,2600].map(r => `<option value="${r}">≈${r}</option>`).join('')}</select><button id="fav">⭐ Избранные</button></div>
  <div class="grid" id="list"></div><div class="row"><button id="prev">← Назад</button><span id="pg" class="dim"></span><button id="next">Дальше →</button></div>`;
  const show = ids => { $('#list').innerHTML = ids.map(i => botCard(Bots.bot(i))).join('') || 'Пусто'; $('#list').querySelectorAll('[data-bot]').forEach(b => b.onclick = () => location.hash = 'play/' + b.dataset.bot); };
  const draw = () => {
    const start = level ? Math.floor((level-150)/2500*Bots.TOTAL) : 0;
    const from = Math.max(0, Math.min(Bots.TOTAL-24, start + page*24));
    show(Array.from({length:24}, (_, i) => from+i)); $('#pg').textContent = `№${from+1}–${from+24}`;
  };
  $('#prev').onclick = () => { page = Math.max(0, page-1); draw(); };
  $('#next').onclick = () => { page++; draw(); };
  $('#lvl').onchange = e => { level = +e.target.value; page = 0; draw(); };
  $('#go').onclick = () => { const v = +$('#num').value; if (v >= 1 && v <= Bots.TOTAL) show([v-1]); };
  $('#rnd').onclick = () => show([Math.floor(Math.random()*Bots.TOTAL)]);
  $('#fav').onclick = () => show(P.fav);
  draw();
};

/* ───── Партия: бот / вдвоём / бот против бота ───── */
VIEWS.play = (el, arg) => {
  if (arg === undefined) {
    el.innerHTML = `<h2>Новая партия</h2><div class="row">Правила ${variantSelect('v')} Цвет <select id="col"><option value="1">Белые</option><option value="-1">Чёрные</option></select> Время <select id="tm"><option value="0">Без часов</option><option value="60">1 мин</option><option value="180">3 мин</option><option value="300">5 мин</option><option value="600">10 мин</option></select></div>
    <div class="row"><button class="main" id="bot">Против бота моего уровня</button><button id="two">Вдвоём на одном экране</button><button id="watch">Смотреть бот против бота</button><button onclick="location.hash='bots'">Выбрать из 1 000 000</button><button onclick="location.hash='online'">Онлайн</button></div>`;
    const opts = () => { P.setup = {v:$('#v').value, col:+$('#col').value, tm:+$('#tm').value}; save(); };
    $('#bot').onclick = () => { opts(); location.hash = 'play/' + botNear(P.rating).id; };
    $('#two').onclick = () => { opts(); location.hash = 'play/two'; };
    $('#watch').onclick = () => { opts(); location.hash = 'play/watch'; };
    return;
  }
  const setup = P.setup || {v:'russian', col:1, tm:0};
  const mode = arg === 'two' ? 'two' : arg === 'watch' ? 'watch' : 'bot';
  const ladder = arg === 'ladder';
  const bot = mode === 'bot' ? Bots.bot(ladder ? Math.min(Bots.TOTAL-1, P.ladder*10000) : +arg || 0) : null;
  const pair = mode === 'watch' ? {1:botNear(1200 + Math.random()*800), [-1]:botNear(1200 + Math.random()*800)} : null;
  const me = mode === 'bot' ? setup.col : 1, ep = epoch;
  let states = [C.create(setup.v)], list = [], over = null, view = 0, hints = 0, gen = 0;
  let clocks = {1:setup.tm, [-1]:setup.tm};
  const who = side => mode === 'bot' ? (side === me ? {name:P.name, rating:P.rating, face:'🙂'} : bot) : mode === 'watch' ? pair[side] : {name: side>0?'Белые':'Чёрные', rating:'', face: side>0?'⚪':'⚫'};
  const plate = side => { const w = who(side); return `<div class="player"><div class="ava">${w.face}</div><div><b>${esc(w.name)}</b><span class="dim">${w.rating} ${side>0?'белые':'чёрные'}</span></div>${setup.tm?`<span class="clock" id="c${side}"></span>`:''}</div>`; };
  el.innerHTML = `<div class="game"><div class="boardwrap">${plate(-me)}<div id="bd"></div>${plate(me)}</div><div class="side">
    <b id="status"></b><p class="dim">${C.VARIANTS[setup.v].name}${bot?` · «${bot.line}»`:''}</p><div class="moves" id="ml"></div>
    <div class="row"><button id="back">◀</button><button id="fwd">▶</button><button id="flip">🔄</button><button id="hint">💡</button><button id="undo">↩ Вернуть</button><button id="resign">🏳 Сдаться</button></div>
    <div class="row"><button class="main" id="again">Реванш</button><button id="review">Разбор</button><button id="pdn">Копировать запись</button>${bot?'<button id="star">⭐</button>':''}</div></div></div>`;
  const board = Board($('#bd'), {flip: me < 0, canMove: () => over === null && view === states.length-1 && (mode === 'two' || (mode === 'bot' && cur().turn === me)), onMove: play});
  const cur = () => states[states.length-1];
  const fmt = t => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
  function refresh() {
    board.set(states[view], view ? list[view-1].m : null);
    $('#ml').innerHTML = list.map((x, i) => `${i%2?'':`${i/2+1}. `}<span data-n="${i+1}" class="${view===i+1?'on':''}">${x.name}</span>`).join(' ');
    $('#ml').querySelectorAll('span').forEach(s => s.onclick = () => { view = +s.dataset.n; refresh(); });
    $('#ml').scrollTop = 1e6;
    $('#status').textContent = over === null ? `Ход ${cur().turn>0?'белых':'чёрных'}` : over === 0 ? 'Ничья 🤝' : `Победили ${over>0?'белые':'чёрные'} 🏆`;
    if (setup.tm) for (const s of [1,-1]) $('#c'+s).textContent = fmt(clocks[s]);
  }
  function play(m) {
    if (over !== null) return;
    list.push({m, name:C.moveName(setup.v, m)}); states.push(C.apply(cur(), m)); view = states.length-1; sound(m);
    const r = C.result(cur(), states.map(C.key));
    refresh();
    if (r !== null) end(r); else turn();
  }
  async function turn() {
    const b = mode === 'bot' ? (cur().turn !== me && bot) : mode === 'watch' && pair[cur().turn];
    if (!b || over !== null) return;
    const g = ++gen, t0 = Date.now();
    const res = await think(cur(), {depth:b.depth, time:b.time, style:b.weights, multi:true});
    setTimeout(() => { if (g === gen && ep === epoch && over === null) play(Bots.choose(res, b)); }, Math.max(0, 450-(Date.now()-t0)));
  }
  function end(r) {
    over = r; gen++; refresh(); beep(r === me ? 880 : 150, .4);
    if (list.length > 1) { P.archive.unshift({d:today(), v:setup.v, w:who(1).name, b:who(-1).name, r, m:list.map(x => x.m.path.join('-'))}); P.archive = P.archive.slice(0,100); }
    if (mode === 'bot') {
      const s = r === 0 ? .5 : r === me ? 1 : 0, e = 1/(1+10**((bot.rating-P.rating)/400));
      const d = hints ? 0 : Math.round(32*(s-e)); P.rating = Math.max(100, P.rating+d); P.games++; quest('play');
      if (s === 1) { P.wins++; P.streak++; P.best = Math.max(P.best, P.streak); P.xp += 20; quest('win'); if (!P.beaten.includes(bot.id)) P.beaten.push(bot.id); if (ladder) P.ladder = Math.min(100, P.ladder+1); }
      else if (s === 0) { P.losses++; P.streak = 0; } else P.draws++;
      toast(`${s===1?'Победа!':s===0?'Поражение':'Ничья'} ${hints?'(с подсказками, без рейтинга)':(d>=0?'+':'')+d}`);
    }
    progress();
  }
  $('#back').onclick = () => { view = Math.max(0, view-1); refresh(); };
  $('#fwd').onclick = () => { view = Math.min(states.length-1, view+1); refresh(); };
  $('#flip').onclick = () => { board.flip = !board.flip; board.draw(); };
  $('#hint').onclick = async () => { if (over !== null || mode === 'watch') return; hints++; view = states.length-1; refresh(); const n = states.length; const r = await think(cur(), {depth:9, time:1500}); if (states.length === n && r.best) { board.hint = r.best.path; board.draw(); } };
  $('#undo').onclick = () => { if (over !== null || mode === 'watch' || !list.length) return; gen++; hints++; do { states.pop(); list.pop(); } while (mode === 'bot' && list.length && cur().turn !== me); view = states.length-1; refresh(); turn(); };
  $('#resign').onclick = () => { if (over === null && mode !== 'watch' && confirm('Сдаться?')) end(mode === 'bot' ? -me : -cur().turn); };
  $('#again').onclick = () => route();
  $('#review').onclick = () => { sessionStorage.setItem('an', JSON.stringify({v:setup.v, m:list.map(x => x.m.path.join('-'))})); location.hash = 'analysis'; };
  $('#pdn').onclick = () => navigator.clipboard.writeText(list.map((x,i) => (i%2?'':`${i/2+1}. `)+x.name).join(' ')).then(() => toast('Скопировано'));
  if (bot) $('#star').onclick = () => { P.fav = P.fav.includes(bot.id) ? P.fav.filter(i => i !== bot.id) : [...P.fav, bot.id]; save(); toast(P.fav.includes(bot.id)?'В избранном':'Убран'); };
  if (setup.tm) { let t = Date.now(); const iv = setInterval(() => { const now = Date.now(), dt = (now-t)/1000; t = now; if (over !== null || !list.length) return; const s = cur().turn; clocks[s] = Math.max(0, clocks[s]-dt); $('#c'+s).textContent = fmt(clocks[s]); if (!clocks[s]) end(-s); }, 200); cleanup.push(() => clearInterval(iv)); }
  refresh(); turn();
};

/* ───── Задачи ───── */
const unpack = p => ({variant:'russian', board:[...p.b].map(ch => 'BbxwW'.indexOf(ch)-2), turn:p.t, quiet:0});
function puzzleRunner(boardEl, onDone, onStep) {
  let p, s, step, dead, ep = epoch, token = 0;
  const board = Board(boardEl, {canMove: () => !dead && s.turn === p.t, onMove: m => {
    const ok = m.path.join('-') === p.s[step];
    const next = C.apply(s, m); const wins = !C.moves(next).length;
    if (!ok && !wins) { beep(120, .25); board.set(s); dead = !onStep(false); return; }
    sound(m); s = next; step++; board.set(s, m);
    if (wins || step >= p.s.length) { dead = true; return onDone(); }
    const t = token;
    setTimeout(() => { if (t !== token || ep !== epoch) return; const r = C.moves(s).find(x => x.path.join('-') === p.s[step]); s = C.apply(s, r); step++; board.set(s, r); sound(r); if (step >= p.s.length) { dead = true; onDone(); } }, 450);
  }});
  return {
    load(puz) { p = puz; s = unpack(p); step = 0; dead = false; token++; board.flip = p.t < 0; board.set(s); },
    hint() { if (!dead && s.turn === p.t) { board.hint = [+p.s[step].split('-')[0]]; board.draw(); } },
  };
}
const nearPuzzle = (r, used) => { let pool = PUZZLES.map((p,i) => i).filter(i => !used.has(i)).sort((a,b) => Math.abs(PUZZLES[a].r-r)-Math.abs(PUZZLES[b].r-r)).slice(0,30); return pool[Math.floor(Math.random()*pool.length)]; };

VIEWS.puzzles = (el, arg) => {
  el.innerHTML = `<h2>Задачи <span class="dim">(${PUZZLES.length})</span></h2><div class="game"><div class="boardwrap"><div id="bd"></div></div><div class="side">
  <b id="t"></b><p class="dim" id="info"></p><div class="big">${P.puzzle}</div>
  <div class="row"><button class="main" id="next">Следующая</button><button id="retry">Заново</button><button id="hint">💡</button><button id="sol">Решение</button></div>
  <div class="row"><input id="num" type="number" min="1" max="${PUZZLES.length}" placeholder="№"><button id="go">Открыть</button><button onclick="location.hash='puzzles/daily'">Дня</button></div><p id="out"></p></div></div>`;
  const used = new Set(); let idx, scored;
  const run = puzzleRunner($('#bd'), () => { finish(true); $('#out').textContent = '✅ Решено!'; }, ok => { finish(false); $('#out').textContent = '❌ Не тот ход, попробуй ещё'; return true; });
  function finish(win) {
    if (scored) return; scored = true;
    const p = PUZZLES[idx], e = 1/(1+10**((p.r-P.puzzle)/400));
    P.puzzle = Math.max(100, P.puzzle + Math.round(24*((win?1:0)-e)));
    if (win) { P.solved++; P.xp += 5; quest('solve'); beep(880,.2); }
    progress(); $('.big', el).textContent = P.puzzle;
  }
  function load(i) {
    idx = i; used.add(i); scored = false; run.load(PUZZLES[i]);
    $('#t').textContent = PUZZLES[i].t > 0 ? 'Ход белых — выиграйте' : 'Ход чёрных — выиграйте';
    $('#info').textContent = `№${i+1} · сложность ${PUZZLES[i].r}`; $('#out').textContent = '';
  }
  $('#next').onclick = () => load(nearPuzzle(P.puzzle, used));
  $('#retry').onclick = () => run.load(PUZZLES[idx]);
  $('#hint').onclick = () => { finish(false); run.hint(); };
  $('#sol').onclick = () => { finish(false); let s = unpack(PUZZLES[idx]); $('#out').textContent = PUZZLES[idx].s.map(path => { const m = C.moves(s).find(x => x.path.join('-') === path); s = C.apply(s, m); return C.moveName('russian', m); }).join('  '); };
  $('#go').onclick = () => { const n = +$('#num').value; if (n >= 1 && n <= PUZZLES.length) load(n-1); };
  load(arg === 'daily' ? (dayNum()*37) % PUZZLES.length : nearPuzzle(P.puzzle, used));
};

VIEWS.rush = el => {
  el.innerHTML = `<h2>⚡ Штурм задач</h2><p class="dim">3 минуты, 3 ошибки. Рекорд: ${P.rush}</p><div class="game"><div class="boardwrap"><div id="bd"></div></div><div class="side"><div class="big" id="sc">0</div><div id="st"></div><div class="row"><button class="main" id="start">Старт</button></div></div></div>`;
  let score = 0, errs = 0, left = 0, iv, used = new Set(), cur, go = false, run;
  const info = () => $('#st').textContent = `⏱ ${left} c · ошибки ${'❌'.repeat(errs)}`;
  const stop = () => { clearInterval(iv); go = false; P.rush = Math.max(P.rush, score); progress(); toast('Итог: ' + score); };
  const next = () => { cur = nearPuzzle(500 + score*60, used); used.add(cur); run.load(PUZZLES[cur]); };
  run = puzzleRunner($('#bd'), () => { if (!go) return; score++; $('#sc').textContent = score; quest('solve'); P.solved++; setTimeout(() => go && next(), 300); }, () => { if (!go) return true; errs++; info(); if (errs >= 3) stop(); else setTimeout(() => go && next(), 300); return false; });
  run.load(PUZZLES[0]);
  $('#start').onclick = () => { clearInterval(iv); score = errs = 0; left = 180; used = new Set(); go = true; $('#sc').textContent = 0; info(); next(); iv = setInterval(() => { left--; info(); if (left <= 0) stop(); }, 1000); };
  cleanup.push(() => clearInterval(iv));
};

/* ───── Уроки ───── */
const LESSONS = [
  ['Как ходят шашки','Простая ходит на одну клетку по диагонали вперёд, только по тёмным полям. Начинают белые (в английских — чёрные).'],
  ['Бой обязателен','Если можно бить — нужно бить. В русских шашках простая бьёт и вперёд, и назад. Серия боёв доводится до конца.'],
  ['Дамка','Дойдя до последнего ряда, шашка становится дамкой. В русских и международных она ходит на любое число свободных полей. В русских превращение во время боя позволяет сразу бить дальше как дамка.'],
  ['Правило большинства','В международных и бразильских шашках обязателен бой наибольшего числа шашек.'],
  ['Турецкий удар','Побитые шашки снимаются после завершения всего хода, и одну шашку нельзя перепрыгнуть дважды.'],
  ['Центр','Шашки в центре контролируют больше полей и могут идти на оба фланга. Бортовые шашки ограничены.'],
  ['Золотая шашка','Шашка c1 (у белых) в дамочном ряду долго мешает сопернику пройти в дамки. Не трогайте её без причины.'],
  ['Жертва','Отдайте одну шашку, чтобы заставить соперника встать под удар и забрать две-три. Это основа комбинаций — тренируйте в задачах.'],
  ['Оппозиция','В эндшпиле важно, чей ход: часто проигрывает тот, кто обязан ходить.'],
  ['Большая дорога','Диагональ a1–h8. Дамка на ней очень сильна: в эндшпиле «три дамки против одной» без неё трудно удержать ничью.'],
  ['Поддавки','Цель обратная: отдать все шашки или остаться без ходов.'],
];
VIEWS.learn = el => { el.innerHTML = '<h2>🎓 Уроки</h2>' + LESSONS.map(([t, x], i) => `<details class="card" style="margin-bottom:8px"><summary><b style="display:inline">${i+1}. ${t}</b></summary><p>${x}</p></details>`).join('') + '<div class="row"><button class="main" onclick="location.hash=\'puzzles\'">Закрепить на задачах</button></div>'; };

/* ───── Анализ и разбор партии ───── */
VIEWS.analysis = el => {
  let data = {v:'russian', m:[]};
  try { data = JSON.parse(sessionStorage.getItem('an')) || data; } catch {}
  let start; try { start = data.start || C.create(data.v); } catch { start = C.create('russian'); }
  let states = [start], list = [], view = 0, marks = [], job = 0, ep = epoch;
  for (const path of data.m) { const s = states[states.length-1], m = C.moves(s).find(x => x.path.join('-') === path); if (!m) break; list.push(m); states.push(C.apply(s, m)); }
  el.innerHTML = `<h2>🔍 Анализ</h2><div class="row">${variantSelect('v', data.v)}<button id="new">Новая позиция</button></div><div class="game"><div class="boardwrap"><div id="bd"></div></div><div class="side">
  <div id="ev">…</div><div class="bar"><i id="bar"></i></div><p id="best" class="dim"></p><div class="moves" id="ml"></div>
  <div class="row"><button id="back">◀</button><button id="fwd">▶</button><button id="flip">🔄</button><button class="main" id="review">Разбор всей партии</button></div><p id="rep"></p></div></div>`;
  const board = Board($('#bd'), {onMove: m => { states = states.slice(0, view+1); list = list.slice(0, view); marks = []; list.push(m); states.push(C.apply(states[view], m)); view++; sound(m); show(); }});
  async function show() {
    const s = states[view], j = ++job, v = s.variant;
    board.set(s, view ? list[view-1] : null);
    $('#ml').innerHTML = list.map((m,i) => `<span data-n="${i+1}" class="${view===i+1?'on':''}">${C.moveName(v,m)}${marks[i]||''}</span>`).join(' ');
    $('#ml').querySelectorAll('span').forEach(x => x.onclick = () => { view = +x.dataset.n; show(); });
    $('#ev').textContent = 'Считаю…'; $('#best').textContent = '';
    const r = await think(s, {depth:11, time:1200, multi:true}); if (j !== job || ep !== epoch) return;
    const w = r.score * s.turn;
    $('#ev').textContent = `Оценка: ${Math.abs(w) > C.WIN-100 ? (w>0?'белые выигрывают':'чёрные выигрывают') : (w>0?'+':'')+(w/100).toFixed(2)} · глубина ${r.depth}`;
    $('#bar').style.width = Math.max(2, Math.min(98, 50 + w/8)) + '%';
    $('#best').textContent = r.moves.slice(0,3).map((x,i) => `${i+1}) ${C.moveName(v,x.move)} (${(x.score*s.turn/100).toFixed(1)})`).join('  ');
  }
  $('#back').onclick = () => { view = Math.max(0, view-1); show(); };
  $('#fwd').onclick = () => { view = Math.min(list.length, view+1); show(); };
  $('#flip').onclick = () => { board.flip = !board.flip; board.draw(); };
  $('#new').onclick = () => { data = {v:$('#v').value, m:[]}; sessionStorage.setItem('an', JSON.stringify(data)); route(); };
  $('#review').onclick = async () => {
    const j = ++job, stat = {1:{n:0,loss:0}, [-1]:{n:0,loss:0}}; marks = [];
    for (let i = 0; i < list.length; i++) {
      $('#rep').textContent = `Разбираю ход ${i+1}/${list.length}…`;
      const r = await think(states[i], {depth:7, time:500, multi:true}); if (j !== job || ep !== epoch) return $('#rep') && ($('#rep').textContent = 'Разбор прерван');
      const played = r.moves.find(x => x.move.path.join('-') === list[i].path.join('-'));
      const loss = Math.min(400, Math.max(0, r.score - played.score)), side = states[i].turn;
      if (r.moves.length > 1) { stat[side].n++; stat[side].loss += loss; }
      marks[i] = r.moves.length === 1 ? '' : loss >= 180 ? '??' : loss >= 80 ? '?' : loss >= 40 ? '?!' : loss === 0 ? '✓' : '';
    }
    const acc = s => stat[s].n ? Math.round(100*Math.exp(-stat[s].loss/stat[s].n/150)) : 100;
    show(); $('#rep').textContent = `Точность — белые ${acc(1)}%, чёрные ${acc(-1)}%. ?? зевок · ? ошибка · ?! неточность · ✓ лучший`;
  };
  show();
};

/* ───── Редактор позиций ───── */
VIEWS.editor = el => {
  let brush = 1;
  el.innerHTML = `<h2>✏️ Редактор</h2><div class="row">${variantSelect('v')}<select id="br"><option value="1">⚪ Белая</option><option value="2">⚪♛ Белая дамка</option><option value="-1">⚫ Чёрная</option><option value="-2">⚫♛ Чёрная дамка</option><option value="0">🧽 Стереть</option></select>
  <select id="turn"><option value="1">Ход белых</option><option value="-1">Ход чёрных</option></select><button id="clr">Очистить</button><button class="main" id="an">Анализировать</button></div><div class="boardwrap"><div id="bd"></div></div>`;
  const board = Board($('#bd'), {onSquare: i => { const n = C.VARIANTS[board.state.variant].size; if ((((i/n)|0)+i%n)%2) { board.state.board[i] = brush; board.draw(); } }});
  board.set(C.create('russian'));
  $('#br').onchange = e => brush = +e.target.value;
  $('#v').onchange = e => board.set(C.create(e.target.value));
  $('#clr').onclick = () => { board.state.board.fill(0); board.draw(); };
  $('#an').onclick = () => { const start = C.clone(board.state); start.turn = +$('#turn').value; sessionStorage.setItem('an', JSON.stringify({v:start.variant, m:[], start})); location.hash = 'analysis'; };
};

VIEWS.archive = el => {
  el.innerHTML = '<h2>📚 Мои партии</h2>' + (P.archive.length ? `<table><tr><th>Дата</th><th>Белые</th><th>Чёрные</th><th>Итог</th><th></th></tr>${P.archive.map((g,i) => `<tr><td>${g.d}</td><td>${esc(g.w)}</td><td>${esc(g.b)}</td><td>${g.r===0?'½':g.r>0?'1-0':'0-1'}</td><td><button data-g="${i}">Разбор</button></td></tr>`).join('')}</table>` : '<p class="dim">Пока пусто — сыграй партию.</p>');
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const g = P.archive[b.dataset.g]; sessionStorage.setItem('an', JSON.stringify({v:g.v, m:g.m})); location.hash = 'analysis'; });
};

VIEWS.profile = el => {
  el.innerHTML = `<h2>👤 Профиль</h2><div class="row"><input id="nm" maxlength="24" value="${esc(P.name)}">
  <select id="th">${[['green','Зелёная'],['wood','Дерево'],['blue','Синяя'],['purple','Фиолетовая'],['night','Ночная']].map(([k,n]) => `<option value="${k}" ${P.theme===k?'selected':''}>${n}</option>`).join('')}</select>
  <label><input type="checkbox" id="snd" ${P.sound?'checked':''}> Звук</label><label><input type="checkbox" id="crd" ${P.coords?'checked':''}> Координаты</label></div>
  <div class="grid">${[['Уровень', 1+Math.floor(P.xp/200)],['XP',P.xp],['Рейтинг',P.rating],['Задачи',P.puzzle],['Партии',P.games],['Победы',P.wins],['Поражения',P.losses],['Ничьи',P.draws],['Решено',P.solved],['Побито ботов',P.beaten.length],['Дней',P.days.length],['Штурм',P.rush]].map(([k,v]) => `<div class="card"><span class="dim">${k}</span><div class="big">${v}</div></div>`).join('')}</div>
  <h3>Достижения ${P.ach.length}/${ACH.length}</h3><div class="grid">${ACH.map(([id,n]) => `<div class="card" style="opacity:${P.ach.includes(id)?1:.35}">🏆 ${n}</div>`).join('')}</div>
  <h3>Перенос прогресса</h3><textarea id="data"></textarea><div class="row"><button id="exp">Экспорт</button><button id="imp">Импорт</button><button id="reset">Сбросить всё</button></div>`;
  $('#nm').onchange = e => { P.name = e.target.value.trim() || 'Игрок'; save(); };
  $('#th').onchange = e => { P.theme = e.target.value; document.body.dataset.theme = P.theme; save(); };
  $('#snd').onchange = e => { P.sound = e.target.checked; save(); };
  $('#crd').onchange = e => { P.coords = e.target.checked; save(); };
  $('#exp').onclick = () => $('#data').value = JSON.stringify(P);
  $('#imp').onclick = () => { try { const d = JSON.parse($('#data').value); const clean = {...DEF}; for (const k in DEF) if (typeof d[k] === typeof DEF[k] && Array.isArray(d[k]) === Array.isArray(DEF[k])) clean[k] = typeof d[k] === 'string' ? d[k].slice(0,24) : d[k]; P = clean; save(); route(); toast('Загружено'); } catch { toast('Не получилось прочитать'); } };
  $('#reset').onclick = () => { if (confirm('Точно стереть прогресс?')) { P = {...DEF}; save(); route(); } };
};

/* ───── Онлайн ───── */
async function post(url, body) {
  const r = await fetch(url, {method:'POST', body:JSON.stringify(body)});
  const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Ошибка'); return j;
}
VIEWS.online = (el, roomId) => {
  const fail = e => toast(e instanceof SyntaxError || e instanceof TypeError ? 'Нужен сервер: node server.js' : e.message);
  const enter = j => { if (j.token) sessionStorage.setItem('room-'+j.room, JSON.stringify(j)); location.hash = 'online/' + j.room; };
  if (!roomId) {
    el.innerHTML = `<h2>🌐 Онлайн</h2><div class="row">${variantSelect('v')}<button class="main" id="quick">Найти соперника</button><button id="room">Комната для друга</button></div><h3>Таблица лидеров</h3><div id="lead" class="dim">Загрузка…</div>`;
    $('#quick').onclick = () => post('api/quick', {variant:$('#v').value, name:P.name}).then(enter).catch(fail);
    $('#room').onclick = () => post('api/create', {variant:$('#v').value, name:P.name}).then(enter).catch(fail);
    const ep = epoch;
    fetch('api/leaders').then(r => r.json()).then(l => { if (ep === epoch) $('#lead').innerHTML = l.length ? `<table><tr><th>#</th><th>Игрок</th><th>Рейтинг</th><th>Партии</th><th>Победы</th></tr>${l.map((p,i) => `<tr><td>${i+1}</td><td>${esc(p.name)}</td><td>${p.rating}</td><td>${p.games}</td><td>${p.wins}</td></tr>`).join('')}</table>` : 'Пока никого.'; })
      .catch(() => { if (ep === epoch) $('#lead').textContent = 'Онлайн работает только с запущенным сервером (node server.js).'; });
    return;
  }
  el.innerHTML = `<h2>Комната</h2><div class="game"><div class="boardwrap"><div id="op"></div><div id="bd"></div><div id="me"></div></div><div class="side"><b id="st">Подключение…</b>
  <div class="row"><button id="link">🔗 Ссылка другу</button><button id="resign">🏳 Сдаться</button></div><div class="moves" id="ml"></div><h3>Чат</h3><div class="moves" id="chat"></div><div class="row"><input id="msg" maxlength="200"><button id="send">➤</button></div></div></div>`;
  let my = null, v = null, n = -1;
  try { my = JSON.parse(sessionStorage.getItem('room-'+roomId)); } catch {}
  const act = (a, extra) => my ? post('api/'+a, {room:roomId, token:my.token, ...extra}).catch(fail) : toast('Вы зритель');
  const board = Board($('#bd'), {canMove: () => my && v.result === null && v.players[1] && v.state.turn === my.side, onMove: m => { board.set(C.apply(v.state, m), m); act('move', {path:m.path.join('-')}); }});
  const connect = () => {
    const es = new EventSource('api/events?room=' + encodeURIComponent(roomId));
    es.onmessage = e => {
      v = JSON.parse(e.data); const side = my ? my.side : 1;
      board.flip = side < 0;
      if (v.moves.length !== n) { if (n >= 0 && v.last) sound(v.last); n = v.moves.length; board.set(v.state, v.last); }
      const plate = s => { const p = v.players.find(x => x && x.side === s); return `<div class="player"><div class="ava">${s>0?'⚪':'⚫'}</div><b>${p ? esc(p.name)+' ('+p.rating+')' : 'ждём…'}</b></div>`; };
      $('#me').innerHTML = plate(side); $('#op').innerHTML = plate(-side);
      $('#st').textContent = v.result !== null ? (v.result === 0 ? 'Ничья' : `Победили ${v.result>0?'белые':'чёрные'}`) : !v.players[1] ? 'Ждём соперника…' : my && v.state.turn === my.side ? 'Ваш ход' : `Ход ${v.state.turn>0?'белых':'чёрных'}`;
      $('#ml').textContent = v.moves.join('  ');
      $('#chat').innerHTML = v.chat.map(c => `<div><b>${esc(c.name)}:</b> ${esc(c.text)}</div>`).join('');
    };
    es.onerror = () => { if (es.readyState === 2) $('#st').textContent = 'Комната недоступна'; };
    cleanup.push(() => es.close());
  };
  const ep = epoch;
  if (my) connect();
  else post('api/join', {room:roomId, name:P.name}).then(j => { if (ep !== epoch) return; if (j.token) { my = j; sessionStorage.setItem('room-'+roomId, JSON.stringify(j)); } connect(); }).catch(e => { if (ep === epoch) { $('#st').textContent = 'Не удалось войти'; fail(e); } });
  $('#link').onclick = () => navigator.clipboard.writeText(location.href).then(() => toast('Ссылка скопирована'));
  $('#resign').onclick = () => confirm('Сдаться?') && act('resign');
  $('#send').onclick = () => { const t = $('#msg').value.trim(); if (t) { act('chat', {text:t}); $('#msg').value = ''; } };
  $('#msg').onkeydown = e => e.key === 'Enter' && $('#send').click();
};

window.onhashchange = route;
route();
