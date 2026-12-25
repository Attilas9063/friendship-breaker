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
  byColor: (a, b) => (k => k.indexOf(a.color) - k.indexOf(b.color))(Object.keys(COLORS)) || a.no - b.no, // 藍、紅、黃、綠、黑，同色照編號（圖鑑、商店共用）
  el(id, o = {}) {
    const d = CARD[id];
    const price = d.noShop ? '不販售' : '💰' + (o.price ?? d.price);
    if (o.uid !== undefined && UI.blank && UI.blank.uid === o.uid && UI.blank.until > Date.now()) // 怨念：空白 5 秒
      return h('div', { class: `card blank ${o.big ? 'big' : ''}`, onclick: o.onclick }, h('div', { class: 'art' }, ''));
    return h('div', { class: `card ${d.color} ${o.big ? 'big' : ''} ${o.dim ? 'dim' : ''}`, onclick: o.onclick },
      h('div', { class: 'no' }, d.no || ''),
      h('div', { class: 'hd' }, d.name),
      o.back ? h('div', { class: 'txt' }, d.desc) : h('div', { class: 'art' }, ICON.card(id)),
      h('div', { class: 'ft' }, price, o.copy ? h('div', { class: 'cp' }, '複製品・用完消滅') : copyable(d) ? h('div', { class: 'cp' }, '📋 可複製') : null),
      o.shop ? h('div', { class: 'shop' }, '⚖') : null);
  },
};

const UI = {
  g: null, me: 0, feed: [], tmode: null, raf: 0,
  get v() { return UI.g.view(UI.me); },
  myTurn() { const g = UI.g; return g && !g.st.over && g.st.turn === UI.me && !!g._endTurn; },
  free() { return UI.myTurn() && !UI.g.busy && !UI.g.paused; },
  blank: null, // 怨念：{ uid, until }
  // 幽靈技能（單機直接呼叫規則；連線加入者送給房主）
  ghost(a) { if (Online.on && Online.role === 'guest') Lobby.conn.send({ t: 'ghost', a }); else { UI.g.ghostAct(UI.me, a); if (Online.on) Online.flush(); } },
  fx(ev) {
    if (ev.to && !ev.to.includes(UI.me)) return;
    if (ev.kind === 'show') return Fx.play(ev);
    if (ev.kind === 'say') return Say.show(ev);
    if (ev.kind === 'curse' && ev.pid === UI.me) { UI.blank = { uid: ev.uid, until: Date.now() + 5000 }; UI.refresh(); setTimeout(() => UI.refresh(), 5100); }
    if (ev.kind === 'dice') { Dice.show(ev); Sfx.play('land'); }
    if (ev.kind === 'trash') {
      const to = ev.pid === UI.me ? $('.me-bar') : document.querySelector(`.seat-o[data-pid="${ev.pid}"]`), st = $('#stage');
      if (!to || !st) return;
      const r = to.getBoundingClientRect(), s = st.getBoundingClientRect(), k = s.width / 1120;
      const e = h('div', { class: 'throw', style: `--x:${(r.left + r.width / 2 - s.left) / k}px;--y:${(r.top + r.height / 2 - s.top) / k}px` }, ev.icon);
      st.append(e); setTimeout(() => e.remove(), 1400);
    }
  },
  turnTime: 60, focus: null, // focus：在畫面中央放大的對手
  canPause() { return !Online.on || Online.role === 'host'; }, // 連線版只有房主能暫停
  togglePause() {
    const g = UI.g; if (!g || g.st.over) return;
    if (!UI.canPause()) return toast('只有房主能暫停');
    g.paused ? g.resume() : g.pause();
    if (Online.on) Online.flush();
  },
  rel(pid) { return (pid - UI.me + UI.g.st.players.length) % UI.g.st.players.length; }, // 1＝左手邊（下一位），順時針往上再到右邊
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

// 手牌展開：依滑鼠或手指的位置決定哪張放大（重畫後仍記得是哪張）
const Hand = {
  CW: 104, BIG: 1.25, hov: null, x0: 0, sp: 0, n: 0, k: -1,
  layout(root) {
    const els = [...root.children], n = els.length, big = Hand.CW * Hand.BIG;
    Hand.n = n; Hand.sp = n > 1 ? Math.min(37, (720 - big) / (n - 1)) : 0; Hand.x0 = 560 - (Hand.CW + (n - 1) * Hand.sp) / 2;
    Hand.k = els.findIndex(e => e.dataset.uid === Hand.hov);
    els.forEach((e, i) => {
      e.style.left = `${Hand.x0 + i * Hand.sp + (Hand.k >= 0 && i > Hand.k ? big - Hand.sp : 0)}px`;
      e.classList.toggle('open', i === Hand.k); e.classList.toggle('fold', i !== Hand.k && i !== n - 1);
    });
  },
  at(x, y) { // 舞台座標 → 第幾張（-1＝不在手牌上）
    const { x0, sp, n, k } = Hand, big = Hand.CW * Hand.BIG;
    if (!n || x < x0 || y < (k >= 0 ? 434 : 470)) return -1;
    if (k >= 0 && x >= x0 + k * sp) {
      const r = x0 + k * sp + big; if (x < r) return k;
      const j = k + 1 + Math.floor((x - r) / (sp || 1)); return j < n ? j : x < r + (n - 2 - k) * sp + Hand.CW && k < n - 1 ? n - 1 : -1;
    }
    const j = Math.floor((x - x0) / (sp || 1)); return j < n ? j : x < x0 + (n - 1) * sp + Hand.CW ? n - 1 : -1;
  },
  move(ev) {
    const root = document.querySelector('#screen .hand'), st = $('#stage'); if (!root || !st) return;
    const r = st.getBoundingClientRect(), s = r.width / 1120, i = ev.target && ev.target.closest && ev.target.closest('#layer') ? -1 : Hand.at((ev.clientX - r.left) / s, (ev.clientY - r.top) / s);
    const uid = i < 0 ? null : root.children[i].dataset.uid;
    if (uid !== Hand.hov) { Hand.hov = uid; Hand.layout(root); }
  },
};
document.addEventListener('pointermove', Hand.move); document.addEventListener('pointerdown', Hand.move);

const Table = {
  render() {
    const g = UI.g; if (!g) return;
    const v = UI.v, root = $('#screen');
    root.innerHTML = '';
    if (UI._fg !== g) { UI._fg = g; UI.focus = null; }
    // 像麻將桌：對手分在左、上、右三邊（順時針），自己在下方
    v.players.forEach(p => {
      if (p.id === UI.me) return; // 幽靈也留在座位上
      root.append(Table.seat(v, p));
    });
    root.append(h('button', { class: 'shop-btn', onclick: () => Dlg.shop() }, '⚖', h('small', {}, '商店')));
    root.append(h('div', { class: 'round-tag' }, `🕐 第 ${Math.min(v.round, (v.players.length * C.ROUNDS_PER_PLAYER))}／${(v.players.length * C.ROUNDS_PER_PLAYER)} 輪${v.round === 1 ? '（禁止攻擊）' : v.round >= (v.players.length * C.ROUNDS_PER_PLAYER) ? '（最終輪）' : ''}`));
    if (v.grenades && v.grenades.length) root.append(h('div', { class: 'bomb-tag', title: '輪到丟的人時爆炸，隨機炸一個人' }, `💣 ${v.grenades.map(x => v.players[x.by].name).join('、')}`));
    root.append(Table.me(v));
    if (UI.focus != null && UI.focus !== UI.me && v.players[UI.focus]) root.append(Table.opp(v, v.players[UI.focus]));
    if (g.paused) root.append(h('div', { class: 'pause-ov' }, h('div', {}, Online.on ? '⏸ 暫停中（房主暫停）' : '⏸ 暫停中'),
      UI.canPause() ? h('button', { class: 'btn primary', onclick: () => UI.togglePause() }, '▶ 繼續') : null));
    root.append(h('div', { class: 'top-btns' },
      h('button', { class: 'btn', title: '選單', onclick: () => Screens.gameMenu() }, '☰'),
      h('button', { class: `btn ${UI.canPause() ? '' : 'off'}`, title: UI.canPause() ? '暫停／繼續' : '只有房主能暫停', onclick: () => UI.togglePause() }, g.paused ? '▶' : '⏸'),
      h('button', { class: 'btn', title: '資訊（Tab）', onclick: () => Dlg.info() }, 'ⓘ'),
      h('button', { class: 'btn', title: '聲音開關', onclick: () => { Sfx.toggle(); Table.render(); } }, App.cfg.mute ? '🔇' : '🔊')));
    root.append(Table.logBox(v));
    root.append(h('button', { class: 'btn primary end-btn', disabled: !UI.free(), onclick: () => UI.act({ type: 'end' }) }, '結束'));
    if (UI.tmode) root.append(h('div', { class: 'banner' }, '🎯 ' + UI.tmode.label, h('button', { class: 'btn', onclick: () => { UI.tmode = null; Table.render(); } }, '取消')));
    Table.tick();
    if (Dlg.infoEl && Dlg.infoEl.isConnected) Dlg.renderInfo();
  },

  // 座位：3 人＝左上右各 1；4 人＝上 2；5 人＝上 3；6 人＝左右各 2、上 2；7 人＝左右各 2、上 3
  place(m, k) {
    const s = m >= 6 ? 2 : m >= 2 ? 1 : 0, n = m - 2 * s;
    if (k <= s) return { d: 'w', y: s === 2 ? [386, 238][k - 1] : 312, len: s === 2 ? 138 : 280, max: s === 2 ? 27 : 40 };
    if (k > m - s) return { d: 'e', y: s === 2 ? [238, 386][k - (m - s) - 1] : 312, len: s === 2 ? 138 : 280, max: s === 2 ? 27 : 40 };
    const w = 660 / n; return { d: 'n', x: 560 + (k - s - (n + 1) / 2) * w, len: Math.min(420, w - 14), max: 40 };
  },
  // 右上角：直接顯示最近的操作訊息，最新一則加亮（點一下看全部）
  logBox(v) {
    return h('div', { class: 'log-box', title: '點一下看全部紀錄', onclick: () => Dlg.log() },
      UI.g.st.log.filter(e => !e.to || e.to.includes(UI.me)).slice(-10).map((e, i, l) => h('div', { class: `${i === l.length - 1 ? 'last' : ''} ${e.kind === 'turn' ? 'turn' : ''} ${e.to ? 'private' : ''}` }, `${e.icon} ${e.text}`)));
  },
  // 持續狀態：繳械、限制、沉默（下回合／本回合）、嘲諷、懸賞
  status(v, pid) {
    const p = v.players[pid], r = [], N = { disarm: '繳械', limit: '限制', silence: '沉默' };
    const tag = (t, tip) => h('span', { class: 'st-tag', title: tip }, t);
    for (const k in N) {
      if (p.now && p.now[k]) r.push(tag(`${ICON.card(k)}${N[k]}·本回合`, `${N[k]}：這一回合生效`));
      else if (p.fx && p.fx[k]) r.push(tag(`${ICON.card(k)}${N[k]}·下回合`, `${N[k]}：他的下一回合生效`));
    }
    v.taunts.filter(t => (t.target ?? t.by) === pid).forEach(t => r.push((t.target ?? t.by) === t.by ? tag('😜嘲諷', '到他的下回合前，其他人只能攻擊他') : tag('📜通緝', `${v.players[t.by].name} 通緝他：其他人只能攻擊他`)));
    if (p.curtain) r.push(tag('🕶️黑幕', '到他的下回合前，窺探和揭露都只看到全黑'));
    if (p.tank) r.push(tag(`🏰坦克 ${p.tank.slot + 1}號·盾×${p.tank.shields}`, '攻擊他都會改打國王'));
    const gn = (v.grenades || []).filter(x => x.by === pid).length;
    if (gn) r.push(tag(`💣手雷${gn > 1 ? '×' + gn : ''}`, '下次輪到他時爆炸，隨機炸一個人'));
    const b = v.bounties.filter(x => x.target === pid).reduce((a, x) => a + x.amount, 0);
    if (b) r.push(tag(`🎯懸賞 ${b}`, '第一個打掉他棋子的人拿走'));
    return r;
  },
  allyTags(v, pid) {
    return v.alliances.filter(a => a.a === pid || a.b === pid).map(a => h('span', { class: 'ally', style: `background:${a.color}` }, '盟'));
  },
  piece(v, pid, slot, pre = 'pc') { // pre：座位上的棋子用 cp-，放大面板和自己的用 pc-
    const p = v.players[pid], s = p.pieces[slot], own = pid === UI.me || v.over;
    if (s === 'empty') return h('div', { class: 'pc empty' }, h('span', { class: 'no' }, slot + 1));
    const mk = v.marks.filter(m => m.target === pid && m.slot === slot).pop();
    const isT = UI.isTarget(pid, slot);
    const sk = p.skins && p.skins[slot] && SKINS.find(x => x[0] === p.skins[slot]);
    const job = p.jobs && p.jobs[slot];
    const icon = sk ? sk[1] : own ? (s === 'king' ? '👑' : job ? JOB[job].icon : '♟') : p.tank && p.tank.slot === slot ? '🏰' : '♟'; // 職業直接換掉棋子的樣子
    const fresh = p.fresh && p.fresh.includes(slot);
    return h('div', {
      class: `pc ${isT ? 'target' : ''} ${job ? 'job-' + job : ''} ${fresh ? 'fresh' : ''}`, id: `${pre}-${pid}-${slot}`, title: job ? JOB[job].name : fresh ? '新棋子：到他的下回合前受保護' : null,
      onclick: e => { e.stopPropagation(); if (pre === 'cp' && matchMedia('(pointer: coarse)').matches) Table.clickSeat(pid); else Table.clickPiece(pid, slot); }, // 手機：座位上的棋子太小，先放大再點
    }, icon, h('span', { class: 'no' }, slot + 1), mk ? h('span', { class: 'mk' }, ICON.mark(mk.result)) : null,
      pid === UI.me && p.decoys && p.decoys.includes(slot) ? h('span', { class: 'dc', title: '誘餌：下次有棋子要倒下時由它頂替' }, '🪆') : null,
      pid === UI.me && p.stands && p.stands.includes(slot) ? h('span', { class: 'sd', title: '替身' }, '🎎') : null,
      sk && own && s === 'king' ? h('span', { class: 'kb' }, '👑') : null);
  },
  // 對手：名字＋一排棋子，面朝中央
  seat(v, p) {
    const o = Table.place(v.players.length - 1, UI.rel(p.id)), N = p.pieces.length, pt = Math.min(o.max, o.len / N), sz = Math.max(18, pt - 5), L = pt * N + 10, side = o.d !== 'n';
    const hot = UI.tmode && (UI.isTarget(p.id, undefined) || p.pieces.some((_, i) => UI.isTarget(p.id, i)));
    const box = side ? `left:${o.d === 'w' ? 8 : 1040}px;top:${o.y - L / 2}px;width:72px;height:${L}px` : `left:${o.x - L / 2}px;top:6px;width:${L}px;height:72px`;
    return h('div', { class: `seat-o d-${o.d} ${v.turn === p.id && !v.over ? 'active' : ''} ${hot ? 'hot' : ''} ${UI.focus === p.id ? 'on' : ''} ${p.out ? 'out' : ''}`, 'data-pid': p.id, style: box + `;--s:${sz}px`, onclick: () => Table.clickSeat(p.id) },
      h('div', { class: 'nm-sq' }, p.out ? '👻 ' + p.name : p.name),
      p.pieces.map((_, i) => { const e = Table.piece(v, p.id, i, 'cp'), c = 5 + pt * (i + .5) - sz / 2; e.style.left = `${side ? (o.d === 'w' ? 68 - sz : 4) : c - 2}px`; e.style.top = `${side ? c - 2 : 68 - sz}px`; return e; }));
  },
  clickSeat(pid) {
    if (UI.isTarget(pid, undefined)) return Table.pick({ target: pid }); // 選玩家的牌：點小卡就算選他
    UI.focus = UI.focus === pid ? null : pid; Table.render();
  },
  // 畫面中央的放大面板：全部棋子、情報標記與詳細資訊
  opp(v, p) {
    const isPT = UI.isTarget(p.id, undefined), close = () => { UI.focus = null; Table.render(); };
    return h('div', { class: `opp focus ${v.turn === p.id && !v.over ? 'active' : ''} ${isPT ? 'target-p' : ''}`, onclick: () => isPT && Table.pick({ target: p.id }) },
      h('button', { class: 'x', onclick: e => { e.stopPropagation(); close(); } }, '✕'),
      h('div', { class: 'nm', onclick: e => { if (!isPT) { e.stopPropagation(); Dlg.playerMenu(p.id); } } },
        p.name, p.human && p.bot ? h('span', { class: 'bot' }, '🤖代打') : null, ...Table.allyTags(v, p.id), ...Table.status(v, p.id),
        h('span', { class: 'hc' }, `🂠${p.handCount}　⚔${p.kills}`)),
      p.out ? h('div', { class: 'hint' }, `👻 幽靈（第 ${p.place} 名）`) : h('div', { class: 'pieces' }, p.pieces.map((_, i) => Table.piece(v, p.id, i))));
  },
  // 幽靈面板（生存模式被淘汰後）
  ghostBar(v) {
    const p = v.players[UI.me], used = k => p.ghost && p.ghost[k] === v.round, all = v.players.filter(o => !o.out);
    const b = (k, t, fn) => h('button', { class: 'btn', disabled: v.over || used(k), onclick: fn }, t + (used(k) ? '（本輪已用）' : ''));
    return h('div', { class: 'me-bar ghost-bar' }, Say.btn(), h('div', { class: 'stat' }, h('span', {}, `👻 你是幽靈（第 ${p.place} 名）`)),
      b('prank', '🐶 調皮：把棋子變樣子', () => UI.startTarget('調皮：點選任一顆棋子', all.flatMap(o => o.pieces.map((s, i) => (s !== 'empty' ? { target: o.id, slot: i } : null)).filter(x => x)),
        async t => { const s = await Dlg.choose('要變成什麼？', SKINS.map(s => ({ label: s[1] + ' ' + s[2], value: s[0] }))); if (s) UI.ghost({ type: 'prank', ...t, skin: s }); })),
      b('curse', '👻 怨念：隨機一張手牌變空白', () => UI.ghost({ type: 'curse' })),
      b('trash', '💩 搗蛋：對玩家丟東西', () => UI.startTarget('搗蛋：點選一位玩家', all.map(o => ({ target: o.id })),
        async t => { const s = await Dlg.choose('要丟什麼？', TRASH.map(s => ({ label: s[1] + ' ' + s[2], value: s[0] }))); if (s) UI.ghost({ type: 'trash', ...t, item: s }); })));
  },
  me(v) {
    const p = v.players[UI.me], g = UI.g, frag = document.createDocumentFragment();
    if (p.out) { frag.append(Table.ghostBar(v)); return frag; }
    const sk = SKILL[p.skill], kingAlive = p.pieces.includes('king');
    const skUsable = UI.free() && g.skillTargets(UI.me).length > 0;
    frag.append(h('div', { class: `me-bar ${v.turn === UI.me && !v.over ? 'active' : ''}` },
      Say.btn(), h('div', { class: 'me-name' }, p.name),
      h('div', { class: 'stat' }, h('span', {}, `💰 ${p.coins}`), h('span', {}, `⚔ 剩 ${UI.myTurn() ? p.attacksLeft : '-'} 次`)),
      h('div', { class: 'stat' }, h('span', {}, `擊殺 ${p.kills}`), h('span', { class: 'timer', id: 'timer' }, '')),
      sk ? h('button', { class: `skill-btn ${kingAlive ? '' : 'dead'} ${skUsable ? 'usable' : ''}`, onclick: () => Dlg.skill() }, `${ICON.skill(sk.id)} 國王技能：${sk.name}${p.kingJob ? `（${JOB[p.kingJob].icon}${JOB[p.kingJob].name}）` : ''}`) : null));
    const tags = [...Table.allyTags(v, UI.me), ...Table.status(v, UI.me)];
    if (tags.length) frag.append(h('div', { class: 'my-tags' }, tags));
    // 自己的棋子：排一排，靠近自己
    const N = p.pieces.length, pt = Math.min(64, 450 / N), sz = Math.min(48, pt - 3);
    frag.append(h('div', { class: 'my-pieces rows', style: `--s:${sz}px` }, p.pieces.map((_, i) => {
      const e = Table.piece(v, UI.me, i);
      e.style.left = `${560 + (i - (N - 1) / 2) * pt - sz / 2}px`; e.style.top = `${418 - sz / 2}px`;
      return e;
    })));
    const rc = { type: 'recruit' }, rp = g.recruitPrice(UI.me);
    frag.append(h('button', { class: `btn recruit-btn ${UI.free() && g.legal(UI.me, rc) ? '' : 'off'}`, onclick: () => (UI.free() && g.legal(UI.me, rc) ? UI.act(rc) : toast('🚫 ' + (UI.myTurn() ? g.whyNot(UI.me, rc) : '還沒輪到你'))) }, `➕ 招募 💰${rp}`));
    if (S.jobs(g.P(UI.me), 'priest')) {
      const ra = { type: 'raise', i: 0 }, can = UI.free() && g.legal(UI.me, ra);
      frag.append(h('button', { class: `btn recruit-btn raise-btn ${can ? '' : 'off'}`, onclick: () => (can ? Dlg.raise() : toast('🚫 ' + (UI.myTurn() ? g.whyNot(UI.me, ra) : '還沒輪到你'))) }, '😇 復活'));
    }
    // 手牌：平放收攏，只露出左邊；滑鼠或手指移到哪張，那張就放大露出
    const n = p.hand.length, hand = h('div', { class: 'hand' });
    p.hand.forEach((c, i) => {
      const can = UI.free() && g.cardTargets(UI.me, c.uid).length > 0;
      const el = Cards.el(c.id, { uid: c.uid, shop: c.shop, copy: c.copy, dim: !can, onclick: () => Dlg.cardView(c) });
      el.dataset.uid = c.uid; el.style.zIndex = i + 1; hand.append(el);
    });
    Hand.layout(hand);
    frag.append(hand);
    return frag;
  },

  clickPiece(pid, slot) {
    if (UI.tmode) { // 選玩家時，點他的棋子也算選他
      if (UI.isTarget(pid, slot)) Table.pick({ target: pid, slot });
      else if (pid !== UI.me && UI.isTarget(pid, undefined)) Table.pick({ target: pid });
      return;
    }
    if (UI.g.st.over) { toast('遊戲已結束'); return; }
    if (pid === UI.me) Dlg.ownMenu(slot); else Dlg.pieceMenu(pid, slot);
  },
  pick(t) { const m = UI.tmode; UI.tmode = null; m.cb(t); },

  tick() {
    const t = $('#timer'); if (!t) return;
    const d = UI.g && UI.g.deadline && UI.myTurn() ? Math.max(0, Math.ceil((UI.g.deadline - Date.now()) / 1000)) : null;
    t.textContent = d === null ? (UI.myTurn() && !UI.g.paused && !UI.turnTime ? '⏱ 不限時' : '') : `⏱ ${d}`;
    t.classList.toggle('low', d !== null && d <= 10);
  },
  flash(pid, slot) {
    [`pc-${pid}-${slot}`, `cp-${pid}-${slot}`].forEach(id => {
      const e = document.getElementById(id);
      if (e) { e.classList.add('flash'); setTimeout(() => e.classList.remove('flash'), 600); }
    });
  },
};
setInterval(() => Table.tick(), 250);

const MSG_MS = [2000, 1600, 1300, 1100, 1000]; // 依顯示速度，最少 1 秒
const Feed = {
  q: [], cur: null, busy: false, waiters: [], n: 0, timer: 0,
  push(ev) { Sfx.event(ev); if (ev.kind === 'hand') Dlg.showHand(ev); if (ev.kind === 'minor') return; Feed.q.push(ev); if (!Feed.busy) Feed.next(); }, // 次要訊息只進紀錄
  next() {
    if (!Feed.q.length) { Feed.busy = false; Feed.waiters.splice(0).forEach(r => r()); return; }
    Feed.busy = true; Feed.cur = Feed.q.shift(); Feed.n++; 
    Feed.timer = setTimeout(Feed.next, MSG_MS[App.cfg.speed - 1]);
  },
  drain() { return Feed.busy ? new Promise(r => Feed.waiters.push(r)) : Promise.resolve(); },
  reset() { clearTimeout(Feed.timer); Feed.q = []; Feed.cur = null; Feed.busy = false; Feed.waiters = []; },
};
