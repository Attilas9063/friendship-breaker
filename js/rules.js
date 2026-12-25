// 回合流程、結算、回應詢問、優先級、合法目標判定、結盟、復活、技能。不碰畫面。
// io 介面：ask(pid, req)→Promise 回答（只問真人）、emit(ev)、delay(units)→毫秒、update()、turnStart()、gameOver()
const GAMEOVER = { gameover: true };
const OPP = { king: 'guard', guard: 'king' };

class Game {
  constructor(opts) {
    this.st = S.create(opts);
    this.io = opts.io || {};
    this.busy = false;
    this.turnTime = opts.turnTime ?? C.TURN_TIME; // 每回合思考時間（秒），0＝不限時
    this.paused = false; this._resumes = [];
    this.ai = {}; // 每個 AI 的記憶
    this.st.players.forEach(p => { if (p.ai) this.ai[p.id] = AI.init(p.ai); });
  }
  P(id) { return this.st.players[id]; }
  maxRounds() { return this.st.players.length * C.ROUNDS_PER_PLAYER; } // 開局人數 × 10 輪
  get cur() { return this.st.players[this.st.turn]; }
  name(id) { return this.P(id).name; }

  // ---------- 訊息 ----------
  emit(text, icon = '', to = null, kind = 'info', extra = null) {
    const ev = { text, icon, to, kind, t: this.st.turnCount, ...extra };
    this.st.log.push(ev);
    this.io.emit && this.io.emit(ev);
    this.sync();
  }
  rec(pid, k, n = 1) { this.st.stat.p[pid][k] += n; } // 本局統計
  recCard(id, i) { (this.st.stat.card[id] ||= [0, 0, 0, 0])[i]++; } // i：0 拿到、1 打出、2 買、3 賣
  show(type, d = {}) { this.io.fx && this.io.fx({ kind: 'show', type, ...d }); } // 關鍵時刻演出；d.to：只給這些人看
  finish() {
    const st = this.st, s = st.stat;
    st.result.stats = { ...s, t0: undefined, mode: st.mode, round: st.round, min: Math.max(1, Math.round((Date.now() - s.t0) / 60000)), skills: st.skillsOn, p: s.p.map((x, i) => ({ ...x, name: this.name(i), human: !!this.P(i).human, skill: SKILL[this.P(i).skill]?.name || '', per: this.P(i).ai && !this.P(i).human && this.ai[i]?.per ? PER[this.ai[i].per].name : '' })) };
    st.result.stats.read = Read.report(this); Read.save(this);
    this.io.gameOver && this.io.gameOver(st.result);
  }
  sync() { this.st.players.forEach(p => { if (p.exposed != null && S.kingSlot(p) !== p.exposed) p.exposed = null; }); this.io.update && this.io.update(); } // 每個動作都馬上更新畫面和資訊面板（連線時也傳給其他人）
  async wait(u = 1) {
    this.sync();
    const ms = this.io.delay ? this.io.delay(u) : 0;
    if (ms === Infinity) return new Promise(() => {}); // 已離開的對局：停住
    if (ms > 0) await new Promise(r => setTimeout(r, ms));
    if (this.io.drain) await this.io.drain(); // 等中央訊息播完
    while (this.paused) await new Promise(r => this._resumes.push(r)); // 暫停：做完這個動作就停
  }
  // ---------- 暫停（單機：玩家；連線：只有房主） ----------
  pause() {
    if (this.paused || this.st.over) return;
    this.paused = true;
    if (this.deadline) { clearTimeout(this._timer); this._left = this.deadline - Date.now(); this.deadline = null; } // 倒數凍結
    this.io.update && this.io.update();
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    if (this._left != null && this._endTurn) { this.deadline = Date.now() + this._left; this._timer = setTimeout(() => this.timeUp(), this._left); }
    this._left = null;
    this._resumes.splice(0).forEach(r => r());
    this.io.update && this.io.update();
  }
  timeUp() { this.timedOut = true; if (!this.busy) this.endHumanTurn(); }
  async ask(pid, req) {
    const p = this.P(pid);
    if (p.ai) return AI.decide(this, pid, req);
    this.sync();
    const r = this.io.ask ? await this.io.ask(pid, req) : null;
    return r;
  }
  tellAI(pids, info) { (pids || this.st.players.map(p => p.id)).forEach(id => { if (this.ai[id]) AI.observe(this, id, info); }); }
  view(pid) { return S.view(this.st, pid); }

  // ---------- 主迴圈 ----------
  async run() {
    const st = this.st;
    this.emit('遊戲開始！座位已隨機排定', '🎲');
    try {
      while (!st.over) {
        await this.playTurn();
        if (st.over) break;
        do {
          st.turn = (st.turn + 1) % st.players.length; if (st.turn === 0) st.round++;
          if (this.cur.out && st.round <= this.maxRounds()) await this.explode(st.turn); // 出局的人丟的手雷照樣在輪到他時爆炸
        } while (st.players[st.turn].out); // 跳過幽靈
        if (st.round > this.maxRounds()) { this.timeEnd(); break; } // 輪數上限
        if (st.round === this.maxRounds() && !st.lastRound) { st.lastRound = true; this.emit(`最終輪！第 ${this.maxRounds()} 輪結束後遊戲結束`, '⏰', null, 'turn'); }
        if (st.turnCount > 1500) { st.stuck = true; break; }
      }
    } catch (e) { if (e !== GAMEOVER) throw e; }
    return st.result;
  }

  async playTurn() {
    const st = this.st, p = this.cur;
    st.turnCount++;
    this.ghostAI();
    await this.explode(p.id); if (p.out) return; // 手雷先爆，演出結束才領錢抽牌；炸到自己出局就跳過
    st.truces = st.truces.filter(t => t.a !== p.id); // 停戰到發起者的下回合為止
    st.taunts = st.taunts.filter(t => t.by !== p.id); // 嘲諷也是
    st.bounties = st.bounties.filter(b => { // 懸賞到發起者的下回合還沒人拿就退還
      if (b.by !== p.id) return true;
      p.coins += b.amount; this.emit(`懸賞 ${this.name(b.target)} 沒人領，退還 ${b.amount} 金幣給 ${p.name}`, '🎯');
      return false;
    });
    p.now = p.fx || {}; p.fx = {}; // 繳械、限制、沉默在這一回合生效
    p.curtain = false; p.tank = null; // 黑幕、坦克到自己的下回合為止
    ['insight', 'trick', 'tank', 'charm', 'caution', 'puppet'].forEach(k => delete p.used[k]); // 每輪一次
    p.kingJob = null; p.kingSpent = false; // 魁儡：到自己的下回合為止
    p.used.invited = {}; p.used.bought = {}; p.used.berserk = 0; p.used.worker = 0; p.used.priest = 0;
    p.pieces.forEach(x => x && delete x.spent); // 職業能力每輪一次
    const inc = C.INCOME + (S.hasKing(p) ? C.KING_INCOME : 0) + (S.skillOn(p, 'merchant') ? C.MERCHANT_BONUS : 0) + S.jobs(p, 'clerk') * C.CLERK;
    p.coins += inc;
    this.emit(`輪到 ${p.name}`, '▶', null, 'turn');
    this.emit(`你獲得 ${inc} 金幣`, '💰', [p.id], 'minor');
    this.turnStartEffects(p);
    p.attackMax = C.ATTACKS + (S.skillOn(p, 'assassin') ? 1 : 0) + S.jobs(p, 'warrior'); p.attacksLeft = p.now.disarm || st.round === 1 ? 0 : p.attackMax; // 第一輪禁止攻擊
    if (p.now.disarm) this.emit(`${p.name} 被繳械，這回合不能攻擊`, '🚫');
    if (p.now.silence) this.emit(`${p.name} 被沉默，這回合不能使用手牌`, '🤐');
    if (p.now.limit) this.emit(`${p.name} 被限制，跳過抽牌`, '⛓️');
    else {
      this.drawPhase(p);
    }
    this.io.update && this.io.update();
    await this.wait(1);
    try {
      for (;;) { // 斷線時改由 AI 接手，重新連上後交回玩家
        if (p.ai) { if (await this.aiTurn(p)) break; }
        else { this.handover = false; await this.humanTurn(); if (!this.handover || st.over) break; }
      }
    } finally {
      st.marks = st.marks.filter(m => m.owner !== p.id); // 情報標記只在使用者回合內
      p.now = {};
      this.tellAI(null, { type: 'marksCleared', owner: p.id });
    }
    if (!st.over) this.emit(`${p.name} 結束回合`, '⏹', null, 'minor');
    this.io.update && this.io.update();
  }

  // 回合開始時自動觸發：堅韌、號召
  turnStartEffects(p) {
    const st = this.st;
    p.pieces.forEach(x => x && delete x.fresh); // 新棋子的保護到自己的下回合開始為止
    if (S.skillOn(p, 'tough') && !p.toughShield) { p.toughShield = true; this.emit('堅韌：你的國王獲得 1 個護盾', '🛡️', [p.id], 'minor'); }
    if (S.skillOn(p, 'rally') && S.alive(p) < C.MAX_PIECES) { this.addPiece(p, { king: false, fresh: C.FRESH }); this.emit(`${p.name} 招募了一顆小兵`, '➕'); }
  }
  drawPhase(p) { const got = S.draw(this.st, p, C.DRAW + S.jobs(p, 'thief')); this.emit(`${p.name} 抽了 ${got.length} 張牌`, '🂠'); }
  addPiece(p, obj) { const e = p.pieces.findIndex(x => !x); if (e >= 0) { p.pieces[e] = obj; return e; } p.pieces.push(obj); return p.pieces.length - 1; }

  async aiTurn(p) { // 回傳 false＝玩家回來了，剩下的時間交回給他
    for (let i = 0; i < 60 && !this.st.over; i++) {
      if (!p.ai) return false;
      if (p.out) break;
      const a = AI.nextAction(this, p.id);
      if (!a || a.type === 'end') break;
      if (!(await this.act(p.id, a))) break;
      this.io.update && this.io.update();
      await this.wait(1);
    }
    return true;
  }
  // 連線版：玩家斷線改 AI 代打；重新連上交回
  setAI(pid, level) {
    const p = this.P(pid); if (p.ai) return;
    p.ai = level; this.ai[pid] = this.ai[pid] || AI.init(level);
    if (this.st.turn === pid && this._endTurn) { this.handover = true; if (this.busy) this.timedOut = true; else this.endHumanTurn(); }
  }
  setHuman(pid) { this.P(pid).ai = null; }

  // 真人回合：等 UI 呼叫 humanAct，時間到自動結束
  humanTurn() {
    return new Promise(res => {
      this._endTurn = res; this.timedOut = false;
      this.deadline = this.turnTime ? Date.now() + this.turnTime * 1000 : null;
      if (this.turnTime) this._timer = setTimeout(() => this.timeUp(), this.turnTime * 1000);
      this.io.turnStart && this.io.turnStart(this.st.turn);
    });
  }
  endHumanTurn() {
    clearTimeout(this._timer);
    const r = this._endTurn; this._endTurn = null; this.deadline = null;
    if (r) r();
  }
  async humanAct(a, pid) {
    if (this.busy || this.paused || !this._endTurn || (pid !== undefined && pid !== this.st.turn)) return false;
    if (a.type === 'end') { this.endHumanTurn(); return true; }
    this.busy = true; let ok = false;
    try { ok = await this.act(this.st.turn, a); } catch (e) { if (e !== GAMEOVER) throw e; }
    this.busy = false;
    if (this.st.over || this.timedOut || this.cur.out) this.endHumanTurn();
    this.io.update && this.io.update();
    return ok;
  }

  // ---------- 合法性 ----------
  canAttack(aid, tid) {
    const st = this.st;
    return aid !== tid && !S.allied(st, aid, tid) && !S.truced(st, aid, tid) && S.alive(this.P(tid)) > 0;
  }
  // 嘲諷／通緝：能合法攻擊對象的人，只能攻擊他；同時有好幾個時，後打出的優先（散射、反擊、嫁禍不受限）
  focus(aid) {
    const tt = this.st.taunts.filter(t => (t.target ?? t.by) !== aid && this.canAttack(aid, t.target ?? t.by));
    if (!tt.length) return null;
    const t = tt.reduce((x, y) => ((y.seq || 0) >= (x.seq || 0) ? y : x));
    return t.target ?? t.by;
  }
  attackable(aid, tid) {
    if (!this.canAttack(aid, tid)) return false;
    const f = this.focus(aid);
    return f === null || f === tid;
  }
  price(pid, id) {
    const c = CARD[id], st = this.st;
    if (!c || c.noShop) return null;
    if (st.final && ['truce', 'divide'].includes(id)) return null; // 決戰（只剩兩人）沒有停戰和盟約，商店也不賣
    if (id === 'investigate' && !st.skillsOn) return null;
    return S.skillOn(this.P(pid), 'merchant') ? Math.max(1, c.price - 1) : c.price; // 商人：買價 -1（最低 1）
  }
  sellPrice(card, pid) { // 買價 -1；商店買的牌＝實際付的錢 -1；稅收＝玩家數 -1；商人 +1
    const id = typeof card === 'string' ? card : card.id, c = CARD[id];
    if (!C.SELL || !c || c.noSale || card.copy) return null; // 複製品不能賣
    const base = id === 'tax' ? this.st.players.length : typeof card === 'object' && card.paid != null ? card.paid : c.price;
    return Math.max(0, base - 1) + (pid !== undefined && S.skillOn(this.P(pid), 'merchant') ? 1 : 0);
  }
  upgradePrice(pid) { return C.UPGRADE_BASE + this.P(pid).pieces.filter(x => x && !x.king && x.job).length; } // 5＋場上職業棋子數
  recruitPrice(pid) { const n = S.alive(this.P(pid)); return (C.RECRUIT.find(r => n <= r[0]) || C.RECRUIT[C.RECRUIT.length - 1])[1]; } // 依棋子數（含國王）
  freeSkills() { const u = this.st.players.filter(o => !o.out).map(o => o.skill); return SKILLS.map(s => s.id).filter(id => !u.includes(id)); } // 沒人用的國王技能
  trickCards() { return S.deckCards(this.st.skillsOn).filter(c => c.color === 'red' && c.id !== 'rob').map(c => c.id); } // 狡詐：當下牌組的紅牌
  caution(t) { return S.skillOn(t, 'caution') && !t.used.caution; }
  // 沒用掉的盾兵／法師；魁儡的國王也算一份
  guard(t, job) { return t.pieces.find(x => x && !x.king && x.job === job && !x.spent) || (S.kingAs(t, job) && !t.kingSpent ? { set spent(v) { t.kingSpent = v; } } : null); }
  // 回傳合法目標清單；空陣列＝不能打出（變灰）
  targets(pid, kind, exclUid) {
    const st = this.st, p = this.P(pid);
    const others = S.others(st, pid);
    switch (kind) {
      case 'none': return [{}];
      case 'purify': return p.now && (p.now.disarm || p.now.limit) ? [{}] : [];
      case 'release': return st.taunts.length ? [{}] : [];
      case 'anySlot': return others.flatMap(o => S.pieceSlots(o).map(s => ({ target: o.id, slot: s })));
      case 'attackSlot': return others.filter(o => this.attackable(pid, o.id)).flatMap(o => S.pieceSlots(o).filter(s => !o.pieces[s].fresh).map(s => ({ target: o.id, slot: s })));
      case 'handPlayer': return others.filter(o => o.hand.length > 0).map(o => ({ target: o.id }));
      case 'player': return st.final ? [] : others.filter(o => !S.truced(st, pid, o.id)).map(o => ({ target: o.id }));
      case 'ownGuard': return S.hasKing(p) ? S.guardSlots(p).map(s => ({ slot: s })) : [];
      case 'standGuard': return S.hasKing(p) ? S.guardSlots(p).filter(s => !p.pieces[s].stand).map(s => ({ slot: s })) : [];
      case 'duelPlayer': return p.attacksLeft > 0 ? others.filter(o => this.attackable(pid, o.id)).map(o => ({ target: o.id })) : [];
      case 'roulette': return st.round > 1 && others.length ? [{}] : [];
      case 'grenade': return st.round > 1 && p.attacksLeft > 0 && others.length ? [{}] : [];
      case 'bomber': return st.round > 1 && p.attacksLeft > 0 && S.guardSlots(p).length ? others.filter(o => this.attackable(pid, o.id)).flatMap(o => S.pieceSlots(o).map(s => ({ target: o.id, slot: s }))) : [];
      case 'convertSlot': return S.alive(p) < C.MAX_PIECES ? others.filter(o => S.alive(o) >= 2).flatMap(o => S.pieceSlots(o).filter(s => !o.pieces[s].fresh).map(s => ({ target: o.id, slot: s }))) : [];
      case 'other': return others.map(o => ({ target: o.id }));
      case 'allied': return others.filter(o => S.allyOf(st, o.id).some(x => x !== pid)).map(o => ({ target: o.id }));
      case 'decoyGuard': return S.guardSlots(p).filter(s => !p.pieces[s].decoy).map(s => ({ slot: s }));
      case 'shufflePlayer': return others.filter(o => S.alive(o) >= 2).map(o => ({ target: o.id }));
      case 'bounty': return p.coins >= 1 ? others.map(o => ({ target: o.id })) : [];
      case 'slotNo': {
        if (p.attacksLeft <= 0) return [];
        const max = Math.max(...others.map(o => o.pieces.length));
        const r = [];
        for (let s = 0; s < max; s++) if (others.some(o => this.canAttack(pid, o.id) && o.pieces[s])) r.push({ slot: s });
        return r;
      }
      default: return [];
    }
  }
  cardTargets(pid, uid) {
    const p = this.P(pid), c = p.hand.find(x => x.uid === uid);
    if (!c) return [];
    if (p.now && p.now.silence) return []; // 沉默：不能使用手牌
    return this.idTargets(pid, c.id, 1);
  }
  idTargets(pid, id, own) { // own＝這張牌本身在手上（狡詐當成紅牌時是 0）
    const p = this.P(pid), d = CARD[id];
    if (d.target === 'respond') return [];
    if (id === 'replace') return p.hand.length >= 1 + own ? [{}] : [];
    if (id === 'wind') return this.st.players.some(o => o.hand.length > (o.id === pid ? own : 0)) ? [{}] : [];
    return this.targets(pid, d.target);
  }
  skillTargets(pid) {
    const p = this.P(pid), sk = SKILL[p.skill];
    if (!sk || !sk.active || !S.hasKing(p)) return [];
    if (sk.once && p.used[p.skill]) return [];
    switch (p.skill) {
      case 'tank': return [{}];
      case 'puppet': return JOBS.map(j => ({ job: j.id }));
      case 'berserk': return (p.used.berserk || 0) >= C.BERSERK_MAX || (p.now && p.now.disarm) || this.st.round === 1 ? [] : p.hand.filter(c => CARD[c.id].color === 'red').map(c => ({ uid: c.uid }));
      case 'trick': return this.trickCards().flatMap(id => this.idTargets(pid, id, 0).map(t => ({ ...t, as: id })));
    }
    return this.targets(pid, sk.target);
  }
  match(list, a) { return list.some(t => Object.keys(t).every(k => t[k] === a[k])); }

  // 不能做的原因（給介面顯示）
  whyNot(pid, a) {
    const st = this.st, p = this.P(pid);
    if (st.over) return '遊戲已經結束';
    if (st.turn !== pid) return '還沒輪到你';
    switch (a.type) {
      case 'attack': {
        if (st.round === 1) return '第一輪不能攻擊，大家先布局';
        if (p.now && p.now.disarm) return '你被繳械，這回合不能攻擊';
        if (this.P(a.target).pieces[a.slot]?.fresh) return '新棋子保護中，到他的下回合前不能攻擊';
        if (p.attacksLeft <= 0) return '本回合攻擊次數已用完';
        if (S.allied(st, pid, a.target)) return '盟友之間不能互相攻擊';
        if (S.truced(st, pid, a.target)) return '你們停戰中，不能互相攻擊';
        if (!this.attackable(pid, a.target)) return `有人嘲諷或通緝，只能攻擊 ${this.name(this.focus(pid))}`;
        if (!this.P(a.target).pieces[a.slot]) return '這個位置沒有棋子';
        break;
      }
      case 'play': if (p.now && p.now.silence) return '你被沉默，這回合不能使用手牌'; { const c = p.hand.find(x => x.uid === a.uid); if (c && CARD[c.id].color === 'black') return st.round === 1 ? '第一輪不能使用' : p.now && p.now.disarm ? '你被繳械，不能使用' : p.attacksLeft <= 0 ? '本回合攻擊次數已用完' : c.id === 'bomber' && !S.guardSlots(p).length ? '你沒有小兵可以犧牲' : '沒有可以選的對手（盟友、停戰的人不能選）'; if (c && c.id === 'truce' && st.final) return '只剩兩人決戰，不能停戰'; if (c && c.id === 'purify') return '你現在沒有被繳械或限制'; if (c && c.id === 'release') return '現在沒有通緝或嘲諷'; } return '目前沒有合法目標';
      case 'skill': {
        const sk = SKILL[p.skill];
        if (!S.hasKing(p)) return '你的國王不在，不能用國王技能';
        if (sk && sk.once && p.used[p.skill]) return '這個技能本輪已經用過了';
        if (p.skill === 'berserk') return st.round === 1 ? '第一輪不能攻擊' : p.now && p.now.disarm ? '你被繳械，不能攻擊' : '手上沒有紅色牌';
        return '這個技能本輪已經用過，或目前沒有合法目標';
      }
      case 'revive': if (p.coins < C.REVIVE_COST) return `金幣不足（需要 ${C.REVIVE_COST}）`; break;
      case 'buy': return this.soldOut(p, a.id) ? '這張牌每輪限買 1 張' : '金幣不足，無法購買';
      case 'ally': if (st.final) return '只剩兩人，不能再結盟'; if (this.P(a.target).out) return '對方是幽靈，不能結盟';
      case 'recruit': return S.alive(p) >= C.MAX_PIECES ? `棋子已經 ${C.MAX_PIECES} 顆` : `金幣不足（需要 ${this.recruitPrice(pid)}）`; if (p.coins < C.ALLY_COST) return `金幣不足（需要 ${C.ALLY_COST}）`; if (p.used.invited?.[a.target]) return '這回合已經邀請過他了'; return '你或對方已經有盟友';
      case 'break': if (p.coins < C.BREAK_COST) return `金幣不足（需要 ${C.BREAK_COST}）`; break;
      case 'upgrade': { const x = p.pieces[a.slot]; if (!x) return '這個位置沒有棋子'; if (x.king) return '國王不能升級'; if (x.job) return '這顆已經有職業了'; if (JOB[a.job] && S.jobCount(p, a.job) >= C.JOB_MAX) return `同職業最多 ${C.JOB_MAX} 顆`; return `金幣不足（需要 ${this.upgradePrice(pid)}）`; }
      case 'raise': return !S.jobs(p, 'priest') ? '沒有祭司' : S.jobs(p, 'priest') <= (p.used.priest || 0) ? '祭司本輪已經用過了' : !p.grave.length ? '沒有陣亡的棋子' : `棋子已經 ${C.RAISE_MAX} 顆`;
      case 'copy': { const c = p.hand.find(x => x.uid === a.uid); return c && !copyable(CARD[c.id]) ? '這張牌不能複製（只有標「可複製」的牌可以）' : !S.jobs(p, 'worker') ? '沒有工人' : '工人本輪已經用過了'; }
      case 'sellPiece': return p.pieces[a.slot]?.king ? '國王不能賣' : '不能賣掉最後一顆棋子';
      case 'swapSkill': return !S.hasKing(p) ? '國王活著才能換技能' : p.coins < C.SWAP_SKILL ? `金幣不足（需要 ${C.SWAP_SKILL}）` : '沒有其他技能可以換';
    }
    return '現在不能這樣做';
  }

  legal(pid, a) {
    const st = this.st, p = this.P(pid);
    if (st.over || st.turn !== pid) return false;
    switch (a.type) {
      case 'attack': return p.attacksLeft > 0 && this.attackable(pid, a.target) && !!(this.P(a.target).pieces[a.slot]) && !this.P(a.target).pieces[a.slot].fresh;
      case 'recruit': return S.alive(p) < C.MAX_PIECES && p.coins >= this.recruitPrice(pid);
      case 'play': return this.match(this.cardTargets(pid, a.uid), a) && this.playExtra(p, a, p.hand.find(x => x.uid === a.uid).id);
      case 'buy': { const pr = this.price(pid, a.id); return pr !== null && p.coins >= pr && !this.soldOut(p, a.id); }
      case 'skill': return this.match(this.skillTargets(pid), a) && (p.skill !== 'trick' || this.playExtra(p, a, a.as));
      case 'sell': { const c = p.hand.find(x => x.uid === a.uid); return !!c && this.sellPrice(c, pid) !== null; }
      case 'upgrade': { const x = p.pieces[a.slot]; return C.UPGRADE && !!x && !x.king && !x.job && !!JOB[a.job] && S.jobCount(p, a.job) < C.JOB_MAX && p.coins >= this.upgradePrice(pid); }
      case 'raise': return S.jobs(p, 'priest') > (p.used.priest || 0) && !!p.grave[a.i] && S.alive(p) < C.RAISE_MAX;
      case 'copy': { const c = p.hand.find(x => x.uid === a.uid); return !!c && copyable(CARD[c.id]) && S.jobs(p, 'worker') > (p.used.worker || 0); }
      case 'sellPiece': return !!p.pieces[a.slot] && !p.pieces[a.slot].king && S.alive(p) > 1;
      case 'swapSkill': return st.skillsOn && S.hasKing(p) && p.coins >= C.SWAP_SKILL && this.freeSkills().length > 0;
      case 'revive': return !S.hasKing(p) && p.coins >= C.REVIVE_COST && !!(p.pieces[a.slot]);
      case 'ally': return !st.final && a.target !== pid && !p.out && !this.P(a.target).out && !S.allyOf(st, pid).length && !S.allyOf(st, a.target).length && p.coins >= C.ALLY_COST && !p.used.invited?.[a.target];
      case 'break': return S.allied(st, pid, a.target) && p.coins >= C.BREAK_COST;
    }
    return false;
  }

  soldOut(p, id) { const n = CARD[id] && CARD[id].limit; return !!n && ((p.used.bought || {})[id] || 0) >= n; } // 每輪限購
  playExtra(p, a, id) { // 懸賞金額、替換選的牌、自殺客犧牲的小兵
    const c = { id };
    if (id === 'bomber') return S.guardSlots(p).includes(a.own);
    if (c.id === 'bounty') return Number.isInteger(a.amount) && a.amount >= 1 && a.amount <= p.coins;
    if (c.id === 'replace') return Array.isArray(a.uids) && a.uids.length > 0 && new Set(a.uids).size === a.uids.length && a.uids.every(u => u !== a.uid && p.hand.some(x => x.uid === u));
    return true;
  }

  // ---------- 行動 ----------
  async act(pid, a) {
    if (!this.legal(pid, a)) return false;
    const st = this.st, p = this.P(pid);
    switch (a.type) {
      case 'attack': p.attacksLeft--; await this.attack(pid, a.target, a.slot, pid); break;
      case 'play': await this.play(pid, a); break;
      case 'buy': {
        const pr = this.price(pid, a.id); p.coins -= pr; this.recCard(a.id, 0); this.recCard(a.id, 2); this.rec(pid, 'spend', pr);
        { const nc = S.newCard(a.id, true); nc.paid = pr; p.hand.push(nc); (p.used.bought ||= {})[a.id] = (p.used.bought[a.id] || 0) + 1; }
        this.emit(`${p.name} 從商店買了 1 張牌`, '⚖'); this.tellAI(null, { type: 'spent', by: pid, n: 4, shop: true }); // 大家只知道他買了東西
        this.emit(`你花 ${pr} 金幣買了「${CARD[a.id].name}」`, '⚖', [pid]);
        break;
      }
      case 'skill': await this.useSkill(pid, a); break;
      case 'sell': {
        const c = S.removeCard(p, a.uid), pr = this.sellPrice(c, pid);
        p.coins += pr; S.discard(st, c); this.recCard(c.id, 3); // 商店牌賣掉直接銷毀
        this.emit(`${p.name} 賣了 1 張牌`, '💱');
        this.emit(`你賣掉「${CARD[c.id].name}」，得到 ${pr} 金幣`, '💱', [pid], 'minor');
        break;
      }
      case 'revive': {
        p.coins -= C.REVIVE_COST; this.rec(pid, 'spend', C.REVIVE_COST); Object.assign(p.pieces[a.slot], { king: true, job: undefined, stand: undefined, decoy: undefined });
        this.emit(`你花 ${C.REVIVE_COST} 金幣讓 ${a.slot + 1} 號位成為新國王`, '👑', [pid]);
        break;
      }
      case 'recruit': {
        const pr = this.recruitPrice(pid); p.coins -= pr; this.rec(pid, 'spend', pr); const s = this.addPiece(p, { king: false, fresh: C.FRESH });
        this.emit(`${p.name} 招募了一顆小兵`, '➕'); this.tellAI(null, { type: 'spent', by: pid, n: pr });
        this.emit(`你花 ${pr} 金幣招募了 ${s + 1} 號位`, '➕', [pid], 'minor');
        break;
      }
      case 'upgrade': { // 不公開
        const pr = this.upgradePrice(pid); p.coins -= pr; this.rec(pid, 'spend', pr); p.upgrades++;
        p.pieces[a.slot].job = a.job; delete p.pieces[a.slot].stand;
        this.emit(`你花 ${pr} 金幣把 ${a.slot + 1} 號位升級成${JOB[a.job].name}`, JOB[a.job].icon, [pid]);
        break;
      }
      case 'raise': { // 祭司：選一顆陣亡的棋子復活
        const x = p.grave.splice(a.i, 1)[0], king = !!x.king && !S.hasKing(p); p.used.priest = (p.used.priest || 0) + 1;
        const keep = !king && x.job && S.jobCount(p, x.job) < C.JOB_MAX; // 同職業已滿：復活成普通小兵
        const obj = { king, fresh: C.FRESH }; if (keep) obj.job = x.job;
        const slot = p.pieces[x.slot] ? this.addPiece(p, obj) : ((p.pieces[x.slot] = obj), x.slot);
        this.emit(`${p.name} 復活了一顆棋子`, '✚');
        this.emit(`祭司：${slot + 1} 號位復活（${king ? '國王' : keep ? JOB[x.job].name : '小兵'}）`, '✚', [pid], 'minor');
        break;
      }
      case 'copy': { // 工人：複製自己手上一張牌
        const c = p.hand.find(x => x.uid === a.uid), n = S.newCard(c.id); n.copy = true; p.hand.push(n); p.used.worker = (p.used.worker || 0) + 1;
        this.emit(`${p.name} 複製了 1 張牌`, '🔧');
        this.emit(`工人：複製「${CARD[c.id].name}」，複製品用完就消滅`, '🔧', [pid]);
        break;
      }
      case 'sellPiece': { // 賣掉小兵：不算陣亡，祭司不能復活
        const x = p.pieces[a.slot], pr = x.job ? C.SELL_JOB : C.SELL_PIECE; p.pieces[a.slot] = null; p.coins += pr;
        this.emit(`${p.name} 賣掉了 ${a.slot + 1} 號位的小兵`, '💸');
        this.emit(`你賣掉${x.job ? JOB[x.job].name : '小兵'}，得到 ${pr} 金幣`, '💸', [pid], 'minor');
        this.tellAI(null, { type: 'converted', target: pid, slot: a.slot });
        break;
      }
      case 'swapSkill': { // 換國王技能：從沒人用的技能隨機 3 選 1
        p.coins -= C.SWAP_SKILL; this.rec(pid, 'spend', C.SWAP_SKILL);
        const list = S.shuffle(this.freeSkills()).slice(0, 3);
        let k = await this.ask(pid, { kind: 'swapSkill', options: list }); if (!list.includes(k)) k = S.pick(list);
        p.skill = k; p.toughShield = false; p.kingJob = null; [k, 'berserk'].forEach(x => delete p.used[x]);
        this.emit(`${p.name} 換了國王技能`, '✨');
        this.emit(`你的新國王技能是「${SKILL[k].name}」`, '✨', [pid]);
        break;
      }
      case 'ally': {
        p.used.invited[a.target] = true;
        this.emit(`${p.name} 邀請 ${this.name(a.target)} 結盟`, '🤝');
        await this.wait(0.5);
        const ok = await this.ask(a.target, { kind: 'allyInvite', from: pid });
        if (ok && !S.allyOf(st, pid).length && !S.allyOf(st, a.target).length && p.coins >= C.ALLY_COST) {
          p.coins -= C.ALLY_COST;
          st.alliances.push({ a: pid, b: a.target, color: ALLY_COLORS[st.allyColor++ % ALLY_COLORS.length] });
          this.emit(`${p.name} 和 ${this.name(a.target)} 結盟了`, '🤝'); this.rec(pid, 'ally'); this.rec(a.target, 'ally'); this.show('ally', { a: p.name, b: this.name(a.target) });
          this.tellAI(null, { type: 'alliance' }); this.tellAI(null, { type: 'allied', a: pid, b: a.target });
        } else this.emit(`${this.name(a.target)} 拒絕了結盟`, '✋');
        break;
      }
      case 'break': {
        p.coins -= C.BREAK_COST;
        st.alliances = st.alliances.filter(x => !((x.a === pid && x.b === a.target) || (x.b === pid && x.a === a.target)));
        this.emit(`${p.name} 和 ${this.name(a.target)} 絕交了！`, '💔');
        this.rec(pid, 'brk'); p.broke = { [a.target]: st.turnCount }; this.show('break', { a: p.name, b: this.name(a.target) }); await this.wait(3);
        this.tellAI(null, { type: 'betray', by: pid, victim: a.target });
        break;
      }
    }
    return true;
  }

  async play(pid, a) {
    const st = this.st, p = this.P(pid);
    const card = S.removeCard(p, a.uid); S.discard(st, card);
    const d = CARD[card.id]; this.recCard(d.id, 1); this.rec(pid, 'used');
    const tn = a.target !== undefined && a.target !== pid ? this.name(a.target) : '';
    this.emit(`${p.name} 使用了「${d.name}」${tn ? '，目標 ' + tn : ''}`, ICON.card(d.id), null, 'play');
    await this.wait(0.5);
    await this.resolve(pid, d.id, a);
  }
  // 被動打出一張牌
  spend(p, uid) {
    const c = S.removeCard(p, uid); if (!c) return null;
    S.discard(this.st, c); this.recCard(c.id, 1); this.rec(p.id, 'used');
    return c;
  }
  // 抵抗：被紅色牌指定時（黃色、黑色牌不能抵抗）。法師自動擋；抵抗牌、謹慎（沉默還能用淨化）跳視窗問
  async resisted(pid, tid, id) {
    const t = this.P(tid), mg = this.guard(t, 'mage');
    if (mg) { mg.spent = true; this.resistMsg(pid, t, id, '抵抗', '法師幫你抵抗了這張牌'); return true; }
    const opts = t.hand.filter(c => c.id === 'resist' || (id === 'silence' && c.id === 'purify')).map(c => ({ ...c }));
    if (this.caution(t)) opts.push({ uid: 'caution', id: 'resist', virtual: true });
    if (!opts.length) return false;
    const uid = await this.ask(tid, { kind: 'resist', by: pid, card: id, options: opts });
    const c = opts.find(x => x.uid === uid); if (!c) return false;
    if (c.virtual) t.used.caution = true; else if (!this.spend(t, c.uid)) return false;
    if (c.id === 'purify') t.fx = {}; // 淨化：順便消除其他負面效果
    this.resistMsg(pid, t, id, CARD[c.id].name, c.virtual ? '謹慎幫你擋下了這張牌' : `你打出「${CARD[c.id].name}」`);
    return true;
  }
  async resolve(pid, id, a) {
    const st = this.st, p = this.P(pid), d = CARD[id];
    if (d.color === 'red' && a.target !== undefined && a.target !== pid) { const res = await this.resisted(pid, a.target, id); this.tellAI(null, { type: 'red', by: pid, target: a.target, card: id, res }); if (res) return; }
    switch (d.id) {
      case 'coin': p.coins += C.COIN_CARD; break;
      case 'peek': await this.inspect(pid, a.target, a.slot, false); break;
      case 'reveal': await this.inspect(pid, a.target, a.slot, true); break;
      case 'swap': this.swapKing(p, a.slot); this.tellAI(null, { type: 'moved', target: pid }); break;
      case 'steal': {
        const t = this.P(a.target), c = t.hand.splice(Math.floor(Math.random() * t.hand.length), 1)[0];
        p.hand.push(c);
        this.emit(`你拿到「${CARD[c.id].name}」`, '🫳', [pid]);
        this.emit(`你被拿走「${CARD[c.id].name}」`, '🫳', [a.target]);
        break;
      }
      case 'truce': st.truces.push({ a: pid, b: a.target }); break;
      case 'scatter': {
        p.attacksLeft--;
        for (let i = 1; i < st.players.length; i++) {
          const o = st.players[(pid + i) % st.players.length];
          if (!this.canAttack(pid, o.id)) continue;
          if (o.pieces[a.slot]) await this.attack(pid, o.id, a.slot, pid, true);
          else this.emit(`${o.name} 的 ${a.slot + 1} 號位是空的，打空了`, '💨');
        }
        break;
      }
      case 'wind': this.show('wind'); await this.wait(3); await this.wind(); break;
      case 'curtain': p.curtain = true; this.emit(`${p.name} 拉上黑幕：到他的下回合前，窺探和揭露都只看到全黑`, '🕶️'); break;
      case 'double': p.pieces[a.slot].stand = true; this.emit(`你指定 ${a.slot + 1} 號位當替身`, '🎎', [pid]); break;
      default: await this.playExp(p, d.id, a);
    }
  }

  // ---------- 擴充牌 ----------
  async playExp(p, id, a) {
    const st = this.st, pid = p.id, t = a.target !== undefined ? this.P(a.target) : null;
    const FX = { disarm: '下一回合不能攻擊', limit: '下一回合跳過抽牌', silence: '下一回合不能使用手牌' };
    switch (id) {
      case 'bounty':
        p.coins -= a.amount; st.bounties.push({ by: pid, target: t.id, amount: a.amount });
        this.emit(`${p.name} 懸賞 ${t.name}：${a.amount} 金幣，第一個打掉他棋子的人拿走`, '🎯');
        break;
      case 'intel': // 情報：看目標全部手牌
        this.showHand(pid, t, '🗂');
        break;
      case 'wanted':
        st.taunts.push({ by: pid, target: t.id, seq: ++st.seq });
        this.emit(`${p.name} 通緝 ${t.name}：到 ${p.name} 的下回合前，其他人只能攻擊 ${t.name}`, '📜');
        break;
      case 'duel': await this.duel(pid, t.id); break;
      case 'roulette': await this.roulette(pid); break;
      case 'grenade':
        p.attacksLeft--; st.grenades.push({ by: pid });
        this.emit(`${p.name} 丟出手雷！下次輪到 ${p.name} 時爆炸，誰都有可能`, '💣', null, 'attack');
        break;
      case 'bomber': await this.bomber(pid, t.id, a.slot, a.own); break;
      case 'convert': await this.convert(pid, t.id, a.slot); break;
      case 'investigate': {
        const sk = SKILL[t.skill];
        this.emit(`${t.name} 的國王技能是「${sk ? sk.name : '沒有'}」`, '🔍', [pid]);
        this.tellAI([pid], { type: 'skill', target: t.id, skill: t.skill });
        break;
      }
      case 'disarm': case 'limit': case 'silence':
        t.fx[id] = true; // 重複使用不疊加
        this.emit(`${t.name} ${FX[id]}`, ICON.card(id));
        break;
      case 'taunt': {
        st.taunts = st.taunts.filter(x => !(x.by === pid && (x.target ?? x.by) === pid)); st.taunts.push({ by: pid, target: pid, seq: ++st.seq });
        this.emit(`${p.name} 嘲諷全場：到他的下回合前，其他人只能攻擊他`, '😜');
        break;
      }
      case 'purify': { // 淨化：自己的回合用，立刻補回攻擊次數和跳過的抽牌
        const w = p.now; p.now = {}; p.fx = {};
        this.emit(`${p.name} 消除了自己的負面效果`, '💧');
        if (w.disarm) p.attacksLeft = st.round === 1 ? 0 : p.attackMax;
        if (w.limit) this.drawPhase(p);
        break;
      }
      case 'release':
        st.taunts = []; this.emit('全場的通緝和嘲諷都取消了', '🔓');
        break;
      case 'sabotage': {
        let gone; // 目標自己選 2 張棄掉；不到 2 張就全棄
        if (t.hand.length <= 2) gone = t.hand.splice(0);
        else {
          let u = await this.ask(t.id, { kind: 'sabotage', by: p.id });
          u = [...new Set(Array.isArray(u) ? u : [])].filter(x => t.hand.some(c => c.uid === x)).slice(0, 2);
          while (u.length < 2) u.push(S.pick(t.hand.filter(c => !u.includes(c.uid))).uid);
          gone = u.map(x => S.removeCard(t, x));
        }
        const lost = gone.map(c => { S.discard(st, c); return CARD[c.id].name; });
        this.emit(`${t.name} 被棄掉 ${lost.length} 張手牌`, '🔨');
        this.emit(`你被棄掉：${lost.join('、')}`, '🔨', [t.id]);
        break;
      }
      case 'virus': {
        const n = t.hand.length;
        t.hand.splice(0).forEach(c => S.discard(st, c));
        const got = S.draw(st, t, n);
        this.emit(`${t.name} 棄掉全部 ${n} 張手牌，重抽 ${got.length} 張`, '🃏');
        break;
      }
      case 'rob': {
        const amt = t.coins;
        t.coins -= amt; p.coins += amt;
        this.emit(`${p.name} 搶劫了 ${t.name}`, '💰');
        this.emit(`你搶到 ${amt} 金幣`, '💰', [pid]);
        this.emit(`你被搶走 ${amt} 金幣`, '💰', [t.id]);
        break;
      }
      case 'tax': {
        let sum = 0;
        S.others(st, pid).forEach(o => { if (o.coins > 0) { o.coins--; sum++; this.emit(`你繳了 1 金幣稅給 ${p.name}`, '🧾', [o.id], 'minor'); } });
        p.coins += sum;
        this.emit(`你收到 ${sum} 金幣稅`, '🧾', [pid]);
        break;
      }
      case 'divide': {
        const pair = st.alliances.find(x => x.a === t.id || x.b === t.id);
        st.alliances = st.alliances.filter(x => x !== pair);
        this.emit(`${p.name} 離間了 ${this.name(pair.a)} 和 ${this.name(pair.b)}，盟約解除！`, '💔');
        this.tellAI(null, { type: 'divided' });
        break;
      }
      case 'decoy':
        p.pieces[a.slot].decoy = true;
        this.emit(`你在 ${a.slot + 1} 號位放了誘餌，下次有棋子要被打掉時由它頂替`, '🪆', [pid]);
        break;
      case 'shuffle': {
        const slots = S.pieceSlots(t), objs = S.shuffle(slots.map(s => t.pieces[s]));
        slots.forEach((s, i) => (t.pieces[s] = objs[i]));
        st.marks = st.marks.filter(m => m.target !== t.id); t.exposed = null;
        this.emit(`${t.name} 的棋子被打亂了，大家對他的情報全部失效`, '🔀');
        this.tellAI(null, { type: 'moved', target: t.id });
        break;
      }
      case 'replace': {
        a.uids.forEach(u => S.discard(st, S.removeCard(p, u)));
        const got = S.draw(st, p, a.uids.length);
        this.emit(`${p.name} 替換了 ${a.uids.length} 張手牌`, '♻');
        this.emit(`你換到：${got.map(c => CARD[c.id].name).join('、')}`, '♻', [pid]);
        break;
      }
    }
  }

  showHand(pid, t, icon) { // 看目標全部手牌：只有使用者看得到，另外跳視窗
    const ids = t.hand.map(c => c.id);
    this.emit(`${t.name} 的手牌：${ids.map(id => CARD[id].name).join('、') || '沒有'}`, icon, [pid], 'hand', { ids, who: t.name });
    this.tellAI([pid], { type: 'hand', target: t.id, ids });
  }
  resistMsg(pid, t, id, by, why) { // 對方只看得到是哪種牌擋的，不會知道是法師還是謹慎
    this.emit(`${this.name(pid)} 對 ${t.name} 使用的「${CARD[id].name}」被抵抗`, '✋'); this.tellAI(null, { type: 'resisted', target: t.id });
    this.emit(`${t.name} 用「${by}」擋下了`, '✋', [pid], 'minor');
    this.emit(why, '✋', [t.id], 'minor');
  }
  // 骰骰子：點數由裁判先決定，每個人自己按骰、按送出，全部送出後才一起公布
  async roll(ids, title, sub) {
    const n = Object.fromEntries(ids.map(i => [i, 1 + Math.floor(Math.random() * 6)]));
    await Promise.all(ids.map(i => this.ask(i, { kind: 'dice', n: n[i], title, sub })));
    return n;
  }
  async showDice(title, list) { // list：[{ id, n, note, bad }]
    this.io.fx && this.io.fx({ kind: 'dice', title, list: list.map(x => ({ ...x, name: this.name(x.id) })) });
    this.emit(`${list.map(x => `${this.name(x.id)} ${x.n} 點`).join('、')}`, '🎲');
    await this.wait(6);
  }
  // 自己選要失去的棋子，大家選完才一起倒下；list：[{ id, n }]，擊殺算 credit
  async lose(credit, list) {
    const picks = await Promise.all(list.map(async x => {
      const own = S.pieceSlots(this.P(x.id)), n = Math.min(x.n, own.length);
      let r = !n ? [] : n === own.length ? own : await this.ask(x.id, { kind: 'lose', n });
      r = [...new Set(Array.isArray(r) ? r : [])].filter(s => own.includes(s)).slice(0, n);
      return r.concat(S.shuffle(own.filter(s => !r.includes(s))).slice(0, n - r.length));
    }));
    for (let i = 0; i < list.length; i++) for (const s of picks[i]) await this.destroy(credit, list[i].id, s, credit, true);
    this.checkEnd();
  }
  // 決鬥：各骰一顆，小的失去一半棋子（無條件進位），平手重骰；黑色牌掉棋子都不補抽
  async duel(pid, tid) {
    const p = this.P(pid), t = this.P(tid), vs = `${p.name} 對 ${t.name}`;
    p.attacksLeft--;
    this.emit(`${p.name} 向 ${t.name} 發起決鬥！`, '🤺', null, 'attack'); this.show('duel', { a: p.name, b: t.name }); await this.wait(3);
    let n, title = '🤺 決鬥';
    for (;;) {
      n = await this.roll([pid, tid], title, `${vs}：點數小的人失去一半棋子`);
      if (n[pid] !== n[tid]) break;
      await this.showDice('🤺 平手，重骰！', [pid, tid].map(id => ({ id, n: n[id], note: '平手' })));
      title = '🤺 決鬥：平手重骰';
    }
    const win = n[pid] > n[tid] ? pid : tid, lose = win === pid ? tid : pid; this.rec(win, 'dwin'); this.rec(lose, 'dlose');
    const k = Math.ceil(S.alive(this.P(lose)) / 2);
    await this.showDice(`🤺 ${this.name(win)} 贏了決鬥！`, [pid, tid].map(id => ({ id, n: n[id], bad: id === lose, note: id === win ? '勝' : `失去 ${k} 顆棋子` })));
    this.emit(`${this.name(win)} 贏了決鬥，${this.name(lose)} 失去 ${k} 顆棋子`, '🤺');
    await this.lose(win, [{ id: lose, n: k }]);
  }
  // 死亡輪盤：全部人各骰一顆，比提出者小的各失去一顆
  async roulette(pid) {
    const ids = this.st.players.filter(o => !o.out).map(o => o.id);
    this.show('roulette', { a: this.name(pid) }); await this.wait(3);
    const n = await this.roll(ids, '☠️ 死亡輪盤', `點數比 ${this.name(pid)} 小的人，失去一顆棋子`);
    const bad = ids.filter(i => n[i] < n[pid]); bad.forEach(i => this.rec(i, 'dlose'));
    await this.showDice('☠️ 死亡輪盤', ids.map(id => ({ id, n: n[id], bad: bad.includes(id), note: id === pid ? '提出者' : bad.includes(id) ? '失去 1 顆' : '沒事' })));
    this.emit(bad.length ? `死亡輪盤：${bad.map(i => this.name(i)).join('、')} 各失去一顆棋子` : '死亡輪盤：所有人都沒事', '☠️');
    await this.lose(pid, bad.map(id => ({ id, n: 1 })));
  }
  async boom(d) { this.show('boom', d); await this.hold(); }
  async hold() { if (this.io.fx) await new Promise(r => setTimeout(r, 1600)); await this.wait(1); } // 等演出播完（演出 1.5 秒，不受顯示速度影響）
  // 手雷：輪到丟的人時爆炸，隨機一人的隨機一顆；炸到自己不算擊殺
  async explode(by) {
    const st = this.st;
    while (st.grenades.some(x => x.by === by)) {
      st.grenades.splice(st.grenades.findIndex(x => x.by === by), 1);
      const t = S.pick(st.players.filter(o => !o.out)), slot = S.pick(S.pieceSlots(t));
      this.emit(`${this.name(by)} 的手雷爆炸了，炸到 ${t.name}！`, '💥', null, 'attack');
      await this.boom({ a: `${this.name(by)} 的手雷`, b: t.name });
      this.io.flash && this.io.flash(t.id, slot);
      await this.destroy(by, t.id, slot, by, true);
      await this.hold(); // 不管炸到什麼都等一樣久，才不會洩漏國王倒下
      this.checkEnd();
    }
  }
  // 自殺客：自己的一顆小兵和對方的一顆棋子一起倒下
  async bomber(pid, tid, slot, own) {
    const p = this.P(pid), t = this.P(tid);
    p.attacksLeft--;
    this.emit(`${p.name} 的 ${own + 1} 號位衝向 ${t.name} 的 ${slot + 1} 號位，同歸於盡！`, '🧨', null, 'attack');
    await this.boom({ a: `${p.name} 的自殺客`, b: t.name });
    if (this.io.flash) { this.io.flash(tid, slot); this.io.flash(pid, own); }
    await this.destroy(pid, tid, slot, pid, true);
    await this.destroy(pid, pid, own, pid, true);
    this.checkEnd();
  }
  // 策反：只能策反沒有職業的小兵；國王或有職業的棋子會失敗（使用者看得到是什麼）
  async convert(pid, tid, slot) {
    const st = this.st, p = this.P(pid), t = this.P(tid), x = t.pieces[slot];
    if (!x || S.alive(p) >= C.MAX_PIECES || x.fresh) { this.emit('策反沒有效果', '🧲'); return; }
    if (x.king || x.job) {
      const what = x.king ? '國王' : JOB[x.job].name;
      this.emit(`策反 ${t.name} 的 ${slot + 1} 號位失敗了`, '🧲');
      this.emit(`策反失敗：${t.name} 的 ${slot + 1} 號位是${what}`, x.king ? '👑' : JOB[x.job].icon, [pid]);
      st.marks.push({ owner: pid, target: tid, slot, result: x.king ? 'king' : 'guard', public: false });
      this.tellAI([pid], { type: 'mark', target: tid, slot, result: x.king ? 'king' : 'guard' });
      return;
    }
    t.pieces[slot] = null;
    const ns = this.addPiece(p, { king: false });
    st.marks = st.marks.filter(m => !(m.target === tid && m.slot === slot));
    this.emit(`${p.name} 策反了 ${t.name} 的 ${slot + 1} 號位棋子，它變成 ${p.name} 的 ${ns + 1} 號位！`, '🧲');
    this.tellAI(null, { type: 'converted', target: tid, slot });
    this.io.update && this.io.update();
  }

  swapKing(p, slot) {
    const k = S.kingSlot(p);
    [p.pieces[k], p.pieces[slot]] = [p.pieces[slot], p.pieces[k]]; p.exposed = null;
  }

  async wind() { // 全部手牌傳給順時針下一個人（沒有任何方法可以擋）
    const ps = this.st.players.filter(o => !o.out), hands = ps.map(o => o.hand.splice(0));
    ps.forEach((o, i) => {
      const from = (i + ps.length - 1) % ps.length; o.hand.push(...hands[from]);
      this.emit(`你從 ${ps[from].name} 收到 ${hands[from].length} 張牌`, '🌬️', [o.id]);
    });
    this.emit('所有人把全部手牌傳給順時針的下一個人', '🌬️');
  }

  async useSkill(pid, a) {
    const p = this.P(pid), sk = SKILL[p.skill];
    if (sk.once) p.used[p.skill] = true;
    this.emit(`${p.name} 使用了國王技能：${sk.name}${p.skill === 'trick' ? `（當成「${CARD[a.as].name}」）` : ''}${a.target !== undefined ? '，目標 ' + this.name(a.target) : ''}`, '✨', null, 'play');
    await this.wait(0.5);
    switch (p.skill) {
      case 'puppet': { // 魁儡：國王當一種職業，立刻生效
        p.kingJob = a.job; p.kingSpent = false;
        this.emit(`魁儡：你的國王現在有${JOB[a.job].name}的能力`, JOB[a.job].icon, [pid]);
        if (a.job === 'warrior') { p.attackMax++; if (!p.now.disarm && this.st.round > 1) p.attacksLeft++; }
        if (a.job === 'clerk') p.coins += C.CLERK;
        if (a.job === 'thief') { S.draw(this.st, p, 1); this.emit(`${p.name} 抽了 1 張牌`, '🂠'); }
        break;
      }
      case 'insight': {
        this.showHand(pid, this.P(a.target), '🔮');
        break;
      }
      case 'trick': await this.resolve(pid, a.as, a); break;
      case 'tank': {
        const k = S.kingSlot(p); p.tank = { shields: C.TANK_SHIELDS };
        this.emit(`${p.name} 公開國王在 ${k + 1} 號位，獲得 ${C.TANK_SHIELDS} 次護盾；到他的下回合前，攻擊他都會改打國王`, '🏰');
        this.tellAI(null, { type: 'mark', target: pid, slot: k, result: 'king' });
        break;
      }
      case 'charm': if (!(await this.resisted(pid, a.target, 'convert'))) await this.convert(pid, a.target, a.slot); break;
      case 'berserk': {
        const c = S.removeCard(p, a.uid); S.discard(this.st, c);
        p.used.berserk = (p.used.berserk || 0) + 1; p.attackMax++; p.attacksLeft++;
        this.emit(`${p.name} 棄掉「${CARD[c.id].name}」，多一次攻擊`, '🔥');
        break;
      }
    }
  }

  // ---------- 情報 ----------
  async inspect(pid, tid, slot, pub) {
    const t = this.P(tid), truth = t.pieces[slot].king ? 'king' : 'guard';
    this.emit(`${this.name(pid)} ${pub ? '揭露' : '窺探'}了 ${t.name} 的 ${slot + 1} 號位`, pub ? '📢' : '👀');
    let result = truth;
    if (t.curtain) { // 黑幕：只看到全黑
      result = 'blocked';
    } else {
      const opts = t.hand.filter(c => c.id === 'disguise').map(c => ({ ...c }));
      if (opts.length) {
        const uid = await this.ask(tid, { kind: 'inspectDefend', by: pid, slot, pub, truth, options: opts });
        const c = uid && opts.find(x => x.uid === uid);
        if (c && (c.virtual || t.hand.some(x => x.uid === c.uid))) {
          this.spend(t, c.uid);
          result = OPP[truth];
          this.emit(`你打出「${CARD[c.id].name}」`, ICON.card(c.id), [tid]);
        }
      }
    }
    this.st.marks.push({ owner: pid, target: tid, slot, result, public: pub });
    const txt = { king: '國王', guard: '小兵', blocked: '什麼都看不到' }[result];
    this.emit(`${t.name} 的 ${slot + 1} 號位：${txt}`, ICON.mark(result), pub ? null : [pid]);
    this.tellAI(pub ? null : [pid], { type: 'mark', target: tid, slot, result });
    this.tellAI([tid], { type: 'inspected', slot, result });
  }

  // ---------- 攻擊 ----------
  defendOptions(tid, aid, slot) {
    const t = this.P(tid), st = this.st, r = [];
    const frameTo = st.players.filter(o => o.id !== tid && o.id !== aid && o.pieces[slot]).map(o => o.id);
    for (const c of t.hand) {
      if (c.id === 'shield') r.push(c);
      else if (c.id === 'frame' && frameTo.length) r.push(c);
      else if (c.id === 'counter') r.push(c);
    }
    const cards = r.map(c => ({ ...c }));
    return { cards, frameTo, counterSlots: S.pieceSlots(this.P(aid)) };
  }

  bait(t, slot) { // 誘餌：確定要倒下時，改由誘餌頂替
    const d = t.pieces.findIndex((x, i) => x && x.decoy && i !== slot); if (d < 0) return slot;
    this.emit(`${t.name} 的誘餌頂替了：改由 ${d + 1} 號位倒下`, '🪆'); return d;
  }
  async attack(aid, tid, slot, credit, red = false) { // red：散射（紅色牌），謹慎可以擋
    const t = this.P(tid);
    if (t.tank && S.hasKing(t)) slot = S.kingSlot(t); // 坦克：攻擊強制改打國王
    this.emit(`${this.name(aid)} 攻擊 ${t.name} 的 ${slot + 1} 號位`, '⚔', null, 'attack');
    this.rec(aid, 'atk'); this.rec(tid, 'def'); this.st.stat.vs[aid][tid]++; this.tellAI(null, { type: 'atk', by: aid, target: tid, slot, hand: t.hand.length }); if (this.P(aid).broke?.[tid] === this.st.turnCount) this.rec(aid, 'stab');
    this.io.flash && this.io.flash(tid, slot);
    await this.wait(0.7);
    let blocked = false, frameTo = null, counter = false;
    const pc = t.pieces[slot], sm = this.guard(t, 'shieldman');
    const stand = pc && pc.king ? t.pieces.findIndex(x => x && !x.king && x.stand) : -1;
    // 所有擋下攻擊的方式，公開訊息一律是「攻擊被阻擋」；是什麼擋的只有被攻擊的人知道
    const blk = (why, to = [tid], ally) => { blocked = true; this.rec(tid, 'blk'); this.rec(aid, 'blocked'); this.tellAI(null, { type: 'blocked', target: tid, slot, by: aid, ally }); this.emit(`${this.name(aid)} 對 ${t.name} 的攻擊被阻擋`, '🛡️'); this.emit(`${t.name} 用「護盾」擋下了`, '🛡️', [aid], 'minor'); this.emit(why, '🛡️', to, 'minor'); };
    if (pc && pc.fresh) blk('新棋子保護中');
    else if (pc && pc.king && t.tank && t.tank.shields > 0) { t.tank.shields--; blk(`坦克護盾擋下（剩 ${t.tank.shields} 次）`); }
    else if (pc && pc.king && t.toughShield) { t.toughShield = false; blk('堅韌的護盾擋下了攻擊'); }
    else if (stand >= 0) {
      delete t.pieces[stand].stand; [t.pieces[stand], t.pieces[slot]] = [t.pieces[slot], t.pieces[stand]]; t.exposed = null;
      blk(`替身生效：國王移到 ${stand + 1} 號位`);
    } else if (sm) { sm.spent = true; blk('盾兵擋下了攻擊'); }
    else {
      const o = this.defendOptions(tid, aid, slot); if (red && this.caution(t)) o.cards.push({ uid: 'caution', id: 'shield', virtual: true });
      let used = null;
      if (o.cards.length) {
        const r = await this.ask(tid, { kind: 'defend', attacker: aid, slot, ...o });
        const c = r && o.cards.find(x => x.uid === r.uid);
        if (c && (c.id !== 'frame' || o.frameTo.includes(r.frameTo)) && (c.id !== 'counter' || o.counterSlots.includes(r.counterSlot))) used = { c, r };
      }
      if (used) {
        const { c, r } = used;
        if (c.virtual) t.used.caution = true; else this.spend(t, c.uid);
        if (c.id === 'shield') blk(c.virtual ? '謹慎幫你擋下了散射' : '你打出「護盾」');
        else if (c.id === 'frame') { frameTo = r.frameTo; this.emit(`${t.name} 打出「嫁禍」，把攻擊轉給 ${this.name(frameTo)}`, '🎭'); }
        else if (c.id === 'counter') { counter = r.counterSlot; this.emit(`${t.name} 準備「反擊」`, '↩️'); }
      } else {
        // 被攻擊的人沒用，才問盟友；整次攻擊最多 1 張
        for (const al of S.allyOf(this.st, tid)) {
          const ap = this.P(al), sh = ap.hand.find(c => c.id === 'shield');
          if (!sh || al === aid) continue;
          const ok = await this.ask(al, { kind: 'allyDefend', attacker: aid, victim: tid, slot });
          if (ok && ap.hand.includes(sh)) {
            this.spend(ap, sh.uid);
            blk(`${ap.name} 替盟友 ${t.name} 打出「護盾」`, [tid, al], al);
            break;
          }
        }
      }
    }
    const hit = !blocked && frameTo === null;
    if (hit) await this.destroy(aid, tid, this.bait(t, slot), credit);
    this.compensate(tid, hit);
    if (frameTo !== null) { await this.wait(0.5); await this.attack(aid, frameTo, slot, credit); }
    if (counter !== false && this.P(aid).pieces[counter]) {
      await this.wait(0.5);
      this.emit(`${t.name} 反擊 ${this.name(aid)}`, '↩️');
      await this.attack(tid, aid, counter, tid);
    }
  }

  compensate(tid, hit) { // 掉了棋子才補抽
    if (!hit && !C.COMP_BLOCKED) return;
    const got = S.draw(this.st, this.P(tid), 1);
    if (got.length) this.emit(`${this.name(tid)} 受擊補抽 1 張`, '🂠', null, 'minor');
  }

  async destroy(aid, tid, slot, credit, hold) { // hold：好幾顆一起倒下時，最後才檢查結束
    const t = this.P(tid), piece = t.pieces[slot];
    t.pieces[slot] = null;
    t.grave.push({ slot, job: piece.job || null, king: !!piece.king }); // 祭司復活用
    const self = credit === tid; // 手雷炸到自己、自殺客犧牲的小兵：不算擊殺，也不領懸賞
    if (!self) { this.P(credit).kills++; this.rec(credit, 'kill'); }
    this.rec(tid, 'lost'); this.tellAI(null, { type: 'kill', by: self ? null : credit, target: tid, slot });
    if (!self && !this.P(credit).out) { const n = piece.king ? C.KING_COIN : C.KILL_COIN; this.P(credit).coins += n; this.emit(`你打掉${piece.king ? '國王' : '小兵'}，獲得 ${n} 金幣`, '💰', [credit], 'minor'); } // 金額只有自己看得到，不洩漏國王死活
    if (piece.king) { if (credit !== tid) this.rec(credit, 'kings'); this.show('kingdown', { b: t.name, victim: tid, to: [...new Set([aid, tid])] }); } // 國王死活只有當事人知道
    const bs = this.st.bounties.filter(b => b.target === tid);
    if (bs.length && !self && !this.P(credit).out) {
      const sum = bs.reduce((x, b) => x + b.amount, 0);
      this.P(credit).coins += sum; this.st.bounties = this.st.bounties.filter(b => b.target !== tid);
      this.emit(`${this.name(credit)} 領走懸賞 ${sum} 金幣`, '🎯');
    }
    this.emit(`${t.name} 的 ${slot + 1} 號位棋子被打掉了`, '💀', null, 'kill');
    const who = [...new Set([aid, tid])];
    this.emit(`被打掉的是${piece.king ? '國王！' : '小兵'}`, piece.king ? '👑' : '✖', who);
    this.tellAI(who, { type: 'killed', target: tid, slot, king: piece.king });
    if (piece.king && t.skill === 'tough' && credit !== tid) { // 堅韌：公開兇手的國王位置，直到他移動
      const k = this.P(credit), s = S.kingSlot(k);
      if (s >= 0) { k.exposed = s; this.emit(`${t.name} 的國王倒下前，揭露了兇手：${k.name} 的國王在 ${s + 1} 號位！`, '👑'); }
    }
    this.io.update && this.io.update();
    if (!hold) this.checkEnd();
  }

  // ---------- 結束與計分 ----------
  checkEnd() {
    const st = this.st;
    if (st.over) return;
    const dead = st.players.filter(p => !p.out && S.alive(p) === 0);
    if (!dead.length) return;
    if (st.mode === 'surv') return this.survEnd(dead);
    st.over = true;
    const scores = st.players.map(p => ({ id: p.id, name: p.name, kills: p.kills, alive: S.alive(p), king: S.hasKing(p), score: S.scoreOf(p), out: S.alive(p) === 0 }));
    const top = Math.max(...scores.map(s => s.score));
    let w = scores.filter(s => s.score === top);
    if (w.length > 1) { const k = w.filter(s => s.king); if (k.length === 1) w = k; }
    st.result = { scores, winners: w.map(s => s.id), draw: w.length > 1 };
    const out = scores.filter(s => s.out).map(s => s.name).join('、');
    this.emit(`${out} 被淘汰，遊戲結束！`, '🏁', null, 'turn'); this.show('out', { a: out });
    this.finish();
    if (this._endTurn) this.endHumanTurn();
    throw GAMEOVER;
  }

  // 輪數上限：直接結束。淘汰模式比分數；生存模式比存活棋子數，同數比擊殺
  timeEnd() {
    const st = this.st;
    st.over = true;
    if (st.mode === 'surv') {
      const left = st.players.filter(p => !p.out), key = p => S.alive(p) * 1000 + p.kills;
      left.sort((a, b) => key(b) - key(a)).forEach((p, i, arr) => { p.place = i && key(p) === key(arr[i - 1]) ? arr[i - 1].place : i + 1; });
      const w = left.filter(p => p.place === 1);
      const scores = st.players.map(p => ({ id: p.id, name: p.name, kills: p.kills, alive: S.alive(p), king: S.hasKing(p), place: p.place, out: !!p.out }));
      st.result = { scores, winners: w.map(p => p.id), draw: w.length > 1, mode: 'surv', timeUp: true };
    } else {
      const scores = st.players.map(p => ({ id: p.id, name: p.name, kills: p.kills, alive: S.alive(p), king: S.hasKing(p), score: S.scoreOf(p), out: false }));
      const top = Math.max(...scores.map(s => s.score));
      let w = scores.filter(s => s.score === top);
      if (w.length > 1) { const k = w.filter(s => s.king); if (k.length === 1) w = k; }
      st.result = { scores, winners: w.map(s => s.id), draw: w.length > 1, timeUp: true };
    }
    this.emit(`${this.maxRounds()} 輪打完，遊戲結束！`, '⏰', null, 'turn');
    this.finish();
    throw GAMEOVER;
  }

  // ---------- 生存模式（D3） ----------
  survEnd(dead) {
    const st = this.st, place = st.players.filter(p => !p.out).length; // 同時淘汰的人名次相同
    dead.forEach(p => this.eliminate(p, place));
    const left = st.players.filter(p => !p.out);
    if (left.length <= 1) {
      st.over = true;
      const w = left.length ? left : dead; if (left.length) left[0].place = 1;
      const scores = st.players.map(p => ({ id: p.id, name: p.name, kills: p.kills, alive: S.alive(p), king: S.hasKing(p), place: p.place || 1, out: !!p.out }));
      st.result = { scores, winners: w.map(p => p.id), draw: w.length > 1, mode: 'surv' };
      this.emit(w.length > 1 ? `${w.map(p => p.name).join('、')} 同時被淘汰，平局！` : `${w[0].name} 活到最後，獲勝！`, '🏆', null, 'turn');
      this.finish();
      if (this._endTurn) this.endHumanTurn();
      throw GAMEOVER;
    }
    if (left.length === 2 && !st.final) { // 只剩兩人：解除盟約和停戰，不能再結盟
      st.final = true; st.alliances = []; st.truces = [];
      this.emit('只剩兩人：盟約和停戰全部解除，之後不能再結盟', '⚔', null, 'turn');
      this.tellAI(null, { type: 'divided' });
    }
    if (dead.includes(this.cur) && this._endTurn && !this.busy) this.endHumanTurn();
    this.io.update && this.io.update();
  }
  eliminate(p, place) {
    const st = this.st;
    this.show('out', { a: p.name }); p.out = true; p.place = place; p.coins = 0; p.tank = null; p.curtain = false;
    p.hand.splice(0).forEach(c => S.discard(st, c));
    st.alliances = st.alliances.filter(x => x.a !== p.id && x.b !== p.id);
    st.truces = st.truces.filter(x => x.a !== p.id && x.b !== p.id);
    st.taunts = st.taunts.filter(x => x.by !== p.id && (x.target ?? x.by) !== p.id);
    st.bounties = st.bounties.filter(b => { if (b.target === p.id && b.by !== p.id && !this.P(b.by).out) this.P(b.by).coins += b.amount; return b.target !== p.id && b.by !== p.id; });
    st.marks = st.marks.filter(m => m.target !== p.id);
    this.emit(`${p.name} 被淘汰了，變成幽靈 👻（第 ${place} 名）`, '👻', null, 'kill');
  }
  // 幽靈技能：調皮（棋子變樣子）、怨念（一張手牌空白 5 秒）、搗蛋（丟東西），每輪各一次，不影響規則
  ghostLegal(pid, a) {
    const st = this.st, p = this.P(pid);
    if (st.over || st.mode !== 'surv' || !p.out || p.ghost[a.type] === st.round) return false;
    const t = a.target !== undefined ? this.P(a.target) : null;
    switch (a.type) {
      case 'prank': return !!t && !t.out && !!t.pieces[a.slot] && SKINS.some(s => s[0] === a.skin);
      case 'curse': return st.players.some(o => !o.out && o.hand.length);
      case 'trash': return !!t && !t.out && TRASH.some(s => s[0] === a.item);
    }
    return false;
  }
  ghostAct(pid, a) {
    if (!this.ghostLegal(pid, a)) return false;
    const st = this.st, p = this.P(pid), t = a.target !== undefined ? this.P(a.target) : null;
    p.ghost[a.type] = st.round;
    if (a.type === 'prank') {
      const s = SKINS.find(s => s[0] === a.skin); t.pieces[a.slot].skin = a.skin;
      this.emit(`👻 ${p.name} 把 ${t.name} 的 ${a.slot + 1} 號位變成了${s[2]}`, s[1]);
    } else if (a.type === 'curse') {
      const o = S.pick(st.players.filter(o => !o.out && o.hand.length)), c = S.pick(o.hand);
      this.emit(`👻 ${p.name} 的怨念附在 ${o.name} 的一張手牌上`, '👻');
      this.io.fx && this.io.fx({ kind: 'curse', pid: o.id, uid: c.uid });
    } else {
      const s = TRASH.find(s => s[0] === a.item);
      this.emit(`👻 ${p.name} 對 ${t.name} 丟了${s[2]}！`, s[1]);
      this.io.fx && this.io.fx({ kind: 'trash', pid: t.id, icon: s[1] });
    }
    this.io.update && this.io.update();
    return true;
  }
  ghostAI() { // AI 幽靈：每輪隨機用技能
    const st = this.st; if (st.mode !== 'surv') return;
    for (const p of st.players.filter(p => p.out && p.ai)) {
      if (!AI.rnd(0.25)) continue;
      const live = st.players.filter(o => !o.out), t = S.pick(live);
      const type = S.pick(['prank', 'curse', 'trash']), slots = S.pieceSlots(t);
      const a = type === 'prank' ? { type, target: t.id, slot: S.pick(slots), skin: S.pick(SKINS)[0] } : type === 'trash' ? { type, target: t.id, item: S.pick(TRASH)[0] } : { type };
      this.ghostAct(p.id, a);
    }
  }
}
