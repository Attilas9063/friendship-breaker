// 5 級 AI（D2 學會抵抗、通緝、決鬥、策反、新國王技能與升級棋子）。只讀 game.view(pid)（合法資訊）和自己的記憶，不作弊。
const AI = {
  init(level) { return { level, known: {}, last: null, noKing: {}, spy: {}, skills: {}, exposed: false, grudge: {}, lastAttacker: null, stamp: -1, buys: 0 }; },
  lv(g, pid) { return ['fool', 'dumb', 'normal', 'smart', 'crazy'].indexOf(g.ai[pid].level); },
  rnd(p) { return Math.random() < p; },
  val: { shield: 9, double: 6, coin: 7, counter: 6, frame: 6, peek: 5, curtain: 3, disguise: 5, scatter: 4, swap: 4, steal: 4, reveal: 3, truce: 2, wind: 1,
    resist: 6, convert: 5, rob: 5, duel: 9, roulette: 9, grenade: 6, bomber: 7, wanted: 4, disarm: 4, sabotage: 4, bounty: 3, tax: 3, silence: 3, virus: 3, decoy: 3, intel: 3, taunt: 2, limit: 2, divide: 2, shuffle: 2, replace: 2, investigate: 1 },
  JOB_PICK: ['warrior', 'shieldman', 'mage', 'priest', 'thief', 'clerk', 'worker'],

  // ---------- 記憶 ----------
  observe(g, pid, info) {
    const m = g.ai[pid], L = AI.lv(g, pid);
    if (Brain.on(g, pid)) Brain.observe(g, pid, info); // 一般以上：新 AI（brain.js）另外記
    switch (info.type) {
      case 'mark':
        if (info.result === 'blocked') break;
        if (L === 2) m.last = { target: info.target, slot: info.slot, result: info.result };
        if (L >= 3) (m.known[info.target] ||= {})[info.slot] = info.result;
        break;
      case 'killed':
        if (info.target === pid) { if (L >= 1) m.exposed = false; break; }
        if (m.known[info.target]) delete m.known[info.target][info.slot];
        if (info.king && L >= 2) m.noKing[info.target] = true;
        break;
      case 'moved': delete m.known[info.target]; delete m.noKing[info.target]; if (m.last && m.last.target === info.target) m.last = null; break;
      case 'inspected': if (info.result === 'king') m.exposed = true; break;
      case 'betray': if (info.victim === pid) m.grudge[info.by] = 1; break;
      case 'hand': if (!info.part) m.spy[info.target] = { blue: info.ids.filter(id => CARD[id].color === 'blue').length, t: g.st.turnCount }; break;
      case 'converted': if (m.known[info.target]) delete m.known[info.target][info.slot]; if (m.last && m.last.target === info.target && m.last.slot === info.slot) m.last = null; break;
      case 'skill': m.skills[info.target] = info.skill; break;
    }
  },
  // 目前知道的情報：本回合標記＋記憶
  intel(g, pid, tid) {
    const v = g.view(pid), m = g.ai[pid], L = AI.lv(g, pid), r = {};
    if (L >= 3 && m.known[tid]) Object.assign(r, m.known[tid]);
    if (L === 2 && m.last && m.last.target === tid) r[m.last.slot] = m.last.result;
    v.marks.filter(x => x.target === tid && x.result !== 'blocked').forEach(x => { r[x.slot] = x.result; });
    const pcs = v.players[tid].pieces;
    Object.keys(r).forEach(s => { if (pcs[s] === 'empty' || pcs[s] === undefined) delete r[s]; });
    if (L >= 4 && !m.noKing[tid] && !Object.values(r).includes('king')) {
      const left = pcs.map((x, i) => (x !== 'empty' && r[i] !== 'guard' ? i : -1)).filter(i => i >= 0);
      if (left.length === 1) r[left[0]] = 'king';
    }
    return r;
  },
  kingOf(g, pid, tid) { const r = AI.intel(g, pid, tid); const s = Object.keys(r).find(k => r[k] === 'king'); return s === undefined ? null : +s; },

  // 公開分數估計：擊殺＋存活（國王不公開）
  est(v, id) { const p = v.players[id]; return p.kills + p.alive + (id === v.me ? (p.pieces.includes('king') ? 1 : 0) : 0.5); },
  wouldWin(v, pid, extra = 1) { // 這一擊淘汰某人、遊戲結束時，自己會不會是第一
    const me = v.players[pid], mine = me.kills + extra + me.alive + (me.pieces.includes('king') ? 1 : 0);
    return v.players.every(p => p.id === pid || AI.est(v, p.id) < mine);
  },
  safeKill(g, pid, v, tid, extra = 1) { return g.st.mode === 'surv' || AI.lv(g, pid) < 4 || v.players[tid].alive > 1 || AI.wouldWin(v, pid, extra); },
  leader(v) { // 幽靈不算
    const s = v.players.map(p => (p.out ? -1 : AI.est(v, p.id))), top = Math.max(...s);
    const ids = v.players.filter(p => !p.out && s[p.id] === top).map(p => p.id);
    return ids.length === 1 ? ids[0] : null;
  },

  // ---------- 回合行動 ----------
  nextAction(g, pid) {
    if (Brain.on(g, pid)) return Brain.next(g, pid);
    const m = g.ai[pid], L = AI.lv(g, pid), v = g.view(pid), me = v.players[pid], st = g.st;
    if (m.stamp !== st.turnCount) { m.stamp = st.turnCount; m.buys = 0; m.sold = 0; m.target = null; m.upg = false; m.black = false; }
    const hand = me.hand, has = id => hand.find(c => c.id === id);
    const tryA = a => (g.legal(pid, a) ? a : null);
    const playable = id => { const c = has(id); return c ? { c, t: g.cardTargets(pid, c.uid) } : null; };
    let x;

    // 淨化、解除
    if ((x = playable('purify')) && x.t.length) return { type: 'play', uid: x.c.uid };
    if (L >= 1 && v.taunts.some(t => t.by !== pid && t.target === pid) && (x = playable('release')) && x.t.length) return { type: 'play', uid: x.c.uid };
    // 金幣
    if ((x = playable('coin'))) return { type: 'play', uid: x.c.uid };
    // 手牌太多就賣掉用不到的牌（每回合最多 2 張）
    if (L >= 1 && hand.length > (L >= 4 ? 5 : 8) && (m.sold || 0) < 2) {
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
      if (cnt('shield') < (L >= 3 ? 2 : 1)) want.push('shield');
      if (L >= 2 && !has('peek') && me.coins >= 9) want.push('peek');
      if (L >= 3 && !has('double') && !me.stands.length && me.coins >= 12) want.push('double');
      if (L >= 3 && !has('resist') && me.coins >= 10) want.push('resist');
      if (L >= 4 && me.coins >= 14 && !has('peek')) want.push('peek'); // 有錢就買進攻牌
      if (L >= 4 && me.coins >= 14 && me.attacksLeft > 0 && !has('scatter')) want.push('scatter');
      if (L >= 4 && me.coins >= 14 && !has('steal')) want.push('steal');
      if (L >= 2 && me.coins >= 15) want.push('steal', 'scatter'); // 錢多就買進攻牌，避免只守不攻
      for (const id of want) {
        const keep = me.pieces.includes('king') || L < 2 ? 0 : 4; // 想存錢復活
        if (me.coins - g.price(pid, id) >= keep && (x = tryA({ type: 'buy', id }))) { m.buys++; return x; }
      }
    }
    // 存夠錢就買黑色牌（每回合最多 1 張）
    if (L >= 2 && !m.black && st.round > 1 && !has('duel') && !has('roulette') && me.coins >= (g.price(pid, 'duel') || 99) + (L >= 4 ? 2 : 4)) {
      m.black = true;
      if ((x = tryA({ type: 'buy', id: v.players.filter(p => !p.out).length >= 4 || AI.duelTarget(g, pid, v, L) === null ? 'roulette' : 'duel' }))) return x;
    }
    // 升級棋子（每回合最多 1 顆）：有錢才升，留一點錢給防守
    if (L >= 1 && !m.upg && me.pieces.includes('king')) {
      const plain = me.pieces.map((s, i) => (s === 'guard' && !me.jobs[i] ? i : -1)).filter(i => i >= 0);
      const pr = g.upgradePrice(pid), keep = L >= 4 ? 2 : L >= 2 ? 4 : 6;
      if (plain.length && me.coins - pr >= keep && (L >= 2 || AI.rnd(0.4))) {
        const owned = id => me.jobs.filter(j => j === id).length, ok = AI.JOB_PICK.filter(j => owned(j) < C.JOB_MAX);
        const job = L >= 4 ? S.pick(ok.filter(j => owned(j) === Math.min(...ok.map(owned)))) : S.pick(ok);
        if ((x = tryA({ type: 'upgrade', slot: S.pick(plain), job }))) { m.upg = true; return x; }
      }
    }
    // 祭司：國王死了先救國王，再救有職業的
    if (L >= 1 && me.jobs.includes('priest') && me.grave.length) {
      const hk = me.pieces.includes('king'), w = x => (x.king && !hk ? 2 : x.job ? 1 : 0), i = me.grave.map((x, j) => j).sort((a, b) => w(me.grave[b]) - w(me.grave[a]))[0];
      if ((x = tryA({ type: 'raise', i }))) return x;
    }
    // 工人：複製最有用的牌（護盾優先）
    if (L >= 1 && me.jobs.includes('worker')) {
      const c = hand.filter(c => copyable(CARD[c.id])).sort((a, b) => (AI.val[b.id] || 0) - (AI.val[a.id] || 0))[0];
      if (c && (x = tryA({ type: 'copy', uid: c.uid }))) return x;
    }
    // 錢很多時換國王技能
    if (L >= 2 && me.coins >= C.SWAP_SKILL + 8 && AI.rnd(0.1) && (x = tryA({ type: 'swapSkill' }))) return x;
    // 招募按鈕：價格依棋子數
    if (L >= 2 && (me.alive <= 2 || (L >= 4 && g.recruitPrice(pid) <= Math.max(3, me.coins - 6))) && (x = tryA({ type: 'recruit' }))) return x;
    // 替身：國王活著、還沒指定替身
    if (L >= 1 && me.pieces.includes('king') && !me.stands.length && (x = playable('double')) && x.t.length) return { type: 'play', uid: x.c.uid, slot: S.pick(x.t).slot };
    // 國王曝光就換位、拉黑幕
    if (L >= 2 && m.exposed && me.pieces.includes('king')) {
      const gs = me.pieces.map((s, i) => (s === 'guard' ? i : -1)).filter(i => i >= 0);
      if (gs.length && (x = playable('swap')) && x.t.length) { m.exposed = false; return { type: 'play', uid: x.c.uid, slot: S.pick(gs) }; }
      if (!me.curtain && (x = playable('curtain'))) return { type: 'play', uid: x.c.uid };
    }
    const tgt = AI.pickTarget(g, pid, v, L);
    // 國王技能
    if (L >= 1 && (x = AI.skill(g, pid, v, L, m, tgt, hand, tryA))) return x;
    // 偵查
    if (L >= 1 && tgt !== null && me.attacksLeft > 0 && AI.kingOf(g, pid, tgt) === null) {
      const known = AI.intel(g, pid, tgt);
      const cand = v.players[tgt].pieces.map((s, i) => (s !== 'empty' && !(i in known) ? i : -1)).filter(i => i >= 0);
      if (cand.length && (!m.noKing[tgt] || L >= 2)) {
        const slot = S.pick(cand);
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
        x.t.forEach(t => {
          const hit = v.players.filter(p => p.id !== pid && g.canAttack(pid, p.id) && p.pieces[t.slot] && p.pieces[t.slot] !== 'empty');
          if (hit.some(p => !AI.safeKill(g, pid, v, p.id, hit.length))) return;
          if (hit.length > bc) { bc = hit.length; best = t.slot; }
        });
        if (best !== null) return { type: 'play', uid: x.c.uid, slot: best };
      }
      if ((L < 3 || me.alive <= 3) && m.lastAttacker !== null && m.lastAttacker !== tgt && (x = playable('truce')) && (x = tryA({ type: 'play', uid: x.c.uid, target: m.lastAttacker }))) { m.lastAttacker = null; return x; }
      { const al = v.players.filter(p => !p.out), pv = al[(al.findIndex(p => p.id === pid) + al.length - 1) % al.length]; if (pv.handCount >= hand.length + 1 && (x = playable('wind')) && x.t.length) return { type: 'play', uid: x.c.uid }; } // 上一家的牌比我多才吹
    }
    // 擴充牌
    if (L >= 1 && (x = AI.expansion(g, pid, v, L, m, tgt, hand, playable, tryA))) return x;
    // 攻擊
    if (me.attacksLeft > 0 && tgt !== null) {
      const slot = AI.pickSlot(g, pid, v, tgt, L);
      if (slot !== null && (x = tryA({ type: 'attack', target: tgt, slot }))) return x;
    }
    if (me.attacksLeft > 0) { // 退而求其次：任何合法目標
      const all = g.targets(pid, 'attackSlot').filter(t => AI.safeKill(g, pid, v, t.target));
      if (all.length) { const t = S.pick(all); return { type: 'attack', target: t.target, slot: t.slot }; }
    }
    return { type: 'end' };
  },

  duelTarget(g, pid, v, L) { // 棋子最多的對手；自己會輸比較多就不打
    const me = v.players[pid], half = p => Math.ceil(p.alive / 2);
    if (L >= 2 && me.alive === 1) return null; // 輸了就出局，不賭
    const t = g.targets(pid, 'duelPlayer').map(t => v.players[t.target]).filter(p => AI.safeKill(g, pid, v, p.id)).sort((a, b) => b.alive - a.alive)[0];
    return t && (L <= 1 || half(t) >= half(me)) ? t.id : null;
  },
  expansion(g, pid, v, L, m, tgt, hand, playable, tryA) {
    const me = v.players[pid], ld = AI.leader(v), others = v.players.filter(p => p.id !== pid);
    const foe = ld !== null && ld !== pid && !g.st.alliances.some(a => (a.a === pid && a.b === ld) || (a.b === pid && a.a === ld)) ? ld : tgt;
    const card = (id, t) => { const c = playable(id); return c && c.t.length ? tryA({ type: 'play', uid: c.c.uid, ...t }) : null; };
    const most = others.slice().sort((a, b) => b.handCount - a.handCount)[0];
    let x;
    if ((x = card('tax'))) return x;
    if (foe !== null && (x = card('rob', { target: foe }))) return x;
    if (me.pieces.includes('king')) {
      const gs = me.pieces.map((s, i) => (s === 'guard' && !me.decoys.includes(i) ? i : -1)).filter(i => i >= 0);
      if (gs.length && (x = card('decoy', { slot: S.pick(gs) }))) return x;
    }
    if (foe !== null && (x = card('disarm', { target: foe }))) return x;
    if (L >= 2 && foe !== null && (x = card('limit', { target: foe }))) return x;
    if (most && most.handCount >= 3 && (x = card('silence', { target: most.id }))) return x;
    if (most && most.handCount >= 2 && (x = card('sabotage', { target: most.id }))) return x;
    if (most && most.handCount >= 4 && (x = card('virus', { target: most.id }))) return x;
    if (L >= 2 && tgt !== null && !m.spy[tgt] && (x = card('intel', { target: tgt }))) return x;
    if (L >= 2 && foe !== null && foe !== pid && !v.taunts.some(t => t.target === foe) && (x = card('wanted', { target: foe }))) return x;
    // 策反：挑一顆不知道是國王的棋子（知道是小兵最好）
    if (tgt !== null && v.players[tgt].alive >= 2) {
      const info = AI.intel(g, pid, tgt), pcs = v.players[tgt].pieces.map((s, i) => (s !== 'empty' && info[i] !== 'king' ? i : -1)).filter(i => i >= 0);
      const slot = pcs.find(i => info[i] === 'guard') ?? (pcs.length ? S.pick(pcs) : null);
      if (slot !== null && (x = card('convert', { target: tgt, slot }))) return x;
    }
    // 黑色牌：死亡輪盤自己不會有事，有就用；決鬥要自己輸得比較少才划算
    if (others.every(p => p.out || AI.safeKill(g, pid, v, p.id)) && (x = card('roulette'))) return x;
    const dt = AI.duelTarget(g, pid, v, L);
    if (dt !== null && (x = card('duel', { target: dt }))) return x;
    if (me.alive >= 2 && (x = card('grenade'))) return x;
    if (me.alive >= 3 && tgt !== null && AI.safeKill(g, pid, v, tgt)) {
      const gs = me.pieces.map((s, i) => (s === 'guard' && !me.jobs[i] ? i : -1)).filter(i => i >= 0), k = AI.kingOf(g, pid, tgt), sl = v.players[tgt].pieces.map((s, i) => (s !== 'empty' ? i : -1)).filter(i => i >= 0);
      if (gs.length && sl.length && (x = card('bomber', { target: tgt, slot: k !== null && sl.includes(k) ? k : S.pick(sl), own: S.pick(gs) }))) return x;
    }
    if (L >= 2 && tgt !== null && me.coins >= (L >= 4 ? 5 : 8) && me.attacksLeft > 0 && !v.bounties.some(b => b.target === tgt) && (x = card('bounty', { target: tgt, amount: Math.min(3, me.coins - (L >= 4 ? 2 : 5)) }))) return x;
    const pair = v.alliances.find(a => a.a !== pid && a.b !== pid);
    if (pair && (L === 1 || pair.a === ld || pair.b === ld) && (x = card('divide', { target: pair.a }))) return x;
    const unk = others.find(o => m.skills[o.id] === undefined);
    if (unk && (x = card('investigate', { target: unk.id }))) return x;
    // 嘲諷：自己有護盾撐得住才用
    const shields = hand.filter(c => c.id === 'shield').length + (me.toughShield ? 1 : 0);
    if (L >= 2 && shields >= 2 && me.alive >= 4 && (x = card('taunt'))) return x;
    // 亂序：打亂自己沒有情報的對手（不損失自己的情報）
    const blind = others.filter(o => o.alive >= 2 && !Object.keys(AI.intel(g, pid, o.id)).length);
    if (blind.length && AI.rnd(0.5) && (x = card('shuffle', { target: S.pick(blind).id }))) return x;
    // 替換：把用不到的牌換掉
    const rp = playable('replace');
    if (rp && rp.t.length) {
      const junk = hand.filter(c => c.uid !== rp.c.uid && CARD[c.id].color !== 'blue' && !g.cardTargets(pid, c.uid).length);
      if (junk.length && (x = tryA({ type: 'play', uid: rp.c.uid, uids: junk.map(c => c.uid) }))) return x;
    }
    return null;
  },

  // 國王技能：坦克、魅惑、戰鬥爽、狡詐、洞察
  skill(g, pid, v, L, m, tgt, hand, tryA) {
    const me = v.players[pid]; let x;
    switch (me.skill) {
      case 'tank': if (m.exposed || me.alive <= 3 || (L >= 2 && AI.rnd(0.25))) return tryA({ type: 'skill' }); break;
      case 'charm': {
        if (tgt === null || v.players[tgt].alive < 2) break;
        const info = AI.intel(g, pid, tgt), pcs = v.players[tgt].pieces.map((s, i) => (s !== 'empty' && info[i] !== 'king' ? i : -1)).filter(i => i >= 0);
        if (pcs.length) return tryA({ type: 'skill', target: tgt, slot: pcs.find(i => info[i] === 'guard') ?? S.pick(pcs) });
        break;
      }
      case 'berserk': {
        if (me.attacksLeft > 0 || tgt === null) break;
        const c = hand.filter(c => CARD[c.id].color === 'red').sort((a, b) => (AI.val[a.id] || 0) - (AI.val[b.id] || 0))[0];
        if (c && (L >= 4 || (AI.val[c.id] || 0) <= 4)) return tryA({ type: 'skill', uid: c.uid });
        break;
      }
      case 'trick': {
        const ld = AI.leader(v), foe = ld !== null && ld !== pid ? ld : tgt;
        for (const as of ['disarm', 'silence', 'sabotage', 'limit', 'steal']) {
          if (foe === null) break;
          if ((x = tryA({ type: 'skill', as, target: foe }))) return x;
        }
        break;
      }
      case 'puppet': { // 有目標就當戰士多打一次，否則當盾兵；國王死了的陣亡棋子多就當祭司
        const job = L < 2 ? S.pick(JOBS).id : me.grave.length ? 'priest' : tgt !== null && g.st.round > 1 ? S.pick(['warrior', 'shieldman']) : 'shieldman';
        return tryA({ type: 'skill', job });
      }
      case 'insight': if (L >= 2 && tgt !== null && (x = tryA({ type: 'skill', target: tgt }))) return x; break;
    }
    return null;
  },

  pickTarget(g, pid, v, L) {
    const cand = v.players.filter(p => g.attackable(pid, p.id) && AI.safeKill(g, pid, v, p.id)).map(p => p.id);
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
        if (m.spy[id] && m.spy[id].blue === 0 && g.st.turnCount - m.spy[id].t < 4) s += 3; // 情報看過沒有藍色牌
        s += v.bounties.filter(b => b.target === id && b.by !== pid).reduce((a, b) => a + b.amount, 0) * 0.7; // 有懸賞
        // 自己領先時，去收掉棋子最少的人結束遊戲
        if (L >= 4 && v.players[id].alive <= 2 && AI.wouldWin(v, pid, v.players[id].alive)) s += 12; // 自己領先就收尾
        if (L >= 3 && (g.st.turnCount > 40 || myS > Math.max(...v.players.filter(p => p.id !== pid).map(p => AI.est(v, p.id))))) s += (10 - v.players[id].alive) * 2;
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
      else if (L >= 3) go = ld === al && AI.est(v, al) >= AI.est(v, pid) + 3;
      if (go && g.legal(pid, { type: 'break', target: al })) return { type: 'break', target: al };
    }
    // 主動邀請：落後時找另一位落後的人一起打第一名
    if (L >= 2 && !allies.length && ld !== null && ld !== pid && me.coins >= C.ALLY_COST + 2) {
      const c = v.players.filter(p => p.id !== pid && p.id !== ld && !p.out && !g.ai[pid].grudge[p.id]).sort((a, b) => AI.est(v, a.id) - AI.est(v, b.id))[0];
      if (c && g.legal(pid, { type: 'ally', target: c.id })) return { type: 'ally', target: c.id };
    }
    return null;
  },

  // ---------- 回應 ----------
  decide(g, pid, req) {
    if (Brain.on(g, pid)) return Brain.decide(g, pid, req);
    const L = AI.lv(g, pid), v = g.view(pid), m = g.ai[pid];
    switch (req.kind) {
      case 'defend': {
        m.lastAttacker = req.attacker;
        const by = id => req.cards.find(c => c.id === id);
        const isKing = v.players[pid].pieces[req.slot] === 'king';
        let order;
        if (L === 0) order = ['shield'];
        else if (L === 1) order = ['shield', 'counter'];
        else if (L === 2) order = ['shield', 'counter', 'frame'];
        else {
          const ld = AI.leader(v);
          order = isKing ? ['shield', 'frame', 'counter'] : ['shield', 'frame', 'counter'];
          if (ld !== null && ld !== req.attacker && req.frameTo.includes(ld) && by('frame')) return { uid: by('frame').uid, frameTo: ld };
        }
        if (!AI.safeKill(g, pid, v, req.attacker)) order = order.filter(id => id !== 'counter'); // 超扯：落後時不反擊收尾
        for (const id of order) {
          const c = req.cards.find(c => c.id === id && !c.virtual) || (L >= 2 || isKing ? by(id) : null); if (!c) continue; // 謹慎的虛擬牌留給重要時刻
          if (id === 'frame') { const ld = AI.leader(v); return { uid: c.uid, frameTo: req.frameTo.includes(ld) ? ld : S.pick(req.frameTo) }; }
          if (id === 'counter') { const k = AI.kingOf(g, pid, req.attacker); return { uid: c.uid, counterSlot: k !== null && req.counterSlots.includes(k) ? k : S.pick(req.counterSlots) }; }
          return { uid: c.uid };
        }
        return null;
      }
      case 'allyDefend': {
        if (L === 0) return false;
        if (L >= 3) return AI.leader(v) !== req.victim;
        return AI.rnd(L === 1 ? 0.4 : 0.6);
      }
      case 'inspectDefend': {
        const by = id => req.options.find(c => c.id === id);
        if (req.truth === 'king') {
          const c = by('disguise');
          return c ? c.uid : null;
        }
        if (L >= 3 && by('disguise') && !by('disguise').virtual && AI.rnd(0.4)) return by('disguise').uid; // 讓小兵看起來像國王
        return null;
      }
      case 'allyInvite': {
        if (L === 0) return false;
        if (m.grudge[req.from]) return false;
        return AI.leader(v) !== req.from;
      }
      case 'sabotage': { // 先棄紅、綠牌，保留藍牌
        const h = v.players[pid].hand.slice().sort((a, b) => ((CARD[a.id].color === 'blue') - (CARD[b.id].color === 'blue')) || ((AI.val[a.id] || 0) - (AI.val[b.id] || 0)));
        return h.slice(0, 2).map(c => c.uid);
      }
      case 'swapSkill': return S.pick(req.options);
      case 'resist': { // 抵抗：擋傷害大的紅牌；每輪都有的謹慎先用
        const bad = ['convert', 'sabotage', 'silence', 'disarm', 'virus', 'steal', 'limit'];
        if (req.card === 'rob' && v.players[pid].coins >= 3) bad.push('rob');
        if (L === 0 || bad.includes(req.card)) { const c = req.options.find(c => c.virtual) || req.options[0]; return c ? c.uid : null; }
        return null;
      }
      case 'dice': return true;
      case 'lose': { // 先丟沒職業的小兵，國王留到最後
        const me = v.players[pid], w = i => (me.pieces[i] === 'king' ? 2 : me.jobs[i] ? 1 : 0);
        return S.shuffle(me.pieces.map((s, i) => i).filter(i => me.pieces[i] !== 'empty')).sort((a, b) => w(a) - w(b)).slice(0, req.n);
      }
    }
    return null;
  },
};
