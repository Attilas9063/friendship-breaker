// 表情、對話、貼圖：只傳「第幾個」，不能自己打字。連線由房主轉發並限制頻率。
const Say = {
  E: ['😂', '😭', '😡', '😱', '😏', '🤔', '🥺', '🙏'],
  W: ['就是你！', '不是我！', '相信我', '你完了', '救我', '等等，我們談談', '好險', '再來啊'],
  S: ['❤️', '💩', '💔', '🔪', '🤡', '👻', '🎉', '🐢'],
  CD: 3000, last: {}, // last：每個座位上次送出的時間
  ok(k, i) { return ['E', 'W', 'S'].includes(k) && Number.isInteger(i) && i >= 0 && i < 8; },
  relay(pid, k, i) { // 裁判端：檢查後給所有人看
    const g = UI.g, now = Date.now();
    if (!g || !Say.ok(k, i) || now - (Say.last[pid] || 0) < Say.CD - 300) return;
    Say.last[pid] = now; g.io.fx && g.io.fx({ kind: 'say', pid, k, i });
  },
  send(k, i) {
    const left = Math.ceil((Say.CD - (Date.now() - (Say.mine || 0))) / 1000);
    if (left > 0) return toast(`太快了，${left} 秒後再傳`);
    Say.mine = Date.now(); Say.close();
    if (Online.on && Online.role === 'guest') Lobby.conn.send({ t: 'say', k, i }); else Say.relay(UI.me, k, i);
  },
  btn() { return h('button', { class: 'btn say-btn', title: '表情、對話、貼圖', onclick: e => { e.stopPropagation(); Say.toggle(); } }, '💬'); },
  close() { const e = $('.say-pop'); if (e) e.remove(); },
  toggle() {
    if ($('.say-pop')) return Say.close();
    const row = (k, cls) => h('div', { class: `say-row ${cls}` }, Say[k].map((t, i) => h('button', { class: 'btn', onclick: () => Say.send(k, i) }, t)));
    $('#stage').append(h('div', { class: 'say-pop' }, row('E', 'em'), row('S', 'em'), row('W', 'wd')));
  },
  show(ev) { // 從那個人的座位冒出來；A＝AI 專用台詞（真人不能傳）
    const txt = ev.k === 'A' ? AI_LINES[ev.i] : Say.ok(ev.k, ev.i) && Say[ev.k][ev.i]; if (!App.cfg.say || !txt || !UI.g) return;
    const st = $('#stage').getBoundingClientRect(), k = st.width / 1120, el = ev.pid === UI.me ? null : document.querySelector(`.seat-o[data-pid="${ev.pid}"]`);
    let x = 560, y = 372, d = 'n';
    if (ev.pid !== UI.me) { if (!el) return; const r = el.getBoundingClientRect(); d = el.classList.contains('d-w') ? 'w' : el.classList.contains('d-e') ? 'e' : 's'; x = ((d === 'w' ? r.right : d === 'e' ? r.left : r.left + r.width / 2) - st.left) / k; y = ((d === 's' ? r.bottom : r.top + r.height / 2) - st.top) / k; }
    document.querySelectorAll(`.say[data-pid="${ev.pid}"]`).forEach(e => e.remove());
    const e = h('div', { class: `say k-${ev.k === 'A' ? 'W' : ev.k} at-${d}`, 'data-pid': ev.pid, style: `left:${x}px;top:${y}px` }, h('span', {}, txt));
    $('#stage').append(e); Sfx.play('say'); setTimeout(() => e.remove(), ev.k === 'S' ? 3000 : 2600);
  },
};
addEventListener('pointerdown', e => { if (e.target.closest && !e.target.closest('.say-pop, .say-btn')) Say.close(); });
