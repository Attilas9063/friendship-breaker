// 新 AI（一般、有點屌、超扯用）：把每個能做的動作打分數，挑最高的。1 分約等於 1 顆棋子。
// 只讀 game.view(pid) 和自己的記憶，不作弊；以自己獲勝為優先，不會串通針對真人。
// PERS：個性＝調整分數的偏好；開局不公開，結算才揭曉。w 裡的倍率沒寫就是 1，加分沒寫就是 0。
const PERS = [
  { id: 'mad', name: '瘋狗', icon: '🐕', desc: '盯著一個人打到死，很少防守，也不太結盟。', w: { atk: 1.2, prey: 2.4, shield: .8, ally: 0, truce: .2 }, say: { hit: ['W', 3], hurt: ['W', 7], kill: ['E', 0] } },
  { id: 'merchant', name: '奸商', icon: '💰', desc: '前期瘋狂賺錢，後期拿黑色牌收割。', w: { econ: 1.7, black: 1.4, atk: .9 }, say: { hit: ['E', 4], hurt: ['W', 5], kill: ['S', 6] } },
  { id: 'sway', name: '牆頭草', icon: '🌾', desc: '永遠想跟最強的人結盟，局勢一變就捅刀。', w: { ally: 2.2, sway: 1 }, say: { hit: ['E', 7], hurt: ['W', 1], kill: ['E', 4], stab: ['W', 2] } },
  { id: 'grudge', name: '記仇仔', icon: '📓', desc: '誰打過他，他就追殺誰。', w: { grudge: 1.8 }, say: { hit: ['W', 0], hurt: ['E', 2], kill: ['E', 4] } },
  { id: 'fox', name: '老狐狸', icon: '🦊', desc: '愛騙牌、裝弱，不主動得罪人，專跟著別人一起打。', w: { bait: 2.5, low: 1, ally: 1.5 }, say: { hit: ['E', 5], hurt: ['E', 6], kill: ['W', 6] } },
  { id: 'turtle', name: '烏龜', icon: '🐢', desc: '穩扎穩打，護盾、招募、防守型職業優先，很少冒險。', w: { shield: 1.7, body: 1.35, tank: 1.5, black: .4, atk: .9 }, say: { hit: ['E', 7], hurt: ['W', 6], block: ['S', 7] } },
  { id: 'fun', name: '樂子人', icon: '🎭', desc: '沒有固定打法，每回合想幹嘛就幹嘛，完全猜不透。', w: { chaos: .6 }, say: { hit: ['S', 4], hurt: ['E', 0], kill: ['S', 1], block: ['W', 7] } },
  { id: 'actor', name: '戲精', icon: '🕶️', desc: '愛用替身、換位、黑幕、偽裝，把國王藏得死死的。', w: { hide: .7 }, say: { hit: ['E', 4], hurt: ['E', 1], block: ['W', 6] } },
  { id: 'gambler', name: '賭徒', icon: '🎲', desc: '存到錢就買黑色牌，見人就決鬥，愛開死亡輪盤。', w: { black: 1.9, risk: .5 }, say: { hit: ['W', 7], hurt: ['E', 3], kill: ['S', 6] } },
  { id: 'vulture', name: '尾刀狗', icon: '🔪', desc: '專打快死的、剛被別人打過的人，搶別人的人頭。', w: { weak: 1.5, tail: .8 }, say: { hit: ['S', 3], hurt: ['W', 4], kill: ['E', 0] } },
];
const PER = Object.fromEntries(PERS.map(p => [p.id, p]));

// 超扯的打法：自己跟自己打幾萬場練出來的倍率（tools/train.js），淘汰和生存分開練。j：各職業的倍率
const TUNED = {
  elim: { j: { clerk: 0.65, thief: 0.72, warrior: 1.47, shieldman: 0.52, priest: 1.27, worker: 1.18, mage: 0.74 }, cv: 0.52, brk: 0.85, atk: 1.34, shield: 1.42, ally: 1.54, truce: 1.38, black: 1.1, bait: 0.82, body: 1.41, weak: 0.23, tail: 0.13, grudge: 0.31 },
  elim8: { j: { clerk: 0.61, thief: 1.0, warrior: 0.99, shieldman: 1.0, priest: 1.0, worker: 0.71, mage: 0.75 }, cv: 4.11, brk: 1.61, atk: 1.7, shield: 0.63, ally: 1.37, truce: 1.0, black: 3.62, bait: 0.73, body: 1.0, weak: 0.25, tail: 0.15, grudge: 0.36 }, // 6 人以上的淘汰模式
  surv: { j: { clerk: 1.29, thief: 0.4, warrior: 1.13, shieldman: 0.42, priest: 1.32, worker: 3.02, mage: 1.34 }, cv: 0.69, brk: 0.85, atk: 0.95, shield: 1.42, ally: 0.95, truce: 1.38, black: 0.83, bait: 0.64, body: 0.7, weak: 0.23, tail: 0.13, grudge: 0.31 },
};
const Brain = {
  NOISE: [0, 0, .42, .1, .05], COIN: .15,
  on(g, pid) { return AI.lv(g, pid) >= 2 && !g.ai[pid].old; },
  // ---------- 個性 ----------
  assign(g, pid) { // 同一局盡量不重複
    const used = Object.values(g.ai).map(m => m.per).filter(Boolean), free = PERS.filter(p => !used.includes(p.id));
    return (g.ai[pid].per = S.pick(free.length ? free : PERS).id);
  },
  w(g, pid, me) { // 約七成照個性；樂子人每回合換；快輸時會變臉
    const m = g.ai[pid]; if (!m.per) Brain.assign(g, pid);
    if (m.wStamp !== g.st.turnCount) {
      m.wStamp = g.st.turnCount; m.mood = Math.random() < .72;
      m.wId = m.per === 'fun' ? S.pick(PERS).id : m.per;
    }
    const b = { cv: 1, brk: 1, team: .8, feint: 1, save: 1, j: {}, atk: 1, prey: 0, shield: 1, ally: 1, truce: 1, econ: 1, black: 1, sway: 0, grudge: .35, bait: 1, low: 0, body: 1, tank: 1, chaos: 0, hide: 0, risk: 0, weak: .25, tail: .15 };
    if (AI.lv(g, pid) === 4) { // 超扯：照練出來的打法，個性只稍微影響想打誰
      const t = m.tuned || TUNED[g.st.mode === 'elim' && g.st.players.length >= 6 ? 'elim8' : g.st.mode] || {}, q = PER[m.per].w; Object.assign(b, t, { j: t.j || {} });
      ['prey', 'grudge', 'weak', 'tail', 'low', 'hide'].forEach(k => { if (q[k]) b[k] += q[k] * .2; }); return b;
    }
    if (m.per === 'fun') b.chaos = .6;
    if (!m.mood && m.per !== 'fun') return b;
    const w = { ...b, ...PER[m.wId].w };
    if (me.alive <= 2) { w.black = Math.max(w.black, 1.2); w.shield = Math.max(w.shield, 1); w.low = 0; }
    return w;
  },
  say(g, pid, k) { // 照個性傳表情；自己限制頻率
    const m = g.ai[pid], now = Date.now(); if (!g.io.fx || !m || g.st.over || !g.P(pid).ai || !Brain.on(g, pid) || (typeof Tutorial !== 'undefined' && Tutorial.on)) return;
    const s = m.per && PER[m.per].say[k]; if (!s || Math.random() > .3 || now - (g._say || 0) < 4000 || now - (m.said || 0) < 12000) return;
    g._say = m.said = now; g.io.fx({ kind: 'say', pid, k: s[0], i: s[1] });
  },
  // ---------- 記憶：公開發生的事 ----------
  observe(g, pid, x) {
    const m = g.ai[pid]; m.hits ||= {}; m.tail ||= {}; m.res ||= {}; m.cash ||= {};
    if (x.type === 'atk') { if (x.target === pid) { m.hits[x.by] = (m.hits[x.by] || 0) + 1; Brain.say(g, pid, 'hurt'); } else m.tail[x.target] = g.st.turnCount; if (x.by === pid) Brain.say(g, pid, 'hit'); }
    if (x.type === 'blocked' && x.target === pid) Brain.say(g, pid, 'block');
    if (x.type === 'resisted') m.res[x.target] = g.st.turnCount; // 剛用掉抵抗
    if (x.type === 'kill' && x.by !== null) m.cash[x.by] = (m.cash[x.by] ?? 2) + C.KILL_COIN; // 擊殺有錢拿
    if (x.type === 'kill' && x.by === pid) Brain.say(g, pid, 'kill');
    if (x.type === 'betray' && x.by === pid) Brain.say(g, pid, 'stab');
    if (x.type === 'marksCleared') { m.cash[x.owner] = (m.cash[x.owner] ?? 2) + 2.2; if (x.owner === pid) Object.keys(m.hits).forEach(k => { m.hits[k] *= .75; }); } // 估計金幣：每回合收入扣掉平常花費
    if (x.type === 'spent') m.cash[x.by] = Math.max(0, (m.cash[x.by] ?? 2) - x.n);
    if (x.type === 'atk' && x.by !== pid) (m.by ||= {})[x.target] = { by: x.by, t: g.st.turnCount }; // 誰在打誰，跟盟友集火用
    if (Read.on(g, pid)) Read.observe(g, pid, x);
    if (x.type === 'hand') m.hand = { ...(m.hand || {}), [x.target]: { ids: x.ids.slice(), t: g.st.turnCount } };
  },
  // ---------- 局勢 ----------
  ctx(g, pid) {
    const v = g.view(pid), m = g.ai[pid], me = v.players[pid], L = AI.lv(g, pid), st = g.st, surv = v.mode === 'surv';
    m.hits ||= {}; m.tail ||= {}; m.res ||= {}; m.cash ||= {};
    const w = Brain.w(g, pid, me), foes = v.players.filter(p => p.id !== pid && !p.out), n = foes.length + 1;
    const x = { g, pid, v, m, me, L, st, surv, w, foes, n, smart: L >= 3, king: me.pieces.includes('king') };
    x.left = surv ? Math.max(3, 7 - v.round * .3) : Math.max(1, (n > 5 ? 3.5 : 5.5) - v.round); // 大概還有幾輪
    x.late = v.round >= g.maxRounds() - 1;
    x.cv = Brain.COIN * (me.coins > 16 ? .7 : 1) * w.cv;
    x.score = p => p.kills + p.alive; const sc = foes.map(x.score); x.lead = x.score(me) - Math.max(...sc); x.top = foes.slice().sort((a, b) => x.score(b) - x.score(a))[0];
    const free = (a, b) => !v.alliances.some(k => (k.a === a && k.b === b) || (k.a === b && k.b === a)) && !v.truces.some(k => (k.a === a && k.b === b) || (k.a === b && k.b === a));
    x.free = free;
    // 每個對手下回合大概會打我幾下
    x.on = t => { if (!free(t.id, pid) || (t.fx && t.fx.disarm)) return 0; const opts = v.players.filter(p => p.id !== t.id && !p.out && free(t.id, p.id)).length || 1; return Math.min(1.8, 2 / opts * (1 + .5 * (m.hits[t.id] || 0)) * (x.lead >= 1 ? 1.25 : 1)); };
    x.danger = foes.reduce((a, t) => a + x.on(t), 0);
    x.known = t => { const h = x.smart && m.hand && m.hand[t.id]; return h && h.t === st.turnCount ? h.ids : null; }; // 這回合剛看過的手牌
    x.block = t => { // 對方擋得住這次攻擊的機率
      const k = x.known(t); if (k) return k.some(id => ['shield', 'frame'].includes(id)) ? .95 : .12;
      if (!x.smart) return .5;
      return Math.min(.85, 1 - .8 * .83 ** t.handCount * (m.tail[t.id] === st.turnCount - 1 ? 1.15 : 1));
    };
    x.res = t => { // 對方擋得住紅色牌的機率
      const k = x.known(t); if (k) return k.includes('resist') ? .95 : .15;
      const used = m.res[t.id] !== undefined && st.turnCount - m.res[t.id] < n;
      return Math.min(.6, 1 - .85 * .94 ** t.handCount) * (x.smart && used ? .4 : 1);
    };
    x.bias = t => { // 個性想打誰（不受打不打得中影響）
      const hit = Math.min(2, m.hits[t.id] || 0), recent = m.tail[t.id] !== undefined && st.turnCount - m.tail[t.id] < n;
      return w.grudge * (hit * .5 + (m.grudge[t.id] ? .7 : 0)) + (m.prey === t.id ? w.prey : 0) + (t.alive === Math.min(...foes.map(p => p.alive)) && (surv || t.alive > 1 || x.lead > -1) ? w.weak : 0) + (recent ? w.tail : 0)
        + (x.adv && m.by && m.by[t.id] && st.turnCount - m.by[t.id].t < n && S.allied(v, pid, m.by[t.id].by) ? w.team : 0) // 盟友剛打誰就跟著打誰
        + (w.low ? (hit ? .3 : -.3) + (recent ? 1.3 : 0) : 0); // 老狐狸：不主動得罪人，跟著別人打
    };
    x.V = t => { // 打掉對方一顆棋子值多少
      let s = (surv ? 0.92 : 1) * w.atk + (t.id === x.top.id ? .25 : 0);
      s += x.bias(t) * .35 + (t.alive <= 2 ? .2 : 0) + C.KILL_COIN * x.cv;
      return s;
    };
    // 淘汰模式：打掉最後一顆會結束遊戲，自己會贏才收
    x.end = (t, gain) => { if (surv || t.alive > gain) return 0; const mine = x.score(me) + gain; return mine > Math.max(...foes.map(p => (p.id === t.id ? p.kills : x.score(p)))) ? 5 : x.L >= 3 ? -6 : -1.5; };
    x.kingAt = t => AI.kingOf(g, pid, t.id); x.adv = L >= 3 && !m.noAdv; x.betray = () => .25;
    x.kp = t => { const k = x.kingAt(t); return t.pieces.map((_, i) => (i === k ? 1 : 0)); };
    if (Read.on(g, pid)) Read.use(x);
    x.attack = (t, slot) => (1 - x.block(t)) * (x.V(t) + (slot !== null ? x.kp(t)[slot] * .8 : 0) + x.end(t, 1));
    x.best = () => Math.max(0, ...foes.filter(t => g.attackable(pid, t.id)).map(t => x.attack(t, x.kingAt(t))));
    x.pieceVal = i => (me.alive === 1 ? 9 : me.alive === 2 ? 1.8 : 1.1) + (me.pieces[i] === 'king' ? .3 * x.left + .3 : 0) + (me.jobs[i] ? Math.min(1, Brain.job(x, me.jobs[i]) * .6) : 0) - (me.decoys.includes(i) ? .3 : 0);
    return x;
  },
  job(x, id) { // 一顆職業棋子剩下的價值
    const r = Math.min(x.left, 4), { w, me } = x;
    return { clerk: .3 * r * w.econ, thief: .33 * r * (w.econ > 1 ? 1.2 : 1), warrior: 0.56 * r * w.atk, shieldman: 0.52 * r * w.tank, priest: (0.28 + Math.min(.24, me.grave.length * .1)) * r * w.tank, worker: .42 * r * (w.econ > 1 ? 1.3 : 1), mage: .24 * r * w.tank }[id] * (w.j[id] ?? 1);
  },
  hold(x, c) { // 留在手上的價值
    const { me } = x, id = c.id, sh = me.hand.filter(k => k.id === 'shield'), nth = sh.indexOf(sh.find(k => k.uid === c.uid));
    if (id === 'shield') return Math.max(.15, [.95, .7, .4, .22, .15][Math.min(4, Math.max(0, nth))] * Math.min(1.3, .5 + x.danger * .3) * x.w.shield);
    return { frame: .75, counter: .45, disguise: .12 + x.w.hide * .5, resist: .5, purify: .3, release: .2 }[id] ?? null;
  },
  // ---------- 每張牌打出去的價值 ----------
  play(x, id, uid) { // 回傳 [{ t: 目標, s: 分數 }]
    const { g, pid, me, m, w, foes, v, st } = x, own = uid !== undefined, list = own ? g.cardTargets(pid, uid) : g.idTargets(pid, id, 0); if (!list.length) return [];
    const P = i => v.players[i], pow = t => (t.id === x.top.id ? 1.25 : 1) * (x.on(t) > .8 ? 1.2 : 1), ok = t => 1 - x.res(t);
    const heavy = me.hand.some(c => c.uid !== uid && ['sabotage', 'disarm', 'silence', 'limit', 'rob'].includes(c.id));
    const bait = t => (x.smart && heavy && CARD[id].price <= 3 ? x.res(t) * .6 * w.bait : 0); // 用便宜的騙出抵抗
    const waste = t => (x.smart && CARD[id].price >= 5 && x.res(t) > .3 && me.hand.some(c => ['steal', 'virus'].includes(c.id)) ? -.35 * w.bait : 0); // 有便宜的可以先試就別急
    const each = f => list.map(t => ({ t, s: f(t.target !== undefined ? P(t.target) : null, t) }));
    const chaos = w.chaos;
    switch (id) {
      case 'coin': return each(() => 2);
      case 'tax': return each(() => foes.length * x.cv * 1.5 + .3);
      case 'purify': return each(() => (me.now.disarm ? 1.3 : 0) + (me.now.limit ? .8 : 0));
      case 'release': return each(() => (v.taunts.some(t => t.target === pid) ? .9 : v.taunts.some(t => t.by !== pid) ? .15 : -1));
      case 'steal': return each(t => ok(t) * (.42 + (x.known(t) ? .15 : 0)) * pow(t) + bait(t));
      case 'virus': return each(t => ok(t) * (t.handCount >= 4 ? .35 : .08) + bait(t) * .8);
      case 'sabotage': return each(t => ok(t) * Math.min(2, t.handCount) * .4 * pow(t) + waste(t));
      case 'disarm': return each(t => ok(t) * (.2 + x.on(t) * .75) * (t.fx.disarm ? 0 : 1) * pow(t) + waste(t));
      case 'limit': return each(t => ok(t) * .5 * (t.fx.limit ? 0 : 1) * pow(t) + waste(t));
      case 'silence': return each(t => ok(t) * Math.min(.75, .15 + t.handCount * .1) * (t.fx.silence ? 0 : 1) * pow(t) + waste(t));
      case 'rob': return each(t => ok(t) * Math.min(20, m.cash[t.id] ?? 4) * x.cv * 1.6 + waste(t));
      case 'scatter': return each((_, t) => { const hit = foes.filter(p => g.canAttack(pid, p.id) && p.pieces[t.slot] && p.pieces[t.slot] !== 'empty'); return hit.reduce((a, p) => a + x.attack(p, t.slot), 0) - (me.attacksLeft <= 1 ? x.best() * .9 : x.best() * .5); });
      case 'duel': return each(t => { const kt = Math.ceil(t.alive / 2), km = Math.ceil(me.alive / 2), lose = me.alive === 1 ? 7 : km * 1.15; return .5 * (kt * x.V(t) + x.end(t, kt)) - .5 * lose - x.best() * (me.attacksLeft <= 1 ? .8 : .3) + w.risk + (w.black - 1) * .5 + chaos * .3; });
      case 'roulette': return each(() => foes.reduce((a, t) => a + .417 * (x.V(t) + x.end(t, 1) * .8), 0) * (x.w.low && v.round < 4 ? .7 : 1) + w.risk + (w.black - 1) * .4 + chaos * .4);
      case 'grenade': return x.late ? [] : each(() => Brain.bombVal(x) - x.best() * (me.attacksLeft <= 1 ? .8 : .3));
      case 'bomber': { const own = Brain.martyr(x); return own < 0 ? [] : each((t, a) => Brain.crashVal(x, t, a.slot, own) - x.best() * (me.attacksLeft <= 1 ? .8 : .3)).map(o => ({ t: { ...o.t, own }, s: o.s })); }
      case 'wanted': return each(t => (t.id === x.top.id ? .5 : .22) + Math.min(.5, x.danger * .16) + (v.bounties.some(b => b.target === t.id) ? .3 : 0) + (m.hits[t.id] ? w.grudge * .2 : 0) - (g.attackable(pid, t.id) ? 0 : .1));
      case 'taunt': return each(() => -.6 + me.hand.filter(c => c.id === 'shield').length * .22 + (me.toughShield ? .2 : 0) + chaos);
      case 'bounty': return each(t => (me.coins < 5 ? -1 : (t.id === x.top.id && x.lead < 0 ? .3 : -.1) + (v.taunts.some(k => k.target === t.id) ? .35 : 0) + chaos * .2)).map(o => ({ t: { ...o.t, amount: Math.max(1, Math.min(3, me.coins - 3)) }, s: o.s }));
      case 'truce': return me.attacksLeft > 0 ? [] : each(t => x.on(t) * .62 * w.truce);
      case 'divide': return each(t => (v.alliances.some(a => (a.a === x.top.id || a.b === x.top.id) && (a.a === t.id || a.b === t.id)) ? .45 : .2) + chaos * .6);
      case 'investigate': return each(t => (m.skills[t.id] === undefined ? .14 : -1));
      case 'intel': return each(t => (me.attacksLeft > 0 && x.smart && !x.known(t) && x.block(t) > .3 ? .2 + x.V(t) * .22 : .08));
      case 'shuffle': return each(() => -.2 + chaos * 1.1);
      case 'wind': { const al = v.players.filter(p => !p.out), pv = al[(al.findIndex(p => p.id === pid) + al.length - 1) % al.length], mine = me.hand.filter(c => c.uid !== uid).reduce((a, c) => a + (Brain.hold(x, c) ?? .2), 0); return each(() => pv.handCount * .36 - mine + chaos * .5); }
      case 'peek': case 'reveal': return each((t, a) => {
        const kn = AI.intel(g, pid, t.id), known = kn[a.slot], king = x.kingAt(t);
        if (id === 'reveal' && known === 'king') return x.smart && me.attacksLeft === 0 && t.id === x.top.id ? .55 : -1; // 把領先者的國王公開給大家打
        if (known || king !== null || m.noKing[t.id] || t.curtain || !g.attackable(pid, t.id) || me.attacksLeft <= 0) return -1;
        const un = t.pieces.filter((q, i) => q !== 'empty' && !(i in kn)).length; return .24 + .75 / un * x.V(t) * .7;
      });
      case 'swap': return each((_, a) => (m.exposed ? .95 : -.4 + w.hide) + (me.jobs[a.slot] ? -.05 : 0) + Math.random() * .02);
      case 'curtain': return each(() => (me.curtain ? -1 : m.exposed ? .3 : -.05 + w.hide));
      case 'double': return x.king && !me.stands.length ? each((_, a) => .55 + w.hide * .6 + (m.exposed ? .5 : 0) - (me.jobs[a.slot] ? .1 : 0)) : [];
      case 'decoy': return x.king && !me.decoys.length ? each((_, a) => .4 + w.hide * .4 - (me.jobs[a.slot] ? .4 : 0)) : [];
      case 'replace': { const junk = me.hand.filter(c => c.uid !== uid && !Brain.useful(x, c)); return junk.length >= 2 ? [{ t: { uids: junk.map(c => c.uid) }, s: junk.length * .16 }] : []; }
    }
    return [];
  },
  bombVal(x) { // 手雷：每個人（含自己）被炸到的機率一樣
    const { me, w } = x, n = x.foes.length + 1, own = me.pieces.map((s, i) => (s !== 'empty' ? i : -1)).filter(i => i >= 0);
    return (x.foes.reduce((a, t) => a + x.V(t) + x.end(t, 1) * .8, 0) - own.reduce((a, i) => a + x.pieceVal(i), 0) / own.length) / n + w.risk + (w.black - 1) * .3 + w.chaos * .3;
  },
  martyr(x) { const gs = x.me.pieces.map((s, i) => (s === 'guard' ? i : -1)).filter(i => i >= 0); return gs.length ? gs.sort((a, b) => x.pieceVal(a) - x.pieceVal(b))[0] : -1; }, // 最不可惜的小兵
  crashVal(x, t, slot, own) { // 自殺客：一換一，分數不變；確定是國王或要收尾時才划算
    let end = 0; if (!x.surv && (t.alive === 1 || x.me.alive === 1)) end = x.score(x.me) > Math.max(...x.foes.map(p => x.score(p) - (p.id === t.id ? 1 : 0))) ? 5 : -6;
    return x.V(t) + x.kp(t)[slot] * .8 + end - (x.surv || x.me.alive > 1 ? x.pieceVal(own) : 0) + (x.w.black - 1) * .3;
  },
  useful(x, c) { const h = Brain.hold(x, c); if (h !== null) return h >= .3; const r = Brain.play(x, c.id === 'replace' ? '' : c.id, c.uid); return r.some(o => o.s > .2); },
  // ---------- 自己的回合：列出所有動作，挑分數最高的 ----------
  options(g, pid) {
    const x = Brain.ctx(g, pid), { me, m, w, v, st, foes } = x, r = [], add = (a, s, why) => { if (s > 0 && g.legal(pid, a)) r.push({ a, s, why }); };
    if (m.stamp !== st.turnCount) { m.stamp = st.turnCount; m.sold = 0; m.bought = 0; m.upg = 0; if (w.prey && (m.prey === undefined || v.players[m.prey].out || Math.random() < .08)) m.prey = S.pick(foes).id; }
    const cost = n => n * x.cv, has = id => me.hand.some(c => c.id === id);
    // 手牌：打出去，或賣掉比較划算
    for (const c of me.hand) {
      const h = Brain.hold(x, c); let top = 0;
      if (h === null || ['purify', 'release'].includes(c.id)) for (const o of Brain.play(x, c.id, c.uid)) { top = Math.max(top, o.s); add({ type: 'play', uid: c.uid, ...o.t }, o.s, c.id); }
      const sp = g.sellPrice(c, pid), blackLater = CARD[c.id].color === 'black' && st.round === 1;
      if (sp > 0 && !blackLater && m.sold < (x.smart ? 6 : 1) && (x.smart || me.hand.length > 6)) { const keep = Math.max(top, h ?? (c.id === 'swap' ? .25 : c.id === 'truce' ? .2 : .12)); if (cost(sp) > keep + .08) add({ type: 'sell', uid: c.uid }, cost(sp) - keep + .05, 'sell'); }
    }
    // 攻擊：不用錢，有次數就打
    if (me.attacksLeft > 0) foes.filter(t => g.attackable(pid, t.id)).forEach(t => {
      const slots = S.shuffle(t.pieces.map((s, i) => (s !== 'empty' ? i : -1)).filter(i => i >= 0)), kp = x.kp(t), hi = slots.slice().sort((a, b) => kp[b] - kp[a])[0], lo = slots.slice().sort((a, b) => kp[a] - kp[b])[0];
      const s = kp[hi] > 0 ? slots.find(i => kp[i] >= kp[hi] * .9) : slots[0], feint = x.adv && kp[s] >= .6 && me.attacksLeft >= 2 && x.block(t) > .3 && lo !== s && t.alive > 1;
      add({ type: 'attack', target: t.id, slot: feint ? lo : s }, .12 + x.attack(t, s) + x.bias(t) * .4, 'attack'); // 知道國王在哪、還有兩次攻擊：先打小兵騙護盾，第二下才打國王
    });
    // 國王技能
    const sk = me.skill;
    if (x.king && sk) {
      if (sk === 'tank') add({ type: 'skill' }, 1.1 * Math.min(3, x.danger) - .7 + (m.exposed ? .5 : 0), 'tank');
      if (sk === 'insight') foes.forEach(t => add({ type: 'skill', target: t.id }, .3 + (g.attackable(pid, t.id) ? x.V(t) * .15 : 0), 'insight'));
      if (sk === 'puppet') JOBS.forEach(j => add({ type: 'skill', job: j.id }, { warrior: st.round > 1 && !me.now.disarm ? .15 + x.best() : 0, shieldman: .85 * Math.min(1, x.danger * .5) * w.tank, priest: me.grave.length && me.alive < C.RAISE_MAX ? 1.1 : 0, thief: .38, clerk: .3 * w.econ, worker: me.hand.some(c => copyable(CARD[c.id])) ? .5 : 0, mage: .25 }[j.id], 'puppet'));
      if (sk === 'trick') g.trickCards().forEach(id => Brain.play(x, id).forEach(o => add({ type: 'skill', as: id, ...o.t }, o.s + .1, 'trick')));
      if (sk === 'berserk' && !me.attacksLeft) g.skillTargets(pid).forEach(t => { const c = me.hand.find(k => k.uid === t.uid), alt = Math.max(0, cost(g.sellPrice(c, pid) || 0), ...Brain.play(x, c.id, c.uid).map(o => o.s)); add({ type: 'skill', uid: t.uid }, x.best() + .1 - alt, 'berserk'); });
    }
    // 職業能力
    if (me.jobs.includes('priest') || me.kingJob === 'priest') me.grave.forEach((q, i) => add({ type: 'raise', i }, 1.2 + (q.king && !x.king ? 1.5 : q.job ? .3 : 0), 'raise'));
    if (me.jobs.includes('worker') || me.kingJob === 'worker') me.hand.forEach(c => { if (copyable(CARD[c.id])) add({ type: 'copy', uid: c.uid }, Math.min(1.2, Math.max(Brain.hold(x, c) ?? 0, ...Brain.play(x, c.id, c.uid).map(o => o.s), .05)), 'copy'); });
    // 花錢
    const shields = me.hand.filter(c => c.id === 'shield').length, pr = id => g.price(pid, id), save = (!x.king && me.alive > 1 && x.left > 2 ? 1 : 0) + (x.adv && x.surv && !shields && x.danger > 1 && me.coins < 12 ? .8 * w.save : 0); // 生存模式留底牌：沒護盾時先別把錢花光
    if (m.bought < 6) {
      add({ type: 'buy', id: 'shield' }, ([1.02, .72, .4, .2][shields] ?? 0) * 0.95 * Math.min(1.35, .45 + x.danger * .33) * w.shield * (me.alive <= 2 ? 1.5 : 1) - cost(pr('shield')) - save * .15, 'buy');
      if (st.round > 1 && !has('roulette')) add({ type: 'buy', id: 'roulette' }, (foes.reduce((a, t) => a + .417 * (x.V(t) + x.end(t, 1) * .8), 0) + w.risk) * w.black * (w.low && v.round < 4 ? .6 : 1) - cost(pr('roulette')) - .15, 'buy');
      if (st.round > 1 && !has('duel') && me.attacksLeft > 0) { const best = Math.max(-9, ...foes.filter(t => g.attackable(pid, t.id)).map(t => { const kt = Math.ceil(t.alive / 2); return .5 * (kt * x.V(t) + x.end(t, kt)) - .5 * (me.alive === 1 ? 7 : Math.ceil(me.alive / 2) * 1.15); })); add({ type: 'buy', id: 'duel' }, (best + w.risk) * w.black - x.best() * .3 - cost(pr('duel')) - .1, 'buy'); }
      if (st.round > 1 && !x.late && !has('grenade') && me.attacksLeft > 0) add({ type: 'buy', id: 'grenade' }, Brain.bombVal(x) - x.best() * .5 - cost(pr('grenade')) - .1, 'buy');
      if (st.round > 1 && !has('bomber') && me.attacksLeft > 0) { const own = Brain.martyr(x); if (own >= 0) add({ type: 'buy', id: 'bomber' }, Math.max(-9, ...foes.filter(t => g.attackable(pid, t.id)).flatMap(t => t.pieces.map((s, i) => (s !== 'empty' ? Brain.crashVal(x, t, i, own) : -9)))) - x.best() * .5 - cost(pr('bomber')) - .1, 'buy'); }
      if (me.coins >= 11 + (save ? 3 : 0) && !has('steal')) add({ type: 'buy', id: 'steal' }, .42 + (x.smart && ['sabotage', 'disarm', 'silence'].some(has) ? .2 * w.bait : 0) - cost(pr('steal')) - .05, 'buy');
      if (me.attacksLeft > 0 && me.coins >= 9 && !has('scatter')) add({ type: 'buy', id: 'scatter' }, Math.max(0, ...[0, 1, 2, 3, 4].map(s => foes.filter(p => g.canAttack(pid, p.id) && p.pieces[s] && p.pieces[s] !== 'empty').reduce((a, p) => a + x.attack(p, s), 0))) - x.best() * (me.attacksLeft <= 1 ? .9 : .5) - cost(pr('scatter')), 'buy');
      if (x.king && !me.stands.length && !has('double')) add({ type: 'buy', id: 'double' }, .5 + w.hide * .7 + (m.exposed ? .6 : 0) - cost(pr('double')) - .1, 'buy');
      if (m.exposed && x.king && !has('swap')) add({ type: 'buy', id: 'swap' }, .85 - cost(pr('swap')), 'buy');
      if (x.smart && !me.attacksLeft && me.alive <= 2 && !has('truce') && (m.truceAt === undefined || st.round - m.truceAt >= 3)) add({ type: 'buy', id: 'truce' }, Math.max(0, ...foes.map(x.on)) * .62 * w.truce - cost(pr('truce')) + .1, 'truce'); // 快死了才停戰自保，每 3 輪最多一次（停戰太便宜，不限制的話 AI 會一直買，整局打不起來）
    }
    add({ type: 'recruit' }, (x.surv ? 1.25 : 1.12) * w.body * (me.alive <= 2 ? 1.5 : 1) - cost(g.recruitPrice(pid)) - save * .2, 'recruit');
    if (!x.king) { const gs = me.pieces.map((s, i) => (s === 'guard' && !me.jobs[i] ? i : -1)).filter(i => i >= 0), sl = gs.length ? S.pick(gs) : me.pieces.findIndex(s => s === 'guard'); if (sl >= 0) add({ type: 'revive', slot: sl }, .62 * Math.min(4, x.left) - cost(C.REVIVE_COST) + .1, 'revive'); }
    const plain = me.pieces.map((s, i) => (s === 'guard' && !me.jobs[i] && !me.decoys.includes(i) ? i : -1)).filter(i => i >= 0);
    if (plain.length && m.upg < 2) JOBS.forEach(j => add({ type: 'upgrade', slot: S.pick(plain), job: j.id }, Brain.job(x, j.id) * (me.jobs.filter(k => k === j.id).length ? .85 : 1) - cost(g.upgradePrice(pid)) - save * .3, 'upgrade'));
    if (me.coins >= 20 && x.king) add({ type: 'swapSkill' }, .1, 'swapSkill');
    // 結盟與背叛
    const ally = S.allyOf(v, pid)[0];
    if (ally === undefined) foes.forEach(t => add({ type: 'ally', target: t.id }, Brain.allyVal(x, t), 'ally'));
    else if (me.attacksLeft > 0) add({ type: 'break', target: ally }, Brain.breakVal(x, v.players[ally]), 'break');
    return { x, r };
  },
  allyVal(x, t) { // 跟最會打自己的人結盟最划算；快死的人不如打掉
    const { w, m } = x, on = x.on(t); if (x.v.final || x.foes.length < 2) return -1;
    return (on * .5 + .12 + (w.sway && t.id === x.top.id ? .5 : 0) - (t.alive <= 2 ? .4 : 0) - (m.grudge[t.id] ? .6 : 0) - (x.betray(t) - .25) * .8 - (t.id === x.top.id && x.lead < -2 && !w.sway ? .3 : 0)) * w.ally - (w.ally < .5 ? .5 : 0) - (w.grudge > 1 ? (m.hits[t.id] || 0) * .6 : 0) - (w.sway && t.id !== x.top.id ? .5 : 0);
  },
  breakVal(x, t) { // 絕交要當場賺到才做
    const { w, me, m } = x, gain = x.attack(t, x.kingAt(t)), other = Math.max(0, ...x.foes.filter(p => p.id !== t.id && x.g.attackable(x.pid, p.id)).map(p => x.attack(p, x.kingAt(p))));
    const drained = x.adv && m.used && m.used[t.id] && t.handCount <= 1 ? .5 : 0; // 盟友替我擋過、手牌也空了：吸乾就翻臉
    let s = drained + (x.adv ? (x.betray(t) - .25) * .7 : 0) + gain - other - .55 * w.brk + (x.late ? .6 : 0) + (x.foes.length <= 2 ? .6 : 0) + (t.id === x.top.id && x.score(t) >= x.score(me) + 2 ? .45 : 0);
    if (w.sway) s += t.id === x.top.id ? 0 : 1.5; // 盟友不再是第一名就翻臉
    return s;
  },
  next(g, pid) {
    const { x, r } = Brain.options(g, pid), nz = Brain.NOISE[x.L];
    if (!r.length) return { type: 'end' };
    r.forEach(o => { o.k = o.s + (Math.random() + Math.random() - 1) * nz * 2; });
    r.sort((a, b) => b.k - a.k); const p = r[0]; if (p.k < .06) return { type: 'end' };
    const m = x.m; if (p.a.type === 'buy') { m.bought++; if (p.why === 'truce') m.truceAt = g.st.round; } if (p.a.type === 'sell') m.sold++; if (p.a.type === 'upgrade') m.upg++;
    if (p.a.type === 'play' && p.why === 'swap') m.exposed = false;
    if (p.a.type === 'break' && m.used && m.used[p.a.target]) Read.talk(g, pid, 6);
    return p.a;
  },
  // ---------- 回應 ----------
  harm(x, id) { // 這張紅色牌對自己的傷害
    const { me } = x, vals = me.hand.filter(c => c.id !== 'resist').map(c => Math.max(Brain.hold(x, c) ?? 0, .3)).sort((a, b) => a - b), avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    return { steal: avg, virus: vals.reduce((a, b) => a + b, 0) - vals.length * .38, sabotage: (vals[0] || 0) + (vals[1] || 0), disarm: 1.1, limit: .7, silence: Math.min(.9, .2 + vals.length * .13), rob: me.coins * x.cv * 1.1, divide: .3 }[id] ?? .3;
  },
  decide(g, pid, req) {
    const x = Brain.ctx(g, pid), { me, m, L } = x, nz = (Math.random() - .5) * (L === 2 ? .7 : .3);
    switch (req.kind) {
      case 'defend': {
        m.lastAttacker = req.attacker;
        const val = x.pieceVal(req.slot), by = id => req.cards.find(c => c.id === id && !c.virtual), vir = req.cards.find(c => c.virtual), o = [], foe = x.v.players[req.attacker], comp = me.alive > 1 ? .33 : 0;
        o.push({ r: null, s: comp });
        if (vir) o.push({ r: { uid: vir.uid }, s: val - .15 });
        if (by('shield')) o.push({ r: { uid: by('shield').uid }, s: val - Math.min(.8, .6 / Math.max(.75, x.w.shield)) + nz + (x.adv && x.king && me.pieces[req.slot] === 'guard' && Math.random() < .3 ? .35 * x.w.feint : 0) }); // 偶爾故意救小兵，讓人以為是國王
        if (by('frame')) req.frameTo.forEach(i => { const t = x.v.players[i]; o.push({ r: { uid: by('frame').uid, frameTo: i }, s: val - .42 + (x.free(pid, i) ? .1 + (i === x.top.id ? .25 : 0) : -.4) + (t.alive === 1 && !x.surv ? (x.lead > 1 ? 1 : -3) : 0) + nz }); });
        if (by('counter')) { const k = x.kingAt(foe), s = k !== null && req.counterSlots.includes(k) ? k : S.pick(req.counterSlots); o.push({ r: { uid: by('counter').uid, counterSlot: s }, s: comp - .25 + x.attack(foe, k) }); }
        return o.sort((a, b) => b.s - a.s)[0].r;
      }
      case 'resist': {
        const vir = req.options.find(c => c.virtual), c = vir || req.options.find(c => c.id === 'resist') || req.options[0]; if (!c) return null;
        const hb = Read.on(g, pid) ? Read.get(g, pid, req.by).bomb : 0, need = (vir ? .3 : L === 2 ? .4 : .58) - (hb >= 2 && ['sabotage', 'virus', 'steal'].includes(req.card) ? .22 : 0); // 他習慣先拆手牌再打：這張就要擋 // 便宜的騙牌大多吞下去，但留一點機率，免得被看透
        return Math.random() < Math.max(.12, 1 / (1 + Math.exp(-(Brain.harm(x, req.card) - need) / .13))) ? c.uid : null;
      }
      case 'allyDefend': { const t = x.v.players[req.victim], sh = me.hand.filter(c => c.id === 'shield').length; return sh >= 2 ? Math.random() < .7 : t.alive <= 1 && !x.surv && x.lead < 0; }
      case 'allyInvite': return Brain.allyVal(x, x.v.players[req.from]) + nz * .5 > .1;
      case 'inspectDefend': { const c = req.options.find(c => c.id === 'disguise'); return c && (req.truth === 'king' || Math.random() < .25 + x.w.hide * .5) ? c.uid : null; }
      case 'sabotage': return me.hand.slice().sort((a, b) => Brain.keep(x, a) - Brain.keep(x, b)).slice(0, 2).map(c => c.uid);
      case 'swapSkill': return req.options.slice().sort((a, b) => ({ rally: 9, assassin: 8, merchant: 7, tough: 6, caution: 5 }[b] || 1) - ({ rally: 9, assassin: 8, merchant: 7, tough: 6, caution: 5 }[a] || 1))[0];
      case 'dice': return true;
      case 'lose': return me.pieces.map((s, i) => i).filter(i => me.pieces[i] !== 'empty').sort((a, b) => x.pieceVal(a) - x.pieceVal(b)).slice(0, req.n);
    }
    return null;
  },
  keep(x, c) { return Math.max(Brain.hold(x, c) ?? 0, (x.g.sellPrice(c, x.pid) || 0) * x.cv, ...(['purify', 'release'].includes(c.id) ? [] : Brain.play(x, c.id, c.uid).map(o => o.s)), 0); },
};

// 主選單「AI 強度」「AI 個性」說明頁
const AI_INFO = [
  { id: 'fool', short: '只會打和擋', who: '第一次玩', can: '看到人就打；有護盾、抵抗就用。', no: '不買東西、不升級、不結盟，也不會用紅、黃、黑牌。' },
  { id: 'dumb', short: '會用牌，但沒策略', who: '剛學會規則', can: '會買護盾、升級職業、用大部分的牌，會答應結盟。', no: '沒有策略，偷看過的情報馬上就忘。' },
  { id: 'normal', short: '有個性，偶爾失誤', who: '普通真人', can: '有個性；會看划不划算、賺錢、找盟友、挑時機背叛。', no: '不會騙牌、不會記誰用過什麼，偶爾失誤。' },
  { id: 'smart', short: '會騙牌、補刀、算背叛時機', who: '真人高手', can: '有個性，加上全部戰術：騙牌、便宜的攻擊就吞下去、記得誰剛用掉抵抗和護盾、補刀、公開領先者的國王、快死時停戰自保。還會讀你的習慣，被騙過就學乖，同一個房間連續玩會記得上一局的你。', no: '會被演戲騙到，但騙不了太多次。' },
  { id: 'crazy', short: '打法是自我對打幾萬場練出來的', who: '算牌機器', can: '有點屌的全部，再加上推理國王位置，而且打法是自己跟自己對打好幾萬場練出來的，每種人數和模式各有一套。', no: '看不到的牌它也只能猜，還是會輸給運氣。' },
];
const AIHelp = {
  open(i = 0) {
    const tabs = h('div', { class: 'tabs' }), box = h('div', { class: 'ai-help' });
    const pages = [['🤖 AI 強度', () => [h('p', { class: 'hint' }, '所有 AI 都不會偷看你的牌，也都以自己獲勝為優先，不會串通起來針對真人。'), h('table', { class: 'table-info' }, h('tr', {}, ['難度', '大概像', '會做什麼', '弱點'].map(t => h('th', {}, t))), AI_INFO.map(a => h('tr', {}, h('td', {}, h('b', {}, AI_LEVELS.find(l => l.id === a.id).name)), h('td', {}, a.who), h('td', { class: 'l' }, a.can), h('td', { class: 'l' }, a.no))))]],
      ['🎭 AI 個性', () => [h('p', { class: 'hint' }, '「一般」以上的 AI 每局隨機分到一種個性，開局不公開，結算的「本局統計」才揭曉。個性只是偏好，大約三成時間會看局勢，快輸時也會變臉。'), h('div', { class: 'per-grid' }, PERS.map(p => h('div', { class: 'award' }, h('span', { class: 'ic' }, p.icon), h('div', {}, h('b', {}, p.name), h('small', {}, p.desc)))))]]];
    const go = k => { [...tabs.children].forEach((b, j) => b.classList.toggle('on', j === k)); box.innerHTML = ''; box.append(...pages[k][1]()); };
    pages.forEach(([t], k) => tabs.append(h('button', { class: 'btn', onclick: () => go(k) }, t))); go(i);
    Dlg.open(h('div', {}, tabs, box), { title: 'AI 說明', xText: '關閉' });
  },
};
