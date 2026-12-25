// 連線對局：房主的瀏覽器是裁判，執行規則，把每位玩家「能看到的部分」傳給他；其他人只送出操作。
// 加入者用房主傳來的資料組成「影子對局」，原本的畫面程式不用改就能用。
const Online = {
  on: false, role: null, g: null, v: null, log: [],
  asks: {}, acts: {}, picks: {}, ready: {}, nid: 0, syncT: 0, wait: null, lastReady: [], retrying: false,
  PICK_MS: 60000,

  // ================= 房主 =================
  humans() { return Lobby.room ? Lobby.room.members : []; },
  bySeat(pid) { return Online.humans().find(m => m.seat === pid); },
  to(pid, msg) { const m = Online.bySeat(pid); if (m && m.conn && pid !== UI.me) m.conn.send(msg); },
  all(msg) { Online.humans().forEach(m => m.seat !== UI.me && m.conn && m.conn.send(msg)); },

  async start() {
    const R = Lobby.room, ms = (R.members = R.members.filter(m => m.online));
    const bots = AI_NAMES.concat(['阿偉', '小青', '阿傑']).filter(n => !ms.some(m => m.name === n));
    const names = [...ms.map(m => m.name), ...bots].slice(0, Math.max(ms.length, R.settings.size || 4));
    App.stop();
    let g;
    const live = () => UI.g === g && Online.g === g;
    const never = new Promise(() => {});
    const io = {
      ask: (pid, req) => (!live() ? never : pid === UI.me ? Dlg.ask(req) : Online.askRemote(pid, req)),
      emit: ev => {
        if (!live()) return;
        if (!ev.to || ev.to.includes(UI.me)) Feed.push(ev);
        Online.humans().forEach(m => m.seat !== UI.me && m.conn && (!ev.to || ev.to.includes(m.seat)) && m.conn.send({ t: 'ev', ev }));
      },
      drain: () => (live() ? Feed.drain() : Promise.resolve()),
      delay: u => (live() ? u * SPEED_MS[R.settings.speed - 1] : Infinity),
      update: () => { if (live()) { UI.refresh(); Online.sched(); } },
      turnStart: pid => {
        if (!live()) return;
        UI.refresh(); Online.flush();
      },
      gameOver: r => { if (!live()) return; Online.flush(); Online.all({ t: 'over', r }); setTimeout(() => live() && Screens.result(r), 1700); },
      flash: (pid, slot) => { if (live()) { Table.flash(pid, slot); Online.all({ t: 'flash', pid, slot }); } },
      fx: ev => { if (!live()) return; UI.fx(ev); if (ev.kind === 'curse') Online.to(ev.pid, { t: 'fx', ev }); else if (ev.to) ev.to.forEach(p => Online.to(p, { t: 'fx', ev })); else Online.all({ t: 'fx', ev }); },
    };
    g = new Game({ names, humans: ms.map((_, i) => i), aiLevel: R.settings.level, skills: R.settings.skills, mode: R.settings.mode || 'elim', turnTime: R.settings.turnTime ?? C.TURN_TIME, io });
    UI.turnTime = g.turnTime;
    ms.forEach((m, i) => (m.seat = g.st.players.find(p => p.who === i).id));
    Object.assign(Online, { on: true, role: 'host', g, asks: {}, picks: {}, ready: {} });
    UI.g = g; UI.me = ms[0].seat; App.cfg.speed = R.settings.speed;
    R.started = true; Lobby.sync();
    ms.forEach(m => m.conn && Online.sendStart(m));
    Online.flush(); Table.render();

    // 選國王：限時 60 秒，全員按準備才開始（時間到沒選的人用開局隨機的位置）
    const done = ms.map(m => new Promise(r => (Online.picks[m.seat] = r)));
    Online.sendReady();
    ms.forEach(m => { if (m.conn) m.conn.send({ t: 'pick', left: Online.PICK_MS }); else if (!m.host) Online.pickDone(m.seat, null); });
    const tm = setTimeout(() => Object.keys(Online.picks).forEach(s => Online.pickDone(+s, null)), Online.PICK_MS + 4000);
    Online.pickKing(Online.PICK_MS).then(s => { if (live()) { Online.showWait(); Online.pickDone(UI.me, s); } });
    await Promise.all(done);
    clearTimeout(tm);
    if (!live()) return;
    Online.all({ t: 'go' }); if (Online.wait) Online.wait.close();
    Online.flush(); Table.render();
    g.run();
  },
  sendStart(m) {
    const g = Online.g;
    m.conn.send({ t: 'start', me: m.seat, speed: Lobby.room.settings.speed, turnTime: g.turnTime, log: g.st.log.filter(e => !e.to || e.to.includes(m.seat)).slice(-300) });
  },
  pickDone(seat, slot) {
    const r = Online.picks[seat]; if (!r) return;
    delete Online.picks[seat];
    const p = Online.g.P(seat);
    if (Number.isInteger(slot) && p.pieces[slot]) S.setKing(p, slot);
    Online.ready[seat] = true; Online.sendReady(); r();
  },
  sendReady() {
    const list = Online.humans().map(m => ({ name: m.name, ready: !!Online.ready[m.seat] }));
    Online.all({ t: 'ready', list }); Online.showReady(list);
  },

  payload(pid) { // 這位玩家合法能知道的資訊
    const g = Online.g, p = g.P(pid);
    return { v: g.view(pid), me: JSON.parse(JSON.stringify(p)), active: g.st.turn === pid && !!g._endTurn && !p.ai, busy: g.busy, paused: g.paused, left: g.deadline ? g.deadline - Date.now() : null };
  },
  sched() { if (!Online.syncT) Online.syncT = setTimeout(Online.flush, 40); },
  flush() {
    clearTimeout(Online.syncT); Online.syncT = 0;
    if (Online.role !== 'host' || !Online.g) return;
    Online.humans().forEach(m => m.seat !== UI.me && m.conn && m.conn.send({ t: 'st', s: Online.payload(m.seat) }));
  },
  askRemote(pid, req) {
    const m = Online.bySeat(pid), g = Online.g;
    if (!m || !m.conn) { g.setAI(pid, Lobby.room.settings.level); return AI.decide(g, pid, req); }
    Online.flush();
    return new Promise(res => { const id = ++Online.nid; Online.asks[id] = { pid, req, res }; m.conn.send({ t: 'ask', id, req }); });
  },
  async fromGuest(c, m) {
    const x = Online.humans().find(y => y.conn === c), g = Online.g;
    if (!x || !g) return;
    if (m.t === 'act') {
      let ok = false;
      try { ok = await g.humanAct(m.a, x.seat); } catch (e) { console.error(e); }
      Online.flush(); c.send({ t: 'res', id: m.id, ok });
    } else if (m.t === 'ghost') { // 幽靈技能不受回合限制
      g.ghostAct(x.seat, m.a); Online.flush();
    } else if (m.t === 'say') Say.relay(x.seat, m.k, m.i);
    else if (m.t === 'sync') Online.flush(); // 加入者按手動更新
    else if (m.t === 'ans') {
      const q = Online.asks[m.id];
      if (q && q.pid === x.seat) { delete Online.asks[m.id]; q.res(m.v); }
    } else if (m.t === 'picked') Online.pickDone(x.seat, m.slot);
  },
  dropped(x) { // 斷線：AI 代打，正在等他回答的問題交給 AI
    const g = Online.g; if (!g || g.st.over) return;
    g.setAI(x.seat, Lobby.room.settings.level);
    Object.keys(Online.asks).forEach(id => { const q = Online.asks[id]; if (q.pid === x.seat) { delete Online.asks[id]; q.res(AI.decide(g, q.pid, q.req)); } });
    Online.pickDone(x.seat, null);
    g.emit(`${x.name} 斷線了，由 AI 代打`, '📡');
    g.io.update();
  },
  rejoin(x) {
    const g = Online.g; if (!g) return;
    Online.sendStart(x);
    if (!g.st.over) { g.setHuman(x.seat); g.emit(`${x.name} 回來了`, '📡'); }
    Online.flush();
    if (!Object.keys(Online.picks).length) x.conn.send({ t: 'go' });
    Object.keys(Online.asks).forEach(id => { const q = Online.asks[id]; if (q.pid === x.seat) x.conn.send({ t: 'ask', id: +id, req: q.req }); }); // 重連前還沒回答的問題再問一次
    if (g.st.over && g.st.result) x.conn.send({ t: 'over', r: g.st.result });
    g.io.update();
  },
  again() {
    if (Online.role === 'host') {
      const R = Lobby.room; App.stop();
      Online.on = false; Online.g = null; R.started = false;
      R.members = R.members.filter(m => m.online);
      Lobby.sync();
    } else if (Lobby.info && !Lobby.info.started) { Online.on = false; App.stop(); Lobby.render(); }
    else toast('等房主回到房間…');
  },

  // ================= 共用：選國王、準備 =================
  pickKing(ms) {
    return new Promise(res => {
      let sel = null, d, fin = false;
      const end = Date.now() + ms;
      const pcs = [0, 1, 2, 3, 4].map(i => h('div', { class: 'pc', onclick: () => choose(i) }, '♟', h('span', { class: 'no' }, i + 1)));
      const choose = i => { sel = i; pcs.forEach((e, j) => e.classList.toggle('sel', j === i)); };
      const timer = h('div', { class: 'hint', style: 'font-size:1.2em;color:var(--gold)' }, '');
      const ready = () => { if (fin) return; fin = true; clearInterval(iv); d.close(); res(sel === null ? null : sel); };
      const iv = setInterval(() => {
        if (!document.body.contains(d.box)) { fin = true; clearInterval(iv); return; } // 已離開
        const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)); timer.textContent = `⏱ ${s} 秒`; if (s <= 0) ready();
      }, 250);
      d = Dlg.open(h('div', {}, h('p', {}, '點一顆棋子當你的國王，再按「準備」。國王的位置只有你知道。'), timer,
        h('div', { class: 'row king-pick' }, pcs),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => choose(Math.floor(Math.random() * 5)) }, '🎲 隨機'), h('button', { class: 'btn primary', onclick: ready }, '準備'))),
        { title: '👑 選擇國王位置（時間到沒選的話隨機）', x: false, keep: true });
    });
  },
  showWait() { Online.wait = Dlg.open(h('div', { class: 'ready-list' }), { title: '⏳ 等待其他玩家準備', x: false, keep: true }); Online.showReady(Online.lastReady); },
  showReady(list) {
    Online.lastReady = list;
    const b = Online.wait && Online.wait.box.querySelector('.ready-list'); if (!b) return;
    b.innerHTML = ''; list.forEach(x => b.append(h('div', {}, `${x.ready ? '✅' : '⌛'} ${x.name}`)));
  },

  // ================= 加入者 =================
  client(m) {
    App.stop();
    const g = Object.create(Game.prototype);
    Object.assign(g, { ai: {}, io: {}, busy: false, mine: false, _endTurn: null, deadline: null, st: null });
    g.view = () => Online.v;
    g.humanAct = a => new Promise(res => {
      if (g.busy || !g._endTurn) return res(false);
      const id = ++Online.nid; Online.acts[id] = res;
      g.busy = g.mine = true; UI.refresh();
      Lobby.conn.send({ t: 'act', id, a });
    });
    Object.assign(Online, { on: true, role: 'guest', g, v: null, log: m.log || [], acts: {} });
    UI.g = g; UI.me = m.me; App.cfg.speed = m.speed; UI.turnTime = m.turnTime ?? C.TURN_TIME;
  },
  apply(s) {
    const g = Online.g, v = s.v, first = !Online.v; if (!g) return;
    Online.v = v;
    g.st = {
      players: v.players.map(p => (p.id === v.me ? s.me : {
        id: p.id, seat: p.seat, name: p.name, human: p.human, kills: p.kills, coins: 0, used: {}, skill: p.skill, attacksLeft: 0, fx: p.fx, now: p.now, tank: p.tank, curtain: p.curtain, grave: [], upgrades: 0, out: p.out, place: p.place, ghost: {},
        pieces: p.pieces.map((x, i) => (x === 'empty' ? null : { king: x === 'king', fresh: (p.fresh || []).includes(i) })), hand: Array.from({ length: p.handCount }, () => ({})),
      })),
      turn: v.turn, round: v.round, over: v.over, result: v.result, alliances: v.alliances, truces: v.truces, marks: v.marks, log: Online.log, deck: [], discard: [],
      skillsOn: v.skillsOn, taunts: v.taunts, bounties: v.bounties, grenades: v.grenades, mode: v.mode, final: v.final,
    };
    g._endTurn = s.active ? true : null;
    g.deadline = s.active && s.left != null ? Date.now() + s.left : null;
    g.busy = g.mine || s.busy; g.paused = !!s.paused;
    if (first) Table.render(); else UI.refresh();
  },
  fromHost(m) {
    const g = Online.g;
    switch (m.t) {
      case 'start': Online.client(m); break;
      case 'st': Online.apply(m.s); break;
      case 'ev': Online.log.push(m.ev); Feed.push(m.ev); break;
      case 'flash': Table.flash(m.pid, m.slot); break;
      case 'fx': UI.fx(m.ev); break;
      case 'ask': Dlg.ask(m.req).then(v => Lobby.conn && Lobby.conn.send({ t: 'ans', id: m.id, v: v === undefined ? null : v })); break;
      case 'res': { const r = Online.acts[m.id]; delete Online.acts[m.id]; if (g) { g.mine = false; g.busy = false; } r && r(m.ok); UI.refresh(); break; }
      case 'pick': Online.pickKing(m.left).then(s => { if (!Online.on) return; Online.showWait(); Lobby.conn.send({ t: 'picked', slot: s }); }); break;
      case 'ready': Online.showReady(m.list); break;
      case 'go': if (Online.wait) Online.wait.close(); break;
      case 'over': Feed.drain().then(() => setTimeout(() => Online.on && Screens.result(m.r), 1200)); break;
    }
  },
  hostLost() { // 加入者和房主斷線：每 3 秒重連一次，最多 10 次
    if (Online.retrying) return;
    Online.retrying = true;
    Object.values(Online.acts).forEach(r => r(false)); Online.acts = {};
    const d = Dlg.open(h('p', { style: 'max-width:460px' }, '和房主的連線中斷了，正在重新連線…這段時間由 AI 代打。'), { title: '📡 斷線', x: false, keep: true });
    let n = 0;
    const once = async () => {
      if (!Online.on || Lobby.role !== 'guest') { Online.retrying = false; return d.close(); }
      try {
        const c = await Net.join(Lobby.code);
        Lobby.conn = c; c.onData = Lobby.fromHost; c.onClose = Lobby.hostLost;
        c.send({ t: 'join', name: App.cfg.name, token: Lobby.token() });
        Online.retrying = false; d.close();
      } catch (e) {
        if (++n >= 10) { Online.retrying = false; d.close(); Online.on = false; Lobby.fail(new Error('重新連線失敗：房主可能已經關閉房間')); }
        else setTimeout(once, 3000);
      }
    };
    setTimeout(once, 1000);
  },
};
