// 訓練「超扯」：每局隨機微調倍率，看哪個方向贏比較多，再往那邊走。node tools/train.js elim|surv 秒數 [起點.json] → 印出統計（給 train.py 合併）
const vm = require('vm'), fs = require('fs'), path = require('path'), x = { console, setTimeout, clearTimeout, Math, Date, JSON, Promise }; vm.createContext(x);
vm.runInContext(['data', 'icons', 'state', 'rules', 'ai', 'brain', 'read'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') + ';this.Game=Game;this.AI=AI', x);
const [M, SEC, FROM] = [process.argv[2] || 'elim', +process.argv[3] || 60, process.argv[4]], P = +(process.env.P || 4), SG = +(process.env.SG || .3);
const K = ['cv', 'brk', 'atk', 'shield', 'ally', 'truce', 'black', 'bait', 'body', 'weak', 'tail', 'grudge', 'j.clerk', 'j.thief', 'j.warrior', 'j.shieldman', 'j.priest', 'j.worker', 'j.mage'], D = { weak: .25, tail: .15, grudge: .35 };
const base = FROM ? JSON.parse(fs.readFileSync(FROM)) : Object.fromEntries(K.map(k => [k, D[k] ?? 1])), G = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const mk = v => { const t = { j: {} }; K.forEach((k, i) => { if (k[1] === '.') t.j[k.slice(2)] = v[i]; else t[k] = v[i]; }); return t; };
(async () => { const t0 = Date.now(), sum = K.map(() => 0); let n = 0, win = 0; const s1 = K.map(() => 0);
  while (Date.now() - t0 < SEC * 1000) {
    const e = K.map(G), me = Math.floor(Math.random() * P), g = new x.Game({ names: 'ABCDEFGH'.slice(0, P).split(''), humans: [], aiLevel: 'smart', mode: M, io: {} });
    g.st.players[me].ai = 'crazy'; g.ai[me] = x.AI.init('crazy'); g.ai[me].tuned = mk(K.map((k, i) => base[k] * Math.exp(e[i] * SG)));
    await g.run(); const w = g.st.result.winners, r = w.includes(me) ? 1 / w.length : 0; n++; win += r; e.forEach((z, i) => { sum[i] += z * r; s1[i] += z; });
  }
  console.log(JSON.stringify({ K, base, n, win, sum, s1, SG }));
})();
