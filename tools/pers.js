// 各個性的勝率與行為差異：node tools/pers.js 局數 人數 模式 難度
const vm = require('vm'), fs = require('fs'), path = require('path'), x = { console, setTimeout, clearTimeout, Math, Date, JSON, Promise }; vm.createContext(x);
vm.runInContext(['data', 'icons', 'state', 'rules', 'ai', 'brain', 'read'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') + ';this.Game=Game;this.PERS=PERS;this.Brain=Brain;this.CARD=CARD', x);
const [N, P, M, L] = [+process.argv[2] || 300, +process.argv[3] || 4, process.argv[4] || 'elim', process.argv[5] || 'smart'];
(async () => { const r = {}, H = ['swap', 'curtain', 'double', 'decoy', 'disguise'];
  for (let i = 0; i < N; i++) {
    const g = new x.Game({ names: 'ABCDEFGH'.slice(0, P).split(''), humans: [], aiLevel: L, mode: M, io: {} }); g.st.players.forEach(p => x.Brain.assign(g, p.id));
    const q = id => (r[g.ai[id].per] ||= { n: 0, win: 0, turn: 0, atk: 0, shield: 0, black: 0, hide: 0, econ: 0, ally: 0, brk: 0, foc: 0, rev: 0, weak: 0, first: 0, tail: 0 });
    const o = g.act.bind(g); g.act = (p, a) => { const k = q(p), c = a.uid !== undefined && g.P(p).hand.find(c => c.uid === a.uid); if (a.type === 'attack') { k.atk++; const pv = (g.PV ||= {})[p]; if (pv === undefined || g.P(pv).out || !g.attackable(p, pv)) k.fs = (k.fs || 0); else { k.fn = (k.fn || 0) + 1; if (pv === a.target) k.fs = (k.fs || 0) + 1; } g.PV[p] = a.target; const h = g.H ||= {}, mine = h[p] || {}, top = Math.max(0, ...Object.values(mine)), al = g.st.players.filter(z => z.id !== p && !z.out).map(z => z.pieces.filter(Boolean).length); if (top && mine[a.target] === top) k.rev++; if (g.P(a.target).pieces.filter(Boolean).length === Math.min(...al)) k.weak++; if (g.LT === a.target) k.tail++; (h[a.target] ||= {})[p] = ((h[a.target] || {})[p] || 0) + 1; g.NT = a.target; } if (a.type === 'buy' && a.id === 'shield') k.shield++; if (a.type === 'play' && c && x.CARD[c.id].color === 'black') k.black++; if (a.type === 'play' && c && H.includes(c.id)) k.hide++; if (a.type === 'upgrade' && ['clerk', 'thief', 'worker'].includes(a.job)) k.econ++; return o(p, a); };
    const pt = g.playTurn.bind(g); g.playTurn = () => { q(g.st.turn).turn++; g.LT = g.NT; return pt(); };
    await g.run(); const w = g.st.result.winners; g.st.players.forEach(p => { const k = q(p.id), s = g.st.stat; k.n++; if (w.includes(p.id)) k.win += 1 / w.length; k.ally += s.p[p.id].ally; k.brk += s.p[p.id].brk; const t = s.vs[p.id].reduce((a, b) => a + b, 0); k.foc += t ? Math.max(...s.vs[p.id]) / t : 0; });
  }
  console.log(`${P}人 ${M} ${L} ${N}局（公平 ${(100 / P).toFixed(0)}%）；攻擊～經濟職業是每 10 回合次數，結盟、絕交是每局次數`);
  console.log('個性　勝率 攻擊 買盾 黑牌 藏王 經濟職業 結盟 絕交 連續打同一人 打最常打我的 打最弱的 打上家剛打的');
  x.PERS.forEach(p => { const k = r[p.id]; if (k) console.log(p.name.padEnd(4, '　'), (k.win / k.n * 100).toFixed(0) + '%', ...['atk', 'shield', 'black', 'hide', 'econ'].map(z => (k[z] / k.turn * 10).toFixed(1)), (k.ally / k.n).toFixed(2), (k.brk / k.n).toFixed(2), ...[k.fs / k.fn, k.rev / k.atk, k.weak / k.atk, k.tail / k.atk].map(z => (z * 100).toFixed(0) + '%')); });
})();
