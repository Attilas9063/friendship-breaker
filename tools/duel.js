// 新舊 AI 對打：node tools/duel.js 局數 人數 模式 難度 [對照難度] ：1 個新 AI 對其他舊 AI（座位隨機）；公平值＝1/人數
const vm = require('vm'), fs = require('fs'), path = require('path'), x = { console, setTimeout, clearTimeout, Math, Date, JSON, Promise }; vm.createContext(x);
vm.runInContext(['data', 'icons', 'state', 'rules', 'ai', 'brain', 'read'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') + ';this.Game=Game;this.PER=PER;this.AI=AI', x);
const [N, P, M, L, O] = [+process.argv[2] || 200, +process.argv[3] || 4, process.argv[4] || 'elim', process.argv[5] || 'smart', process.argv[6]];

(async () => { let win = 0, T = 0, err = 0; const per = {}, t0 = Date.now();
  const TL = +(process.env.TL || 0) * 1000; let done = 0; // TL：最多跑幾秒，時間到就印目前成績
  for (let i = 0; i < N; i++) {
    if (TL && Date.now() - t0 > TL) break; done++;
    const me = Math.floor(Math.random() * P), g = new x.Game({ names: 'ABCDEFGH'.slice(0, P).split(''), humans: [], aiLevel: O || L, mode: M, io: {} });
    g.st.players.forEach(p => { if (p.id === me) { p.ai = L; g.ai[p.id] = x.AI.init(L); if (process.env.PERS) g.ai[p.id].per = process.env.PERS; } else if (!process.env.NEW) g.ai[p.id].old = true; else { if (process.env.NOADV) g.ai[p.id].noAdv = true; if (process.env.NOREAD) g.ai[p.id].noRead = true; } });
    try { await g.run(); } catch (e) { if (!err++) console.log(e.stack); continue; }
    const w = g.st.result.winners, k = w.includes(me) ? 1 / w.length : 0; win += k; T += g.st.turnCount; const q = (per[g.ai[me].per] ||= [0, 0]); q[0]++; q[1] += k;
  }
  console.log(`${P}人 ${M} 新${L} 對 ${process.env.NEW ? '新' : '舊'}${O || L} ${done}局：勝率 ${(win / done * 100).toFixed(0)}%（公平 ${(100 / P).toFixed(0)}%） 平均回合 ${(T / done).toFixed(1)} 錯誤 ${err} 每局 ${((Date.now() - t0) / done).toFixed(0)}ms`);
  console.log('  ' + Object.entries(per).map(([k, [n, w]]) => `${x.PER[k]?.name || k} ${(w / n * 100).toFixed(0)}%`).join('、'));
})();
