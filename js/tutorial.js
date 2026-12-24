// 新手教學：固定劇本的小對局。用原本的規則和畫面，這裡只安排手牌、對手動作和說明。
// 每一步：發亮的地方才能按（find），做完（until）才往下；有 next 的步驟按按鈕就往下。
const Tutorial = {
  on: false, step: null, KEY: 'fblite-tut',
  seen() { try { return !!localStorage.getItem(Tutorial.KEY); } catch (e) { return true; } },
  mark() { try { localStorage.setItem(Tutorial.KEY, '1'); } catch (e) {} },
  offer() { // 第一次打開遊戲問一次；點邀請連結進來的不問
    if (Tutorial.seen() || Net.local) return;
    let d; const go = f => { Tutorial.mark(); d.close(); f && f(); };
    d = Dlg.open(h('div', {}, h('p', { style: 'max-width:460px;line-height:1.7' }, '第一次來？花 3 分鐘學會怎麼背叛朋友，之後想看可以從主選單再進來。'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => go(Tutorial.start) }, '好，教我'), h('button', { class: 'btn', onclick: () => go() }, '不用，我很強'))), { title: '🎓 要玩新手教學嗎？', x: false, keep: true });
  },

  // ---------- 說明框、發亮、擋住其他地方 ----------
  open() {
    Tutorial.on = true; Tutorial.step = null;
    Tutorial.hole = h('div', { class: 'tut-hole' }); Tutorial.box = h('div', { class: 'tut-box' });
    Tutorial.root = h('div', { id: 'tut' }, Tutorial.hole, Tutorial.box, h('button', { class: 'btn tut-skip', onclick: () => { Tutorial.mark(); Screens.menu(); } }, '跳過教學'));
    $('#stage').append(Tutorial.root); Tutorial.timer = setInterval(Tutorial.tick, 80); Tutorial.tick();
  },
  close() { Tutorial.on = false; Tutorial.step = null; clearInterval(Tutorial.timer); if (Tutorial.root) Tutorial.root.remove(); Tutorial.root = null; },
  say(text, o = {}) {
    return new Promise(res => {
      const s = { ...o, done: () => { if (Tutorial.step === s) { Tutorial.step = null; Tutorial.tick(); res(); } } };
      Tutorial.box.innerHTML = '';
      Tutorial.box.append(...text.split('\n').map(t => h('p', {}, t)));
      if (o.next) Tutorial.box.append(h('button', { class: 'btn primary', onclick: s.done }, o.next));
      Tutorial.step = s; Tutorial.tick();
    });
  },
  els() { const s = Tutorial.step, e = s && s.find && s.find(); return (Array.isArray(e) ? e : [e]).filter(Boolean); },
  rect(e) { const r = e.getBoundingClientRect(), s = $('#stage').getBoundingClientRect(), k = s.width / 1120; return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: e.classList.contains('fold') ? 37 : r.width / k, h: r.height / k }; }, // fold：手牌被下一張蓋住，只框露出的部分
  tick() {
    if (!Tutorial.on) return;
    const s = Tutorial.step, { hole, box } = Tutorial;
    if (s && s.until && s.until()) return s.done();
    box.style.display = s ? '' : 'none'; hole.style.display = 'none';
    if (!s) return;
    const els = Tutorial.els().map(Tutorial.rect), avoid = els.slice();
    if (s.find && !els.length) { box.style.display = 'none'; return; } // 視窗還沒出現
    if (els.length) {
      const x = Math.min(...els.map(r => r.x)) - 6, y = Math.min(...els.map(r => r.y)) - 6;
      const w = Math.max(...els.map(r => r.x + r.w)) + 6 - x, hh = Math.max(...els.map(r => r.y + r.h)) + 6 - y;
      hole.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${hh}px`; hole.classList.toggle('tap', !s.next);
      avoid[0] = { x, y, w, h: hh };
    }
    const dlg = [...document.querySelectorAll('#layer .dlg')].pop(); if (dlg) avoid.push(Tutorial.rect(dlg));
    avoid.push(Tutorial.rect(Tutorial.root.querySelector('.tut-skip')));
    // 說明框放在不會蓋到目標和視窗的地方，離目標越近越好
    const W = box.offsetWidth, H = box.offsetHeight, t = (els.length && avoid[0]) || { x: 560, y: 260, w: 0, h: 0 }, cx = t.x + t.w / 2, cy = t.y + t.h / 2;
    const over = (x, y) => avoid.reduce((a, r) => a + Math.max(0, Math.min(x + W, r.x + r.w) - Math.max(x, r.x)) * Math.max(0, Math.min(y + H, r.y + r.h) - Math.max(y, r.y)), 0);
    const xs = [cx - W / 2, t.x - W - 14, t.x + t.w + 14, 12, 1108 - W], ys = [t.y - H - 14, t.y + t.h + 14, cy - H / 2, 12, 618 - H];
    let best = null;
    xs.forEach(a => ys.forEach(b => {
      const x = Math.min(1108 - W, Math.max(12, a)), y = Math.min(618 - H, Math.max(12, b)), c = over(x, y) * 10 + Math.hypot(x + W / 2 - cx, y + H / 2 - cy);
      if (!best || c < best.c) best = { x, y, c };
    }));
    box.style.left = `${best.x}px`; box.style.top = `${best.y}px`;
  },
  gate(e) { // 只有發亮的地方和說明框可以按
    if (!Tutorial.on || Tutorial.root.contains(e.target) || Tutorial.els().some(x => x.contains(e.target))) return;
    e.stopPropagation(); e.preventDefault();
    if (e.type === 'click' && Tutorial.step) { const b = Tutorial.box; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
  },

  // ---------- 劇本 ----------
  async start() {
    App.stop(); $('#screen').innerHTML = '';
    let g, over = null; const live = () => UI.g === g, never = new Promise(() => {});
    const io = {
      ask: (pid, req) => (live() ? Dlg.ask(req) : never), emit: ev => { if (live() && (!ev.to || ev.to.includes(UI.me))) Feed.push(ev); },
      drain: () => (live() ? Feed.drain() : Promise.resolve()), delay: u => (live() ? u * SPEED_MS[App.cfg.speed - 1] : Infinity),
      update: () => live() && UI.refresh(), gameOver: r => { over = r; }, flash: (p, s) => live() && Table.flash(p, s), fx: ev => live() && UI.fx(ev),
    };
    g = new Game({ names: ['你', '小美', '阿明', '大雄'], humanIndex: 0, aiLevel: 'normal', skills: false, mode: 'elim', turnTime: 0, io });
    const st = g.st, id = n => st.players.find(p => p.name === n).id, ME = id('你'), MEI = id('小美'), MING = id('阿明'), XIONG = id('大雄'), me = g.P(ME);
    UI.turnTime = 0; UI.g = g; UI.me = ME; Tutorial.open();
    // 對手沒有手牌也不補抽（不然會擋掉劇本裡的攻擊），回答固定：答應結盟；決鬥一定輸
    const comp = g.compensate.bind(g); g.compensate = (t, hitted) => { if (t === ME) comp(t, hitted); };
    const ask = g.ask.bind(g); g.ask = (pid, q) => (pid !== ME && q.kind === 'allyInvite' ? Promise.resolve(true) : ask(pid, q));
    g.roll = async (ids, title, sub) => { const n = Object.fromEntries(ids.map(i => [i, i === ME ? 5 : 2])); await Promise.all(ids.map(i => g.ask(i, { kind: 'dice', n: n[i], title, sub }))); return n; };
    const set = (pid, n, king) => { g.P(pid).pieces = Array.from({ length: n }, (_, i) => ({ king: i === king })); g.P(pid).hand = []; };
    set(MEI, 3, 2); set(MING, 3, 1); set(XIONG, 4, 3); me.hand = ['shield', 'peek', 'swap'].map(x => S.newCard(x)); me.coins = 6; st.round = 2;

    const { say } = Tutorial, layer = q => [...document.querySelectorAll('#layer .mask')].pop()?.querySelector(q);
    const btn = t => [...([...document.querySelectorAll('#layer .mask')].pop()?.querySelectorAll('.btn') || [])].find(b => b.textContent.includes(t));
    const pc = (p, s) => document.getElementById(`pc-${p}-${s}`) || document.getElementById(`cp-${p}-${s}`), seat = p => document.querySelector(`.seat-o[data-pid="${p}"]`);
    const card = x => { const c = me.hand.find(c => c.id === x); return c && document.querySelector(`#screen .hand [data-uid="${c.uid}"]`); };
    const idle = () => new Promise(r => { const f = () => { if (!live()) return; if ((g.busy || Feed.busy) && !st.over) return setTimeout(f, 60); if (UI.focus != null) { UI.focus = null; Table.render(); } r(); }; f(); });
    const myTurn = (cards, coins) => { st.turn = ME; st.turnCount++; me.attacksLeft = 2; me.used.invited = {}; me.coins += coins; cards.forEach(x => me.hand.push(S.newCard(x))); g._endTurn = () => {}; g.emit('輪到 你', '▶', null, 'turn'); if (coins) g.emit(`你 抽了 ${cards.length} 張牌，領了 ${coins} 金幣`, '🂠'); };
    const foe = async (pid, f) => { st.turn = pid; st.turnCount++; UI.focus = null; g.P(pid).attacksLeft = 2; g.emit(`輪到 ${g.name(pid)}`, '▶', null, 'turn'); await g.wait(1); await f(); };
    const hit = (pid, s, text) => say(text, { find: () => (g.busy ? null : btn('攻擊（') || pc(pid, s)), until: () => !g.busy && !g.P(pid).pieces[s] });
    const end = text => say(text, { find: () => $('.end-btn'), until: () => !g._endTurn });

    // 1 選國王
    const pick = Screens.pickKing(); let k = null; pick.then(s => { k = s; });
    await say('歡迎來到友情破壞器。這裡沒有朋友，只有還沒翻臉的人。\n先挑一顆棋子當你的國王。位置只有你自己知道，拜託不要講出來。', { find: () => layer('.king-pick'), until: () => k !== null });
    S.setKing(me, k); Table.render(); const own = [0, 1, 2, 3, 4].filter(i => i !== k);
    await say('這幾顆就是你的命，全部被打光就出局。\n戴皇冠的是國王。在別人眼裡，它跟小兵長得一模一樣。', { find: () => $('.my-pieces') && [...document.querySelectorAll('.my-pieces .pc')], next: '懂了' });
    // 2 攻擊
    myTurn([], 0);
    await hit(XIONG, 1, '先來暖身。大雄人很好，所以我們打他。\n點他發亮的棋子，再按「攻擊」。'); await idle();
    await end('漂亮！擊殺 +1，友情 -1。\n每回合可以打 2 次，剩下那次先放過他。按「結束」換別人。');
    // 3 防禦
    const sh = foe(MEI, () => g.act(MEI, { type: 'attack', target: ME, slot: k }));
    await say('等等，小美直接打你的國王！\n別慌，藍色牌就是這種時候用的。點「護盾」擋掉。', { find: () => btn('護盾'), until: () => !me.hand.some(c => c.id === 'shield') });
    await sh; await idle();
    await say('擋住了。她只知道攻擊被阻擋，不知道自己差點打中國王。\n這時候要裝得很平靜。', { next: '我很平靜' });
    // 4 窺探國王
    myTurn(['disguise', 'curtain'], 12); await idle();
    await say('輪到你。每回合會自動領金幣、抽 2 張牌。\n來偷看一下別人：點手上的「窺探」，按「使用」，再點阿明發亮的棋子。', { find: () => (g.busy ? null : UI.tmode ? pc(MING, 1) : btn('使用') || card('peek')), until: () => !g.busy && st.marks.length > 0 }); await idle();
    await hit(MING, 1, '中獎！👑 就是他的國王。\n都看到了還客氣什麼，打下去。'); await idle();
    await say('國王倒了，收入會變少，國王技能也沒了，但他還能繼續玩。\n而且只有你跟他知道這件事。要不要大聲說出來，看你的人品。', { next: '我人品很好' });
    // 5 商店、招募
    const shield = () => me.hand.some(c => c.id === 'shield');
    await say('接著花錢。點中間的「商店」，買一張護盾，買完按「離開」。\n等等一定用得到，我只能說到這裡。', { find: () => (g.busy ? null : btn('✔') || (shield() ? btn('離開') : layer('.shop-grid .card') || $('.shop-btn'))), until: () => shield() && !layer('.dlg') });
    await say('再請一顆新的小兵。棋子越多，招募越貴。', { find: () => (g.busy ? null : $('.recruit-btn')), until: () => !g.busy && S.alive(me) === 6 }); await idle();
    // 6 結盟
    await say('該交朋友了。點小美的名字，面板跳出來後再點一次名字，選「邀請結盟」。\n結盟不用錢，畢竟友情本來就不值錢。', { find: () => (g.busy ? null : btn('邀請結盟') || (UI.focus === MEI && $('.opp.focus .nm')) || seat(MEI)?.querySelector('.nm-sq')), until: () => !g.busy && S.allied(st, ME, MEI) }); await idle();
    await hit(MING, 0, '結盟成功！盟友不能互打，還可以幫對方擋攻擊。\n趁感情還在，再補阿明一下。'); await idle();
    await end('完美的一回合。\n按「結束」，把背後交給你最信任的盟友，小美。');
    // 7 背叛
    await foe(MEI, () => g.act(MEI, { type: 'break', target: ME })); await idle();
    await say('😱 她絕交了。\n沒錯，絕交不用錢，也不用理由。現在你知道這遊戲為什麼叫這個名字了。', { next: '……' });
    st.deck.push(S.newCard('truce'));
    const b1 = g.act(MEI, { type: 'attack', target: ME, slot: own[0] });
    await say('她還打過來了！快用剛剛買的護盾。', { find: () => btn('護盾'), until: () => !shield() });
    await b1; await g.act(MEI, { type: 'attack', target: ME, slot: own[1] }); await idle();
    await say('第二下沒擋到，掉了一顆。\n被攻擊而且真的掉棋子時，會補抽 1 張牌，算是遊戲給你的安慰獎。', { next: '這筆帳我記下了' });
    // 8 決鬥、收尾
    myTurn(['duel', 'shield'], 4); await idle();
    const duel = () => me.hand.some(c => c.id === 'duel');
    await say('該算帳了。你抽到黑色牌「決鬥」：兩人各骰一顆骰子，點數小的失去一半棋子，誰都擋不了。\n點「決鬥」，按「使用」，對象是誰……你知道的。', { find: () => (UI.tmode ? seat(MEI) : btn('使用') || card('duel')), until: () => !duel() });
    await say('骰下去，氣勢要夠。看到點數後按「送出」，兩邊會一起公布。', { find: () => { const b = layer('.dice-ask .btn'); return b && !b.disabled ? b : null; }, until: () => !!document.querySelector('.dice-wait, .dice-show') });
    await idle();
    await say('骰子有沒有動手腳？教學的事，不要問。', { next: '我什麼都沒看到' });
    const last = g.P(MEI).pieces.findIndex(x => x);
    await hit(MEI, last, '小美只剩 1 顆了。\n用你最後一次攻擊，好好跟她道別。');
    while (!over) await new Promise(r => setTimeout(r, 50));
    await idle(); if (!live()) return;
    // 9 結束
    Tutorial.close(); Tutorial.mark(); UI.refresh(); Sfx.play('win'); Fx.confetti();
    let d; const go = f => { d.close(); Screens.menu(); f && f(); };
    d = Dlg.open(h('div', { class: 'tut-end' }, h('p', {}, '小美出局，遊戲結束。「擊殺數＋存活棋子數」最高的人獲勝，也就是你。'),
      h('ul', {}, ['正式對局的第一輪不能攻擊，先布局。', '還有「生存模式」：活到最後的人獲勝。', '小兵可以升級成職業，國王還有專屬技能，加上另外 30 種牌，都在圖鑑裡。', '今天的盟友，就是明天的小美。'].map(t => h('li', {}, t))),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => go(Screens.solo) }, '來一局真的'), h('button', { class: 'btn', onclick: () => Screens.codex() }, '看圖鑑'), h('button', { class: 'btn', onclick: () => go() }, '回主選單'))), { title: '🎓 恭喜畢業！', x: false, keep: true });
  },
};
['click', 'dblclick'].forEach(t => addEventListener(t, Tutorial.gate, true));
addEventListener('keydown', e => { if (Tutorial.on && ['Tab', 'Escape', 'Enter', ' '].includes(e.key)) { e.stopPropagation(); e.preventDefault(); } }, true);
