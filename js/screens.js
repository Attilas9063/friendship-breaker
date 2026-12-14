// 主選單、設定、圖鑑、公告、遊戲中選單、結算畫面
const Screens = {
  menu() {
    App.stop(); if (Lobby.role) Lobby.leave();
    const soon = t => h('button', { class: 'btn off', onclick: () => toast('即將推出') }, t, h('span', { class: 'soon' }, '即將推出'));
    $('#screen').innerHTML = '';
    $('#screen').append(h('div', { class: 'menu' },
      h('h1', {}, '友情破壞器'), h('div', { class: 'sub' }, VERSION),
      h('div', { class: 'main-btns' },
        h('button', { class: 'btn primary', onclick: () => Screens.pickLevel() }, '單機遊玩'), soon('快速配對'),
        h('button', { class: 'btn', onclick: () => Lobby.create() }, '創建房間'), h('button', { class: 'btn', onclick: () => Lobby.join() }, '加入房間'),
        soon('新手教學'), h('button', { class: 'btn', onclick: () => Screens.quit() }, '離開遊戲')),
      h('div', { class: 'small-btns' },
        h('button', { class: 'btn', onclick: () => Screens.codex() }, '📖 圖鑑'),
        h('button', { class: 'btn', onclick: () => Screens.settings() }, '⚙ 設定'),
        h('button', { class: 'btn', onclick: () => Screens.news() }, '📣 公告'))));
  },
  async pickLevel() {
    const lv = await Dlg.choose('選擇 AI 難度（所有 AI 都用這個難度）', AI_LEVELS.map(l => ({ label: (l.id === App.cfg.level ? '▶ ' : '') + l.name + '：' + { fool: '只會攻擊和防禦', dumb: '簡單策略，會接受結盟', normal: '一般策略，會主動結盟、隨機背叛', smart: '策略靈活，會欺騙，評估局勢才背叛', crazy: '最佳化操作：會推理國王位置，只在自己領先時收尾' }[l.id], value: l.id })));
    if (!lv) return;
    const na = await Dlg.choose('選擇對手人數', [3, 4, 5, 6, 7].map(n => ({ label: (App.cfg.nAi === n ? '▶ ' : '') + `${n} 個 AI（${n + 1} 人局）`, value: String(n) })));
    if (!na) return;
    const full = await Dlg.choose('選擇牌組', [{ label: (App.cfg.full ? '' : '▶ ') + '基本牌組：15 種牌', value: 'basic' }, { label: (App.cfg.full ? '▶ ' : '') + '完整牌組：基本＋擴充，共 32 種牌', value: 'full' }]);
    if (!full) return;
    const md = await Dlg.choose('選擇模式', MODES.map(([v, t]) => ({ label: ((App.cfg.mode || 'elim') === v ? '▶ ' : '') + t, value: v })));
    if (!md) return;
    const tt = await Dlg.choose('每回合思考時間', TURN_TIMES.map(([v, t]) => ({ label: (App.cfg.turnTime === v ? '▶ ' : '') + t, value: String(v) })));
    if (tt === null) return;
    App.cfg.level = lv; App.cfg.nAi = +na; App.cfg.mode = md; App.cfg.full = full === 'full'; App.cfg.turnTime = +tt; App.save(); App.start(lv);
  },
  // 開局選國王位置（單機不限時）
  pickKing() {
    return new Promise(res => {
      let d;
      const done = s => { d.close(); res(s); };
      d = Dlg.open(h('div', {}, h('p', {}, '點一顆棋子，讓它成為你的國王。國王的位置只有你知道。'),
        h('div', { class: 'row king-pick' }, [0, 1, 2, 3, 4].map(i => h('div', { class: 'pc', onclick: () => done(i) }, '♟', h('span', { class: 'no' }, i + 1)))),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => done(Math.floor(Math.random() * 5)) }, '🎲 隨機'))),
        { title: '👑 選擇國王位置', x: false, keep: true });
    });
  },
  quit() { Dlg.open(h('p', {}, '網頁版沒辦法自己關閉分頁，請直接關閉這個分頁。'), { title: '離開遊戲', xText: '知道了' }); },

  settings() {
    const cfg = App.cfg, body = h('div', {});
    const seg = (key, opts, after) => h('div', { class: 'seg' }, opts.map(([v, t]) => h('button', { class: `btn ${cfg[key] === v ? 'on' : ''}`, onclick: e => { cfg[key] = v; App.save(); after && after(v); [...e.target.parentNode.children].forEach(b => b.classList.remove('on')); e.target.classList.add('on'); } }, t)));
    const row = (label, ctl, hint) => h('div', { class: 'set-row' }, h('label', {}, label), ctl, hint ? h('span', { class: 'hint' }, hint) : null);
    const vol = h('input', { type: 'range', min: 0, max: 100, value: cfg.vol, oninput: e => { cfg.vol = +e.target.value; App.save(); } });
    body.append(
      row('視窗模式', h('div', { class: 'seg' },
        h('button', { class: 'btn', onclick: () => { document.documentElement.requestFullscreen?.().catch(() => toast('這個瀏覽器不支援全螢幕')); } }, '全螢幕'),
        h('button', { class: 'btn', onclick: () => { document.fullscreenElement && document.exitFullscreen(); } }, '視窗')), '網頁版沒有無邊框全螢幕'),
      row('音量', vol, '目前沒有音效'),
      row('字體和圖示大小', seg('fs', [[0.9, '小'], [1, '中'], [1.15, '大']], () => App.applyCfg())),
      row('語言', h('div', { class: 'seg' }, h('button', { class: 'btn on' }, '繁體中文'))),
      row('顯示速度', seg('speed', [1, 2, 3, 4, 5].map(n => [n, String(n)])), '1 最慢、5 最快'));
    Dlg.open(body, { title: '⚙ 設定', xText: '關閉' });
  },

  codex() {
    const body = h('div', {}), tabs = h('div', { class: 'tabs' }), grid = h('div', {});
    const show = k => {
      [...tabs.children].forEach((b, i) => b.classList.toggle('on', i === k));
      grid.innerHTML = '';
      if (k === 3) { grid.append(h('div', { class: 'skill-list' }, SKILLS.map(s => h('div', {}, h('b', {}, `${ICON.skill(s.id)} ${s.name}`), s.active ? '' : '（被動）', h('br'), s.desc))),
        h('h3', { style: 'margin:12px 0 6px' }, '升級棋子（花錢把護衛升級成職業，價格 5、6、7…；不公開）'),
        h('div', { class: 'skill-list' }, JOBS.map(j => h('div', {}, h('b', {}, `${j.icon} ${j.name}`), h('br'), j.desc)))); return; }
      const list = CARDS.filter(c => (k === 0 ? true : k === 1 ? c.basic : !c.basic));
      grid.append(h('div', { class: 'codex-grid' }, list.map(c => Cards.el(c.id, { onclick: () => Dlg.open(h('div', { class: 'row' }, Cards.el(c.id, { big: true }), Cards.el(c.id, { big: true, back: true })), { title: c.basic ? '基本牌組' : '擴充牌組（完整牌組才會出現）', xText: '關閉' }) }))));
    };
    ['全部 32 種', '基本牌組 15 種', '擴充牌組 17 種', '國王技能 10 種'].forEach((t, i) => tabs.append(h('button', { class: 'btn', onclick: () => show(i) }, t)));
    body.append(tabs, grid); show(0);
    Dlg.open(body, { title: '📖 圖鑑（點卡牌看正反面）', xText: '關閉' });
  },

  news() {
    Dlg.open(h('div', { style: 'max-width:560px' }, NEWS.map(n => h('div', { style: 'margin-bottom:12px' }, h('b', {}, `${n.date}　${n.title}`), h('p', {}, n.body)))), { title: '📣 公告', xText: '關閉' });
  },

  gameMenu() {
    const auto = !Online.on && UI.g && !UI.g.paused; // 單機：打開選單自動暫停，關掉就繼續
    if (auto) UI.g.pause();
    const leave = async then => { if (await Dlg.confirm('要離開遊戲嗎？', '目前這局不會保存。')) then(); };
    let d;
    d = Dlg.open(h('div', { class: 'opt-list' },
      h('button', { class: 'btn primary', onclick: () => d.close() }, '繼續遊戲'),
      h('button', { class: 'btn', onclick: () => { d.close(); leave(() => Screens.menu()); } }, '回到主畫面'),
      h('button', { class: 'btn', onclick: () => Screens.codex() }, '圖鑑'),
      h('button', { class: 'btn', onclick: () => Screens.settings() }, '設定'),
      h('button', { class: 'btn', onclick: () => { d.close(); leave(() => { Screens.menu(); Screens.quit(); }); } }, '離開遊戲')), { title: '☰ 選單', x: false, onClose: () => { if (auto && UI.g) UI.g.resume(); } });
  },

  result(r) {
    UI.refresh();
    if (r.mode === 'surv') return Screens.survResult(r);
    const rows = r.scores.slice().sort((a, b) => b.score - a.score);
    const win = r.winners.map(id => UI.g.name(id)).join('、');
    const title = r.draw ? `🤝 平局：${win}` : r.winners.includes(UI.me) ? '🏆 你贏了！' : `🏁 ${win} 獲勝`;
    let d;
    d = Dlg.open(h('div', {},
      h('table', { class: 'table-info result' },
        h('tr', {}, ['玩家', '擊殺', '存活棋子', '國王', '總分'].map(t => h('th', {}, t))),
        rows.map(s => h('tr', {}, [s.name + (s.out ? '（淘汰）' : ''), s.kills, s.alive, s.king ? '👑 存活 +1' : '倒下', s.score].map(t => h('td', { class: r.winners.includes(s.id) ? 'win' : '' }, t))))),
      h('div', { class: 'hint' }, '得分＝擊殺數＋存活棋子數＋國王存活 1 分；同分時有國王的人獲勝'),
      h('div', { class: 'row' },
        Online.on ? h('button', { class: 'btn primary', onclick: () => { d.close(); Online.again(); } }, '回到房間') : h('button', { class: 'btn primary', onclick: () => { d.close(); App.start(App.cfg.level); } }, '再來一局'),
        h('button', { class: 'btn', onclick: () => d.close() }, '看桌面'),
        h('button', { class: 'btn', onclick: () => { d.close(); Screens.menu(); } }, '回主選單'))), { title, x: false, keep: true });
  },
  survResult(r) { // 生存模式：名次
    const rows = r.scores.slice().sort((a, b) => a.place - b.place), win = r.winners.map(id => UI.g.name(id)).join('、');
    const title = r.draw ? `🤝 平局：${win}` : r.winners.includes(UI.me) ? '🏆 你活到最後！' : `🏁 ${win} 活到最後`;
    let d;
    d = Dlg.open(h('div', {},
      h('table', { class: 'table-info result' }, h('tr', {}, ['名次', '玩家', '擊殺'].map(t => h('th', {}, t))),
        rows.map(s => h('tr', {}, [`第 ${s.place} 名`, s.name + (s.out ? ' 👻' : ''), s.kills].map(t => h('td', { class: r.winners.includes(s.id) ? 'win' : '' }, t))))),
      h('div', { class: 'hint' }, '生存模式：最後活下來的人獲勝；同時被淘汰的人名次相同'),
      h('div', { class: 'row' },
        Online.on ? h('button', { class: 'btn primary', onclick: () => { d.close(); Online.again(); } }, '回到房間') : h('button', { class: 'btn primary', onclick: () => { d.close(); App.start(App.cfg.level); } }, '再來一局'),
        h('button', { class: 'btn', onclick: () => d.close() }, '看桌面'),
        h('button', { class: 'btn', onclick: () => { d.close(); Screens.menu(); } }, '回主選單'))), { title, x: false, keep: true });
  },
};
