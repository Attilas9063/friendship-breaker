// 主選單、設定、圖鑑、公告、遊戲中選單、結算畫面
// 自動偵測新版：在主選單直接換新版；正在玩就不打斷，結束後顯示提示
const Update = {
  ver: null,
  num: v => v.split('.').reduce((a, x) => a * 1000 + +x, 0),
  async check() {
    if (!location.protocol.startsWith('http')) return;
    try {
      const t = await (await fetch(`${location.pathname}?t=${Date.now()}`, { cache: 'no-store' })).text(), m = /data\.js\?v=([\d.]+)/.exec(t);
      if (!m || Update.num(m[1]) <= Update.num(/v([\d.]+)/.exec(VERSION)[1])) return;
      Update.ver = m[1];
      let tried = null; try { tried = sessionStorage.getItem('fblite-upd'); sessionStorage.setItem('fblite-upd', m[1]); } catch (e) { tried = m[1]; }
      if (!UI.g && !Lobby.role && tried !== m[1]) Update.go(); else Update.show();
    } catch (e) { /* 沒網路就算了 */ }
  },
  go() { const q = new URLSearchParams(location.search); q.delete('t'); q.set('u', Update.ver); location.replace(`${location.pathname}?${q}`); },
  show() { // 沒在對局中才顯示
    const old = $('#upd'); if (old) old.remove();
    if (Update.ver && (!UI.g || UI.g.st.over) && !Lobby.role) $('#stage').append(h('button', { id: 'upd', class: 'btn primary', onclick: Update.go }, `🔄 有新版 v${Update.ver}，點這裡更新`));
  },
};
const Screens = {
  menu() {
    Read.forget(); // 回主選單：AI 忘記你的習慣
    App.stop(); if (Lobby.role) Lobby.leave();
    Update.check();
    const soon = t => h('button', { class: 'btn off', onclick: () => toast('即將推出') }, t, h('span', { class: 'soon' }, '即將推出'));
    $('#screen').innerHTML = '';
    $('#screen').append(h('div', { class: 'menu' },
      h('h1', {}, '友情破壞器'), h('div', { class: 'sub' }, VERSION),
      h('div', { class: 'main-btns' },
        h('button', { class: 'btn primary', onclick: () => Screens.solo() }, '單機遊玩'), soon('快速配對'),
        h('button', { class: 'btn', onclick: () => Lobby.create() }, '創建房間'), h('button', { class: 'btn', onclick: () => Lobby.join() }, '加入房間'),
        h('button', { class: 'btn', onclick: () => Tutorial.start() }, '新手教學'), h('button', { class: 'btn', onclick: () => Screens.quit() }, '離開遊戲')),
      h('div', { class: 'small-btns' },
        h('button', { class: 'btn', onclick: () => Screens.codex() }, '📖 圖鑑'),
        h('button', { class: 'btn', onclick: () => AIHelp.open(0) }, '🤖 AI 強度'), h('button', { class: 'btn', onclick: () => AIHelp.open(1) }, '🎭 AI 個性'),
        h('button', { class: 'btn', onclick: () => Records.open() }, '📜 對局紀錄'),
        h('button', { class: 'btn', onclick: () => Screens.settings() }, '⚙ 設定'),
        h('button', { class: 'btn', onclick: () => Screens.news() }, '📣 公告'),
        h('button', { class: 'btn', title: '聲音開關', onclick: e => { Sfx.toggle(); e.target.textContent = App.cfg.mute ? '🔇' : '🔊'; } }, App.cfg.mute ? '🔇' : '🔊'))));
  },
  // 單機設定：和房間同一套選項
  solo() {
    const cfg = App.cfg, set = (k, v) => { cfg[k] = v; App.save(); Screens.solo(); };
    const seg = (k, opts) => h('div', { class: 'seg' }, opts.map(([v, t]) => h('button', { class: `btn ${cfg[k] === v ? 'on' : ''}`, onclick: () => set(k, v) }, t)));
    $('#screen').innerHTML = '';
    $('#screen').append(h('div', { class: 'menu room' }, h('h2', {}, '單機遊玩'),
      h('div', { class: 'room-set' }, Lobby.rows(seg, cfg)),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => App.start(cfg.level) }, '開始遊戲'), h('button', { class: 'btn', onclick: () => Screens.menu() }, '返回')),
      h('div', { class: 'hint' }, `你對 ${cfg.size - 1} 個 AI。`)));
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
    const vol = k => h('input', { type: 'range', min: 0, max: 100, value: cfg[k], oninput: e => { cfg[k] = +e.target.value; if (+e.target.value) cfg.mute = false; App.save(); Sfx.init(); Sfx.level(); }, onchange: () => k === 'vol' && Sfx.play('coin') });
    body.append(
      row('視窗模式', h('div', { class: 'seg' },
        h('button', { class: 'btn', onclick: () => { document.documentElement.requestFullscreen?.().catch(() => toast('這個瀏覽器不支援全螢幕')); } }, '全螢幕'),
        h('button', { class: 'btn', onclick: () => { document.fullscreenElement && document.exitFullscreen(); } }, '視窗')), '網頁版沒有無邊框全螢幕'),
      row('音效', vol('vol')),
      row('背景音樂', vol('bgm'), '拉到最左邊就關掉'),
      row('關鍵時刻演出', seg('fx', [[true, '開啟'], [false, '關閉']])),
      row('玩家表情', seg('say', [[true, '顯示'], [false, '隱藏']])),
      row('字體和圖示大小', seg('fs', [[0.9, '小'], [1, '中'], [1.15, '大']], () => App.applyCfg())),
      row('語言', h('div', { class: 'seg' }, h('button', { class: 'btn on' }, '繁體中文'))),
      row('顯示速度', seg('speed', [1, 2, 3, 4, 5].map(n => [n, String(n)])), '1 最慢、5 最快'));
    Dlg.open(body, { title: '⚙ 設定', xText: '關閉' });
  },

  codex() {
    const body = h('div', {}), tabs = h('div', { class: 'tabs' }), grid = h('div', {}), all = S.deckCards(C.SKILLS).sort(Cards.byColor), N = COLORS;
    const cards = list => h('div', { class: 'codex-grid' }, list.map(c => Cards.el(c.id, { onclick: () => Dlg.open(h('div', { class: 'row' }, Cards.el(c.id, { big: true }), Cards.el(c.id, { big: true, back: true })), { title: `${c.no} ${c.name}（${N[c.color]}）`, xText: '關閉' }) })));
    const items = list => h('div', { class: 'skill-list' }, list);
    const of = k => all.filter(c => c.color === k);
    const pages = [[`全部 ${all.length}`, () => cards(all)], ...Object.keys(N).map(k => [`${N[k]} ${of(k).length}`, () => h('div', {}, h('p', { class: 'hint', style: 'margin:0 0 8px' }, COLOR_DESC[k]), cards(of(k)))]),
      ...(C.SKILLS ? [[`國王技能 ${SKILLS.length}`, () => items(SKILLS.map(s => h('div', {}, h('b', {}, `${ICON.skill(s.id)} ${s.name}`), s.active ? '（主動）' : '（被動）', h('br'), s.desc)))]] : []),
      [`職業 ${JOBS.length}`, () => h('div', {}, h('p', { class: 'hint', style: 'margin:0 0 8px' }, `在自己的回合點小兵升級，價格 ${C.UPGRADE_BASE}、${C.UPGRADE_BASE + 1}、${C.UPGRADE_BASE + 2}…；同職業最多 ${C.JOB_MAX} 顆；不公開`), items(JOBS.map(j => h('div', {}, h('b', {}, `${j.icon} ${j.name}`), `・${j.active ? '主動' : '被動'}「${j.skill}」`, h('br'), j.desc))))]];
    const show = i => { [...tabs.children].forEach((b, j) => b.classList.toggle('on', i === j)); grid.innerHTML = ''; grid.append(pages[i][1]()); };
    pages.forEach(([t], i) => tabs.append(h('button', { class: 'btn', onclick: () => show(i) }, t)));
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
    Update.check(); Fx.stop(); Records.add(r, UI.me);
    UI.refresh();
    if (r.winners.includes(UI.me)) { Sfx.play('win'); Fx.confetti(); } else Sfx.play('lose');
    if (r.mode === 'surv') return Screens.survResult(r);
    const rows = r.scores.slice().sort((a, b) => b.score - a.score);
    const win = r.winners.map(id => UI.g.name(id)).join('、');
    const title = r.draw ? `🤝 平局：${win}` : r.winners.includes(UI.me) ? '🏆 你贏了！' : `🏁 ${win} 獲勝`;
    let d;
    d = Dlg.open(h('div', {},
      h('table', { class: 'table-info result' },
        h('tr', {}, ['玩家', '擊殺', '存活棋子', '國王', '總分'].map(t => h('th', {}, t))),
        rows.map(s => h('tr', {}, [s.name + (s.out ? '（淘汰）' : ''), s.kills, s.alive, s.king ? '👑 存活' + (C.KING_SCORE ? ' +' + C.KING_SCORE : '') : '倒下', s.score].map(t => h('td', { class: r.winners.includes(s.id) ? 'win' : '' }, t))))),
      Screens.awardLine(r),
      h('div', { class: 'hint' }, `得分＝擊殺數＋存活棋子數${C.KING_SCORE ? `＋國王存活 ${C.KING_SCORE} 分` : ''}；同分時有國王的人獲勝`),
      h('div', { class: 'row' },
        Online.on ? h('button', { class: 'btn primary', onclick: () => { d.close(); Online.again(); } }, '回到房間') : h('button', { class: 'btn primary', onclick: () => { d.close(); App.start(App.cfg.level); } }, '再來一局'),
        h('button', { class: 'btn', onclick: () => Stats.show(r) }, '📊 本局統計'),
        h('button', { class: 'btn', onclick: () => d.close() }, '看桌面'),
        h('button', { class: 'btn', onclick: () => { d.close(); Screens.menu(); } }, '回主選單'))), { title, x: false, keep: true });
  },
  awardLine(r) { return h('div', { class: 'award-line' }, Stats.awards(r.stats).slice(0, 2).map(a => h('span', {}, `${a.icon} ${a.name}：`, h('b', {}, a.who)))); },
  survResult(r) { // 生存模式：名次
    const rows = r.scores.slice().sort((a, b) => a.place - b.place), win = r.winners.map(id => UI.g.name(id)).join('、');
    const title = r.draw ? `🤝 平局：${win}` : r.winners.includes(UI.me) ? '🏆 你活到最後！' : `🏁 ${win} 活到最後`;
    let d;
    d = Dlg.open(h('div', {},
      h('table', { class: 'table-info result' }, h('tr', {}, ['名次', '玩家', '擊殺'].map(t => h('th', {}, t))),
        rows.map(s => h('tr', {}, [`第 ${s.place} 名`, s.name + (s.out ? ' 👻' : ''), s.kills].map(t => h('td', { class: r.winners.includes(s.id) ? 'win' : '' }, t))))),
      Screens.awardLine(r),
      h('div', { class: 'hint' }, '生存模式：最後活下來的人獲勝；同時被淘汰的人名次相同'),
      h('div', { class: 'row' },
        Online.on ? h('button', { class: 'btn primary', onclick: () => { d.close(); Online.again(); } }, '回到房間') : h('button', { class: 'btn primary', onclick: () => { d.close(); App.start(App.cfg.level); } }, '再來一局'),
        h('button', { class: 'btn', onclick: () => Stats.show(r) }, '📊 本局統計'),
        h('button', { class: 'btn', onclick: () => d.close() }, '看桌面'),
        h('button', { class: 'btn', onclick: () => { d.close(); Screens.menu(); } }, '回主選單'))), { title, x: false, keep: true });
  },
};
