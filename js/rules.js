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
  get cur() { return this.st.players[this.st.turn]; }
  name(id) { return this.P(id).name; }

  // ---------- 訊息 ----------
  emit(text, icon = '', to = null, kind = 'info') {
    const ev = { text, icon, to, kind, t: this.st.turnCount };
    this.st.log.push(ev);
    this.io.emit && this.io.emit(ev);
  }
  async wait(u = 1) {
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
    return this.io.ask ? this.io.ask(pid, req) : null;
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
        st.turn = (st.turn + 1) % st.players.length;
        if (st.turn === 0) st.round++;
        if (st.turnCount > 1500) { st.stuck = true; break; }
      }
    } catch (e) { if (e !== GAMEOVER) throw e; }
    return st.result;
  }

  async playTurn() {
    const st = this.st, p = this.cur;
    st.turnCount++;
    st.truces = st.truces.filter(t => t.a !== p.id); // 停戰到發起者的下回合為止
    st.taunts = st.taunts.filter(t => t.by !== p.id); // 嘲諷也是
    st.bounties = st.bounties.filter(b => { // 懸賞到發起者的下回合還沒人拿就退還
      if (b.by !== p.id) return true;
      p.coins += b.amount; this.emit(`懸賞 ${this.name(b.target)} 沒人領，退還 ${b.amount} 金幣給 ${p.name}`, '🎯');
      return false;
    });
    p.now = p.fx || {}; p.fx = {}; // 繳械、限制、沉默在這一回合生效
    ['phantom', 'insight', 'trick'].forEach(k => delete p.used[k]); // 每輪一次
    p.used.invited = {};
    const inc = C.INCOME + (S.hasKing(p) ? C.KING_INCOME : 0) + (S.skillOn(p, 'merchant') ? C.MERCHANT_BONUS : 0);
    p.coins += inc;
    this.emit(`輪到 ${p.name}`, '▶', null, 'turn');
    this.emit(`你獲得 ${inc} 金幣`, '💰', [p.id], 'minor');
    if (S.skillOn(p, 'tough') && !p.toughShield) { p.toughShield = true; this.emit(`${p.name} 的棋子套上了護盾`, '🛡'); }
    p.attackMax = C.ATTACKS; p.attacksLeft = p.now.disarm ? 0 : C.ATTACKS;
    if (p.now.disarm) this.emit(`${p.name} 被繳械，這回合不能攻擊`, '🚫');
    if (p.now.silence) this.emit(`${p.name} 被沉默，這回合不能使用手牌`, '🤐');
    if (p.now.limit) this.emit(`${p.name} 被限制，跳過抽牌`, '⛓');
    else {
      const n = C.DRAW + (S.skillOn(p, 'caution') ? 1 : 0);
      const got = S.draw(st, p, n);
      this.emit(`${p.name} 抽了 ${got.length} 張牌`, '🂠');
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

  async aiTurn(p) { // 回傳 false＝玩家回來了，剩下的時間交回給他
    for (let i = 0; i < 60 && !this.st.over; i++) {
      if (!p.ai) return false;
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
    if (this.st.over || this.timedOut) this.endHumanTurn();
    this.io.update && this.io.update();
    return ok;
  }

  // ---------- 合法性 ----------
  canAttack(aid, tid) {
    const st = this.st;
    return aid !== tid && !S.allied(st, aid, tid) && !S.truced(st, aid, tid) && S.alive(this.P(tid)) > 0;
  }
  // 嘲諷：能合法攻擊嘲諷者的人，只能攻擊嘲諷者（散射、反擊、嫁禍、自爆不受限）
  attackable(aid, tid) {
    if (!this.canAttack(aid, tid)) return false;
    const tt = this.st.taunts.map(t => t.by).filter(b => b !== aid && this.canAttack(aid, b));
    return !tt.length || tt.includes(tid);
  }
  price(pid, id) {
    const c = CARD[id], st = this.st;
    if (!c || c.noSale || !(c.basic || (st.full && c.exp))) return null;
    if (id === 'investigate' && !st.skillsOn) return null;
    if (id === 'recruit' && S.skillOn(this.P(pid), 'rally')) return 2; // 號召：招募只要 2 金幣
    return c.price;
  }
  sellPrice(card) { // 買價 -1；商店買的牌＝實際付的錢 -1（防止號召刷錢）
    const id = typeof card === 'string' ? card : card.id, c = CARD[id];
    if (!c || c.noSale) return null;
    const base = typeof card === 'object' && card.paid != null ? card.paid : c.price;
    return Math.max(0, base - 1);
  }
  // 回傳合法目標清單；空陣列＝不能打出（變灰）
  targets(pid, kind, exclUid) {
    const st = this.st, p = this.P(pid);
    const others = S.others(st, pid);
    switch (kind) {
      case 'none': return [{}];
      case 'anySlot': return others.flatMap(o => S.pieceSlots(o).map(s => ({ target: o.id, slot: s })));
      case 'attackSlot': return others.filter(o => this.attackable(pid, o.id)).flatMap(o => S.pieceSlots(o).map(s => ({ target: o.id, slot: s })));
      case 'handPlayer': return others.filter(o => o.hand.length > 0).map(o => ({ target: o.id }));
      case 'player': return others.filter(o => !S.truced(st, pid, o.id)).map(o => ({ target: o.id }));
      case 'bombSlot': return others.filter(o => this.canAttack(pid, o.id)).flatMap(o => S.pieceSlots(o).map(s => ({ target: o.id, slot: s })));
      case 'ownGuard': return S.hasKing(p) ? S.guardSlots(p).map(s => ({ slot: s })) : [];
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
    const d = CARD[c.id];
    if (p.now && p.now.silence) return []; // 沉默：不能使用手牌
    if (d.id === 'replace') return p.hand.length >= 2 ? [{}] : [];
    if (d.id === 'recruit') return S.alive(p) < C.MAX_PIECES ? [{}] : [];
    if (d.id === 'wind') return this.st.players.some(o => o.hand.length > (o.id === pid ? 1 : 0)) ? [{}] : [];
    return this.targets(pid, d.target);
  }
  skillTargets(pid) {
    const p = this.P(pid), sk = SKILL[p.skill];
    if (!sk || !sk.active || !S.hasKing(p)) return [];
    if (sk.once && p.used[p.skill]) return [];
    if (p.skill === 'assassin') return p.now && p.now.disarm ? [] : [{}];
    if (p.skill === 'bomb') return this.targets(pid, 'bombSlot');
    return this.targets(pid, sk.target);
  }
  match(list, a) { return list.some(t => (t.target === undefined || t.target === a.target) && (t.slot === undefined || t.slot === a.slot)); }

  // 不能做的原因（給介面顯示）
  whyNot(pid, a) {
    const st = this.st, p = this.P(pid);
    if (st.over) return '遊戲已經結束';
    if (st.turn !== pid) return '還沒輪到你';
    switch (a.type) {
      case 'attack': {
        if (p.now && p.now.disarm) return '你被繳械，這回合不能攻擊';
        if (p.attacksLeft <= 0) return '本回合攻擊次數已用完';
        if (S.allied(st, pid, a.target)) return '盟友之間不能互相攻擊';
        if (S.truced(st, pid, a.target)) return '你們停戰中，不能互相攻擊';
        if (!this.attackable(pid, a.target)) {
          const tt = st.taunts.map(t => t.by).filter(b => b !== pid && this.canAttack(pid, b)).map(b => this.name(b));
          return `有人嘲諷，只能攻擊 ${tt.join('、')}`;
        }
        if (!this.P(a.target).pieces[a.slot]) return '這個位置沒有棋子';
        break;
      }
      case 'play': if (p.now && p.now.silence) return '你被沉默，這回合不能使用手牌'; return '目前沒有合法目標';
      case 'skill': {
        const sk = SKILL[p.skill];
        if (!S.hasKing(p)) return '你的國王不在，不能用國王技能';
        if (sk && sk.once && p.used[p.skill]) return '這個技能一局只能用一次，已經用過了';
        if (p.skill === 'assassin' && p.now && p.now.disarm) return '你被繳械，不能用刺客';
        return '這個技能本輪已經用過，或目前沒有合法目標';
      }
      case 'revive': if (p.coins < C.REVIVE_COST) return `金幣不足（需要 ${C.REVIVE_COST}）`; break;
      case 'buy': return '金幣不足，無法購買';
      case 'ally': if (p.coins < C.ALLY_COST) return `金幣不足（需要 ${C.ALLY_COST}）`; if (p.used.invited?.[a.target]) return '這回合已經邀請過他了'; return '你或對方已經有盟友';
      case 'break': if (p.coins < C.BREAK_COST) return `金幣不足（需要 ${C.BREAK_COST}）`; break;
    }
    return '現在不能這樣做';
  }

  legal(pid, a) {
    const st = this.st, p = this.P(pid);
    if (st.over || st.turn !== pid) return false;
    switch (a.type) {
      case 'attack': return p.attacksLeft > 0 && this.attackable(pid, a.target) && !!(this.P(a.target).pieces[a.slot]);
      case 'play': return this.match(this.cardTargets(pid, a.uid), a) && this.playExtra(p, a);
      case 'buy': { const pr = this.price(pid, a.id); return pr !== null && p.coins >= pr; }
      case 'skill': return this.match(this.skillTargets(pid), a);
      case 'sell': { const c = p.hand.find(x => x.uid === a.uid); return !!c && this.sellPrice(c) !== null; }
      case 'revive': return !S.hasKing(p) && p.coins >= C.REVIVE_COST && !!(p.pieces[a.slot]);
      case 'ally': return a.target !== pid && !S.allyOf(st, pid).length && !S.allyOf(st, a.target).length && p.coins >= C.ALLY_COST && !p.used.invited?.[a.target];
      case 'break': return S.allied(st, pid, a.target) && p.coins >= C.BREAK_COST;
    }
    return false;
  }

  playExtra(p, a) { // 懸賞金額、替換選的牌
    const c = p.hand.find(x => x.uid === a.uid);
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
        const pr = this.price(pid, a.id); p.coins -= pr;
        { const nc = S.newCard(a.id, true); nc.paid = pr; p.hand.push(nc); }
        this.emit(`${p.name} 從商店買了 1 張牌`, '⚖');
        this.emit(`你花 ${pr} 金幣買了「${CARD[a.id].name}」`, '⚖', [pid]);
        break;
      }
      case 'skill': await this.useSkill(pid, a); break;
      case 'sell': {
        const c = S.removeCard(p, a.uid), pr = this.sellPrice(c);
        p.coins += pr; S.discard(st, c); // 商店牌賣掉直接銷毀
        this.emit(`${p.name} 賣了 1 張牌`, '💱');
        this.emit(`你賣掉「${CARD[c.id].name}」，得到 ${pr} 金幣`, '💱', [pid], 'minor');
        break;
      }
      case 'revive': {
        p.coins -= C.REVIVE_COST; p.pieces[a.slot].king = true;
        this.emit(`你花 ${C.REVIVE_COST} 金幣讓 ${a.slot + 1} 號位成為新國王`, '👑', [pid]);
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
          this.emit(`${p.name} 和 ${this.name(a.target)} 結盟了`, '🤝');
          this.tellAI(null, { type: 'alliance' });
        } else this.emit(`${this.name(a.target)} 拒絕了結盟`, '✋');
        break;
      }
      case 'break': {
        p.coins -= C.BREAK_COST;
        st.alliances = st.alliances.filter(x => !((x.a === pid && x.b === a.target) || (x.b === pid && x.a === a.target)));
        this.emit(`${p.name} 和 ${this.name(a.target)} 絕交了！`, '💔');
        this.tellAI(null, { type: 'betray', by: pid, victim: a.target });
        break;
      }
    }
    return true;
  }

  async play(pid, a) {
    const st = this.st, p = this.P(pid);
    const card = S.removeCard(p, a.uid); S.discard(st, card);
    const d = CARD[card.id];
    const tn = a.target !== undefined ? this.name(a.target) : '';
    this.emit(`${p.name} 使用了「${d.name}」${tn ? '，目標 ' + tn : ''}`, ICON.card(d.id), null, 'play');
    await this.wait(0.5);
    switch (d.id) {
      case 'coin': p.coins += C.COIN_CARD; break;
      case 'peek': await this.inspect(pid, a.target, a.slot, false); break;
      case 'reveal': await this.inspect(pid, a.target, a.slot, true); break;
      case 'swap': this.swapKing(p, a.slot); this.tellAI(null, { type: 'moved', target: pid }); break;
      case 'recruit': {
        const e = p.pieces.findIndex(x => !x);
        if (e >= 0) p.pieces[e] = { king: false }; else p.pieces.push({ king: false });
        this.emit(`${p.name} 招募了一顆護衛`, '➕');
        break;
      }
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
          if (o.pieces[a.slot]) await this.attack(pid, o.id, a.slot, pid);
          else this.emit(`${o.name} 的 ${a.slot + 1} 號位是空的，打空了`, '💨');
        }
        break;
      }
      case 'wind': await this.wind(); break;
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
      case 'spy': {
        const n = { blue: 0, red: 0, green: 0 };
        t.hand.forEach(c => n[CARD[c.id].color]++);
        this.emit(`${t.name} 的手牌：藍 ${n.blue}、紅 ${n.red}、綠 ${n.green}`, '🕵', [pid]);
        this.tellAI([pid], { type: 'spy', target: t.id, counts: n });
        break;
      }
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
      case 'taunt':
        if (!st.taunts.some(x => x.by === pid)) st.taunts.push({ by: pid });
        this.emit(`${p.name} 嘲諷全場：到他的下回合前，其他人只能攻擊他`, '😜');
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
        this.emit(`${t.name} 棄掉全部 ${n} 張手牌，重抽 ${got.length} 張`, '🦠');
        break;
      }
      case 'rob': {
        const v = t.hand.find(c => c.id === 'vault');
        if (v) {
          const uid = await this.ask(t.id, { kind: 'robDefend', by: pid, options: [{ ...v }] });
          if (uid === v.uid && t.hand.includes(v)) {
            S.removeCard(t, v.uid); S.discard(st, v);
            this.emit(`${t.name} 打出「保險庫」，搶劫被抵消`, '🔐');
            break;
          }
        }
        const amt = Math.floor(t.coins / 2);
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
        this.emit(`${p.name} 離間了 ${this.name(pair.a)} 和 ${this.name(pair.b)}，盟約解除！`, '✂');
        this.tellAI(null, { type: 'divided' });
        break;
      }
      case 'decoy':
        p.pieces[a.slot].decoy = true;
        this.emit(`你在 ${a.slot + 1} 號位放了誘餌，下一次被窺探或揭露時會顯示成國王`, '🪆', [pid]);
        break;
      case 'shuffle': {
        const slots = S.pieceSlots(t), objs = S.shuffle(slots.map(s => t.pieces[s]));
        slots.forEach((s, i) => (t.pieces[s] = objs[i]));
        st.marks = st.marks.filter(m => m.target !== t.id);
        this.emit(`${t.name} 的棋子被打亂了，大家對他的情報全部失效`, '🔀');
        this.tellAI(null, { type: 'moved', target: t.id });
        break;
      }
      case 'intel': {
        if (st.deck.length < 10 && st.discard.length) { // 牌庫不到 10 張：棄牌堆洗進牌庫
          st.deck = S.shuffle(st.deck.concat(st.discard)); st.discard = [];
          this.emit('牌庫不到 10 張，棄牌堆洗進牌庫', '🔀');
        }
        const top = st.deck.slice(-3).reverse(); // 第一張＝最上面
        if (!top.length) { this.emit('牌庫沒有牌', '📜', [pid]); break; }
        let order = await this.ask(pid, { kind: 'intel', cards: top.map(c => ({ ...c })) });
        if (!Array.isArray(order) || order.length !== top.length || !top.every(c => order.includes(c.uid))) order = top.map(c => c.uid);
        st.deck.splice(-top.length);
        order.slice().reverse().forEach(u => st.deck.push(top.find(c => c.uid === u)));
        this.emit(`你看了牌庫最上面 ${top.length} 張並重新排序`, '📜', [pid], 'minor');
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

  swapKing(p, slot) {
    const k = S.kingSlot(p);
    [p.pieces[k], p.pieces[slot]] = [p.pieces[slot], p.pieces[k]];
  }

  async wind() {
    const st = this.st;
    const holders = st.players.filter(o => o.hand.length > 0);
    if (holders.length < 2) { this.emit('手上有牌的人不到兩位，沒有傳牌', '🌬'); return; }
    const picks = [];
    for (const h of holders) {
      let uid = await this.ask(h.id, { kind: 'pass' });
      if (!h.hand.some(c => c.uid === uid)) uid = S.pick(h.hand).uid;
      picks.push([h, uid]);
    }
    picks.forEach(([h, uid], i) => {
      const to = holders[(i + 1) % holders.length], c = S.removeCard(h, uid);
      to.hand.push(c);
      this.emit(`你傳出「${CARD[c.id].name}」給 ${to.name}`, '🌬', [h.id]);
      this.emit(`你從 ${h.name} 收到「${CARD[c.id].name}」`, '🌬', [to.id]);
    });
    this.emit('大家把一張牌傳給左邊的人', '🌬');
  }

  async useSkill(pid, a) {
    const p = this.P(pid), sk = SKILL[p.skill];
    if (sk.once === 'game' || sk.once === 'round') p.used[p.skill] = true;
    this.emit(`${p.name} 使用了國王技能：${sk.name}`, '✨', null, 'play');
    await this.wait(0.5);
    switch (p.skill) {
      case 'assassin': p.attackMax++; p.attacksLeft++; break;
      case 'phantom': this.swapKing(p, a.slot); this.tellAI(null, { type: 'moved', target: pid }); break;
      case 'insight': await this.inspect(pid, a.target, a.slot, false); break;
      case 'bomb': {
        const k = S.kingSlot(p); p.pieces[k] = null; // 犧牲的國王不算任何人的擊殺
        this.emit(`${p.name} 犧牲國王自爆，炸向 ${this.name(a.target)} 的 ${a.slot + 1} 號位！`, '💥');
        await this.destroy(pid, a.target, a.slot, pid);
        this.compensate(a.target);
        this.checkEnd();
        break;
      }
    }
  }

  // ---------- 情報 ----------
  async inspect(pid, tid, slot, pub) {
    const t = this.P(tid), truth = t.pieces[slot].king ? 'king' : 'guard';
    this.emit(`${this.name(pid)} ${pub ? '揭露' : '窺探'}了 ${t.name} 的 ${slot + 1} 號位`, pub ? '📢' : '👁');
    let result = truth;
    if (t.pieces[slot].decoy) { // 誘餌優先：顯示成國王，用掉一次
      delete t.pieces[slot].decoy; result = 'king';
      this.emit(`你的誘餌生效：對方看到 ${slot + 1} 號位是國王`, '🪆', [tid]);
    } else if (S.skillOn(t, 'trick') && !t.used.trick) {
      t.used.trick = true; result = OPP[truth];
      this.emit('奸詐發動：對方得到相反的情報', '🦊', [tid]);
    } else {
      const opts = t.hand.filter(c => c.id === 'disguise' || c.id === 'curtain');
      if (opts.length) {
        const uid = await this.ask(tid, { kind: 'inspectDefend', by: pid, slot, pub, truth, options: opts.map(c => ({ ...c })) });
        const c = uid && opts.find(x => x.uid === uid);
        if (c) {
          S.removeCard(t, c.uid); S.discard(this.st, c);
          result = c.id === 'disguise' ? OPP[truth] : 'blocked';
          this.emit(`你打出「${CARD[c.id].name}」`, ICON.card(c.id), [tid]);
        }
      }
    }
    this.st.marks.push({ owner: pid, target: tid, slot, result, public: pub });
    const txt = { king: '國王', guard: '護衛', blocked: '什麼都看不到' }[result];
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
      else if (c.id === 'double' && t.pieces[slot]?.king && S.guardSlots(t).length) r.push(c);
      else if (c.id === 'frame' && frameTo.length) r.push(c);
      else if (c.id === 'counter') r.push(c);
    }
    return { cards: r.map(c => ({ ...c })), frameTo, counterSlots: S.pieceSlots(this.P(aid)) };
  }

  async attack(aid, tid, slot, credit) {
    const t = this.P(tid);
    this.emit(`${this.name(aid)} 攻擊 ${t.name} 的 ${slot + 1} 號位`, '⚔', null, 'attack');
    this.io.flash && this.io.flash(tid, slot);
    await this.wait(0.7);
    let blocked = false, frameTo = null, counter = false;
    if (t.toughShield) {
      t.toughShield = false; blocked = true;
      this.emit(`${t.name} 的護盾擋下了攻擊`, '🛡');
    } else {
      const o = this.defendOptions(tid, aid, slot);
      let used = null;
      if (o.cards.length) {
        const r = await this.ask(tid, { kind: 'defend', attacker: aid, slot, ...o });
        const c = r && o.cards.find(x => x.uid === r.uid);
        if (c && (c.id !== 'frame' || o.frameTo.includes(r.frameTo)) && (c.id !== 'counter' || o.counterSlots.includes(r.counterSlot))) used = { c, r };
      }
      if (used) {
        const { c, r } = used;
        S.removeCard(t, c.uid); S.discard(this.st, c);
        if (c.id === 'shield') { blocked = true; this.emit(`${t.name} 打出「護盾」擋下攻擊`, '🛡'); }
        else if (c.id === 'frame') { frameTo = r.frameTo; this.emit(`${t.name} 打出「嫁禍」，把攻擊轉給 ${this.name(frameTo)}`, '🎭'); }
        else if (c.id === 'counter') { counter = r.counterSlot; this.emit(`${t.name} 準備「反擊」`, '↩'); }
        else if (c.id === 'double') { // 不公開
          const g = S.pick(S.guardSlots(t));
          [t.pieces[g], t.pieces[slot]] = [t.pieces[slot], t.pieces[g]];
          this.emit(`你打出「替身」，國王偷偷移到 ${g + 1} 號位`, '🎎', [tid]);
        }
      } else {
        // 被攻擊的人沒用，才問盟友；整次攻擊最多 1 張
        for (const al of S.allyOf(this.st, tid)) {
          const ap = this.P(al), sh = ap.hand.find(c => c.id === 'shield');
          if (!sh || al === aid) continue;
          const ok = await this.ask(al, { kind: 'allyDefend', attacker: aid, victim: tid, slot });
          if (ok && ap.hand.includes(sh)) {
            S.removeCard(ap, sh.uid); S.discard(this.st, sh); blocked = true;
            this.emit(`${ap.name} 替盟友 ${t.name} 打出「護盾」`, '🛡');
            break;
          }
        }
      }
    }
    if (!blocked && frameTo === null) await this.destroy(aid, tid, slot, credit);
    this.compensate(tid);
    if (frameTo !== null) { await this.wait(0.5); await this.attack(aid, frameTo, slot, credit); }
    if (counter !== false && this.P(aid).pieces[counter]) {
      await this.wait(0.5);
      this.emit(`${t.name} 反擊 ${this.name(aid)}`, '↩');
      await this.attack(tid, aid, counter, tid);
    }
  }

  compensate(tid) {
    const got = S.draw(this.st, this.P(tid), 1);
    if (got.length) this.emit(`${this.name(tid)} 受擊補抽 1 張`, '🂠', null, 'minor');
  }

  async destroy(aid, tid, slot, credit) {
    const t = this.P(tid), piece = t.pieces[slot];
    t.pieces[slot] = null;
    this.P(credit).kills++;
    const bs = this.st.bounties.filter(b => b.target === tid);
    if (bs.length) {
      const sum = bs.reduce((x, b) => x + b.amount, 0);
      this.P(credit).coins += sum; this.st.bounties = this.st.bounties.filter(b => b.target !== tid);
      this.emit(`${this.name(credit)} 領走懸賞 ${sum} 金幣`, '🎯');
    }
    this.emit(`${t.name} 的 ${slot + 1} 號位棋子被打掉了`, '💀', null, 'kill');
    const who = [...new Set([aid, tid])];
    this.emit(`被打掉的是${piece.king ? '國王！' : '護衛'}`, piece.king ? '👑' : '✖', who);
    this.tellAI(who, { type: 'killed', target: tid, slot, king: piece.king });
    if (piece.king && t.skill === 'puppet' && !t.used.puppet && S.guardSlots(t).length) {
      t.used.puppet = true;
      const gs = S.guardSlots(t);
      let g = await this.ask(tid, { kind: 'puppet', slots: gs });
      if (!gs.includes(g)) g = S.pick(gs);
      t.pieces[g].king = true;
      this.emit(`魁儡發動：${g + 1} 號位成為新國王`, '🎎', [tid]);
    }
    this.io.update && this.io.update();
    this.checkEnd();
  }

  // ---------- 結束與計分 ----------
  checkEnd() {
    const st = this.st;
    if (st.over || !st.players.some(p => S.alive(p) === 0)) return;
    st.over = true;
    const scores = st.players.map(p => ({ id: p.id, name: p.name, kills: p.kills, alive: S.alive(p), king: S.hasKing(p), score: S.scoreOf(p), out: S.alive(p) === 0 }));
    const top = Math.max(...scores.map(s => s.score));
    let w = scores.filter(s => s.score === top);
    if (w.length > 1) { const k = w.filter(s => s.king); if (k.length === 1) w = k; }
    st.result = { scores, winners: w.map(s => s.id), draw: w.length > 1 };
    const out = scores.filter(s => s.out).map(s => s.name).join('、');
    this.emit(`${out} 被淘汰，遊戲結束！`, '🏁', null, 'turn');
    this.io.gameOver && this.io.gameOver(st.result);
    if (this._endTurn) this.endHumanTurn();
    throw GAMEOVER;
  }
}
