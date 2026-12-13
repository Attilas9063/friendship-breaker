// 4 級 AI。只讀 game.view(pid)（合法資訊）和自己的記憶，不作弊。
const AI = {
  init(level) { return { level, known: {}, last: null, noKing: {}, exposed: false, grudge: {}, lastAttacker: null, stamp: -1, buys: 0 }; },
  lv(g, pid) { return ['fool', 'dumb', 'normal', 'smart'].indexOf(g.ai[pid].level); },
  rnd(p) { return Math.random() < p; },
  val: { shield: 9, double: 8, coin: 7, counter: 6, frame: 6, peek: 5, curtain: 5, disguise: 5, recruit: 5, scatter: 4, swap: 4, steal: 4, reveal: 3, truce: 2, wind: 1 },

  // ---------- 記憶 ----------
  observe(g, pid, info) {
    const m = g.ai[pid], L = AI.lv(g, pid);
    switch (info.type) {
      case 'mark':
        if (info.result === 'blocked') break;
        if (L === 2) m.last = { target: info.target, slot: info.slot, result: info.result };
        if (L === 3) (m.known[info.target] ||= {})[info.slot] = info.result;
        break;
      case 'killed':
        if (info.target === pid) { if (L >= 1) m.exposed = false; break; }
        if (m.known[info.target]) delete m.known[info.target][info.slot];
        if (info.king && L >= 2) m.noKing[info.target] = true;
        break;
      case 'moved': delete m.known[info.target]; delete m.noKing[info.target]; if (m.last && m.last.target === info.target) m.last = null; break;
      case 'inspected': if (info.result === 'king') m.exposed = true; break;
      case 'betray': if (info.victim === pid) m.grudge[info.by] = 1; break;
    }
  },
  // 目前知道的情報：本回合標記＋記憶
  intel(g, pid, tid) {
    const v = g.view(pid), m = g.ai[pid], L = AI.lv(g, pid), r = {};
    if (L === 3 && m.known[tid]) Object.assign(r, m.known[tid]);
    if (L === 2 && m.last && m.last.target === tid) r[m.last.slot] = m.last.result;
    v.marks.filter(x => x.target === tid && x.result !== 'blocked').forEach(x => { r[x.slot] = x.result; });
    const pcs = v.players[tid].pieces;
    Object.keys(r).forEach(s => { if (pcs[s] === 'empty' || pcs[s] === undefined) delete r[s]; });
    return r;
  },
  kingOf(g, pid, tid) { const r = AI.intel(g, pid, tid); const s = Object.keys(r).find(k => r[k] === 'king'); return s === undefined ? null : +s; },

  // 公開分數估計：擊殺＋存活（國王不公開）
  est(v, id) { const p = v.players[id]; return p.kills + p.alive + (id === v.me ? (p.pieces.includes('king') ? 1 : 0) : 0.5); },
  leader(v) {
    const s = v.players.map(p => AI.est(v, p.id)), top = Math.max(...s);
    const ids = v.players.filter(p => s[p.id] === top).map(p => p.id);
    return ids.length === 1 ? ids[0] : null;
  },

  // ---------- 回合行動 ----------
  nextAction(g, pid) {
    const m = g.ai[pid], L = AI.lv(g, pid), v = g.view(pid), me = v.players[pid], st = g.st;
    if (m.stamp !== st.turnCount) { m.stamp = st.turnCount; m.buys = 0; m.sold = 0; m.target = null; }
    const hand = me.hand, has = id => hand.find(c => c.id === id);
    const tryA = a => (g.legal(pid, a) ? a : null);
    const playable = id => { const c = has(id); return c ? { c, t: g.cardTargets(pid, c.uid) } : null; };
    let x;

    // 金幣
    if ((x = playable('coin'))) return { type: 'play', uid: x.c.uid };
    // 手牌太多就賣掉用不到的牌（每回合最多 2 張）
    if (L >= 1 && hand.length > 8 && (m.sold || 0) < 2) {
      const junk = hand.filter(c => !g.cardTargets(pid, c.uid).length && CARD[c.id].color !== 'blue' || ['wind', 'truce'].includes(c.id))[0]
        || hand.slice().sort((a, b) => (AI.val[a.id] || 0) - (AI.val[b.id] || 0))[0];
      if (junk && (x = tryA({ type: 'sell', uid: junk.uid }))) { m.sold = (m.sold || 0) + 1; return x; }
    }
    // 國王復活
    if (L >= 1 && !me.pieces.includes('king')) {
      const gs = me.pieces.map((s, i) => (s === 'guard' ? i : -1)).filter(i => i >= 0);
      if (gs.length && (x = tryA({ type: 'revive', slot: S.pick(gs) }))) return x;
    }
    // 結盟／背叛
    if (L >= 1) { const a = AI.diplomacy(g, pid, v, L); if (a) return a; }
    // 購買
    if (L >= 1 && m.buys < 3) {
      const cnt = id => hand.filter(c => c.id === id).length;
      const want = [];
      if (cnt('shield') < (L === 3 ? 2 : 1)) want.push('shield');
      if (L >= 2 && !has('peek') && me.coins >= 9) want.push('peek');
      if (L >= 2 && me.alive <= 2 && !has('recruit')) want.push('recruit');
      if (L === 3 && !has('double') && me.coins >= 12) want.push('double');
      if (L >= 2 && me.coins >= 15) want.push('steal', 'scatter'); // 錢多就買進攻牌，避免只守不攻
      for (const id of want) {
        const keep = me.pieces.includes('king') || L < 2 ? 0 : 4; // 想存錢復活
        if (me.coins - g.price(pid, id) >= keep && (x = tryA({ type: 'buy', id }))) { m.buys++; return x; }
      }
    }
    // 招募
    if (L >= 1 && (x = playable('recruit')) && x.t.length) return { type: 'play', uid: x.c.uid };
    // 國王曝光就換位
    if (L >= 2 && m.exposed && me.pieces.includes('king')) {
      const gs = me.pieces.map((s, i) => (s === 'guard' ? i : -1)).filter(i => i >= 0);
      if (gs.length) {
        const slot = S.pick(gs);
        if ((x = tryA({ type: 'skill', slot })) && me.skill === 'phantom') { m.exposed = false; return x; }
        if ((x = playable('swap')) && x.t.length) { m.exposed = false; return { type: 'play', uid: x.c.uid, slot }; }
      }
    }
    const tgt = AI.pickTarget(g, pid, v, L);
    // 刺客
    if (L >= 1 && me.skill === 'assassin' && tgt !== null && me.attacksLeft > 0 && (L === 1 ? AI.rnd(0.3) : AI.kingOf(g, pid, tgt) !== null || me.alive <= 3)) {
      if ((x = tryA({ type: 'skill' }))) return x;
    }
    // 自爆：知道國王在哪時
    if (L >= 2 && me.skill === 'bomb' && tgt !== null) {
      const k = AI.kingOf(g, pid, tgt);
      if (k !== null && me.alive >= 3 && (x = tryA({ type: 'skill', target: tgt, slot: k }))) return x;
    }
    // 偵查
    if (L >= 1 && tgt !== null && me.attacksLeft > 0 && AI.kingOf(g, pid, tgt) === null) {
      const known = AI.intel(g, pid, tgt);
      const cand = v.players[tgt].pieces.map((s, i) => (s !== 'empty' && !(i in known) ? i : -1)).filter(i => i >= 0);
      if (cand.length && (!m.noKing[tgt] || L >= 2)) {
        const slot = S.pick(cand);
        if (me.skill === 'insight' && (x = tryA({ type: 'skill', target: tgt, slot }))) return x;
        if ((x = playable('peek')) && (x = tryA({ type: 'play', uid: x.c.uid, target: tgt, slot }))) return x;
        if (L !== 2 || AI.rnd(0.5)) if ((x = playable('reveal')) && (x = tryA({ type: 'play', uid: x.c.uid, target: tgt, slot }))) return x;
      }
    }
    // 其他紅色牌
    if (L >= 1) {
      const rich = v.players.filter(p => p.id !== pid && p.handCount > 0).sort((a, b) => b.handCount - a.handCount)[0];
      if (rich && (x = playable('steal')) && (x = tryA({ type: 'play', uid: x.c.uid, target: rich.id }))) return x;
      if (me.attacksLeft > 0 && (x = playable('scatter'))) {
        let best = null, bc = 1;
        x.t.forEach(t => { const n = v.players.filter(p => p.id !== pid && g.canAttack(pid, p.id) && p.pieces[t.slot] && p.pieces[t.slot] !== 'empty').length; if (n > bc) { bc = n; best = t.slot; } });
        if (best !== null) return { type: 'play', uid: x.c.uid, slot: best };
      }
      if ((L < 3 || me.alive <= 3) && m.lastAttacker !== null && m.lastAttacker !== tgt && (x = playable('truce')) && (x = tryA({ type: 'play', uid: x.c.uid, target: m.lastAttacker }))) { m.lastAttacker = null; return x; }
      if (hand.length >= 5 && AI.rnd(0.3) && (x = playable('wind')) && x.t.length) return { type: 'play', uid: x.c.uid };
    }
    // 攻擊
    if (me.attacksLeft > 0 && tgt !== null) {
      const slot = AI.pickSlot(g, pid, v, tgt, L);
      if (slot !== null && (x = tryA({ type: 'attack', target: tgt, slot }))) return x;
    }
    if (me.attacksLeft > 0) { // 退而求其次：任何合法目標
      const all = g.targets(pid, 'attackSlot');
      if (all.length) { const t = S.pick(all); return { type: 'attack', target: t.target, slot: t.slot }; }
    }
    return { type: 'end' };
  },

  pickTarget(g, pid, v, L) {
    const cand = v.players.filter(p => g.canAttack(pid, p.id)).map(p => p.id);
    if (!cand.length) return null;
    const m = g.ai[pid];
    if (m.target !== null && m.target !== undefined && cand.includes(m.target)) return m.target;
    let t;
    if (L === 0) t = S.pick(cand);
    else if (L === 1) t = AI.rnd(0.5) ? S.pick(cand) : cand.sort((a, b) => AI.est(v, b) - AI.est(v, a))[0];
    else {
      const myS = AI.est(v, pid), score = id => {
        let s = AI.est(v, id) * 2;
        if (AI.kingOf(g, pid, id) !== null) s += 3;
        if (m.grudge[id]) s += 3;
        s -= v.players[id].handCount * 0.6; // 手牌少的人比較可能沒有護盾
        // 自己領先時，去收掉棋子最少的人結束遊戲
        if (L === 3 && (g.st.turnCount > 40 || myS > Math.max(...v.players.filter(p => p.id !== pid).map(p => AI.est(v, p.id))))) s += (10 - v.players[id].alive) * 2;
        return s + Math.random() * (L === 2 ? 4 : 1);
      };
      t = cand.sort((a, b) => score(b) - score(a))[0];
    }
    return (m.target = t);
  },
  pickSlot(g, pid, v, tid, L) {
    const pcs = v.players[tid].pieces, alive = pcs.map((s, i) => (s !== 'empty' ? i : -1)).filter(i => i >= 0);
    if (!alive.length) return null;
    if (L >= 1) {
      const k = AI.kingOf(g, pid, tid);
      if (k !== null) return k;
    }
    return S.pick(alive);
  },

  diplomacy(g, pid, v, L) {
    const me = v.players[pid], allies = v.alliances.filter(a => a.a === pid || a.b === pid).map(a => (a.a === pid ? a.b : a.a));
    const ld = AI.leader(v);
    // 背叛
    for (const al of allies) {
      let go = false;
      if (L === 1) go = AI.rnd(0.03);
      else if (L === 2) go = AI.rnd(0.08);
      else if (L === 3) go = ld === al && AI.est(v, al) >= AI.est(v, pid) + 3;
      if (go && g.legal(pid, { type: 'break', target: al })) return { type: 'break', target: al };
    }
    // 主動邀請：落後時找另一位落後的人一起打第一名
    if (L >= 2 && !allies.length && ld !== null && ld !== pid && me.coins >= C.ALLY_COST + 2) {
      const c = v.players.filter(p => p.id !== pid && p.id !== ld && !g.ai[pid].grudge[p.id]).sort((a, b) => AI.est(v, a.id) - AI.est(v, b.id))[0];
      if (c && g.legal(pid, { type: 'ally', target: c.id })) return { type: 'ally', target: c.id };
    }
    return null;
  },

  // ---------- 回應 ----------
  decide(g, pid, req) {
    const L = AI.lv(g, pid), v = g.view(pid), m = g.ai[pid];
    switch (req.kind) {
      case 'defend': {
        m.lastAttacker = req.attacker;
        const by = id => req.cards.find(c => c.id === id);
        const isKing = v.players[pid].pieces[req.slot] === 'king';
        let order;
        if (L === 0) order = ['shield'];
        else if (L === 1) order = ['shield', 'double', 'counter'];
        else if (L === 2) order = ['double', 'shield', 'counter', 'frame'];
        else {
          const ld = AI.leader(v);
          order = isKing ? ['double', 'shield', 'frame', 'counter'] : ['shield', 'frame', 'counter'];
          if (ld !== null && ld !== req.attacker && req.frameTo.includes(ld) && by('frame')) return { uid: by('frame').uid, frameTo: ld };
        }
        for (const id of order) {
          const c = by(id); if (!c) continue;
          if (id === 'frame') { const ld = AI.leader(v); return { uid: c.uid, frameTo: req.frameTo.includes(ld) ? ld : S.pick(req.frameTo) }; }
          if (id === 'counter') { const k = AI.kingOf(g, pid, req.attacker); return { uid: c.uid, counterSlot: k !== null && req.counterSlots.includes(k) ? k : S.pick(req.counterSlots) }; }
          return { uid: c.uid };
        }
        return null;
      }
      case 'allyDefend': {
        if (L === 0) return false;
        if (L === 3) return AI.leader(v) !== req.victim;
        return AI.rnd(L === 1 ? 0.4 : 0.6);
      }
      case 'inspectDefend': {
        const by = id => req.options.find(c => c.id === id);
        if (req.truth === 'king') {
          const c = L === 3 ? by('disguise') || by('curtain') : by('curtain') || by('disguise');
          return c ? c.uid : null;
        }
        if (L === 3 && by('disguise') && AI.rnd(0.4)) return by('disguise').uid; // 讓護衛看起來像國王
        return null;
      }
      case 'allyInvite': {
        if (L === 0) return false;
        if (m.grudge[req.from]) return false;
        return AI.leader(v) !== req.from;
      }
      case 'pass': {
        const h = v.players[pid].hand.slice().sort((a, b) => (AI.val[a.id] || 0) - (AI.val[b.id] || 0));
        return L === 0 ? S.pick(h).uid : h[0].uid;
      }
      case 'puppet': return S.pick(req.slots);
    }
    return null;
  },
};
