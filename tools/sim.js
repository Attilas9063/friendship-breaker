// 不開畫面的自動對打：node sim.js <局數> <難度> <full 0/1>；P=人數（4～8，預設 4）；M=surv 生存模式
const vm = require('vm'), fs = require('fs'), path = require('path');
const dir = process.env.FB || path.join(__dirname, '..', 'js');
const ctx = { console, setTimeout, clearTimeout, Math, Date, JSON, Promise };
vm.createContext(ctx);
const src = ['data', 'icons', 'state', 'rules', 'ai', 'brain', 'read'].map(f => fs.readFileSync(path.join(dir, f + '.js'), 'utf8')).join('\n')
  + '\n;this.SKILL=SKILL;this.C=C;this.CARD=CARD;this.CARDS=CARDS;this.S=S;this.Game=Game;this.AI=AI;';
vm.runInContext(src, ctx);
if (process.env.SET) Object.assign(ctx.C, JSON.parse(process.env.SET)); // 比較測試：覆寫規則常數
if (process.env.CUT) { const x = process.env.CUT.split(','); for (let i = ctx.CARDS.length - 1; i >= 0; i--) if (x.includes(ctx.CARDS[i].id)) ctx.CARDS.splice(i, 1); }
let atk = 0, blk = 0;
const [N = 50, lv = 'normal', full = '1'] = process.argv.slice(2);
const use = {}, err = [], win = {}, sk = {}, jb = {}; // sk／jb：國王技能、職業的［出場, 勝場］
(async () => {
  const stats = { turns: [], draws: 0, stuck: 0, timeUp: 0 };
  for (let i = 0; i < +N; i++) {
    const bought = {};
    const io = { emit: ev => { if (/ 攻擊 .+號位$/.test(ev.text)) atk++; if (/的攻擊被阻擋$/.test(ev.text)) blk++; const m = /使用了「(.+?)」/.exec(ev.text); if (m) use[m[1]] = (use[m[1]] || 0) + 1;
      const u = /升級成(\S+)$/.exec(ev.text); if (u && ev.to) (bought[ev.to[0]] ||= new Set()).add(u[1]);
      const s = /國王技能：(\S+?)(（|，|$)/.exec(ev.text); if (s) use['技能 ' + s[1]] = (use['技能 ' + s[1]] || 0) + 1;
      for (const k of ['被抵抗', '決鬥亮牌', '決鬥平手', '策反了', '策反失敗', '攻擊被阻擋', '坦克護盾', '退回成護衛', '變成幽靈', '幽靈', '只剩兩人', '復活了', '回到你手上', '領走懸賞', '沒人領', '誘餌生效', '被繳械', '被沉默', '跳過抽牌']) if (ev.text.includes(k)) use['*' + k] = (use['*' + k] || 0) + 1; } };
    const g = new ctx.Game({ names: 'ABCDEFGH'.slice(0, +(process.env.P || 4)).split(''), humans: [], aiLevel: lv, full: full === '1', mode: process.env.M || 'elim', io });
    const mix = process.env.MIX && process.env.MIX.split(','); // 第 0 位用 MIX[0]…，座位隨機
    if (mix) g.st.players.forEach(p => { p.ai = mix[p.who]; g.ai[p.id] = ctx.AI.init(p.ai); });
    const total = () => g.st.deck.length + g.st.discard.length + g.st.players.reduce((x, p) => x + p.hand.filter(c => !c.shop && !c.copy).length, 0);
    const t0 = total();
    try { await g.run(); } catch (e) { err.push(e.stack); continue; }
    if (g.st.stuck) stats.stuck++;
    if (total() !== t0) err.push(`牌數不守恆 ${t0}→${total()}`);
    if (g.st.players.some(p => p.coins < 0)) err.push('金幣為負');
    if (mix) g.st.result.winners.forEach(id => { const w = g.st.players[id].who; win[w] = (win[w] || 0) + 1 / g.st.result.winners.length; });
    if (g.st.result) {
      const ws = g.st.result.winners, share = 1 / ws.length;
      g.st.players.forEach(p => {
        const w = ws.includes(p.id) ? share : 0;
        if (p.skill) { const a = (sk[ctx.SKILL[p.skill].name] ||= [0, 0]); a[0]++; a[1] += w; }
        (bought[p.id] || new Set(['（沒升級）'])).forEach(j => { const a = (jb[j] ||= [0, 0]); a[0]++; a[1] += w; });
      });
    }
    stats.turns.push(g.st.turnCount); if (g.st.result && g.st.result.draw) stats.draws++; if (g.st.result && g.st.result.timeUp) stats.timeUp++;
  }
  const t = stats.turns.sort((a, b) => a - b);
  console.log(`${process.env.P || 4}人 ${process.env.M || 'elim'} ${lv} full=${full} 局數 ${t.length} 平均回合 ${(t.reduce((a, b) => a + b, 0) / t.length).toFixed(1)} 最長 ${t[t.length - 1]} 平局 ${stats.draws} 輪數到上限 ${stats.timeUp} 卡住 ${stats.stuck} 錯誤 ${err.length}`);
  console.log(`  中位數 ${t[t.length >> 1]}　第90百分位 ${t[Math.floor(t.length * 0.9)]}　攻擊 ${(atk / t.length).toFixed(1)} 次/局　被阻擋 ${(100 * blk / atk).toFixed(0)}%`);
  if (err.length) console.log([...new Set(err)].slice(0, 5).join('\n---\n'));
  if (process.env.MIX) console.log('各座位勝場（平局均分）', process.env.MIX, JSON.stringify(win));
  if (process.env.USE) console.log(JSON.stringify(use));
  if (process.env.WR) { // 勝率：平均勝率＝1／人數
    const fmt = o => Object.entries(o).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0]).map(([k, [n, w]]) => `${k} ${(100 * w / n).toFixed(0)}%（${n}）`).join('、');
    console.log('國王技能勝率', fmt(sk)); console.log('職業勝率（有買過該職業的玩家）', fmt(jb));
  }
})();
