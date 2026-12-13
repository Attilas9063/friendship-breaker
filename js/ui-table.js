// 遊戲桌面：座位、對手區、自己的區域、扇形手牌、中央訊息。只讀 view，操作呼叫規則。
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
  return e;
}
const $ = s => document.querySelector(s);

const Cards = {
  el(id, o = {}) {
    const d = CARD[id];
    const price = d.noSale ? '不販售' : '💰' + (o.price ?? d.price);
    return h('div', { class: `card ${d.color} ${o.big ? 'big' : ''} ${o.dim ? 'dim' : ''}`, onclick: o.onclick },
      h('div', { class: 'no' }, d.no || ''),
      h('div', { class: 'hd' }, d.name),
      o.back ? h('div', { class: 'txt' }, d.desc) : h('div', { class: 'art' }, ICON.card(id)),
      h('div', { class: 'ft' }, price),
      o.shop ? h('div', { class: 'shop' }, '⚖') : null);
  },
};

const UI = {
  g: null, me: 0, feed: [], tmode: null, raf: 0,
  get v() { return UI.g.view(UI.me); },
  myTurn() { const g = UI.g; return g && !g.st.over && g.st.turn === UI.me && !!g._endTurn; },
  free() { return UI.myTurn() && !UI.g.busy && !UI.g.paused; },
  turnTime: 90,
  turnMsg() { return `輪到你了！（${UI.turnTime ? UI.turnTime + ' 秒' : '不限時'}）`; },
  canPause() { return !Online.on || Online.role === 'host'; }, // 連線版只有房主能暫停
  togglePause() {
    const g = UI.g; if (!g || g.st.over) return;
    if (!UI.canPause()) return toast('只有房主能暫停');
    g.paused ? g.resume() : g.pause();
    if (Online.on) Online.flush();
  },
  rel(pid) { return (pid - UI.me + UI.g.st.players.length) % UI.g.st.players.length; }, // 1 西 2 北 3 東
  async act(a) { UI.tmode = null; Dlg.closeAll(); const ok = await UI.g.humanAct(a, UI.me); if (!ok && !UI.g.st.over) toast('現在不能這樣做'); },
  refresh() { cancelAnimationFrame(UI.raf); UI.raf = requestAnimationFrame(() => Table.render()); },
  startTarget(label, list, cb) {
    if (!list.length) { toast('沒有合法目標'); return; }
    Dlg.closeAll(); UI.tmode = { label, list, cb }; Table.render();
  },
  isTarget(target, slot) {
    const t = UI.tmode; if (!t) return false;
    return t.list.some(x => (x.target === undefined ? target === UI.me : x.target === target) && (slot === undefined ? x.slot === undefined : x.slot === slot));
  },
};

const Table = {
  render() {
    const g = UI.g; if (!g) return;
    const v = UI.v, root = $('#screen');
    root.innerHTML = '';
    const pos = ['', 'w', 'n', 'e'];
    v.players.forEach(p => { if (p.id !== UI.me) root.append(Table.opp(v, p, pos[UI.rel(p.id)])); });
    root.append(h('div', { class: 'center' }, h('div', { class: 'feed', id: 'feed' })));
    Table.renderFeed();
    root.append(h('button', { class: 'shop-btn', onclick: () => Dlg.shop() }, '⚖', h('small', {}, '商店')));
    root.append(Table.me(v));
    if (g.paused) root.append(h('div', { class: 'pause-ov' }, h('div', {}, Online.on ? '⏸ 暫停中（房主暫停）' : '⏸ 暫停中'),
      UI.canPause() ? h('button', { class: 'btn primary', onclick: () => UI.togglePause() }, '▶ 繼續') : null));
    root.append(h('div', { class: 'top-btns' },
      h('button', { class: `btn ${UI.canPause() ? '' : 'off'}`, title: UI.canPause() ? '暫停／繼續' : '只有房主能暫停', onclick: () => UI.togglePause() }, g.paused ? '▶' : '⏸'),
      h('button', { class: 'btn', title: '選單', onclick: () => Screens.gameMenu() }, '☰'),
      h('button', { class: 'btn', title: '資訊（Tab）', onclick: () => Dlg.info() }, 'ⓘ'),
      h('button', { class: 'btn', title: '紀錄', onclick: () => Dlg.log() }, '📜')));
    root.append(h('button', { class: 'btn primary end-btn', disabled: !UI.free(), onclick: () => UI.act({ type: 'end' }) }, '結束'));
    if (UI.tmode) root.append(h('div', { class: 'banner' }, '🎯 ' + UI.tmode.label, h('button', { class: 'btn', onclick: () => { UI.tmode = null; Table.render(); } }, '取消')));
    Table.tick();
  },

  // 持續狀態：繳械、限制、沉默（下回合／本回合）、嘲諷、懸賞
  status(v, pid) {
    const p = v.players[pid], r = [], N = { disarm: '繳械', limit: '限制', silence: '沉默' };
    const tag = (t, tip) => h('span', { class: 'st-tag', title: tip }, t);
    for (const k in N) {
      if (p.now && p.now[k]) r.push(tag(`${ICON.card(k)}${N[k]}·本回合`, `${N[k]}：這一回合生效`));
      else if (p.fx && p.fx[k]) r.push(tag(`${ICON.card(k)}${N[k]}·下回合`, `${N[k]}：他的下一回合生效`));
    }
    if (v.taunts.some(t => t.by === pid)) r.push(tag('😜嘲諷', '到他的下回合前，其他人只能攻擊他'));
    const b = v.bounties.filter(x => x.target === pid).reduce((a, x) => a + x.amount, 0);
    if (b) r.push(tag(`🎯懸賞 ${b}`, '第一個打掉他棋子的人拿走'));
    return r;
  },
  allyTags(v, pid) {
    return v.alliances.filter(a => a.a === pid || a.b === pid).map(a => h('span', { class: 'ally', style: `background:${a.color}` }, '盟'));
  },
  piece(v, pid, slot, size) {
    const p = v.players[pid], s = p.pieces[slot], own = pid === UI.me || v.over;
    if (s === 'empty') return h('div', { class: 'pc empty' }, h('span', { class: 'no' }, slot + 1));
    const mk = v.marks.filter(m => m.target === pid && m.slot === slot).pop();
    const isT = UI.isTarget(pid, slot);
    const icon = own ? (s === 'king' ? '👑' : '♟') : '♟';
    return h('div', {
      class: `pc ${p.toughShield ? 'shielded' : ''} ${isT ? 'target' : ''}`, id: `pc-${pid}-${slot}`,
      onclick: e => { e.stopPropagation(); Table.clickPiece(pid, slot); },
    }, icon, h('span', { class: 'no' }, slot + 1), mk ? h('span', { class: 'mk' }, ICON.mark(mk.result)) : null,
      pid === UI.me && p.decoys && p.decoys.includes(slot) ? h('span', { class: 'dc', title: '誘餌：被窺探或揭露時顯示成國王' }, '🪆') : null);
  },
  opp(v, p, pos) {
    const isPT = UI.isTarget(p.id, undefined);
    return h('div', { class: `opp ${pos} ${v.turn === p.id && !v.over ? 'active' : ''} ${isPT ? 'target-p' : ''}`, onclick: () => isPT && Table.pick({ target: p.id }) },
      h('div', { class: 'nm', onclick: e => { if (!isPT) { e.stopPropagation(); Dlg.playerMenu(p.id); } } },
        h('span', { class: 'seat' }, SEAT_NAMES[UI.rel(p.id)]), p.name, p.human && p.bot ? h('span', { class: 'bot' }, '🤖代打') : null, ...Table.allyTags(v, p.id), ...Table.status(v, p.id),
        h('span', { class: 'hc' }, `🂠${p.handCount}　⚔${p.kills}`)),
      h('div', { class: 'pieces' }, p.pieces.map((_, i) => Table.piece(v, p.id, i))));
  },
  me(v) {
    const p = v.players[UI.me], g = UI.g, frag = document.createDocumentFragment();
    const sk = SKILL[p.skill], kingAlive = p.pieces.includes('king');
    const skUsable = UI.free() && g.skillTargets(UI.me).length > 0;
    frag.append(h('div', { class: `me-bar ${v.turn === UI.me && !v.over ? 'active' : ''}` },
      h('div', { class: 'stat' }, h('span', {}, `💰 ${p.coins}`), h('span', {}, `⚔ 剩 ${UI.myTurn() ? p.attacksLeft : '-'} 次`)),
      h('div', { class: 'stat' }, h('span', {}, `擊殺 ${p.kills}`), h('span', { class: 'timer', id: 'timer' }, '')),
      sk ? h('button', { class: `skill-btn ${kingAlive ? '' : 'dead'} ${skUsable ? 'usable' : ''}`, onclick: () => Dlg.skill() }, `${ICON.skill(sk.id)} 國王技能：${sk.name}`) : null));
    frag.append(h('div', { class: 'my-name' }, p.name, ...Table.allyTags(v, UI.me), ...Table.status(v, UI.me)));
    frag.append(h('div', { class: 'my-pieces' }, p.pieces.map((_, i) => Table.piece(v, UI.me, i))));
    // 扇形手牌
    const n = p.hand.length, small = n > 12, hand = h('div', { class: `hand ${small ? 'small' : ''}` });
    const W = 700, cw = small ? 88 : 104; // 只排在左右兩格之間
    const sp = n > 1 ? Math.min(92, (W - cw) / (n - 1)) : 0, ang = n > 1 ? Math.min(4, 16 / (n - 1)) : 0;
    p.hand.forEach((c, i) => {
      const k = i - (n - 1) / 2;
      const can = UI.free() && g.cardTargets(UI.me, c.uid).length > 0;
      const el = Cards.el(c.id, { shop: c.shop, dim: !can, onclick: () => Dlg.cardView(c) });
      el.style.left = `${20 + W / 2 - cw / 2 + k * sp}px`;
      el.style.bottom = `${-Math.min(14, k * k * 0.6)}px`;
      el.style.transform = `rotate(${k * ang}deg)`;
      el.style.zIndex = i + 1;
      hand.append(el);
    });
    frag.append(hand);
    return frag;
  },

  clickPiece(pid, slot) {
    if (UI.tmode) { // 選玩家時，點他的棋子也算選他
      if (UI.isTarget(pid, slot)) Table.pick({ target: pid, slot });
      else if (pid !== UI.me && UI.isTarget(pid, undefined)) Table.pick({ target: pid });
      return;
    }
    if (!UI.free()) { toast(UI.g.st.over ? '遊戲已結束' : '還沒輪到你'); return; }
    if (pid === UI.me) Dlg.ownMenu(slot); else Dlg.pieceMenu(pid, slot);
  },
  pick(t) { const m = UI.tmode; UI.tmode = null; m.cb(t); },

  renderFeed() {
    const f = $('#feed'), e = Feed.cur; if (!f) return;
    f.innerHTML = '';
    if (e) f.append(h('div', { class: e.to ? 'private' : '', key: Feed.n }, `${e.icon} ${e.text}`));
  },
  tick() {
    const t = $('#timer'); if (!t) return;
    const d = UI.g && UI.g.deadline && UI.myTurn() ? Math.max(0, Math.ceil((UI.g.deadline - Date.now()) / 1000)) : null;
    t.textContent = d === null ? (UI.myTurn() && !UI.g.paused && !UI.turnTime ? '⏱ 不限時' : '') : `⏱ ${d}`;
    t.classList.toggle('low', d !== null && d <= 10);
  },
  flash(pid, slot) {
    const e = document.getElementById(`pc-${pid}-${slot}`);
    if (e) { e.classList.add('flash'); setTimeout(() => e.classList.remove('flash'), 600); }
  },
};
setInterval(() => Table.tick(), 250);

const MSG_MS = [2000, 1600, 1300, 1100, 1000]; // 依顯示速度，最少 1 秒
const Feed = {
  q: [], cur: null, busy: false, waiters: [], n: 0, timer: 0,
  push(ev) { if (ev.kind === 'minor') return; Feed.q.push(ev); if (!Feed.busy) Feed.next(); }, // 次要訊息只進紀錄
  next() {
    if (!Feed.q.length) { Feed.busy = false; Feed.waiters.splice(0).forEach(r => r()); return; }
    Feed.busy = true; Feed.cur = Feed.q.shift(); Feed.n++; Table.renderFeed();
    Feed.timer = setTimeout(Feed.next, MSG_MS[App.cfg.speed - 1]);
  },
  drain() { return Feed.busy ? new Promise(r => Feed.waiters.push(r)) : Promise.resolve(); },
  reset() { clearTimeout(Feed.timer); Feed.q = []; Feed.cur = null; Feed.busy = false; Feed.waiters = []; },
};
