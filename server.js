// Сервер без зависимостей: раздаёт сайт + онлайн-партии (SSE) + таблица лидеров
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const C = require('./public/engine.js');
const PUB = path.join(__dirname, 'public'), DB = path.join(__dirname, 'leaders.json');
const rooms = new Map(); let queue = {}, leaders = {};
try { leaders = JSON.parse(fs.readFileSync(DB)); } catch {}
const TYPES = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml'};
const send = (res, code, obj) => { res.writeHead(code, {'Content-Type':'application/json'}); res.end(JSON.stringify(obj)); };
const newId = () => crypto.randomBytes(4).toString('hex');

function view(room) {
  return {id:room.id, state:room.state, last:room.last, result:room.result, chat:room.chat.slice(-50), moves:room.moves,
    players: room.players.map(p => p && {name:p.name, rating:p.rating, side:p.side})};
}
const broadcast = room => { for (const r of room.streams) r.write('data: ' + JSON.stringify(view(room)) + '\n\n'); };
function makeRoom(variant) {
  const room = {id:newId(), state:C.create(C.VARIANTS[variant] ? variant : 'russian'), players:[null,null], streams:new Set(), chat:[], moves:[], history:[], result:null, last:null, t:Date.now()};
  rooms.set(room.id, room); return room;
}
function join(room, name) {
  const i = room.players.indexOf(null); if (i < 0) return {room:room.id, token:null, side:0};
  const token = newId() + newId(), side = i === 0 ? 1 : -1;
  const clean = String(name || 'Гость').slice(0, 24);
  room.players[i] = {token, side, name:clean, rating:(leaders[clean] || {}).rating || 1200};
  broadcast(room); return {room:room.id, token, side};
}
function finish(room, result) {
  room.result = result;
  const [a,b] = room.players;
  if (a && b && a.name !== b.name) {
    const sa = result === 0 ? .5 : result === a.side ? 1 : 0;
    const e = 1 / (1 + 10 ** ((b.rating - a.rating) / 400)), d = Math.round(32*(sa-e));
    for (const [p, delta, s] of [[a,d,sa],[b,-d,1-sa]]) {
      const l = leaders[p.name] || (leaders[p.name] = {rating:1200, games:0, wins:0});
      l.rating = p.rating + delta; l.games++; if (s === 1) l.wins++;
    }
    fs.writeFile(DB, JSON.stringify(leaders), () => {});
  }
}
function api(req, res, url, body) {
  const p = url.pathname;
  if (p === '/api/leaders') return send(res, 200, Object.entries(leaders).map(([name,v]) => ({name,...v})).sort((a,b) => b.rating-a.rating).slice(0,100));
  if (p === '/api/create') { const room = makeRoom(body.variant); return send(res, 200, join(room, body.name)); }
  if (p === '/api/quick') {
    const w = rooms.get(queue[body.variant]);
    if (w && w.players[1] === null && w.streams.size) { delete queue[body.variant]; return send(res, 200, join(w, body.name)); }
    const room = makeRoom(body.variant); queue[body.variant] = room.id; return send(res, 200, join(room, body.name));
  }
  const room = rooms.get(body.room || url.searchParams.get('room'));
  if (!room) return send(res, 404, {error:'Комната не найдена'});
  if (p === '/api/events') {
    res.writeHead(200, {'Content-Type':'text/event-stream', 'Cache-Control':'no-cache', Connection:'keep-alive'});
    res.write('data: ' + JSON.stringify(view(room)) + '\n\n');
    room.streams.add(res); res.on('close', () => room.streams.delete(res)); return;
  }
  if (p === '/api/join') return send(res, 200, join(room, body.name));
  const me = room.players.find(x => x && x.token === body.token);
  if (!me) return send(res, 403, {error:'Вы зритель'});
  room.t = Date.now();
  if (p === '/api/move') {
    if (room.result !== null || !room.players[1] || me.side !== room.state.turn) return send(res, 409, {error:'Сейчас нельзя ходить'});
    const m = C.moves(room.state).find(x => x.path.join('-') === body.path);
    if (!m) return send(res, 400, {error:'Недопустимый ход'});
    room.moves.push(C.moveName(room.state.variant, m));
    room.state = C.apply(room.state, m); room.last = m; room.history.push(C.key(room.state));
    const r = C.result(room.state, room.history); if (r !== null) finish(room, r);
  } else if (p === '/api/resign') { if (room.result === null && room.players[1]) finish(room, -me.side); }
  else if (p === '/api/chat') room.chat.push({name:me.name, text:String(body.text || '').slice(0,200)});
  else return send(res, 404, {error:'?'});
  broadcast(room); send(res, 200, {ok:true});
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) {
    let raw = '';
    req.on('data', d => { raw += d; if (raw.length > 4096) req.destroy(); });
    req.on('end', () => { let b = {}; try { b = JSON.parse(raw || '{}') || {}; } catch {} api(req, res, url, b); });
    return;
  }
  const file = path.join(PUB, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(PUB + path.sep)) return send(res, 403, {});
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, {});
    res.writeHead(200, {'Content-Type': (TYPES[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8'}); res.end(data);
  });
});
setInterval(() => { for (const [id, r] of rooms) if (!r.streams.size && Date.now()-r.t > 36e5) rooms.delete(id); }, 6e5).unref();
setInterval(() => { for (const r of rooms.values()) for (const s of r.streams) s.write(':\n\n'); }, 25000).unref();
if (require.main === module) server.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
module.exports = server;
