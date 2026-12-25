// 對局紀錄：最近 10 場存在自己的瀏覽器，滿了就刪最舊的
const Records = {
  KEY: 'fblite-history', MAX: 10,
  load() { try { const a = JSON.parse(localStorage.getItem(Records.KEY)); return Array.isArray(a) ? a : []; } catch (e) { return []; } },
  add(r, me) { // 重連時會再收到一次結果，內容一樣就不重複記
    if (!r || !r.stats) return;
    const a = Records.load(), x = { at: Date.now(), me, r: { ...r, ver: VERSION } };
    if (a[0] && JSON.stringify(a[0].r) === JSON.stringify(x.r)) return;
    try { localStorage.setItem(Records.KEY, JSON.stringify([x, ...a].slice(0, Records.MAX))); } catch (e) {}
  },
  open() {
    const a = Records.load(), when = t => new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
    const row = ({ at, me, r }) => {
      const s = r.stats, win = r.winners.includes(me), names = r.winners.map(i => s.p[i].name).join('、');
      return h('button', { class: 'btn hist-row', onclick: () => Stats.show(r) }, h('span', {}, when(at)), h('span', {}, `${s.mode === 'surv' ? '生存' : '淘汰'}・${s.p.length} 人・${s.round} 輪・${s.min} 分鐘`), h('b', { class: win ? 'win' : '' }, r.draw ? `🤝 平局：${names}` : win ? '🏆 你贏了' : `🏁 ${names} 獲勝`));
    };
    Dlg.open(h('div', { class: 'hist' }, h('p', { class: 'hint' }, `自動保留最近 ${Records.MAX} 場，只存在這個瀏覽器。點一場看統計、複製。`), a.length ? a.map(row) : h('p', {}, '還沒有紀錄，打完一局就會出現。')), { title: '📜 對局紀錄', xText: '關閉' });
  },
};
// 本局統計：數據由規則記在 st.stat，結束時放進 result.stats，連線的每個人都看得到
const Stats = {
  top(s, k, min = 1) { const m = Math.max(...s.p.map(x => x[k])); return m >= min ? { m, who: s.p.filter(x => x[k] === m).map(x => x.name).join('、') } : null; },
  awards(s) {
    const r = [], add = (icon, name, k, f, min) => { const t = Stats.top(s, k, min); if (t) r.push({ icon, name, who: t.who, note: f(t.m) }); };
    add('🗡️', '背後捅刀獎', 'stab', n => `絕交後馬上打前盟友 ${n} 次`);
    add('💔', '友情破壞王', 'brk', n => `絕交 ${n} 次`);
    add('🎯', '全民公敵', 'def', n => `被攻擊 ${n} 次`);
    add('⚔️', '最愛找碴', 'atk', n => `攻擊 ${n} 次`);
    add('🛡️', '龜縮大師', 'blk', n => `擋下 ${n} 次`);
    add('👑', '弒君者', 'kings', n => `打掉 ${n} 顆國王`);
    add('🎲', '賭神', 'dwin', n => `決鬥贏 ${n} 次`);
    add('🥴', '衰神', 'dlose', n => `擲骰輸 ${n} 次`);
    add('🤝', '交際花', 'ally', n => `結盟 ${n} 次`);
    add('💸', '散財童子', 'spend', n => `花了 ${n} 金幣`);
    let best = null; s.vs.forEach((row, i) => row.forEach((n, j) => { if (n >= 3 && (!best || n > best.n)) best = { n, i, j }; }));
    if (best) r.push({ icon: '😡', name: '宿敵', who: `${s.p[best.i].name} → ${s.p[best.j].name}`, note: `打了 ${best.n} 次` });
    const pers = s.p.filter(x => x.per); if (pers.length) r.push({ icon: '🎭', name: 'AI 個性揭曉', who: '', note: pers.map(x => `${x.name}＝${x.per}`).join('、'), wide: true });
    if (s.read && s.read.length) r.push({ icon: '🧠', name: 'AI 對你的觀察', who: '', note: s.read.map(x => `${x.ai}：「${s.p.filter(p => p.human).length > 1 ? x.who + '，' : ''}${x.text}」`).join('\n'), wide: true });
    const peace = s.p.filter(x => !x.atk); if (peace.length) r.push({ icon: '🕊️', name: '和平主義者', who: peace.map(x => x.name).join('、'), note: '整局沒攻擊過' });
    return r;
  },
  cards(s) { return CARDS.filter(c => s.card[c.id]).map(c => ({ c, g: s.card[c.id][0], u: s.card[c.id][1], b: s.card[c.id][2], x: s.card[c.id][3] })).sort((a, b) => b.u - a.u || b.g - a.g); },
  COLS: [['擊殺', 'kill'], ['失去', 'lost'], ['攻擊', 'atk'], ['被擋', 'blocked'], ['被打', 'def'], ['擋下', 'blk'], ['結盟', 'ally'], ['絕交', 'brk'], ['花費', 'spend'], ['出牌', 'used']],
  show(r) {
    const s = r.stats, body = h('div', { class: 'stats' }), tabs = h('div', { class: 'tabs' }), box = h('div', { class: 'stats-box' });
    const pages = [['🏅 稱號', () => h('div', { class: 'award-grid' }, Stats.awards(s).sort((a, b) => (b.icon === '🧠') - (a.icon === '🧠')).map(a => h('div', { class: `award ${a.wide ? 'wide' : ''}` }, h('span', { class: 'ic' }, a.icon), h('div', {}, h('small', {}, a.name), h('b', {}, a.who), h('small', {}, a.note)))))],
      ['👥 玩家', () => h('table', { class: 'table-info' }, h('tr', {}, ['玩家', ...Stats.COLS.map(c => c[0])].map(t => h('th', {}, t))), s.p.map(p => h('tr', {}, h('td', {}, p.name + (p.per ? `（${p.per}）` : '')), Stats.COLS.map(c => h('td', {}, p[c[1]])))))],
      ['🂠 出牌', () => h('table', { class: 'table-info' }, h('tr', {}, ['牌', '打出', '拿到', '買', '賣'].map(t => h('th', {}, t))), Stats.cards(s).map(x => h('tr', {}, [`${ICON.card(x.c.id)} ${x.c.name}`, x.u, x.g, x.b, x.x].map(t => h('td', {}, t)))))]];
    const go = i => { [...tabs.children].forEach((b, j) => b.classList.toggle('on', i === j)); box.innerHTML = ''; box.append(pages[i][1]()); };
    pages.forEach(([t], i) => tabs.append(h('button', { class: 'btn', onclick: () => go(i) }, t)));
    body.append(tabs, box, h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => Stats.copy(r) }, '📋 複製統計'))); go(0);
    Dlg.open(body, { title: `📊 本局統計（${s.round} 輪、${s.min} 分鐘）`, xText: '關閉' });
  },
  text(r) {
    const s = r.stats, sc = id => r.scores.find(x => x.id === id), win = r.winners.map(i => s.p[i].name).join('、');
    return [`【友情破壞器 ${r.ver || VERSION} 本局統計】`, `${s.mode === 'surv' ? '生存' : '淘汰'}模式・${s.p.length} 人・${s.round} 輪・${s.min} 分鐘・AI ${s.level}・國王技能${s.skills ? '開' : '關'}${r.timeUp ? '・打滿輪數' : ''}`, `${r.draw ? '平局' : '獲勝'}：${win}`, '',
      '〔稱號〕', ...Stats.awards(s).map(a => `${a.icon} ${a.name}：${a.who ? `${a.who}（${a.note}）` : a.note}`), '',
      '〔玩家〕', ...s.p.map((p, i) => `${i + 1}. ${p.name}（${p.human ? '真人' : 'AI' + (p.per ? '、' + p.per : '')}${p.skill ? '、' + p.skill : ''}）${r.mode === 'surv' ? `第 ${sc(i).place} 名` : `${sc(i).score} 分`}｜${Stats.COLS.map(c => c[0] + ' ' + p[c[1]]).join('、')}、捅刀 ${p.stab}、決鬥 ${p.dwin} 勝、擲骰輸 ${p.dlose}`), '',
      '〔出牌〕打出／拿到／買／賣', Stats.cards(s).map(x => `${x.c.name} ${x.u}/${x.g}/${x.b}/${x.x}`).join('、')].join('\n');
  },
  async copy(r) {
    const t = Stats.text(r);
    try { await navigator.clipboard.writeText(t); return toast('已複製，直接貼上就好'); } catch (e) {}
    const a = h('textarea', { style: 'position:fixed;left:-999px' }); a.value = t; document.body.append(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} a.remove();
    if (ok) toast('已複製，直接貼上就好'); else Dlg.open(h('textarea', { class: 'txt-in', readonly: true, style: 'width:560px;height:300px;font-size:.85em' }, t), { title: '請手動全選複製', xText: '關閉' });
  },
};
