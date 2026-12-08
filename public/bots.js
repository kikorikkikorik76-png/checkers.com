// 1 000 000 ботов: каждый однозначно строится из своего номера
(function (root) {
'use strict';
const TOTAL = 1000000;
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed>>>15), 1|seed); t ^= t + Math.imul(t ^ (t>>>7), 61|t); return ((t ^ (t>>>14))>>>0) / 4294967296; }; }
const FIRST = ['Борис','Зина','Гриша','Агата','Семён','Тоня','Макс','Лиза','Фёдор','Ника','Артём','Вера','Глеб','Ева','Захар','Инна','Кирилл','Лада','Мирон','Оля','Пётр','Рита','Савва','Таня','Ульян','Фая','Харитон','Юля','Яков','Анфиса','Богдан','Дина'];
const NICK = ['Дамочник','Таран','Тихоня','Комбинатор','Стена','Хитрец','Гроза доски','Жертвователь','Профессор','Новичок','Молния','Улитка','Кот','Медведь','Лис','Ёж','Снайпер','Мечтатель','Бухгалтер','Пират','Самурай','Дед','Гений','Шутник','Охотник','Маг','Танк','Ниндзя','Философ','Чемпион двора'];
const FACES = ['🐶','🐱','🦊','🐻','🐼','🐸','🐵','🦁','🐯','🐨','🐰','🦉','🐺','🦄','🐙','🤖','👽','👻','🧙','🥷','🧛','🤠','🧓','👑','🐲','🦖','🐧','🦅','🐝','🦈'];
const STYLES = [
  {id:'balance', name:'Универсал', w:{}},
  {id:'attack',  name:'Атакующий', w:{advance:11, back:0, center:8}},
  {id:'defense', name:'Защитник',  w:{back:40, advance:1, mobility:9}},
  {id:'center',  name:'Центровик', w:{center:18, edge:-6}},
  {id:'edge',    name:'Бортовик',  w:{edge:16, center:-3}},
  {id:'king',    name:'Дамочник',  w:{king:420, advance:9}},
  {id:'solid',   name:'Построения',w:{mobility:14, back:20}},
  {id:'chaos',   name:'Хаотик',    w:{advance:-3, center:-8, mobility:-4}},
];
const LINES = ['Расставляй, посмотрим.','Я сегодня в ударе!','Только без обид.','Бить обязательно, помнишь?','Моя бабушка играла лучше. И я тоже.','Дамка сама себя не проведёт.','Тихий ход, громкие последствия.','Готов проиграть красиво?','Я считаю на много ходов. Иногда.','Удачи, пригодится.'];
function bot(id) {
  id = ((Math.floor(id) % TOTAL) + TOTAL) % TOTAL;
  const r = rng(id*7919 + 17), pick = a => a[Math.floor(r()*a.length)];
  const rating = 100 + Math.floor(id / TOTAL * 2500) + Math.floor(r()*100);
  const k = (rating-100)/2600;
  const style = pick(STYLES);
  return {
    id, rating, name: pick(FIRST)+' «'+pick(NICK)+'»', face: pick(FACES), hue: Math.floor(r()*360),
    style: style.name, weights: style.w, line: pick(LINES),
    depth: Math.max(1, Math.round(1 + k*11)), time: Math.round(150 + k*k*2500),
    blunder: Math.max(0, 0.5 - k*0.65), noise: Math.round(Math.max(0, 120*(1-k*1.2))),
  };
}
// выбор хода с учётом характера
function choose(res, b, random = Math.random) {
  if (!res.moves.length) return null;
  if (random() < b.blunder) return res.moves[Math.floor(random()*res.moves.length)].move;
  let best = res.moves[0], bv = -Infinity;
  for (const m of res.moves) { const v = m.score + (random()-0.5)*2*b.noise; if (v > bv) { bv = v; best = m; } }
  return best.move;
}
const api = {TOTAL, bot, choose, rng};
if (typeof module !== 'undefined') module.exports = api; else root.Bots = api;
})(typeof self !== 'undefined' ? self : this);
