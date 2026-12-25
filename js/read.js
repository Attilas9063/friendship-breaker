// 讀習慣：有點屌、超扯會記下每個對手的習慣，猜下一步，再對答案調整信任度。沒有寫死的假設：沒證據時當作不知道，被騙過就不信。
// 只用合法看得到的事（公開動作、自己打掉或偷看到的棋子）。真人的習慣會留到下一局，回主選單就忘。
const AI_LINES = ['又來這招？', '我就知道是國王', '被你騙了…', '剛買的護盾吧？', '你每次都擋', '想騙我？', '盟友辛苦了，掰', '你又要背叛了吧'];
const Read = {
  book: {}, // 「AI 名字|真人名字」→ 上一局留下的習慣
  on(g, pid) { return AI.lv(g, pid) >= 3 && !g.ai[pid].old && !g.ai[pid].noRead; },
  blank: () => ({ n: 0, me: 0, top: 0, weak: 0, rev: 0, revN: 0, def: [0, 0], king: [0, 0], exp: 0, buy: [0, 0], res: [0, 0], bomb: 0, brk: 0, ally: 0, games: 0 }),
  key(g, pid, t) { return `${g.name(pid)}|${g.name(t)}`; },
  get(g, pid, t) { const m = g.ai[pid]; m.rd ||= {}; return (m.rd[t] ||= g.P(t).human && Read.book[Read.key(g, pid, t)] ? structuredCloneLite(Read.book[Read.key(g, pid, t)]) : Read.blank()); },
  rate: (a, n, p = .5, k = 2) => (a + p * k) / (n + k), // 證據少時偏向 p
  odds(h) { const [a, b] = h.king, n = a + b, c = .6; return ((a + c) / (h.exp + c)) / ((b + c) / (n - h.exp + c)); }, // 他拼命擋的棋子是國王的次數，比「純靠運氣」多幾倍；1＝看不出習慣
  trust(h) { const o = Read.odds(h); return o / (1 + o); }, // 0.5＝不知道，越低越像在演
  truth(g, pid, t, slot, king) { // 知道某顆棋子的真相：對答案
    const m = g.ai[pid], s = m.sus?.[t]; if (!s) return; const h = Read.get(g, pid, t), was = Read.trust(h), e = 1 / Math.max(1, S.alive(g.P(t)) + (g.P(t).pieces[slot] ? 0 : 1));
    if (s[slot]) { h.exp += e; if (king) { h.king[0]++; if (was > .65) Read.talk(g, pid, 1); } else { h.king[1]++; if (was > .65) Read.talk(g, pid, 2); } delete s[slot]; }
    if (king) Object.keys(s).forEach(k => { h.king[1]++; h.exp += e; delete s[k]; }); // 國王在別的地方：之前擋的都是假的
  },
  observe(g, pid, x) {
    const m = g.ai[pid], T = g.st.turnCount; m.sus ||= {}; m.shop ||= {}; m.lh ||= {}; m.boom ||= {}; m.used ||= {};
    const h = i => Read.get(g, pid, i);
    switch (x.type) {
      case 'atk': {
        if (x.by !== pid) {
          const b = h(x.by), al = g.st.players.filter(p => p.id !== x.by && !p.out), sc = p => S.publicScore(p); b.n++; if (x.target === pid) b.me++;
          if (sc(g.P(x.target)) === Math.max(...al.map(sc))) b.top++; if (S.alive(g.P(x.target)) === Math.min(...al.map(S.alive))) b.weak++;
          if (m.lh[x.by] !== undefined) { b.revN++; if (m.lh[x.by] === x.target) b.rev++; }
          if (m.boom[x.by] && m.boom[x.by].t === T && m.boom[x.by].target === x.target) { b.bomb++; m.boom[x.by] = null; }
        }
        m.lh[x.target] = x.by; if (x.target === pid) break;
        const d = h(x.target); m.pb = null; if (x.hand > 0) d.def[1]++; if (m.shop[x.target]) { d.buy[1]++; m.pb = x.target; m.shop[x.target] = 0; }
        break;
      }
      case 'blocked': {
        if (x.target === pid) { if (x.ally !== undefined) m.used[x.ally] = (m.used[x.ally] || 0) + 1; break; }
        const d = h(x.target); d.def[0] = Math.min(d.def[1], d.def[0] + 1); if (m.pb === x.target) { d.buy[0]++; if (d.buy[0] >= 2 && x.by === pid) Read.talk(g, pid, 3); }
        if (d.king[1] >= 2 && Read.trust(d) < .4 && x.by === pid) Read.talk(g, pid, 0); else if (d.def[1] >= 5 && d.def[0] / d.def[1] > .7 && x.by === pid) Read.talk(g, pid, 4);
        const s = (m.sus[x.target] ||= {}); s[x.slot] = (s[x.slot] || 0) + 1; break;
      }
      case 'killed': if (x.target !== pid) Read.truth(g, pid, x.target, x.slot, x.king); break;
      case 'mark': if (x.target !== pid && x.result !== 'blocked') Read.truth(g, pid, x.target, x.slot, x.result === 'king'); break;
      case 'kill': if (m.sus[x.target]) delete m.sus[x.target][x.slot]; break;
      case 'moved': delete m.sus[x.target]; break;
      case 'spent': if (x.shop && x.by !== pid) m.shop[x.by] = 1; break;
      case 'red': if (x.target !== pid) { const d = h(x.target); d.res[1]++; if (x.res) d.res[0]++; } if (x.by !== pid && !x.res && ['sabotage', 'virus', 'steal'].includes(x.card)) m.boom[x.by] = { t: T, target: x.target }; break;
      case 'allied': [x.a, x.b].forEach(i => { if (i !== pid) h(i).ally++; }); break;
      case 'betray': if (x.by !== pid) { const b = h(x.by); b.brk++; if (b.brk >= 2 && x.victim === pid) Read.talk(g, pid, 7); } break;
    }
  },
  talk(g, pid, i) { // 看穿或被騙時嗆聲
    const m = g.ai[pid], now = Date.now(); if (!g.io.fx || g.st.over || !g.P(pid).ai || now - (g._say || 0) < 2500 || now - (m.said || 0) < 7000 || Math.random() > .8) return;
    g._say = m.said = now; g.io.fx({ kind: 'say', pid, k: 'A', i });
  },
  // ---------- 用習慣來猜 ----------
  use(x) { // 改寫 Brain.ctx 算出來的幾個機率
    const { g, pid, m, st, foes, v } = x, h = i => Read.get(g, pid, i), b0 = x.block, r0 = x.res, o0 = x.on;
    x.block = t => {
      const d = h(t.id), k = x.known(t); let p = b0(t); if (k) return p;
      if (t.handCount > 0) { p = (p * 3.5 + d.def[0]) / (3.5 + d.def[1]); if (m.shop && m.shop[t.id]) p = Math.max(p, .85 * Read.rate(d.buy[0], d.buy[1], .45, 2.5)); } // 剛買牌不一定是護盾，看他以前買完有沒有擋
      return Math.min(.92, p);
    };
    x.res = t => { const d = h(t.id), k = x.known(t), p = r0(t); return k ? p : (p * 3 + d.res[0]) / (3 + d.res[1]); };
    x.betray = t => Read.rate(h(t.id).brk, h(t.id).ally, .25, 1.6); // 結盟後翻臉的機率
    x.on = t => {
      const d = h(t.id), opts = v.players.filter(p => p.id !== t.id && !p.out && x.free(t.id, p.id)).length || 1;
      if (!x.free(t.id, pid)) return S.allied(v, t.id, pid) ? Math.min(1, 2 / (opts + 1) * x.betray(t) * .7) : 0; // 盟友也可能翻臉，留一手
      let o = o0(t); if (o && d.n >= 3) o = o * .5 + Math.min(1.8, 2 * Read.rate(d.me, d.n, 1 / opts, 3)) * .5;
      if (o && m.lh && m.lh[t.id] === pid && d.revN >= 2) o *= .7 + Read.rate(d.rev, d.revN, .3, 2); // 有仇必報的人，打了他就會被打回來
      return Math.min(2, o);
    };
    x.danger = v.players.filter(p => p.id !== pid && !p.out).reduce((a, t) => a + x.on(t), 0);
    x.kp = t => { // 每個號位是國王的機率
      const k = x.kingAt(t), pcs = t.pieces; if (k !== null) return pcs.map((_, i) => (i === k ? 1 : 0)); if (m.noKing[t.id]) return pcs.map(() => 0);
      const kn = AI.intel(g, pid, t.id), s = (m.sus && m.sus[t.id]) || {}, od = Read.odds(h(t.id)), w = pcs.map((q, i) => (q === 'empty' || kn[i] === 'guard' ? 0 : Math.min(12, Math.max(.05, od ** Math.min(1.5, s[i] || 0))))), all = w.reduce((a, b) => a + b, 0) || 1;
      return w.map(q => q / all);
    };
  },
  // ---------- 結算：對真人的觀察 ----------
  notes(g, pid, t) {
    const raw = g.ai[pid].rd && g.ai[pid].rd[t]; if (!raw) return []; const tr = Read.trust(raw), rd = z => (Array.isArray(z) ? z.map(Math.round) : Math.round(z)), h = Object.fromEntries(Object.entries(raw).map(([k, z]) => [k, rd(z)])); const r = [], [a, b] = h.king, add = (s, x) => r.push({ s, x }), pc = (p, q) => `${Math.round(p / q * 100)}%`;
    if (a + b >= 2 && (tr < .36 || (tr > .7 && a >= b))) add(3 + Math.abs(a - b), tr < .5 ? `愛演戲：拼命擋的棋子，${a + b} 次裡有 ${b} 次根本不是國王` : `藏不住國王：拼命擋的棋子，${a + b} 次裡有 ${a} 次就是國王`);
    if (h.bomb >= 2) add(3 + h.bomb * .5, `喜歡先拆光別人的手牌再攻擊（${h.bomb} 次）`);
    if (h.brk >= 1 && h.brk >= h.ally * .5 && h.ally >= h.brk) add(2.5 + h.brk, `結盟是為了背叛（結盟 ${h.ally} 次、絕交 ${h.brk} 次）`);
    if (h.revN >= 4 && h.rev / h.revN > .55) add(2.6, `誰打你，你就打誰（${pc(h.rev, h.revN)}）`);
    if (h.n >= 5) { if (h.weak / h.n > .65) add(2.4, `專挑棋子少的打（${pc(h.weak, h.n)}）`); else if (h.top / h.n > .65) add(2.3, `愛打第一名（${pc(h.top, h.n)}）`); if (h.me / h.n > .55) add(2.8, `一直盯著我打（${pc(h.me, h.n)}）`); }
    if (h.def[1] >= 5) { const q = h.def[0] / h.def[1]; if (q > .65) add(2.2, `被打幾乎都會擋（${pc(h.def[0], h.def[1])}）`); else if (q < .3) add(2.2, `不太防守，打了就中（只擋 ${pc(h.def[0], h.def[1])}）`); }
    if (h.res[1] >= 3 && h.res[0] / h.res[1] > .6) add(2, '紅色牌一來就用抵抗，很好騙');
    return r.sort((p, q) => q.s - p.s);
  },
  report(g) { // 每個真人最多 3 則，不同 AI 講不同的事
    const out = []; g.st.players.filter(p => p.human && !p.ai).forEach(p => { const seen = []; let k = 0;
      g.st.players.filter(q => q.ai && g.ai[q.id] && Read.on(g, q.id)).map(q => ({ q, n: Read.notes(g, q.id, p.id) })).sort((a, b) => (b.n[0]?.s || 0) - (a.n[0]?.s || 0)).forEach(({ q, n }) => { const c = n.find(y => !seen.includes(y.x.slice(0, 4))); if (c && k < 3) { k++; seen.push(c.x.slice(0, 4)); out.push({ ai: q.name, who: p.name, text: c.x }); } }); });
    return out;
  },
  save(g) { // 留到下一局，舊習慣打七折，換打法時才跟得上
    const cut = v => (Array.isArray(v) ? v.map(z => z * .7) : v * .7);
    g.st.players.filter(p => p.human).forEach(p => g.st.players.filter(q => q.ai && q.id !== p.id && g.ai[q.id] && Read.on(g, q.id)).forEach(q => { const h = g.ai[q.id].rd && g.ai[q.id].rd[p.id]; if (h) Read.book[Read.key(g, q.id, p.id)] = { ...Object.fromEntries(Object.entries(h).map(([k, v]) => [k, cut(v)])), games: (h.games || 0) + 1 }; }));
  },
  forget() { Read.book = {}; },
};
const structuredCloneLite = o => JSON.parse(JSON.stringify(o));
