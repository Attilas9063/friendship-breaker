// 創建房間、加入房間、房間等待畫面
const Lobby = {
  role: null,   // 'host' 房主｜'guest' 加入者
  room: null,   // 房主：{ code, settings, started, members: [{ name, token, conn, online, host }] }
  conn: null,   // 加入者：連到房主的連線
  info: null,   // 加入者：房主傳來的房間資料
  MAX: 8,

  token() {
    let t = sessionStorage.getItem('fblite-token'); // 每個分頁各自一個；重新整理還在，用來重連
    if (!t) { t = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('fblite-token', t); }
    return t;
  },
  link(code) { return `${location.origin}${location.pathname}?room=${code}${Net.local ? '&local=1' : ''}`; },
  busy(t) { $('#screen').innerHTML = ''; $('#screen').append(h('div', { class: 'menu' }, h('h2', {}, t))); },
  fail(e) { Net.shutdown(); Lobby.role = null; Online.on = false; Screens.menu(); Dlg.open(h('p', { style: 'max-width:480px' }, e.message || String(e)), { title: '連線失敗', xText: '知道了' }); },

  input(title, value, hint, max = 8) {
    return new Promise(res => {
      let d;
      const inp = h('input', { class: 'txt-in', value: value || '', maxlength: max, onkeydown: e => e.key === 'Enter' && done(inp.value.trim()) });
      const done = v => { if (v === '') return toast('請輸入內容'); d.close(); res(v); };
      d = Dlg.open(h('div', {}, hint ? h('p', { class: 'hint', style: 'text-align:left' }, hint) : null, inp,
        h('div', { class: 'row' }, h('button', { class: 'btn ok', onclick: () => done(inp.value.trim()) }, '✔'), h('button', { class: 'btn no', onclick: () => done(null) }, '✖'))),
        { title, x: false });
      setTimeout(() => inp.focus(), 50);
    });
  },
  async askName() {
    const n = await Lobby.input('你的名字', App.cfg.name || '', '其他玩家會看到這個名字（最多 8 個字）');
    if (n) { App.cfg.name = n; App.save(); }
    return n;
  },

  // ---------- 房主 ----------
  async create() {
    const name = await Lobby.askName(); if (!name) return;
    Lobby.busy('正在開房…');
    try {
      const code = await Net.host(Lobby.onConn);
      Lobby.role = 'host';
      Lobby.room = { code, started: false, settings: { level: App.cfg.level, speed: App.cfg.speed, skills: true, turnTime: App.cfg.turnTime ?? C.TURN_TIME, size: App.cfg.size || 4, mode: App.cfg.mode || 'elim' }, members: [{ name, token: Lobby.token(), conn: null, online: true, host: true }] };
      Lobby.render();
    } catch (e) { Lobby.fail(e); }
  },
  onConn(c) {
    c.onData = m => Lobby.fromGuest(c, m);
    c.onClose = () => Lobby.guestLost(c);
  },
  fromGuest(c, m) {
    const R = Lobby.room; if (!R) return;
    if (m.t === 'join') {
      const old = R.members.find(x => x.token === m.token);
      if (old) { old.conn = c; old.online = true; c.send({ t: 'welcome' }); Lobby.sync(); if (R.started) Online.rejoin(old); return; } // 同一個分頁重新連上
      if (R.started) return c.send({ t: 'reject', why: '遊戲已經開始了，等下一局再加入' });
      if (R.members.length >= R.settings.size) return c.send({ t: 'reject', why: `房間已滿（${R.settings.size} 人）` });
      let name = String(m.name || '玩家').slice(0, 8), k = 2;
      while (R.members.some(x => x.name === name)) name = `${String(m.name).slice(0, 7)}${k++}`;
      R.members.push({ name, token: m.token, conn: c, online: true });
      c.send({ t: 'welcome' });
      Lobby.sync();
    } else if (m.t === 'leave') {
      const x = R.members.find(x => x.conn === c);
      if (x && !R.started) R.members.splice(R.members.indexOf(x), 1);
      c.close(true); if (x && R.started) Lobby.guestLost(c, x);
      Lobby.sync();
    } else if (R.started) Online.fromGuest(c, m);
  },
  guestLost(c, x) {
    const R = Lobby.room; if (!R) return;
    x = x || R.members.find(m => m.conn === c); if (!x) return;
    x.conn = null; x.online = false;
    if (!R.started) R.members.splice(R.members.indexOf(x), 1);
    else Online.dropped(x);
    Lobby.sync();
  },
  pub(m) { // 傳給每個人的房間資料
    const R = Lobby.room;
    return { code: R.code, started: R.started, settings: { ...R.settings }, members: R.members.map(x => ({ name: x.name, host: !!x.host, online: x.online, you: x === m })) };
  },
  sync() {
    const R = Lobby.room; if (!R) return;
    R.members.forEach(m => m.conn && m.conn.send({ t: 'room', room: Lobby.pub(m) }));
    if (!R.started) Lobby.render();
  },
  set(k, v) { if (k === 'size' && v < Lobby.room.members.length) return toast('目前的真人玩家比這個人數多'); Lobby.room.settings[k] = v; if (k !== 'skills') { App.cfg[k] = v; App.save(); } Lobby.sync(); },

  // ---------- 加入者 ----------
  async join(code) {
    if (!code) { code = await Lobby.input('加入房間', '', '輸入房主給你的房號（5 個字），或直接打開房主分享的連結', 5); if (!code) return; }
    const back = sessionStorage.getItem('fblite-room') === code.toUpperCase() && App.cfg.name; // 重新整理後直接重連
    const name = back || (await Lobby.askName()); if (!name) return;
    Lobby.busy('正在連到房間…');
    try {
      const c = await Net.join(code);
      Lobby.role = 'guest'; Lobby.conn = c; Lobby.code = code.toUpperCase(); Lobby.info = null; sessionStorage.setItem('fblite-room', Lobby.code);
      c.onData = Lobby.fromHost; c.onClose = Lobby.hostLost;
      c.send({ t: 'join', name, token: Lobby.token() });
    } catch (e) { Lobby.fail(e); }
  },
  fromHost(m) {
    if (m.t === 'room') { Lobby.info = m.room; if (!m.room.started) { if (Online.on) { Online.on = false; App.stop(); } Lobby.render(); } }
    else if (m.t === 'reject') Lobby.fail(new Error(m.why));
    else if (m.t === 'closed') { Lobby.fail(new Error('房主已經關閉房間')); }
    else Online.fromHost(m);
  },
  hostLost() {
    if (Lobby.role !== 'guest') return;
    if (Lobby.info && Lobby.info.started) return Online.hostLost();
    Lobby.fail(new Error('和房主的連線中斷了'));
  },

  // ---------- 共用 ----------
  leave() {
    if (Lobby.role === 'host') Lobby.room.members.forEach(m => m.conn && m.conn.send({ t: 'closed' }));
    else if (Lobby.conn) Lobby.conn.send({ t: 'leave' });
    setTimeout(Net.shutdown, 200); Online.on = false; sessionStorage.removeItem('fblite-room');
    Lobby.role = null; Lobby.room = null; Lobby.conn = null; Lobby.info = null;
    history.replaceState(null, '', location.pathname + (Net.local ? '?local=1' : ''));
  },
  // 每個選項的說明：選到哪個就在右邊顯示哪個
  TIPS: {
    size: { 4: '最快結束，每一步都很關鍵', 5: '多一個人可以背叛', 6: '開始熱鬧了', 7: '很亂，盟友很重要', 8: '最熱鬧，也打最久' },
    mode: { elim: '有人出局就馬上結束，「擊殺數＋存活棋子數」最高的人贏', surv: '活到最後的人贏，出局的人變成幽靈繼續搗亂' },
    speed: { 1: '最慢，每個動作都看得清楚', 2: '偏慢', 3: '適中', 4: '偏快', 5: '最快，適合老手' },
    skills: { true: '每位國王都有一種專屬技能，不會重複', false: '國王沒有技能，規則比較單純' },
    turnTime: { 30: '每回合 30 秒，時間到自動結束，節奏最快', 60: '每回合 60 秒，時間到自動結束', 90: '每回合 90 秒，時間到自動結束，可以慢慢想', 0: '想多久都可以，適合新手或邊玩邊聊' },
  },
  rows(seg, cur) { // 人數～思考時間：房間和單機共用；cur：目前選的值
    const tip = k => h('span', { class: 'hint tip' }, k === 'level' ? (i => `像${i.who}。${i.short}`)(AI_INFO.find(i => i.id === cur.level)) : Lobby.TIPS[k][String(cur[k])] || ''), row = (name, k, opts, more) => h('div', { class: 'set-row' }, h('label', {}, name), seg(k, opts), more, tip(k));
    return [
      row('人數', 'size', [4, 5, 6, 7, 8].map(n => [n, n + ' 人'])),
      row('模式', 'mode', [['elim', '淘汰模式'], ['surv', '生存模式']]),
      row('AI 難度', 'level', AI_LEVELS.map(l => [l.id, l.name]), h('button', { class: 'btn q', title: 'AI 強度和個性說明', onclick: () => AIHelp.open(0) }, '❓')),
      row('顯示速度', 'speed', [1, 2, 3, 4, 5].map(n => [n, String(n)])),
      C.SKILLS && row('國王技能', 'skills', [[true, '開啟'], [false, '關閉']]),
      row('思考時間', 'turnTime', TURN_TIMES)];
  },
  render() {
    const host = Lobby.role === 'host', R = host ? Lobby.pub(Lobby.room.members[0]) : Lobby.info;
    if (!R) return;
    const S = R.settings, link = Lobby.link(R.code);
    const seats = [...Array(S.size || 4).keys()].map(i => {
      const m = R.members[i];
      return h('div', { class: `seat-box ${m ? '' : 'empty'}` }, m ? [h('b', {}, m.name), m.host ? h('span', { class: 'tag' }, '房主') : null, m.you ? h('span', { class: 'tag you' }, '你') : null] : '空位：由 AI 補上');
    });
    const seg = (k, opts) => host
      ? h('div', { class: 'seg' }, opts.map(([v, t]) => h('button', { class: `btn ${S[k] === v ? 'on' : ''}`, onclick: () => Lobby.set(k, v) }, t)))
      : h('span', {}, opts.find(o => o[0] === S[k])[1]);
    const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(link).then(() => toast('已複製邀請連結'), () => toast('請手動複製連結')) : toast('請手動複製連結'));
    $('#screen').innerHTML = '';
    $('#screen').append(h('div', { class: 'menu room' },
      h('h2', {}, `房間 ${R.code}`),
      h('div', { class: 'invite' }, h('input', { class: 'txt-in', readonly: true, value: link, onclick: e => e.target.select() }), h('button', { class: 'btn', onclick: copy }, '複製邀請連結')),
      h('div', { class: 'seats' }, seats),
      h('div', { class: 'room-set' },
        Lobby.rows(seg, S)),
      h('div', { class: 'row' },
        host ? h('button', { class: 'btn primary', onclick: () => Online.start() }, '開始遊戲') : h('span', { class: 'hint' }, '等待房主開始…'),
        h('button', { class: 'btn', onclick: () => { Lobby.leave(); Screens.menu(); } }, '離開房間')),
      h('div', { class: 'hint' }, host ? '把連結傳給朋友，他們打開就會進到這個房間。開房的分頁要一直開著，關掉房間就沒了。' : '房主開始後，遊戲會自動開始。')));
  },
};
