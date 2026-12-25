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

  // 兩格並排的小格選單；item：{ icon, name, note, value, disabled, why }
  grid(title, items, hint) {
    return new Promise(res => {
      let d;
      const done = v => { d.close(); res(v); };
      d = Dlg.open(h('div', {}, hint ? h('div', { class: 'hint', style: 'margin:0 0 8px' }, hint) : null, h('div', { class: 'cell-grid' },
        items.map(x => h('button', { class: `btn cell ${x.disabled ? 'off' : ''}`, onclick: () => (x.disabled ? toast('🚫 ' + (x.why || '現在不能這樣做')) : done(x.value)) }, h('b', {}, `${x.icon} ${x.name}`), x.note ? h('small', {}, x.note) : null)),
        h('button', { class: 'btn cell no', onclick: () => done(null) }, h('b', {}, '✕ 取消')))), { title, x: false });
    });
  },
  // 不是自己的回合也能打開選單看，只是不能按
  lock(opts) { const g = UI.g, w = UI.free() ? null : UI.myTurn() ? '上一個動作還沒結束' : '還沒輪到你'; opts.forEach(o => { if (w) { o.disabled = true; o.why = w; } else if (o.disabled) o.why = g.whyNot(UI.me, o.value); }); return w; },

  // ---------- 卡牌 ----------
  cardView(c) {
    const g = UI.g, can = UI.free() && g.cardTargets(UI.me, c.uid).length > 0, d = CARD[c.id], sp = g.sellPrice(c, UI.me);
    const cp = { type: 'copy', uid: c.uid }, copy = S.jobs(g.P(UI.me), 'worker') > 0 && copyable(d);
    const why = !UI.myTurn() ? '還沒輪到你' : d.target === 'respond' ? '藍色牌：別人對你行動時才能使用' : g.whyNot(UI.me, { type: 'play', uid: c.uid });
    const dd = Dlg.open(h('div', {},
      h('div', { class: 'row' }, Cards.el(c.id, { uid: c.uid, big: true, shop: c.shop, copy: c.copy }), Cards.el(c.id, { uid: c.uid, big: true, back: true, shop: c.shop, copy: c.copy })),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', disabled: !can, onclick: () => { dd.close(); Dlg.useCard(c); } }, '使用'),
        sp !== null ? h('button', { class: 'btn', disabled: !UI.free(), onclick: () => { dd.close(); UI.act({ type: 'sell', uid: c.uid }); } }, `出售 +💰${sp}`) : null,
        copy ? h('button', { class: 'btn', disabled: !(UI.free() && g.legal(UI.me, cp)), onclick: () => { dd.close(); UI.act(cp); } }, '🔧 工人：複製') : null,
        h('button', { class: 'btn', onclick: () => dd.close() }, '取消')),
      sp !== null ? h('div', { class: 'hint' }, c.shop ? '出售價＝買價 -1；商店的牌賣掉後直接銷毀' : '出售價＝買價 -1；賣掉的牌進棄牌堆') : null,
      can ? null : h('div', { class: 'hint' }, why)), { x: false });
  },
  async useCard(c) {
    const g = UI.g, list = g.cardTargets(UI.me, c.uid);
    const play = t => UI.act({ type: 'play', uid: c.uid, ...t });
    if (c.id === 'replace') { const u = await Dlg.multi(c); if (u) play({ uids: u }); return; }
    return Dlg.target(c.id, list, play);
  },
  // 選目標（手牌和狡詐共用）
  async target(id, list, play) {
    const g = UI.g, d = CARD[id];
    if (['none', 'purify', 'release', 'roulette', 'grenade'].includes(d.target)) return play({});
    if (d.target === 'bomber') { // 先選自己的小兵，再選對手的棋子；最後一顆要再確認
      const me = g.P(UI.me);
      return UI.startTarget('自殺客：點選你要犧牲的小兵', S.guardSlots(me).map(slot => ({ slot })), o => UI.startTarget(`自殺客：${o.slot + 1} 號位要跟誰同歸於盡？點選對手的一顆棋子`, list, async t => {
        if (S.alive(me) === 1 && !await Dlg.confirm('🧨 這是你最後一顆棋子，用了你也會出局。確定嗎？', '')) return;
        play({ ...t, own: o.slot });
      }));
    }
    if (d.target === 'slotNo') {
      const s = await Dlg.choose(`${d.name}：選一個號位`, list.map(t => ({ label: `${t.slot + 1} 號位`, value: t.slot })));
      if (s !== null) play({ slot: s });
      return;
    }
    const who = `${d.name}：點選一位對手`;
    const label = { anySlot: `${d.name}：點選一顆對手的棋子`, handPlayer: who, player: who, other: who, bounty: who, shufflePlayer: who,
      allied: `${d.name}：點選有盟約的其中一人`, ownGuard: `${d.name}：點選你的一顆小兵`, decoyGuard: `${d.name}：點選你的一顆小兵當誘餌`,
      standGuard: `${d.name}：點選你的一顆小兵當替身`, duelPlayer: who, convertSlot: `${d.name}：點選一顆對手的棋子` }[d.target];
    UI.startTarget(label, list, async t => {
      if (d.id === 'bounty') { const n = await Dlg.amount(g.P(UI.me).coins); if (n) play({ ...t, amount: n }); return; }
      play(t);
    });
  },
  losePick(n) { // 自己選要失去的棋子
    return new Promise(res => {
      let d; const sel = new Set(), me = UI.g.P(UI.me);
      document.querySelectorAll('.dice-show').forEach(e => e.remove());
      const go = h('button', { class: 'btn primary', disabled: true }, `失去 0／${n} 顆`);
      const pcs = me.pieces.map((p, i) => p && h('div', { class: 'lose-cell' }, h('div', { class: 'pc', onclick: e => {
        if (sel.has(i)) sel.delete(i); else if (sel.size < n) sel.add(i); else return toast(`只要選 ${n} 顆`);
        e.currentTarget.classList.toggle('sel'); go.disabled = sel.size !== n; go.textContent = `失去 ${sel.size}／${n} 顆`; } }, p.king ? '👑' : p.job ? JOB[p.job].icon : '♟'), h('small', {}, `${i + 1} ${p.king ? '國王' : p.job ? JOB[p.job].name : '小兵'}`)));
      go.addEventListener('click', () => { d.close(); res([...sel]); });
      d = Dlg.open(h('div', {}, h('div', { class: 'row wrap king-pick' }, pcs), h('div', { class: 'row' }, go)), { title: `💀 選 ${n} 顆要失去的棋子`, x: false, keep: true });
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
    const seen = new Set();
    for (const c of me.hand) { // 對棋子使用的牌：窺探、揭露、策反
      const d = CARD[c.id];
      if (seen.has(c.id) || !['anySlot', 'convertSlot'].includes(d.target)) continue;
      seen.add(c.id);
      const x = { type: 'play', uid: c.uid, target: pid, slot };
      opts.push({ label: `${ICON.card(c.id)} ${d.name}（卡牌）`, value: x, disabled: !UI.free() || !g.match(g.cardTargets(UI.me, c.uid), x) });
    }
    if (me.skill === 'charm') {
      const x = { type: 'skill', target: pid, slot };
      opts.push({ label: `${ICON.skill(me.skill)} 魅惑：策反這顆（國王技能）`, value: x, disabled: !g.legal(UI.me, x) });
    }
    Dlg.lock(opts);
    Dlg.choose(`${g.name(pid)} 的 ${slot + 1} 號位`, opts).then(async x => {
      if (!x) return;
      UI.act(x);
    });
  },
  ownMenu(slot) {
    const g = UI.g, me = g.P(UI.me), pc = me.pieces[slot], opts = [];
    if (!pc) return;
    const add = (icon, name, note, value) => opts.push({ icon, name, note, value, disabled: !g.legal(UI.me, value) }), card = id => me.hand.find(c => c.id === id);
    let c;
    if ((c = card('swap'))) add('🔄', '換位（卡牌）', '國王移到這裡', { type: 'play', uid: c.uid, slot });
    if (!pc.king) {
      if ((c = card('double'))) add('🎎', '替身（卡牌）', pc.stand ? '這顆已經是替身' : '國王被命中時和這顆換位', { type: 'play', uid: c.uid, slot });
      if ((c = card('decoy'))) add('🪆', '誘餌（卡牌）', pc.decoy ? '這顆已經是誘餌' : '下次要死棋子時由它頂替', { type: 'play', uid: c.uid, slot });
      if (!S.hasKing(me)) add('👑', `升為國王 💰${C.REVIVE_COST}`, '讓這顆小兵成為國王', { type: 'revive', slot });
      if (C.UPGRADE && !pc.job) JOBS.forEach(j => add(j.icon, `${j.name} 💰${g.upgradePrice(UI.me)}`, j.brief, { type: 'upgrade', slot, job: j.id }));
      add('💸', `賣掉 +${pc.job ? C.SELL_JOB : C.SELL_PIECE}`, '拿回金幣，不能復活', { type: 'sellPiece', slot });
    }
    if (!opts.length) { toast('這是你的國王'); return; }
    const w = Dlg.lock(opts), job = pc.job && JOB[pc.job];
    Dlg.grid(`你的 ${slot + 1} 號位（${pc.king ? '國王' : job ? job.name : '小兵'}）`, opts, w ? `${w}，現在只能看` : job ? `${job.icon} ${job.desc}` : null).then(async x => { // 花錢或不能反悔的先確認
      if (!x) return;
      const n = slot + 1, ask = x.type === 'upgrade' ? [`${JOB[x.job].icon} 花 ${g.upgradePrice(UI.me)} 金幣，把 ${n} 號位升級成${JOB[x.job].name}？`, JOB[x.job].desc]
        : x.type === 'sellPiece' ? [`💸 賣掉 ${n} 號位的${job ? job.name : '小兵'}？`, `拿回 ${job ? C.SELL_JOB : C.SELL_PIECE} 金幣，祭司不能復活賣掉的棋子。`]
        : x.type === 'revive' ? [`👑 花 ${C.REVIVE_COST} 金幣，讓 ${n} 號位成為國王？`, job ? `這顆原本是${job.name}，職業會消失。` : ''] : null;
      if (!ask || await Dlg.confirm(...ask)) UI.act(x);
    });
  },
  playerMenu(pid) {
    const g = UI.g, me = g.P(UI.me), opts = [];
    if (g.P(pid).out) { toast('👻 他已經是幽靈了'); return; }
    if (S.allied(g.st, UI.me, pid)) { const x = { type: 'break', target: pid }; opts.push({ label: `💔 絕交${C.BREAK_COST ? `（${C.BREAK_COST} 金幣）` : ''}`, value: x, disabled: !g.legal(UI.me, x) }); }
    else { const x = { type: 'ally', target: pid }, busy = S.allyOf(g.st, UI.me).length ? '（你已有盟友，要先絕交）' : S.allyOf(g.st, pid).length ? '（對方已有盟友）' : ''; opts.push({ label: `🤝 邀請結盟${C.ALLY_COST ? `（對方同意後扣 ${C.ALLY_COST} 金幣）` : '（要對方同意）'}${busy}`, value: x, disabled: !g.legal(UI.me, x) }); }
    const seen = new Set();
    for (const c of me.hand) { // 對玩家使用的牌
      const d = CARD[c.id];
      if (seen.has(c.id) || !['handPlayer', 'player', 'other', 'allied', 'shufflePlayer', 'bounty', 'duelPlayer'].includes(d.target)) continue;
      seen.add(c.id);
      const x = { type: 'play', uid: c.uid, target: pid };
      opts.push({ label: `${ICON.card(c.id)} ${d.name}（卡牌）`, value: x, disabled: !g.match(g.cardTargets(UI.me, c.uid), x) });
    }
    if (me.skill === 'insight') { const x = { type: 'skill', target: pid }; opts.push({ label: '🔮 洞察：看他全部手牌（國王技能）', value: x, disabled: !g.legal(UI.me, x) }); }
    Dlg.lock(opts);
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
    let dl; const sw = { type: 'swapSkill' }, swOk = UI.free() && g.legal(UI.me, sw);
    const swap = h('div', { class: 'row' }, h('button', { class: `btn ${swOk ? '' : 'off'}`, onclick: () => { if (!swOk) return toast('🚫 ' + (UI.myTurn() ? g.whyNot(UI.me, sw) : '還沒輪到你')); dl.close(); UI.act(sw); } }, `✨ 換技能 💰${C.SWAP_SKILL}（隨機 3 選 1）`));
    if (!sk.active) {
      dl = Dlg.open(h('div', {}, h('p', { style: 'color:var(--gold)' }, '被動技能，自動觸發'), desc, swap, S.hasKing(me) ? null : h('p', { class: 'hint' }, '國王已倒下，技能失效（國王復活後恢復）')), { title: `${ICON.skill(sk.id)} 國王技能：${sk.name}`, xText: '關閉' });
      return;
    }
    const list = g.skillTargets(UI.me), ok = UI.free() && list.length > 0;
    const why = !S.hasKing(me) ? '國王已倒下，技能失效（國王復活後恢復）' : !UI.myTurn() ? '還沒輪到你' : g.whyNot(UI.me, { type: 'skill' });
    const d = dl = Dlg.open(h('div', {}, h('p', {}, '要使用國王技能嗎？'),
      h('div', { class: 'row' }, h('button', { class: 'btn ok', disabled: !ok, onclick: () => { d.close(); go(); } }, '✔'), h('button', { class: 'btn no', onclick: () => d.close() }, '✖')),
      desc, ok ? null : h('div', { class: 'hint' }, why), swap), { title: `${ICON.skill(sk.id)} 國王技能：${sk.name}`, x: false });
    const go = async () => {
      if (sk.id === 'tank') return UI.act({ type: 'skill' });
      if (sk.id === 'puppet') { const j = await Dlg.grid('🎎 魁儡：國王要當哪種職業？', JOBS.map(j => ({ icon: j.icon, name: j.name, note: j.brief, value: j.id })), '立刻生效，到你的下回合為止'); if (j) UI.act({ type: 'skill', job: j }); return; }
      if (sk.id === 'berserk') {
        const u = await Dlg.choose('🔥 戰鬥爽：棄掉哪張紅色牌換一次攻擊？', list.map(t => ({ label: `${ICON.card(me.hand.find(c => c.uid === t.uid).id)} ${CARD[me.hand.find(c => c.uid === t.uid).id].name}`, value: t.uid })));
        if (u != null) UI.act({ type: 'skill', uid: u });
        return;
      }
      if (sk.id === 'trick') {
        const id = await Dlg.choose('🦊 狡詐：當成哪一張紅色牌？', g.trickCards().map(id => ({ label: `${ICON.card(id)} ${CARD[id].name}：${CARD[id].desc}`, value: id, disabled: !list.some(t => t.as === id), why: '目前沒有合法目標' })));
        if (id) Dlg.target(id, list.filter(t => t.as === id).map(({ as, ...t }) => t), t => UI.act({ type: 'skill', as: id, ...t }));
        return;
      }
      const label = { insight: '洞察：點選一位有手牌的對手', charm: '魅惑：點選一顆對手的棋子' }[sk.id];
      UI.startTarget(label, list, t => UI.act({ type: 'skill', ...t }));
    };
  },

  // ---------- 商店 ----------
  shop() {
    const g = UI.g;
    const items = [];
    const dim = () => items.forEach(([e, pr]) => { e.style.filter = g.P(UI.me).coins < pr || g.soldOut(g.P(UI.me), e.dataset.cid) ? 'grayscale(.8) brightness(.55)' : ''; });
    const grid = h('div', { class: 'shop-grid' }, CARDS.filter(c => g.price(UI.me, c.id) !== null).sort(Cards.byColor).map(c => {
      const pr = g.price(UI.me, c.id);
      const e = Cards.el(c.id, { price: pr, onclick: async () => {
        if (g.P(UI.me).coins < pr) { // 金幣不足：仍可看說明，但不能買
          const d = Dlg.open(h('div', {}, h('p', {}, c.desc), h('p', { class: 'hint', style: 'color:#f87171' }, `💰 金幣不足，無法購買（需要 ${pr}，你有 ${g.P(UI.me).coins}）`),
            h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => d.close() }, '關閉'))), { title: `${c.no} ${c.name}`, x: false });
          return;
        }
        if (g.soldOut(g.P(UI.me), c.id)) return toast('🚫 這張牌每輪限買 1 張');
        if (!UI.free()) return toast('只能在自己的回合購買');
        if (await Dlg.confirm(`購買「${c.name}」，${pr} 金幣？`, c.desc)) { await UI.g.humanAct({ type: 'buy', id: c.id }, UI.me); coins.textContent = `你有 💰 ${g.P(UI.me).coins}`; dim(); }
      } });
      e.dataset.cid = c.id; items.push([e, pr]); return e;
    }));
    dim();
    const coins = h('div', { class: 'hint', style: 'text-align:left;font-size:1.1em' }, `你有 💰 ${g.P(UI.me).coins}`);
    Dlg.open(h('div', {}, coins, h('div', { class: 'hint', style: 'margin-bottom:8px' }, '購買內容不公開；商店的牌用完就銷毀。點卡片購買。'), grid), { title: '⚖ 商店', xText: '離開' });
  },

  // ---------- 資訊與紀錄 ----------
  info() {
    Dlg.infoEl = h('div', {});
    Dlg.renderInfo();
    Dlg.open(h('div', {}, Dlg.infoEl, h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => {
      if (Online.on && Online.role === 'guest') Lobby.conn.send({ t: 'sync' }); else if (Online.on) Online.flush(); // 加入者：跟房主重新要一份
      Table.render(); toast('已更新');
    } }, '🔄 手動更新'))), { title: 'ⓘ 資訊面板', xText: '關閉' });
  },
  renderInfo() { // 每次畫面更新時一起重畫
    const el = Dlg.infoEl, v = UI.v; if (!el || !v) return;
    el.innerHTML = '';
    el.append(h('table', { class: 'table-info' },
      h('tr', {}, h('th', {}, '玩家'), h('th', {}, '擊殺'), h('th', {}, '棋子'), h('th', {}, '手牌'), h('th', {}, '盟約'), h('th', {}, '狀態')),
      v.players.map(p => h('tr', {}, h('td', {}, p.name), h('td', {}, p.kills), h('td', {}, p.alive), h('td', {}, p.handCount), h('td', {}, ...Table.allyTags(v, p.id)), h('td', {}, p.out ? `👻 幽靈（第 ${p.place} 名）` : null, p.human && p.bot ? h('span', { class: 'bot' }, '🤖代打') : null, ...Table.status(v, p.id))))),
      h('p', { class: 'hint', style: 'margin-top:8px' }, `每個動作都會自動更新・最後更新 ${new Date().toLocaleTimeString('zh-TW', { hour12: false })}`));
  },
  showHand(ev) { Dlg.open(h('div', { style: 'min-width:360px' }, h('div', { class: 'hint', style: 'text-align:left;margin:0 0 12px' }, `共 ${ev.ids.length} 張，只有你看得到`), h('div', { class: 'row wrap' }, ev.ids.length ? ev.ids.map(id => Cards.el(id)) : h('p', {}, '沒有手牌'))), { title: `${ev.icon} ${ev.who} 的手牌`, xText: '關閉' }); },
  // 祭司：選一顆陣亡的棋子復活
  async raise() {
    const me = UI.g.P(UI.me), hk = S.hasKing(me);
    const i = await Dlg.choose('😇 祭司：復活哪一顆？', me.grave.map((x, i) => {
      const full = x.job && S.jobCount(me, x.job) >= C.JOB_MAX;
      return { value: i, label: `${x.king && !hk ? '👑 國王' : x.job && !full ? `${JOB[x.job].icon} ${JOB[x.job].name}` : `♟ 小兵${full ? `（${JOB[x.job].name}已滿 ${C.JOB_MAX} 顆）` : ''}`}・原本在 ${x.slot + 1} 號位` };
    }));
    if (i !== null) UI.act({ type: 'raise', i });
  },
  log() {
    const list = h('div', { class: 'log-list' }, UI.g.st.log.filter(e => !e.to || e.to.includes(UI.me)).map(e => h('div', { class: `${e.kind === 'turn' ? 'turn' : ''} ${e.to ? 'private' : ''}` }, `${e.icon} ${e.text}`)));
    Dlg.open(list, { title: '📜 行為紀錄（藍字只有你看得到）', xText: '關閉' });
    list.scrollTop = 1e6;
  },

  // ---------- 回應詢問（規則問真人） ----------
  async ask(req) {
    const g = UI.g, me = g.P(UI.me), K = { keep: true, cancel: '不使用' };
    const kq = s => (me.pieces[s] ? (me.pieces[s].king ? '國王' : '小兵') : '');
    const lab = c => (c.virtual ? '🐢 謹慎：擋下這張紅色牌（對方不會知道是謹慎）' : `${ICON.card(c.id)} ${CARD[c.id].name}` + `：${CARD[c.id].desc}`);
    switch (req.kind) {
      case 'defend': {
        const c = await Dlg.choose(`⚔ ${g.name(req.attacker)} 攻擊你的 ${req.slot + 1} 號位（${kq(req.slot)}）`, req.cards.map(c => ({ label: lab(c), value: c })), K);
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
        const c = await Dlg.choose(`${req.pub ? '📢' : '👀'} ${g.name(req.by)} ${req.pub ? '揭露' : '窺探'}你的 ${req.slot + 1} 號位（${kq(req.slot)}）`, req.options.map(c => ({ label: lab(c), value: c.uid })), K);
        return c;
      }
      case 'resist': return Dlg.choose(`✋ ${g.name(req.by)} 對你使用「${CARD[req.card].name}」：${CARD[req.card].desc}`, req.options.map(c => ({ label: lab(c), value: c.uid })), K);
      case 'dice': return Dice.ask(req);
      case 'lose': return Dlg.losePick(req.n);
      case 'allyInvite': return Dlg.confirm(`🤝 ${g.name(req.from)} 邀請你結盟`, `${C.ALLY_COST ? `同意後由對方付 ${C.ALLY_COST} 金幣。` : ''}盟友之間不能互相攻擊，可以替盟友打出護盾。`, K);
      case 'swapSkill': return Dlg.choose('✨ 選一個新的國王技能', req.options.map(id => ({ label: `${ICON.skill(id)} ${SKILL[id].name}${SKILL[id].active ? '' : '（被動）'}：${SKILL[id].desc}`, value: id })), { keep: true, cancel: false });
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
    }
    return null;
  },
};

// 骰子：3D 方塊，點數由規則（房主）決定，動畫只負責停在那一面
const Dice = {
  PIPS: { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] },
  FACE: { 1: '', 2: 'rotateY(90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)', 5: 'rotateY(-90deg)', 6: 'rotateY(180deg)' },
  TURN: { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] }, // 把那一面轉到正面
  face(n, st = '') { return h('div', { class: 'face', style: st }, Array.from({ length: 9 }, (_, i) => h('i', { class: Dice.PIPS[n].includes(i) ? 'on' : '' }))); },
  ask(req) {
    return new Promise(res => {
      let d;
      document.querySelectorAll('.dice-show').forEach(e => e.remove());
      const cube = h('div', { class: 'cube' }, [1, 2, 3, 4, 5, 6].map(n => Dice.face(n, `transform:${Dice.FACE[n]} translateZ(48px)`)));
      const txt = h('div', { class: 'dice-txt' }, '輪到你骰骰子'), btn = h('button', { class: 'btn primary' }, '🎲 骰骰子');
      let step = 0;
      btn.addEventListener('click', () => {
        if (step === 0) {
          step = 1; btn.disabled = true; txt.textContent = '…'; Sfx.play('roll'); setTimeout(() => Sfx.play('land'), 1250);
          const [x, y] = Dice.TURN[req.n]; cube.style.transform = `rotateX(${x + 1080}deg) rotateY(${y + 1440}deg)`; cube.parentNode.classList.add('go');
          setTimeout(() => { step = 2; btn.disabled = false; btn.textContent = '送出'; txt.textContent = `你骰到 ${req.n} 點`; }, 1400);
        } else if (step === 2) {
          step = 3; d.close();
          $('#layer').append(h('div', { class: 'dice-wait' }, `🎲 你骰到 ${req.n} 點，等其他人送出…`)); res(true);
        }
      });
      d = Dlg.open(h('div', { class: 'dice-ask' }, h('p', { class: 'hint' }, req.sub), h('div', { class: 'cube-box' }, cube), txt, h('div', { class: 'row' }, btn)), { title: req.title, x: false, keep: true });
    });
  },
  show(ev) { // 全部送出後一起公布
    document.querySelectorAll('.dice-wait, .dice-show').forEach(e => e.remove());
    const e = h('div', { class: 'dice-show' }, h('h2', {}, ev.title), h('div', { class: 'row wrap' }, ev.list.map(x => h('div', { class: `dice-one ${x.bad ? 'bad' : ''}` }, h('b', {}, x.name), Dice.face(x.n), h('small', {}, x.note || '')))));
    $('#layer').append(e); setTimeout(() => e.remove(), 3200);
  },
};
