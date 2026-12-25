// 讀習慣有沒有用：假真人（固定習慣）連打 5 局，對三個 AI。node tools/habit.js 系列數 模式 難度
const vm = require('vm'), fs = require('fs'), path = require('path'), x = { console, setTimeout, clearTimeout, Math, Date, JSON, Promise }; vm.createContext(x);
vm.runInContext(['data', 'icons', 'state', 'rules', 'ai', 'brain', 'read'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') + ';this.Game=Game;this.AI=AI;this.Brain=Brain;this.Read=Read;this.S=S;this.CARD=CARD', x);
const [N, M, L] = [+process.argv[2] || 60, process.argv[3] || 'elim', process.argv[4] || 'smart'], { Brain, Read, S, Game, AI } = x, od = Brain.decide;
const TYPES = { 演戲: 'fake', 藏不住國王: 'honest', 見紅就抵抗: 'resist' }; if (process.env.TY) Object.keys(TYPES).forEach(k => TYPES[k] !== process.env.TY && delete TYPES[k]);
(async () => { for (const [nm, ty] of Object.entries(TYPES)) for (const read of [false, true]) {
  const R = Array.from({ length: 5 }, () => ({ win: 0, atk: 0, king: 0, base: 0, n: 0, res: 0, red: 0 })); let last = [];
  for (let s = 0; s < N; s++) { Read.forget(); for (let k = 0; k < 5; k++) {
    const g = new Game({ names: ['你', '阿明', '小美', '大雄'], humans: [0], aiLevel: L, mode: M, io: {} }), H = g.st.players.find(p => p.human).id, h = g.P(H), r = R[k];
    h.ai = 'normal'; g.ai[H] = AI.init('normal'); g.st.players.forEach(p => { if (p.id !== H && !read) g.ai[p.id].noRead = true; });
    const ask = g.ask.bind(g); g.ask = (pid, q) => { if (pid !== H) return ask(pid, q);
      if (q.kind === 'defend') { const c = q.cards.find(c => c.id === 'shield') || q.cards.find(c => c.id === 'counter'), king = h.pieces[q.slot] && h.pieces[q.slot].king; if (ty === 'fake') return Promise.resolve(c && !king && c.id === 'shield' ? { uid: c.uid } : null); if (ty === 'honest') return Promise.resolve(c && king && c.id === 'shield' ? { uid: c.uid } : null); }
      if (q.kind === 'resist' && ty === 'resist') return Promise.resolve(q.options[0].uid);
      return ask(pid, q); };
    const at = g.attack.bind(g); g.attack = (a, t, sl, c, rd) => { if (t === H && a !== H && !rd && S.hasKing(h)) { r.atk++; r.base += 1 / S.alive(h); if (h.pieces[sl] && h.pieces[sl].king) r.king++; const su = g.ai[a].sus?.[H]; if (su && Object.keys(su).some(i => su[i])) { r.sa = (r.sa || 0) + 1; r.sb = (r.sb || 0) + 1 / S.alive(h); if (h.pieces[sl]?.king) r.sk = (r.sk || 0) + 1; if (su[sl]) r.ss = (r.ss || 0) + 1; } } return at(a, t, sl, c, rd); };
    await g.run(); r.n++; if (g.st.result.winners.includes(H)) r.win += 1 / g.st.result.winners.length;
    if (read && k === 4) { h.ai = null; last = Read.report(g).map(o => `${o.ai}：${o.text}`); }
  } }
  console.log(`${nm}｜${read ? '會讀習慣' : '不讀　　'}｜第 1～5 局 打中國王位置的比例 ${R.map(r => (r.king / r.atk * 100).toFixed(0) + '%').join(' ')}（亂猜約 ${(R.reduce((a, r) => a + r.base, 0) / R.reduce((a, r) => a + r.atk, 0) * 100).toFixed(0)}%）｜假真人勝率 ${R.map(r => (r.win / r.n * 100).toFixed(0) + '%').join(' ')}`); { const z = k => R.reduce((a, r) => a + (r[k] || 0), 0), p = q => (z(q) / z('sa') * 100).toFixed(0) + '%'; console.log(`　看過他擋之後的攻擊（佔 ${(z('sa') / z('atk') * 100).toFixed(0)}%）：打中國王 ${p('sk')}、亂猜 ${p('sb')}、打他擋過的那顆 ${p('ss')}`); }
  if (read) console.log('　觀察例：' + last.join('／'));
} })();
