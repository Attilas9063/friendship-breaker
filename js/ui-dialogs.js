// 視窗：卡牌放大、行動選單、商店、回應視窗、資訊面板、紀錄、結盟邀請
function toast(t) { const b = $('#toast'); b.innerHTML = ''; b.append(h('div', {}, t)); clearTimeout(toast.t); toast.t = setTimeout(() => (b.innerHTML = ''), 1600); }

const Dlg = {
  open(content, o = {}) {
    const box = h('div', { class: 'dlg' }, o.title ? h('h2', {}, o.title) : null, content);
    const mask = h('div', { class: 'mask' }, box);
    if (o.keep) mask.dataset.keep = '1';
    const close = () => { mask.remove(); o.onClose && o.onClose(); };
    if (o.x !== false) box.append(h('button', { class: 'btn close', onclick: close }, o.xText || '✕'));
    if (!o.keep) mask.addEventListener('click', e => { if (e.target === mask) close(); });
    $('#layer').append(mask);
    return { close, box };
  },
  closeAll() { document.querySelectorAll('#layer .mask:not([data-keep])').forEach(m => m.remove()); },
  confirm(title, desc, o = {}) {
    return new Promise(res => {
      let d;
      const done = v => { d.close(); res(v); };
      d = Dlg.open(h('div', {}, desc ? h('p', { style: 'max-width:520px' }, desc) : null,
        h('div', { class: 'row' }, h('button', { class: 'btn ok', onclick: () => done(true) }, '✔'), h('button', { class: 'btn no', onclick: () => done(false) }, '✖'))),
        { title, x: false, keep: o.keep });
    });
  },
  choose(title, opts, o = {}) { // opts: [{label, value, disabled}]
    return new Promise(res => {
      let d;
      const done = v => { d.close(); res(v); };
      d = Dlg.open(h('div', { class: 'opt-list' }, opts.map(x => (x.disabled && x.why
        ? h('button', { class: 'btn off', onclick: () => toast('🚫 ' + x.why) }, x.label, h('div', { style: 'font-size:.7em;opacity:.85;margin-top:2px' }, '🚫 ' + x.why))
        : h('button', { class: 'btn', disabled: x.disabled, onclick: () => done(x.value) }, x.label))),
        o.cancel !== false ? h('button', { class: 'btn no', style: 'font-size:1em', onclick: () => done(null) }, o.cancel || '取消') : null), { title, x: false, keep: o.keep });
    });
  },

  // ---------- 卡牌 ----------
  cardView(c) {
    const g = UI.g, can = UI.free() && g.cardTargets(UI.me, c.uid).length > 0, d = CARD[c.id], sp = g.sellPrice(c);
    const why = !UI.myTurn() ? '還沒輪到你' : d.target === 'respond' ? '藍色牌：別人對你行動時才能使用' : '目前沒有合法目標';
    const dd = Dlg.open(h('div', {},
      h('div', { class: 'row' }, Cards.el(c.id, { big: true, shop: c.shop }), Cards.el(c.id, { big: true, back: true, shop: c.shop })),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', disabled: !can, onclick: () => { dd.close(); Dlg.useCard(c); } }, '使用'),
        sp !== null ? h('button', { class: 'btn', disabled: !UI.free(), onclick: () => { dd.close(); UI.act({ type: 'sell', uid: c.uid }); } }, `出售 +💰${sp}`) : null,
        h('button', { class: 'btn', onclick: () => dd.close() }, '取消')),
      sp !== null ? h('div', { class: 'hint' }, c.shop ? '出售價＝買價 -1；商店的牌賣掉後直接銷毀' : '出售價＝買價 -1；賣掉的牌進棄牌堆') : null,
      can ? null : h('div', { class: 'hint' }, why)), { x: false });
  },
  async useCard(c) {
    const g = UI.g, d = CARD[c.id], list = g.cardTargets(UI.me, c.uid);
    const play = t => UI.act({ type: 'play', uid: c.uid, ...t });
    if (d.id === 'replace') { const u = await Dlg.multi(c); if (u) play({ uids: u }); return; }
    if (d.target === 'none') return play({});
    if (d.target === 'slotNo') {
      const s = await Dlg.choose(`${d.name}：選一個號位`, list.map(t => ({ label: `${t.slot + 1} 號位`, value: t.slot })));
      if (s !== null) play({ slot: s });
      return;
    }
    const who = `${d.name}：點選一位對手`;
    const label = { anySlot: `${d.name}：點選一顆對手的棋子`, handPlayer: who, player: who, other: who, bounty: who, shufflePlayer: who,
      allied: `${d.name}：點選有盟約的其中一人`, ownGuard: `${d.name}：點選你的一顆護衛`, decoyGuard: `${d.name}：點選你的一顆護衛當誘餌` }[d.target];
    UI.startTarget(label, list, async t => {
      if (d.id === 'bounty') { const n = await Dlg.amount(g.P(UI.me).coins); if (n) play({ ...t, amount: n }); return; }
      play(t);
    });
  },
  amount(max) { // 懸賞金額
    return new Promise(res => {
      let d;
      const inp = h('input', { class: 'txt-in', type: 'number', min: 1, max, value: Math.min(3, max) });
      const done = v => { d.close(); res(v); };
      const ok = () => { const n = Math.floor(+inp.value); if (!(n >= 1 && n <= max)) return toast(`請輸入 1～${max}`); done(n); };
      d = Dlg.open(h('div', {}, h('p', { class: 'hint' }, `先從你的金幣扣掉；金額公開。你有 💰 ${max}`), inp,
        h('div', { class: 'row' }, h('button', { class: 'btn ok', onclick: ok }, '✔'), h('button', { class: 'btn no', onclick: () => done(null) }, '✖'))), { title: '🎯 懸賞金額', x: false });
    });
  },
  multi(card) { // 替換：多選手牌
    return new Promise(res => {
      let d; const sel = new Set();
      const list = UI.g.P(UI.me).hand.filter(x => x.uid !== card.uid);
      const go = h('button', { class: 'btn primary', disabled: true }, '替換 0 張');
      const els = list.map(x => { const e = Cards.el(x.id, { shop: x.shop, onclick: () => { sel.has(x.uid) ? sel.delete(x.uid) : sel.add(x.uid); e.classList.toggle('picked'); go.disabled = !sel.size; go.textContent = `替換 ${sel.size} 張`; } }); return e; });
      go.addEventListener('click', () => { d.close(); res([...sel]); });
      d = Dlg.open(h('div', {}, h('p', { class: 'hint' }, '點選要丟掉的牌，再從牌庫抽回同樣張數'), h('div', { class: 'row wrap' }, els),
        h('div', { class: 'row' }, go, h('button', { class: 'btn', onclick: () => { d.close(); res(null); } }, '取消'))), { title: '♻ 替換', x: false });
    });
  },
  order(cards) { // 情報：重新排序，第一張是最上面
    return new Promise(res => {
      let d; const arr = cards.slice(), box = h('div', { class: 'row' });
      const draw = () => {
        box.innerHTML = '';
        arr.forEach((c, i) => box.append(h('div', { class: 'ord' }, h('div', { class: 'hint' }, i === 0 ? '最上面' : `第 ${i + 1} 張`), Cards.el(c.id, {}),
          h('div', { class: 'row' }, h('button', { class: 'btn', disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; draw(); } }, '◀'),
            h('button', { class: 'btn', disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; draw(); } }, '▶')))));
      };
      draw();
      d = Dlg.open(h('div', {}, h('p', { class: 'hint' }, '左邊是牌庫最上面，下一位玩家會先抽到'), box,
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { d.close(); res(arr.map(c => c.uid)); } }, '確定順序'))), { title: '📜 情報：重新排序', x: false, keep: true });
    });
  },

  // ---------- 行動選單 ----------
  pieceMenu(pid, slot) {
    const g = UI.g, me = g.P(UI.me), card = id => me.hand.find(c => c.id === id);
    const opts = [];
    const a = { type: 'attack', target: pid, slot };
    opts.push({ label: `⚔ 攻擊（本回合剩 ${me.attacksLeft} 次）`, value: a, disabled: !g.legal(UI.me, a) });
    for (const id of ['peek', 'reveal']) {
      const c = card(id);
      if (c) { const x = { type: 'play', uid: c.uid, target: pid, slot }; opts.push({ label: `${ICON.card(id)} ${CARD[id].name}（卡牌）`, value: x, disabled: !g.legal(UI.me, x) }); }
    }
    if (me.skill === 'insight' || me.skill === 'bomb') {
      const x = { type: 'skill', target: pid, slot };
      opts.push({ label: `${ICON.skill(me.skill)} ${SKILL[me.skill].name}（國王技能）`, value: x, disabled: !g.legal(UI.me, x) });
    }
    opts.forEach(o => { if (o.disabled) o.why = g.whyNot(UI.me, o.value); });
    Dlg.choose(`${g.name(pid)} 的 ${slot + 1} 號位`, opts).then(x => x && UI.act(x));
  },
  ownMenu(slot) {
    const g = UI.g, me = g.P(UI.me), opts = [];
    if (!me.pieces[slot]) return;
    const sw = me.hand.find(c => c.id === 'swap');
    if (sw) { const x = { type: 'play', uid: sw.uid, slot }; opts.push({ label: '🔄 換位：國王移到這裡（卡牌）', value: x, disabled: !g.legal(UI.me, x) }); }
    if (me.skill === 'phantom') { const x = { type: 'skill', slot }; opts.push({ label: '👻 幻影：國王移到這裡（國王技能）', value: x, disabled: !g.legal(UI.me, x) }); }
    const dc = me.hand.find(c => c.id === 'decoy');
    if (dc && !me.pieces[slot].king) { const x = { type: 'play', uid: dc.uid, slot }; opts.push({ label: me.pieces[slot].decoy ? '🪆 這顆已經是誘餌' : '🪆 誘餌：被窺探或揭露時顯示成國王（卡牌）', value: x, disabled: !g.legal(UI.me, x) }); }
    if (!S.hasKing(me)) { const x = { type: 'revive', slot }; opts.push({ label: `👑 國王復活：讓這顆護衛成為國王（${C.REVIVE_COST} 金幣）`, value: x, disabled: !g.legal(UI.me, x) }); }
    if (!opts.length) { toast(me.pieces[slot].king ? '這是你的國王' : '這是你的護衛'); return; }
    opts.forEach(o => { if (o.disabled) o.why = g.whyNot(UI.me, o.value); });
    Dlg.choose(`你的 ${slot + 1} 號位（${me.pieces[slot].king ? '國王' : '護衛'}）`, opts).then(x => x && UI.act(x));
  },
  playerMenu(pid) {
    const g = UI.g, me = g.P(UI.me), opts = [];
    if (!UI.free()) { toast('還沒輪到你'); return; }
    if (S.allied(g.st, UI.me, pid)) { const x = { type: 'break', target: pid }; opts.push({ label: `💔 絕交（${C.BREAK_COST} 金幣）`, value: x, disabled: !g.legal(UI.me, x) }); }
    else { const x = { type: 'ally', target: pid }, busy = S.allyOf(g.st, UI.me).length ? '（你已有盟友，要先絕交）' : S.allyOf(g.st, pid).length ? '（對方已有盟友）' : ''; opts.push({ label: `🤝 邀請結盟（對方同意後扣 ${C.ALLY_COST} 金幣）${busy}`, value: x, disabled: !g.legal(UI.me, x) }); }
    const seen = new Set();
    for (const c of me.hand) { // 對玩家使用的牌
      const d = CARD[c.id];
      if (seen.has(c.id) || !['handPlayer', 'player', 'other', 'allied', 'shufflePlayer', 'bounty'].includes(d.target)) continue;
      seen.add(c.id);
      const x = { type: 'play', uid: c.uid, target: pid };
      opts.push({ label: `${ICON.card(c.id)} ${d.name}（卡牌）`, value: x, disabled: !g.match(g.cardTargets(UI.me, c.uid), x) });
    }
    opts.forEach(o => { if (o.disabled) o.why = g.whyNot(UI.me, o.value); });
    Dlg.choose(g.name(pid), opts).then(async x => {
      if (!x) return;
      if (x.type === 'play' && CARD[me.hand.find(c => c.uid === x.uid)?.id]?.id === 'bounty') { const n = await Dlg.amount(me.coins); if (!n) return; x.amount = n; }
      UI.act(x);
    });
  },
  async skill() {
    const g = UI.g, me = g.P(UI.me), sk = SKILL[me.skill];
    if (!sk) return;
    const desc = h('p', { style: 'max-width:480px;margin-top:10px;color:#ccd' }, sk.desc);
    if (!sk.active) {
      Dlg.open(h('div', {}, h('p', { style: 'color:var(--gold)' }, '被動技能，自動觸發'), desc, S.hasKing(me) ? null : h('p', { class: 'hint' }, '國王已倒下，技能失效（國王復活後恢復）')), { title: `${ICON.skill(sk.id)} 國王技能：${sk.name}`, xText: '關閉' });
      return;
    }
    const list = g.skillTargets(UI.me), ok = UI.free() && list.length > 0;
    const why = !S.hasKing(me) ? '國王已倒下，技能失效（國王復活後恢復）' : !UI.myTurn() ? '還沒輪到你' : sk.once && me.used[sk.id] ? (sk.once === 'game' ? '這局已經用過了' : '這一輪已經用過了') : '目前沒有合法目標';
    const d = Dlg.open(h('div', {}, h('p', {}, '要使用國王技能嗎？'),
      h('div', { class: 'row' }, h('button', { class: 'btn ok', disabled: !ok, onclick: () => { d.close(); go(); } }, '✔'), h('button', { class: 'btn no', onclick: () => d.close() }, '✖')),
      desc, ok ? null : h('div', { class: 'hint' }, why)), { title: `${ICON.skill(sk.id)} 國王技能：${sk.name}`, x: false });
    const go = () => {
      if (sk.id === 'assassin') return UI.act({ type: 'skill' });
      const label = { phantom: '幻影：點選你的一顆護衛', insight: '洞察：點選一顆對手的棋子', bomb: '自爆：點選要炸的對手棋子' }[sk.id];
      UI.startTarget(label, list, t => UI.act({ type: 'skill', ...t }));
    };
  },

  // ---------- 商店 ----------
  shop() {
    const g = UI.g;
    const items = [];
    const dim = () => items.forEach(([e, pr]) => { e.style.filter = g.P(UI.me).coins < pr ? 'grayscale(.8) brightness(.55)' : ''; });
    const grid = h('div', { class: 'shop-grid' }, CARDS.filter(c => g.price(UI.me, c.id) !== null).map(c => {
      const pr = g.price(UI.me, c.id);
      const e = Cards.el(c.id, { price: pr, onclick: async () => {
        if (g.P(UI.me).coins < pr) { // 金幣不足：仍可看說明，但不能買
          const d = Dlg.open(h('div', {}, h('p', {}, c.desc), h('p', { class: 'hint', style: 'color:#f87171' }, `💰 金幣不足，無法購買（需要 ${pr}，你有 ${g.P(UI.me).coins}）`),
            h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => d.close() }, '關閉'))), { title: `${c.no} ${c.name}`, x: false });
          return;
        }
        if (!UI.free()) return toast('只能在自己的回合購買');
        if (await Dlg.confirm(`購買「${c.name}」，${pr} 金幣？`, c.desc)) { await UI.g.humanAct({ type: 'buy', id: c.id }, UI.me); coins.textContent = `你有 💰 ${g.P(UI.me).coins}`; dim(); }
      } });
      items.push([e, pr]); return e;
    }));
    dim();
    const coins = h('div', { class: 'hint', style: 'text-align:left;font-size:1.1em' }, `你有 💰 ${g.P(UI.me).coins}`);
    Dlg.open(h('div', {}, coins, h('div', { class: 'hint', style: 'margin-bottom:8px' }, '購買內容不公開；商店的牌用完就銷毀。點卡片購買。'), grid), { title: '⚖ 商店', xText: '離開' });
  },

  // ---------- 資訊與紀錄 ----------
  info() {
    const v = UI.v;
    Dlg.open(h('div', {}, h('table', { class: 'table-info' },
      h('tr', {}, h('th', {}, '玩家'), h('th', {}, '擊殺'), h('th', {}, '棋子'), h('th', {}, '手牌'), h('th', {}, '盟約')),
      v.players.map(p => h('tr', {}, h('td', {}, p.name), h('td', {}, p.kills), h('td', {}, p.alive), h('td', {}, p.handCount), h('td', {}, ...Table.allyTags(v, p.id))))),
    h('p', { class: 'hint', style: 'margin-top:8px' }, '資訊在打開面板時更新；有變化時請關閉後重新打開。')),
    { title: 'ⓘ 資訊面板', xText: '關閉' });
  },
  log() {
    const list = h('div', { class: 'log-list' }, UI.g.st.log.filter(e => !e.to || e.to.includes(UI.me)).map(e => h('div', { class: `${e.kind === 'turn' ? 'turn' : ''} ${e.to ? 'private' : ''}` }, `${e.icon} ${e.text}`)));
    Dlg.open(list, { title: '📜 行為紀錄（藍字只有你看得到）', xText: '關閉' });
    list.scrollTop = 1e6;
  },

  // ---------- 回應詢問（規則問真人） ----------
  async ask(req) {
    const g = UI.g, me = g.P(UI.me), K = { keep: true, cancel: '不使用' };
    const kq = s => (me.pieces[s] ? (me.pieces[s].king ? '國王' : '護衛') : '');
    switch (req.kind) {
      case 'defend': {
        const c = await Dlg.choose(`⚔ ${g.name(req.attacker)} 攻擊你的 ${req.slot + 1} 號位（${kq(req.slot)}）`, req.cards.map(c => ({ label: `${ICON.card(c.id)} ${CARD[c.id].name}：${CARD[c.id].desc}`, value: c })), K);
        if (!c) return null;
        if (c.id === 'frame') {
          const t = await Dlg.choose('嫁禍：把攻擊轉給誰？', req.frameTo.map(id => ({ label: g.name(id), value: id })), K);
          return t === null ? null : { uid: c.uid, frameTo: t };
        }
        if (c.id === 'counter') {
          const s = await Dlg.choose(`反擊：攻擊 ${g.name(req.attacker)} 的哪個號位？`, req.counterSlots.map(s => ({ label: `${s + 1} 號位`, value: s })), K);
          return s === null ? null : { uid: c.uid, counterSlot: s };
        }
        return { uid: c.uid };
      }
      case 'allyDefend': return Dlg.confirm(`🛡 盟友 ${g.name(req.victim)} 的 ${req.slot + 1} 號位被 ${g.name(req.attacker)} 攻擊`, '要替盟友打出一張「護盾」嗎？', K);
      case 'inspectDefend': {
        const c = await Dlg.choose(`${req.pub ? '📢' : '👁'} ${g.name(req.by)} ${req.pub ? '揭露' : '窺探'}你的 ${req.slot + 1} 號位（${kq(req.slot)}）`, req.options.map(c => ({ label: `${ICON.card(c.id)} ${CARD[c.id].name}：${CARD[c.id].desc}`, value: c.uid })), K);
        return c;
      }
      case 'allyInvite': return Dlg.confirm(`🤝 ${g.name(req.from)} 邀請你結盟`, `同意後由對方付 ${C.ALLY_COST} 金幣。盟友之間不能互相攻擊，可以替盟友打出護盾。`, K);
      case 'pass': {
        return new Promise(res => {
          let d;
          d = Dlg.open(h('div', { class: 'row' }, me.hand.map(c => Cards.el(c.id, { shop: c.shop, onclick: () => { d.close(); res(c.uid); } }))), { title: '🌬 大風吹：選一張牌傳給左邊的人', x: false, keep: true });
        });
      }
      case 'sabotage': {
        return new Promise(res => {
          let d; const sel = new Set();
          const go = h('button', { class: 'btn primary', disabled: true }, '棄掉 0／2 張');
          const els = me.hand.map(x => { const e = Cards.el(x.id, { shop: x.shop, onclick: () => {
            if (sel.has(x.uid)) sel.delete(x.uid); else if (sel.size < 2) sel.add(x.uid); else return;
            e.classList.toggle('picked'); go.disabled = sel.size !== 2; go.textContent = `棄掉 ${sel.size}／2 張`; } }); return e; });
          go.addEventListener('click', () => { d.close(); res([...sel]); });
          d = Dlg.open(h('div', {}, h('p', { class: 'hint' }, '點選 2 張要棄掉的牌'), h('div', { class: 'row wrap' }, els), h('div', { class: 'row' }, go)),
            { title: `🔨 ${g.name(req.by)} 對你使用破壞`, x: false, keep: true });
        });
      }
      case 'robDefend': return Dlg.choose(`💰 ${g.name(req.by)} 搶劫你`, req.options.map(c => ({ label: `${ICON.card(c.id)} ${CARD[c.id].name}：${CARD[c.id].desc}`, value: c.uid })), K);
      case 'intel': return Dlg.order(req.cards);
      case 'puppet': return Dlg.choose('🎎 魁儡發動：選一顆護衛成為新國王', req.slots.map(s => ({ label: `${s + 1} 號位`, value: s })), { keep: true, cancel: false });
    }
    return null;
  },
};
