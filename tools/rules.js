// 現行規則的檢查：node tools/rules.js
const vm = require('vm'), fs = require('fs'), path = require('path');
const ctx = { console, setTimeout, clearTimeout, Math, Date, JSON, Promise }; vm.createContext(ctx);
vm.runInContext(['data','icons','state','rules','ai', 'brain', 'read'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n') + ';this.G=Game;this.S=S;this.C=C;', ctx);
const { G, S, C } = ctx; let bad = 0;
const ok = (n, x) => { console.log(x ? '✔' : '✘', n); if (!x) bad++; };
const mk = () => { const g = new G({ names: ['A','B','C','D'], humans: [], skills: false, io: {} }), st = g.st;
  st.turn = 0; st.round = 2; st.players.forEach(p => { p.hand = []; p.coins = 50; p.attacksLeft = 2; S.setKing(p, 0); }); return [g, st.players]; };
(async () => {
  let g, p, c, ids; const give = (x, id) => { const c = S.newCard(id); x.hand.push(c); return c; }, W = [1, 2, 4, 5, 7, 8, 9];
  [g, p] = mk(); ok('開局 1 王 4 兵', S.alive(p[0]) === 5 && S.guardSlots(p[0]).length === 4);
  const price = n => { p[0].pieces = Array.from({ length: n }, (_, i) => ({ king: i === 0 })); return g.recruitPrice(0); };
  ok('招募價格 1 顆 4、2～4 顆 6、5～7 顆 8、8～9 顆 10', W.map(price).join() === '4,6,6,8,8,10,10'); price(10); ok('10 顆不能再招募', !g.legal(0, { type: 'recruit' }));
  [g, p] = mk(); c = give(p[0], 'shield'); ok('護盾 4 元，賣 3', g.price(0, 'shield') === 4 && g.sellPrice(c, 0) === 3);
  ok('散射 5、大風吹 6', g.price(0, 'scatter') === 5 && g.price(0, 'wind') === 6);
  [g, p] = mk(); await g.attack(0, 1, 2, 0); ok('掉棋子：補抽 1 張', S.alive(p[1]) === 4 && p[1].hand.length === 1);
  [g, p] = mk(); give(p[1], 'shield'); g.ask = async (t, q) => ({ uid: q.cards[0].uid }); await g.attack(0, 1, 2, 0); ok('被擋下：不補抽', S.alive(p[1]) === 5 && p[1].hand.length === 0);
  // 結盟
  [g, p] = mk(); p[0].used.invited = {}; p[0].coins = 0; g.ask = async () => true; await g.act(0, { type: 'ally', target: 1 }); ok('結盟免費', S.allied(g.st, 0, 1)); await g.act(0, { type: 'break', target: 1 }); ok('絕交免費', !S.allied(g.st, 0, 1));
  ok('國王存活不加分', S.scoreOf(p[0]) === 5);
  // 收入與職業
  const inc = async f => { [g, p] = mk(); p[0].skill = null; p[0].coins = 0; f(p[0]); p[0].ai = 'fool'; g.aiTurn = async () => true; await g.playTurn(); return p[0]; };
  ok('國王存活每輪共 3 金幣（基本 1＋國王 2）', (await inc(() => {})).coins === 3); ok('雇員每顆 +2', (await inc(x => { x.pieces[1].job = 'clerk'; x.pieces[2].job = 'clerk'; })).coins === 7); ok('國王不在每輪 1 金幣', (await inc(x => { x.pieces[0].king = false; })).coins === 1);
  [g, p] = mk(); await g.attack(0, 1, 2, 0); ok('打掉小兵 +1 金幣', p[0].coins === 51); await g.attack(0, 1, 0, 0); ok('打掉國王 +2 金幣', p[0].coins === 53);
  [g, p] = mk(); await g.destroy(0, 0, 1, 0, true); ok('自己炸到自己沒有錢', p[0].coins === 50);
  ok('盜賊多抽 1 張', (await inc(x => { x.pieces[1].job = 'thief'; })).hand.length === 3); ok('戰士攻擊 +1', (await inc(x => { x.pieces[1].job = 'warrior'; })).attackMax === 3);
  [g, p] = mk(); p[1].pieces[1].job = 'mage'; ok('法師自動抵抗一次', await g.resisted(0, 1, 'steal') === true && await g.resisted(0, 1, 'steal') === false);
  [g, p] = mk(); p[0].pieces[1].job = 'worker'; c = give(p[0], 'shield');
  ok('工人不能複製金幣、稅收、搶劫', ['rob', 'coin', 'tax'].every(id => !g.legal(0, { type: 'copy', uid: give(p[0], id).uid }))); p[0].hand = [c];
  await g.act(0, { type: 'copy', uid: c.uid }); const k = p[0].hand[1]; ok('工人複製一張', p[0].hand.length === 2 && k.id === 'shield' && k.copy); ok('每輪一次、複製品不能賣', !g.legal(0, { type: 'copy', uid: c.uid }) && !g.legal(0, { type: 'sell', uid: k.uid }));
  { const n = g.st.discard.length; g.spend(p[0], k.uid); ok('複製品用完消滅，不進棄牌堆', g.st.discard.length === n && p[0].hand.length === 1); }
  // 祭司
  [g, p] = mk(); p[0].pieces[1].job = 'priest'; p[0].pieces[2].job = 'mage'; await g.destroy(1, 0, 0, 1); await g.destroy(1, 0, 2, 1); await g.act(0, { type: 'raise', i: 0 }); ok('祭司復活國王', S.kingSlot(p[0]) === 0); ok('每輪一次', !g.legal(0, { type: 'raise', i: 0 }));
  p[0].used.priest = 0; await g.act(0, { type: 'raise', i: 0 }); ok('祭司復活並保留職業', S.jobs(p[0], 'mage') === 1);
  // 賣小兵
  [g, p] = mk(); p[0].coins = 0; p[0].pieces[1].job = 'priest'; await g.act(0, { type: 'sellPiece', slot: 2 }); ok('賣小兵 2 元', p[0].coins === 2 && S.alive(p[0]) === 4 && !p[0].grave.length); await g.act(0, { type: 'sellPiece', slot: 1 }); ok('賣職業 3 元', p[0].coins === 5);
  ok('國王不能賣', !g.legal(0, { type: 'sellPiece', slot: 0 })); p[0].pieces = [null, { king: false }]; ok('最後一顆不能賣', !g.legal(0, { type: 'sellPiece', slot: 1 }));
  // 搶劫、大風吹
  [g, p] = mk(); p[1].coins = 9; p[0].coins = 0; await g.resolve(0, 'rob', { target: 1 }); ok('搶劫拿走全部金幣', p[0].coins === 9 && p[1].coins === 0);
  [g, p] = mk(); give(p[0], 'coin'); give(p[0], 'peek'); give(p[2], 'steal'); await g.wind(); ok('大風吹：全部手牌傳給順時針下一個人', p.map(x => x.hand.length).join() === '0,2,0,1');
  // 國王技能
  g = new G({ names: 'ABCDEFGH'.split(''), humans: [], io: {} }); ids = S.deckCards(true).map(c => c.id); p = g.st.players;
  ok('10 種技能，8 人不重複', new Set(p.map(x => x.skill)).size === 8); ok('共 37 種牌、沒有招募卡、每人權重 54', ids.length === 37 && !ids.includes('recruit') && vm.runInContext('CARDS', ctx).reduce((a, c) => a + c.weight, 0) === 54); ok('狡詐不能用搶劫', !g.trickCards().includes('rob') && g.trickCards().includes('steal'));
  g.st.turn = 0; p[0].coins = 10; const free = g.freeSkills(); let seen; g.ask = async (t, q) => (seen = q.options)[0]; await g.act(0, { type: 'swapSkill' }); ok('換技能 10 元，8 人局給 2 種', free.length === 2 && seen.length === 2 && p[0].skill === seen[0] && p[0].coins === 0);
  [g, p] = mk(); g = new G({ names: ['A', 'B', 'C', 'D'], humans: [], io: {} }); p = g.st.players; g.st.turn = 0; p[0].coins = 10; g.ask = async (t, q) => (seen = q.options)[1]; await g.act(0, { type: 'swapSkill' }); ok('4 人局 3 選 1', seen.length === 3 && p[0].skill === seen[1]);
  p[0].coins = 10; p[0].pieces[S.kingSlot(p[0])] = null; ok('國王不在不能換', !g.legal(0, { type: 'swapSkill' }));
  // ---- v1.7 ----
  const logs = g => g.st.log.map(e => e.text), seenBy = (g, id) => g.st.log.filter(e => !e.to || e.to.includes(id)).map(e => e.text).join('|');
  [g, p] = mk(); p[0].coins = 0; await g.resolve(0, 'coin', {}); ok('金幣牌 +5；嘲諷 5、誘餌 3、淨化 5、解除 5', p[0].coins === 5 && ['taunt', 'decoy', 'purify', 'release'].map(x => g.price(0, x)).join() === '5,3,5,5');
  [g, p] = mk(); p[0].pieces[1].job = 'worker'; ok('工人可以複製紅牌、淨化、解除', ['silence', 'steal', 'purify', 'release'].every(id => { const c = give(p[0], id), r = g.legal(0, { type: 'copy', uid: c.uid }); return r; }));
  ok('搶劫、金幣、稅收商店不賣', ['rob', 'coin', 'tax'].every(x => g.price(0, x) === null)); ok('開局 2 金幣', new G({ names: ['A', 'B', 'C', 'D'], humans: [], io: {} }).st.players.every(x => x.coins === 2));
  // 黑色牌：決鬥、死亡輪盤
  { const dice = (g, seq, picks = {}) => { g.roll = async ids => Object.fromEntries(ids.map(i => [i, seq.shift()])); g.ask = async (t, q) => (q.kind === 'lose' ? picks[t] : null); };
    const n4 = new G({ names: ['A','B','C','D'], humans: [], io: {} }).st, n8 = new G({ names: 'ABCDEFGH'.split(''), humans: [], io: {} }).st;
    const all = st => st.deck.concat(...st.players.map(p => p.hand)), cnt = (st, id) => all(st).filter(c => c.id === id).length;
    ok('4 人 224 張、8 人 440 張，黑色牌各固定 2 張', all(n4).length === 224 && all(n8).length === 440 && [n4, n8].every(s => ['duel', 'roulette', 'grenade', 'bomber'].every(x => cnt(s, x) === 2)));
    [g, p] = mk(); ok('黑色牌：商店 10 金幣、賣 9、狡詐不能用', ['duel', 'roulette'].every(x => g.price(0, x) === 10 && g.sellPrice({ id: x }) === 9 && !g.trickCards().includes(x)));
    p[0].pieces[1].job = 'worker'; ok('黑色牌不能複製', ['duel', 'roulette'].every(x => !g.legal(0, { type: 'copy', uid: give(p[0], x).uid })));
    [g, p] = mk(); give(p[1], 'resist'); p[1].pieces[2].job = 'mage'; dice(g, [3, 3, 5, 2], { 1: [1, 3, 4] }); c = give(p[0], 'duel'); await g.act(0, { type: 'play', uid: c.uid, target: 1 });
    ok('決鬥：平手重骰，5 顆的輸家掉自己選的 3 顆，算 3 擊殺、1 次攻擊，法師和抵抗擋不了，不補抽', S.alive(p[1]) === 2 && !p[1].pieces[1] && !p[1].pieces[3] && !p[1].pieces[4] && p[0].kills === 3 && p[0].attacksLeft === 1 && p[1].hand.length === 1);
    { const r = []; for (let n = 1; n <= 10; n++) { [g, p] = mk(); p[1].pieces = Array.from({ length: n }, (_, i) => ({ king: i === 0 })); dice(g, [6, 1]); try { await g.duel(0, 1); } catch (e) {} r.push(p[0].kills); if (n === 1) ok('決鬥：剩 1 顆的人輸了就出局', g.st.over); }
      ok('決鬥：1～10 顆分別掉 1,1,2,2,3,3,4,4,5,5', r.join() === '1,1,2,2,3,3,4,4,5,5'); }
    [g, p] = mk(); p[1].pieces = [{ king: true }]; c = give(p[0], 'duel'); g.st.alliances.push({ a: 0, b: 2 }); ok('決鬥：不能找盟友，剩 1 顆的人可以', g.cardTargets(0, c.uid).map(t => t.target).join() === '1,3');
    p[0].attacksLeft = 0; ok('決鬥：沒有攻擊次數不能用', !g.cardTargets(0, c.uid).length);
    [g, p] = mk(); c = give(p[0], 'roulette'); g.st.round = 1; ok('死亡輪盤：第一輪不能用', !g.cardTargets(0, c.uid).length); g.st.round = 2; g.st.alliances.push({ a: 0, b: 1 }); dice(g, [4, 1, 4, 3], { 1: [2], 3: [4] });
    await g.act(0, { type: 'play', uid: c.uid }); ok('死亡輪盤：比提出者小的才掉，盟友也算，同點沒事，不算攻擊次數，不補抽', !p[1].pieces[2] && !p[3].pieces[4] && S.alive(p[2]) === 5 && S.alive(p[0]) === 5 && p[0].kills === 2 && p[0].attacksLeft === 2 && !p[1].hand.length && !p[3].hand.length);
    [g, p] = mk(); p[1].pieces = [{ king: true }]; p[2].pieces = [{ king: true }]; dice(g, [6, 1, 1, 1]); try { await g.roulette(0); } catch (e) {} ok('死亡輪盤：同時淘汰，擊殺全部算完才結束', g.st.over && p[0].kills === 3); }
  // 手雷、自殺客
  { const rnd = ctx.Math.random, pickAt = (g, pid, slot) => { const o = S.pick; let n = 0; S.pick = a => (n++ ? slot : g.st.players[pid]); return () => { S.pick = o; }; };
    [g, p] = mk(); c = give(p[0], 'grenade'); g.st.round = 1; ok('手雷：第一輪不能用', !g.cardTargets(0, c.uid).length); g.st.round = 2; p[0].attacksLeft = 0; ok('手雷：沒有攻擊次數不能用', !g.cardTargets(0, c.uid).length);
    p[0].attacksLeft = 2; await g.act(0, { type: 'play', uid: c.uid }); ok('手雷：算 1 次攻擊，當下不爆', p[0].attacksLeft === 1 && g.st.grenades.length === 1 && p.every(x => S.alive(x) === 5));
    { const un = pickAt(g, 1, 0); await g.explode(1); ok('手雷：輪到別人時不爆', g.st.grenades.length === 1); await g.explode(0); un(); } ok('手雷：炸到國王也算，算丟的人擊殺，不補抽', !p[1].pieces[0] && p[0].kills === 1 && !p[1].hand.length && !g.st.grenades.length);
    [g, p] = mk(); g.st.grenades.push({ by: 0 }); { const un = pickAt(g, 0, 2); await g.explode(0); un(); } ok('手雷：炸到自己不算擊殺', !p[0].pieces[2] && p[0].kills === 0);
    { let at; [g, p] = mk(); p[0].coins = 0; g.st.grenades.push({ by: 0 }); const d = g.destroy.bind(g); g.destroy = (...a) => { at = p[0].coins + p[0].hand.length; return d(...a); }; g.aiTurn = async () => true; await g.playTurn(); ok('手雷：先爆才領錢抽牌', at === 0 && p[0].coins > 0 && p[0].hand.length === 2); }
    { const q = new G({ names: ['A','B','C','D'], humans: [], mode: 'surv', skills: false, io: {} }), z = q.st.players; q.st.round = 2; q.st.turn = 3; z[0].out = true; z[0].pieces = []; q.st.grenades.push({ by: 0 }); let n = 0; q.playTurn = async () => { if (n++) q.st.over = true; }; await q.run(); ok('手雷：丟的人出局了照樣爆', !q.st.grenades.length && z.slice(1).reduce((a, x) => a + S.alive(x), 0) === 14 && z[0].kills === 1); }
    [g, p] = mk(); ok('手雷 5、自殺客 8 金幣', g.price(0, 'grenade') === 5 && g.price(0, 'bomber') === 8); await g.act(0, { type: 'buy', id: 'grenade' }); ok('每輪每種限買 1 張', !g.legal(0, { type: 'buy', id: 'grenade' }) && g.legal(0, { type: 'buy', id: 'bomber' })); g.aiTurn = async () => true; await g.playTurn(); ok('限購下一輪恢復', !g.soldOut(p[0], 'grenade'));
    [g, p] = mk(); c = give(p[0], 'bomber'); p[1].tank = { shields: 3 }; p[1].pieces[2].job = 'shieldman'; give(p[1], 'shield'); g.st.alliances.push({ a: 0, b: 2 }); g.st.truces.push({ a: 0, b: 3 });
    ok('自殺客：不能選盟友、停戰的人，不能犧牲國王', g.cardTargets(0, c.uid).every(t => t.target === 1) && !g.legal(0, { type: 'play', uid: c.uid, target: 1, slot: 3, own: 0 }));
    await g.act(0, { type: 'play', uid: c.uid, target: 1, slot: 3, own: 4 }); ok('自殺客：雙方各掉一顆，坦克、護盾、盾兵都擋不了，算 1 擊殺、1 次攻擊，不補抽', !p[1].pieces[3] && !p[0].pieces[4] && S.alive(p[1]) === 4 && p[0].kills === 1 && p[1].kills === 0 && p[0].attacksLeft === 1 && p[1].hand.length === 1);
    ok('自殺客犧牲的小兵，祭司可以復活', p[0].grave.length === 1);
    { const q = new G({ names: ['A','B','C','D'], humans: [], mode: 'surv', skills: false, io: {} }), z = q.st.players; q.st.round = 2; z[0].pieces = [{ king: false }]; z[1].pieces = [{ king: true }]; await q.bomber(0, 1, 0, 0); ok('自殺客：最後一顆也能用，同時出局名次相同', z[0].out && z[1].out && z[0].place === z[1].place); }
    ok('手雷倒數大家都看得到', (() => { [g, p] = mk(); g.st.grenades.push({ by: 1 }); return g.view(2).grenades[0].by === 1; })()); }
  { const gs = new G({ names: ['A','B','C','D'], humans: [], mode: 'surv', skills: false, io: {} }), q = gs.st.players; ok('停戰 5 金幣', gs.price(0, 'truce') === 5); gs.st.round = 3; gs.st.truces.push({ a: 0, b: 1 }); for (const i of [2, 3]) q[i].pieces = []; try { gs.checkEnd(); } catch (e) {}
    const t = S.newCard('truce'); q[0].hand = [t]; gs.st.turn = 0; ok('決戰：停戰解除、不能再用、商店不賣，也不能結盟', gs.st.final && !gs.st.truces.length && !gs.cardTargets(0, t.uid).length && gs.price(0, 'truce') === null && gs.price(0, 'divide') === null && !gs.legal(0, { type: 'ally', target: 1 }) && gs.whyNot(0, { type: 'play', uid: t.uid }).includes('決戰')); }
  // 新 AI：不作弊、會算划不划算
  { const B = vm.runInContext('Brain', ctx), A = vm.runInContext('AI', ctx), PS = vm.runInContext('PERS', ctx);
    const g8 = new G({ names: 'ABCDEFGH'.split(''), humans: [], aiLevel: 'smart', io: {} }); g8.st.players.forEach(q => B.assign(g8, q.id)); ok('10 種個性，8 人局不重複', PS.length === 10 && new Set(Object.values(g8.ai).map(m => m.per)).size === 8);
    const sm = () => { [g, p] = mk(); g.st.players.forEach(q => { q.ai = 'smart'; g.ai[q.id] = A.init('smart'); g.ai[q.id].per = 'actor'; }); };
    const rate = (id, hand) => { let n = 0; for (let i = 0; i < 200; i++) { sm(); hand.forEach(h => give(p[1], h)); const c = give(p[1], 'resist'); p[1].coins = 5; if (B.decide(g, 1, { kind: 'resist', by: 0, card: id, options: [{ ...c }] })) n++; } return n / 200; };
    const cheap = rate('steal', ['investigate', 'release']), big = rate('disarm', ['shield', 'peek']); ok(`騙牌：被奪取大多吞下去（${(cheap * 100).toFixed(0)}% 擋）、被繳械幾乎都擋（${(big * 100).toFixed(0)}%）`, cheap > .04 && cheap < .4 && big > .9);
    sm(); g.st.turn = 0; for (const q of p) q.hand = []; give(p[1], 'shield'); const real = p[1].hand[0], see = JSON.stringify(g.view(0).players[1]); ok('AI 看不到別人的手牌和國王', !see.includes(real.uid) && !see.includes('king"')); }
  // 讀習慣
  { const R = vm.runInContext('Read', ctx), A = vm.runInContext('AI', ctx); R.forget();
    const mkh = () => { const g = new G({ names: ['你', 'B', 'C', 'D'], humans: [0], aiLevel: 'smart', io: {} }), h = g.st.players.find(q => q.human).id, a = g.st.players.find(q => !q.human).id; return [g, h, a]; };
    let [g, h, a] = mkh(); for (let i = 0; i < 3; i++) { R.observe(g, a, { type: 'atk', by: a, target: h, slot: 1, hand: 3 }); R.observe(g, a, { type: 'blocked', by: a, target: h, slot: 1 }); R.observe(g, a, { type: 'killed', target: h, slot: 1, king: false }); }
    ok('讀習慣：演戲三次後不信他擋的是國王，也寫進觀察', R.trust(R.get(g, a, h)) < .36 && R.notes(g, a, h)[0].x.includes('愛演戲'));
    R.save(g); const nm = g.name(a); const g2 = new G({ names: ['你', nm, 'X', 'Y'], humans: [0], aiLevel: 'smart', io: {} }), h2 = g2.st.players.find(q => q.human).id, a2 = g2.st.players.find(q => q.name === nm).id;
    ok('讀習慣：下一局還記得', R.trust(R.get(g2, a2, h2)) < .42); R.forget(); const [g3, h3, a3] = mkh(); ok('讀習慣：回主選單就忘', R.trust(R.get(g3, a3, h3)) === .5);
    [g] = [new G({ names: ['A','B','C','D'], humans: [], aiLevel: 'crazy', io: {} })]; ok('一般以下不讀習慣', R.on(g, 0) && !R.on(new G({ names: ['A','B','C','D'], humans: [], aiLevel: 'normal', io: {} }), 0)); }
  // 紅、黃分開
  { const Y = ['reveal', 'truce', 'wind', 'tax', 'bounty', 'shuffle', 'wanted', 'investigate', 'intel', 'taunt'], CD = vm.runInContext('CARDS', ctx), w = k => CD.filter(c => c.color === k).reduce((a, c) => a + c.weight, 0);
    ok('黃色 10 種、每人份 藍15 紅10 黃12 綠17', CD.filter(c => c.color === 'yellow').map(c => c.id).sort().join() === Y.slice().sort().join() && ['blue', 'red', 'yellow', 'green'].map(w).join() === '15,10,12,17');
    ok('編號不重複', new Set(CD.map(c => c.no)).size === CD.length);
    [g, p] = mk(); give(p[1], 'resist'); p[1].pieces[2].job = 'mage'; p[1].skill = 'caution'; g.st.skillsOn = true; let asked = 0; g.ask = async (t, q) => { if (q.kind === 'resist') asked++; return q.options?.[0]?.uid; };
    await g.resolve(0, 'wanted', { target: 1 }); await g.resolve(0, 'truce', { target: 1 }); await g.resolve(0, 'reveal', { target: 1, slot: 0 }); await g.resolve(0, 'bounty', { target: 1, amount: 2 });
    ok('黃色牌：抵抗、法師、謹慎都不能擋', !asked && g.st.taunts.length === 1 && g.st.truces.length === 1 && g.st.marks.length === 1 && g.st.bounties.length === 1 && p[1].hand.length === 1 && !p[1].pieces[2].spent);
    await g.resolve(0, 'disarm', { target: 1 }); ok('紅色牌：法師照樣自動抵抗', !p[1].fx.disarm && p[1].pieces[2].spent);
    ok('狡詐只能當紅色牌，搶劫除外', g.trickCards().slice().sort().join() === ['disarm', 'divide', 'limit', 'sabotage', 'scatter', 'silence', 'steal', 'virus'].join());
    [g, p] = mk(); g.st.skillsOn = true; p[0].skill = 'berserk'; p[0].attacksLeft = 0; give(p[0], 'intel'); ok('戰鬥爽：黃色牌不能棄', !g.skillTargets(0).length);
    for (let i = 0; i < 5; i++) { c = give(p[0], 'steal'); await g.act(0, { type: 'skill', uid: c.uid }); } ok('戰鬥爽：棄 5 張紅色牌換 5 次', p[0].attacksLeft === 5 && p[0].hand.length === 1); }
  // 誘餌
  [g, p] = mk(); p[1].pieces[3].decoy = true; await g.attack(0, 1, 0, 0); ok('誘餌：國王被打時由誘餌頂替，攻擊者 +1', S.hasKing(p[1]) && !p[1].pieces[3] && p[0].kills === 1);
  [g, p] = mk(); p[1].pieces[3].decoy = true; give(p[1], 'shield'); g.ask = async (t, q) => q.kind === 'defend' ? { uid: q.cards[0].uid } : null; await g.attack(0, 1, 0, 0); ok('誘餌：被擋下時不會用掉', p[1].pieces[3]?.decoy && S.alive(p[1]) === 5);
  [g, p] = mk(); p[1].pieces[3].decoy = true; await g.inspect(0, 1, 3, false); ok('誘餌：窺探不再騙人', g.st.marks[0].result === 'guard' && p[1].pieces[3].decoy);
  // 淨化、解除
  [g, p] = mk(); c = give(p[0], 'purify'); ok('沒有負面效果時不能用淨化', !g.cardTargets(0, c.uid).length); p[0].now = { disarm: true, limit: true }; p[0].attacksLeft = 0; p[0].attackMax = 2; await g.act(0, { type: 'play', uid: c.uid });
  ok('淨化：恢復攻擊次數、補抽跳過的牌', p[0].attacksLeft === 2 && p[0].hand.length === 2 && !p[0].now.disarm);
  [g, p] = mk(); c = give(p[1], 'purify'); p[1].fx.disarm = true; g.ask = async (t, q) => q.options.find(o => o.id === 'purify')?.uid; await g.resolve(0, 'silence', { target: 1 }); ok('被沉默時跳出淨化，擋下並消除其他負面效果', !p[1].fx.silence && !p[1].fx.disarm && !p[1].hand.length);
  [g, p] = mk(); c = give(p[1], 'purify'); g.ask = async (t, q) => q.options[0].uid; await g.resolve(0, 'disarm', { target: 1 }); ok('被繳械時不跳出淨化', p[1].fx.disarm && p[1].hand.length === 1);
  [g, p] = mk(); c = give(p[0], 'release'); ok('沒有通緝嘲諷時不能用解除', !g.cardTargets(0, c.uid).length); g.st.taunts = [{ by: 1, target: 0, seq: 1 }, { by: 2, target: 2, seq: 2 }]; await g.act(0, { type: 'play', uid: c.uid }); ok('解除：全場取消', !g.st.taunts.length);
  // 謹慎
  const sk = (x, id) => { g.st.skillsOn = true; x.skill = id; x.used = {}; };
  [g, p] = mk(); sk(p[1], 'caution'); g.ask = async (t, q) => q.options?.[0]?.uid; ok('謹慎：每輪擋一張指定的紅牌', await g.resisted(0, 1, 'rob') === true && await g.resisted(0, 1, 'rob') === false); ok('謹慎：對方只看到「抵抗」，看不到謹慎', seenBy(g, 0).includes('用「抵抗」擋下') && !seenBy(g, 0).includes('謹慎') && !seenBy(g, 2).includes('謹慎') && seenBy(g, 1).includes('謹慎'));
  [g, p] = mk(); sk(p[1], 'caution'); let asked = 0; g.ask = async () => (asked++, 'caution'); p.forEach((x, i) => { x.coins = 3; for (let k = 0; k <= i; k++) give(x, 'peek'); });
  await g.resolve(0, 'wind', {}); await g.resolve(0, 'tax', {}); await g.resolve(3, 'taunt', {}); ok('大風吹、稅收、嘲諷：謹慎也不能擋、不會詢問', asked === 0 && p.map(x => x.hand.length).join() === '4,1,2,3' && p[1].coins === 2 && g.focus(1) === 3);
  [g, p] = mk(); sk(p[1], 'caution'); g.ask = async (t, q) => q.kind === 'defend' ? { uid: 'caution' } : null; await g.resolve(0, 'scatter', { slot: 2 }); ok('謹慎擋散射，對方看到「護盾」', p[1].pieces[2] && !p[2].pieces[2] && seenBy(g, 0).includes('用「護盾」擋下') && !seenBy(g, 0).includes('謹慎'));
  [g, p] = mk(); sk(p[1], 'caution'); ok('謹慎不能擋一般攻擊', !g.defendOptions(1, 0, 2).cards.length);
  // 堅韌
  [g, p] = mk(); sk(p[1], 'tough'); await g.attack(0, 1, 0, 0); ok('堅韌：公開兇手的國王', [0, 1, 2, 3].every(i => S.view(g.st, i).marks.some(m => m.target === 0 && m.slot === 0 && m.result === 'king')));
  g.swapKing(p[0], 2); g.sync(); g.swapKing(p[0], 0); ok('國王移動後就不再顯示（移回來也不會）', !S.view(g.st, 2).marks.length);
  // 魁儡
  const pp = async job => { [g, p] = mk(); sk(p[0], 'puppet'); p[0].attackMax = 2; p[0].coins = 0; await g.act(0, { type: 'skill', job }); return p[0]; };
  ok('魁儡當戰士：立刻多 1 次攻擊', (await pp('warrior')).attacksLeft === 3); ok('每輪一次', !g.legal(0, { type: 'skill', job: 'clerk' })); ok('魁儡當雇員 +2', (await pp('clerk')).coins === 2); ok('魁儡當盜賊抽 1', (await pp('thief')).hand.length === 1);
  await pp('shieldman'); await g.attack(1, 0, 2, 1); const a1 = S.alive(p[0]); await g.attack(1, 0, 2, 1); ok('魁儡當盾兵：擋一次', a1 === 5 && S.alive(p[0]) === 4);
  await pp('mage'); ok('魁儡當法師：抵抗一次', await g.resisted(1, 0, 'steal') === true && await g.resisted(1, 0, 'steal') === false);
  await pp('priest'); p[0].grave.push({ slot: 9, job: null }); p[0].pieces[4] = null; ok('魁儡當祭司可以復活', g.legal(0, { type: 'raise', i: 0 })); p[0].pieces[1].job = p[0].pieces[2].job = 'mage'; p[0].kingJob = 'mage'; ok('不佔職業上限', S.jobCount(p[0], 'mage') === 2 && S.jobs(p[0], 'mage') === 3);
  // 洞察
  [g, p] = mk(); sk(p[0], 'insight'); give(p[1], 'peek'); give(p[1], 'rob'); await g.act(0, { type: 'skill', target: 1 }); ok('洞察：只有自己看到全部手牌', seenBy(g, 0).includes('窺探、搶劫') && !seenBy(g, 2).includes('窺探、搶劫'));
  { const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), ver = /VERSION = 'v([\d.]+)'/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8'))[1], q = [...html.matchAll(/(?:src|href)="(?:js|css)[^"]*"/g)].map(m => m[0]);
    ok('index.html 的載入版本號都等於遊戲版本（避免瀏覽器用舊檔）', q.length === 19 && q.every(x => x.endsWith(`?v=${ver}"`))); }
  console.log(bad ? `失敗 ${bad}` : '全部通過'); process.exit(bad ? 1 : 0);
})();
