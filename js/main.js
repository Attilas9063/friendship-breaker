// 啟動、畫面切換、顯示速度、縮放
const SPEED_MS = [700, 500, 350, 200, 100]; // 動作間隔；訊息另外至少顯示 1 秒
const AI_NAMES = ['阿明', '小美', '大雄', '阿強', '小芳', '阿德', '小莉'];
const App = {
  cfg: { speed: 3, fs: 1, vol: 50, bgm: 30, mute: false, fx: true, say: true, level: 'normal', turnTime: 60, size: 4, mode: 'elim', skills: true },
  load() { try { Object.assign(App.cfg, JSON.parse(localStorage.getItem('fblite-cfg') || '{}')); } catch (e) {}
    if (!TURN_TIMES.some(t => t[0] === App.cfg.turnTime)) App.cfg.turnTime = C.TURN_TIME; }, // 舊設定（例如 120 秒）改回預設
  save() { try { localStorage.setItem('fblite-cfg', JSON.stringify(App.cfg)); } catch (e) {} },
  applyCfg() { document.documentElement.style.setProperty('--fs', App.cfg.fs); },

  stop() {
    Tutorial.close(); Fx.stop(); Say.close(); document.querySelectorAll('.say').forEach(e => e.remove());
    const u = $('#upd'); if (u) u.remove();
    if (UI.g) { clearTimeout(UI.g._timer); UI.g.aborted = true; }
    UI.g = null; UI.tmode = null; Feed.reset();
    document.querySelectorAll('#layer .mask, .dice-wait, .dice-show').forEach(m => m.remove());
  },
  async start(level) {
    App.stop();
    let g;
    const live = () => UI.g === g;
    const io = {
      ask: (pid, req) => (live() ? Dlg.ask(req) : new Promise(() => {})),
      emit: ev => { if (live() && (!ev.to || ev.to.includes(UI.me))) Feed.push(ev); },
      drain: () => (live() ? Feed.drain() : Promise.resolve()),
      delay: u => (live() ? u * SPEED_MS[App.cfg.speed - 1] : Infinity),
      update: () => live() && UI.refresh(),
      turnStart: () => { if (live()) { UI.refresh(); } },
      gameOver: r => live() && setTimeout(() => live() && Screens.result(r), 1700),
      flash: (pid, s) => live() && Table.flash(pid, s),
      fx: ev => live() && UI.fx(ev),
    };
    g = new Game({ names: ['你', ...AI_NAMES.slice(0, App.cfg.size - 1)], humanIndex: 0, aiLevel: level, skills: App.cfg.skills, mode: App.cfg.mode || 'elim', turnTime: App.cfg.turnTime, io });
    UI.turnTime = App.cfg.turnTime;
    UI.g = g; UI.me = g.st.players.find(p => p.human).id;
    Table.render();
    const me = g.P(UI.me), slot = await Screens.pickKing();
    if (!live()) return;
    S.setKing(me, slot);
    Table.render();
    g.run();
  },
  fit() {
    const k = Math.min(innerWidth / 1120, innerHeight / 630);
    $('#stage').style.transform = `translate(-50%, -50%) scale(${k})`;
  },
};
addEventListener('resize', App.fit);
addEventListener('keydown', e => {
  if (e.key === 'Tab' && UI.g) { e.preventDefault(); const open = [...document.querySelectorAll('#layer .mask')].find(m => m.dataset.info); if (open) open.remove(); else { Dlg.info(); const ms = document.querySelectorAll('#layer .mask'); ms[ms.length - 1].dataset.info = '1'; } }
  if (e.key === 'Escape' && UI.tmode) { UI.tmode = null; Table.render(); }
});
App.load(); App.applyCfg(); App.fit(); Screens.menu();
{ const room = new URLSearchParams(location.search).get('room'); if (room) Lobby.join(room); else Tutorial.offer(); } // 打開邀請連結就直接加入
