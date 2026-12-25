// 關鍵時刻演出（Fx）、音效與背景音樂（Sfx）。聲音全部用程式合成，沒有外部檔案。
const Fx = {
  q: [], busy: false,
  play(ev) { // ev：{ type, a, b, ... } 名字由規則給
    Sfx.play(ev.type);
    if (!App.cfg.fx) return;
    Fx.q = [...Fx.q, ev].slice(-2); if (!Fx.busy) Fx.next(); // 最多排 2 個，太舊的不播
  },
  next() {
    const ev = Fx.q.shift(); Fx.busy = !!ev; if (!ev) return;
    const e = h('div', { class: `fx fx-${ev.type}` }, Fx.make[ev.type](ev)); $('#stage').append(e);
    const t0 = Date.now(), t = setInterval(() => { const d = Date.now() - t0; if (d < 1500 && !(Fx.q.length && d > 800) && e.isConnected) return; clearInterval(t); e.remove(); Fx.next(); }, 50); // 後面有人排隊就提早結束
  },
  stop() { Fx.q = []; document.querySelectorAll('.fx').forEach(e => e.remove()); },
  make: {
    break: ev => [h('div', { class: 'half l' }, h('b', {}, ev.a)), h('div', { class: 'half r' }, h('b', {}, ev.b)), h('div', { class: 'cap' }, '💔 友情破壞！')],
    ally: ev => [h('div', { class: 'cap small' }, `🤝 ${ev.a} ✕ ${ev.b} 結盟`)],
    duel: ev => [h('div', { class: 'side l' }, ev.a), h('div', { class: 'vs' }, '🤺'), h('div', { class: 'side r' }, ev.b), h('div', { class: 'cap' }, '決鬥！')],
    roulette: ev => [h('div', { class: 'skull' }, '☠️'), h('div', { class: 'cap' }, `${ev.a} 轉動死亡輪盤`)],
    boom: ev => [h('div', { class: 'blast' }, '💥'), h('div', { class: 'cap' }, `${ev.a}炸到 ${ev.b}！`)],
    wind: () => [...Array.from({ length: 16 }, (_, i) => h('i', { style: `--a:${i * 22.5}deg;--r:${280 + (i * 7 % 16) * 16}px;--d:${(i * 5 % 16) * .02}s` }, '🂠')), h('div', { class: 'cap' }, '🌬️ 大風吹！')],
    kingdown: ev => [h('div', { class: 'crown' }, '👑'), h('div', { class: 'cap' }, ev.victim === UI.me ? '你的國王倒下了！' : `你打倒了 ${ev.b} 的國王！`), h('div', { class: 'sub' }, ev.victim === UI.me ? '只有你和兇手知道' : '只有你和他知道')],
    out: ev => [h('div', { class: 'stamp' }, `💀 ${ev.a} 出局`)],
  },
  confetti() {
    if (!App.cfg.fx) return;
    const C5 = ['#f2c14e', '#d9483b', '#3d7fe0', '#3aa55c', '#fff'], e = h('div', { class: 'fx fx-confetti' }, Array.from({ length: 60 }, (_, i) => h('i', { style: `left:${Math.random() * 100}%;background:${C5[i % 5]};animation-delay:${Math.random() * .8}s;--r:${Math.random() * 720 - 360}deg` })));
    $('#stage').append(e); setTimeout(() => e.remove(), 3600);
  },
};

const Sfx = {
  ctx: null, out: null, mus: null, step: 0, at: 0,
  init() { // 瀏覽器規定要先點一下畫面才能出聲
    if (Sfx.ctx) { if (Sfx.ctx.state === 'suspended' && !document.hidden) Sfx.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try { Sfx.setup(new A()); setInterval(Sfx.music, 100); } catch (e) { Sfx.ctx = null; }
  },
  setup(ctx) {
    Sfx.ctx = ctx; const lim = ctx.createDynamicsCompressor(); lim.connect(ctx.destination);
    Sfx.out = ctx.createGain(); Sfx.mus = ctx.createGain(); Sfx.out.connect(lim); Sfx.mus.connect(lim);
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; Sfx.noiseBuf = n;
    Sfx.level();
  },
  level() { if (!Sfx.ctx) return; const m = App.cfg.mute ? 0 : 1; Sfx.out.gain.value = m * App.cfg.vol / 100; Sfx.mus.gain.value = m * App.cfg.bgm / 100 * .8; },
  toggle() { App.cfg.mute = !App.cfg.mute; App.save(); Sfx.init(); Sfx.level(); },
  // 一個音：頻率 f→f2、長度 d、音量 v
  tone(f, d, o = {}) {
    const c = Sfx.ctx, t = (o.t ?? c.currentTime) + (o.at || 0), a = c.createOscillator(), g = c.createGain();
    a.type = o.type || 'triangle'; a.frequency.setValueAtTime(f, t); if (o.f2) a.frequency.exponentialRampToValueAtTime(o.f2, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(o.v || .3, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    a.connect(g); g.connect(o.to || Sfx.out); a.start(t); a.stop(t + d + .02);
  },
  noise(d, o = {}) {
    const c = Sfx.ctx, t = c.currentTime + (o.at || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = Sfx.noiseBuf; s.loop = true; f.type = o.ft || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + d); f.Q.value = o.q || 1;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(o.v || .3, t + (o.in || .01)); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    s.connect(f); f.connect(g); g.connect(Sfx.out); s.start(t, Math.random() * .5); s.stop(t + d + .02);
  },
  play(n) { if (!Sfx.ctx || App.cfg.mute || !App.cfg.vol || !Sfx.S[n]) return; try { Sfx.S[n](Sfx.tone, Sfx.noise); } catch (e) {} },
  S: {
    click: t => t(620, .05, { v: .08 }),
    card: (t, n) => { n(.12, { f: 2600, f2: 900, v: .5 }); t(420, .07, { v: .14, at: .05 }); },
    attack: (t, n) => { n(.18, { f: 500, f2: 3200, v: .35 }); t(170, .16, { f2: 70, v: .45, at: .14 }); },
    block: (t, n) => { t(1320, .3, { type: 'square', v: .2 }); t(1980, .24, { type: 'square', v: .13 }); n(.06, { f: 4000, v: .5 }); },
    kill: (t, n) => { n(.24, { f: 900, f2: 120, v: .9 }); t(240, .32, { f2: 55, v: .7, type: 'sawtooth' }); t(90, .25, { f2: 45, v: .6 }); },
    coin: t => { t(990, .09, { v: .16, type: 'square' }); t(1320, .2, { v: .14, type: 'square', at: .08 }); },
    say: t => { t(520, .08, { f2: 780, v: .22 }); t(780, .1, { v: .16, at: .07 }); },
    pop: t => t(300, .12, { f2: 760, v: .3 }),
    turn: t => { t(659, .14, { v: .28 }); t(880, .3, { v: .28, at: .13 }); },
    ally: t => [523, 659, 784].forEach((f, i) => t(f, .28, { v: .22, at: i * .09 })),
    break: (t, n) => { n(.5, { f: 6000, f2: 1500, v: .5, ft: 'highpass' }); [2100, 2900, 3700, 1700].forEach((f, i) => t(f, .16, { v: .1, at: .03 + i * .05, type: 'square' })); t(330, .3, { v: .3, at: .3 }); t(311, .3, { v: .3, at: .5 }); t(294, .7, { f2: 247, v: .32, at: .7 }); },
    duel: (t, n) => { n(.12, { f: 5000, v: .4, q: 6 }); t(2400, .5, { v: .12, type: 'square' }); t(3150, .45, { v: .08, type: 'square', at: .02 }); t(110, .5, { v: .5, at: .28 }); },
    roll: (t, n) => { for (let i = 0; i < 9; i++) n(.05, { f: 1500 + Math.random() * 1800, v: .8, at: i * .1 + i * i * .006, q: 4 }); },
    land: (t, n) => { n(.08, { f: 1100, v: .9, q: 3 }); t(200, .14, { v: .5 }); },
    boom: (t, n) => { n(1.1, { f: 1400, f2: 60, v: .9, ft: 'lowpass' }); t(120, .9, { f2: 30, v: .8 }); n(.12, { f: 5000, v: .5 }); },
    roulette: t => { [220, 207, 196, 185].forEach((f, i) => t(f, .32, { v: .3, at: i * .22, type: 'sawtooth' })); t(55, 1.2, { v: .5 }); },
    wind: (t, n) => { n(1.3, { f: 300, f2: 1800, v: .6, in: .5, q: 2 }); for (let i = 0; i < 6; i++) n(.08, { f: 2600, v: .15, at: .3 + i * .13 }); },
    kingdown: (t, n) => { t(110, 1, { f2: 40, v: .6 }); n(.4, { f: 400, f2: 80, v: .5 }); [659, 587, 523, 440].forEach((f, i) => t(f, .3, { v: .2, at: .15 + i * .16 })); },
    out: t => { [392, 370, 349].forEach((f, i) => t(f, .24, { v: .28, at: i * .24, type: 'sawtooth' })); t(330, .9, { f2: 240, v: .3, at: .72, type: 'sawtooth' }); },
    win: t => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => t(f, i === 5 ? .7 : .16, { v: .26, at: i * .13, type: 'square' })); },
    lose: t => [392, 349, 311, 262].forEach((f, i) => t(f, i === 3 ? .8 : .26, { v: .26, at: i * .24 })),
  },
  event(ev) { // 對局訊息 → 音效（演出的牌在 Fx 播）
    const x = ev.text;
    if (ev.kind === 'attack') return /決鬥/.test(x) ? null : Sfx.play('attack');
    if (ev.kind === 'kill') return /號位棋子被打掉了$/.test(x) ? Sfx.play('kill') : null;
    if (/的攻擊被阻擋$|被抵抗$/.test(x)) return Sfx.play('block');
    if (ev.kind === 'play') return Sfx.play('card');
    if (ev.kind === 'turn') return UI.g && x === `輪到 ${UI.g.name(UI.me)}` ? Sfx.play('turn') : null;
    if (/從商店買了|賣了|領走懸賞/.test(x)) return Sfx.play('coin');
    if (/招募了一顆小兵$|復活了一顆棋子$/.test(x)) Sfx.play('pop');
  },

  // ---------- 背景音樂：A 小調、偷偷摸摸的撥弦，8 小節一輪 ----------
  BASS: [[45, 52], [45, 52], [50, 45], [45, 52], [41, 48], [50, 45], [40, 47], [45, 40]],
  CHORD: [[60, 64], [60, 64], [62, 65], [60, 64], [60, 65], [62, 65], [62, 68], [60, 64]],
  MEL: [69, 0, 72, 0, 76, 0, 75, 76, 72, 0, 69, 0, 0, 0, 0, 0, 74, 0, 77, 0, 81, 0, 80, 81, 76, 0, 72, 0, 0, 0, 0, 0,
    77, 0, 76, 77, 72, 0, 69, 0, 74, 0, 73, 74, 69, 0, 65, 0, 71, 0, 74, 0, 68, 0, 71, 0, 69, 0, 0, 64, 69, 0, 0, 0],
  music() {
    const c = Sfx.ctx; if (!c || c.state !== 'running' || App.cfg.mute || !App.cfg.bgm) { Sfx.at = 0; return; }
    if (Sfx.at < c.currentTime) Sfx.at = c.currentTime + .05;
    while (Sfx.at < c.currentTime + .35) { Sfx.beat(Sfx.step++, Sfx.at); Sfx.at += .278; }
  },
  beat(n, t) {
    const s = n % 64, bar = s >> 3, k = s & 7, loop = (n >> 6) % 4, hz = m => 440 * 2 ** ((m - 69) / 12), to = Sfx.mus;
    if (k === 0 || k === 4) Sfx.tone(hz(Sfx.BASS[bar][k ? 1 : 0]), .3, { t, v: .4, to });
    if (k === 2 || k === 6) Sfx.CHORD[bar].forEach(m => Sfx.tone(hz(m), .11, { t, v: .1, to }));
    if (loop > 0 && k % 2) Sfx.tone(1700, .025, { t, v: .05, type: 'sine', to });
    const m = Sfx.MEL[s]; if (m && loop !== 2) Sfx.tone(hz(m + (loop === 3 ? 12 : 0)), .22, { t, v: loop === 3 ? .1 : .17, to });
  },
};
['pointerdown', 'keydown'].forEach(k => addEventListener(k, Sfx.init, true));
addEventListener('click', e => { if (e.target.closest && e.target.closest('button')) Sfx.play('click'); }, true);
document.addEventListener('visibilitychange', () => { if (Sfx.ctx) document.hidden ? Sfx.ctx.suspend() : Sfx.ctx.resume(); }); // 切到別的分頁就安靜
