const vm = require('vm'), fs = require('fs'), path = require('path');
const ctx = { console, setTimeout, clearTimeout, Math, Date, JSON, Promise }; vm.createContext(ctx);
vm.runInContext(['data','icons','state','rules','ai'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'),'utf8')).join('\n')+';this.G=Game;this.S=S;', ctx);
const ok = (c, m) => console.log((c ? '✔ ' : '✘ ') + m);
(async () => {
  const g = new ctx.G({ names: ['A','B','C','D'], humans: [], full: true, io: {} });
  const st = g.st, P = i => st.players[i], give = (i, id) => { const c = ctx.S.newCard(id); P(i).hand.push(c); return c; };
  st.turn = 0;
  // 嘲諷
  st.taunts = [{ by: 2 }];
  ok(!g.legal(0, { type: 'attack', target: 1, slot: 0 }) && g.legal(0, { type: 'attack', target: 2, slot: 0 }) || (P(0).attacksLeft = 2, !g.legal(0, { type: 'attack', target: 1, slot: 0 }) && g.legal(0, { type: 'attack', target: 2, slot: 0 })), '嘲諷：只能攻擊嘲諷者');
  st.alliances = [{ a: 0, b: 2 }];
  ok(g.legal(0, { type: 'attack', target: 1, slot: 0 }), '嘲諷者是盟友：照常攻擊別人');
  st.alliances = []; st.taunts = [];
  const sc = give(0, 'scatter'); ok(g.legal(0, { type: 'play', uid: sc.uid, slot: 0 }), '散射可打');
  // 沉默／繳械
  P(0).now = { silence: true }; ok(!g.legal(0, { type: 'play', uid: sc.uid, slot: 0 }), '沉默：不能出牌');
  P(0).skill = 'assassin'; ok(g.skillTargets(0).length > 0, '沉默：國王技能照用');
  P(0).now = { disarm: true }; P(0).attacksLeft = 0; ok(!g.legal(0, { type: 'attack', target: 1, slot: 0 }) && !g.skillTargets(0).length, '繳械：不能攻擊、刺客也不行');
  P(0).now = {}; P(0).attacksLeft = 2;
  // 懸賞
  P(0).coins = 5; const b = give(0, 'bounty');
  ok(!g.legal(0, { type: 'play', uid: b.uid, target: 1, amount: 6 }) && g.legal(0, { type: 'play', uid: b.uid, target: 1, amount: 5 }), '懸賞金額上限＝自己的金幣');
  await g.act(0, { type: 'play', uid: b.uid, target: 1, amount: 5 }); ok(P(0).coins === 0 && st.bounties.length === 1, '懸賞先扣錢');
  P(1).hand = []; P(3).coins = 0; await g.attack(3, 1, ctx.S.pieceSlots(P(1))[0], 3); ok(P(3).coins === 5 && !st.bounties.length, '打掉棋子領走懸賞');
  // 誘餌
  const gs = ctx.S.guardSlots(P(0))[0]; const d = give(0, 'decoy'); await g.act(0, { type: 'play', uid: d.uid, slot: gs });
  P(0).hand = []; st.turn = 1; P(1).hand = []; const pk = give(1, 'peek'); await g.act(1, { type: 'play', uid: pk.uid, target: 0, slot: gs });
  ok(st.marks.pop().result === 'king' && !P(0).pieces[gs].decoy, '誘餌：顯示國王，用掉一次');
  // 保險庫
  P(0).coins = 10; give(0, 'vault'); const r = give(1, 'rob'); await g.act(1, { type: 'play', uid: r.uid, target: 0 }); ok(P(0).coins === 10, '保險庫抵消搶劫');
  const r2 = give(1, 'rob'); P(1).coins = 0; await g.act(1, { type: 'play', uid: r2.uid, target: 0 }); ok(P(0).coins === 5 && P(1).coins === 5, '搶劫 50%');
  // 替換
  P(1).hand = []; const rp = give(1, 'replace'), x1 = give(1, 'truce'), x2 = give(1, 'wind');
  ok(!g.legal(1, { type: 'play', uid: rp.uid, uids: [rp.uid] }), '替換不能選自己');
  await g.act(1, { type: 'play', uid: rp.uid, uids: [x1.uid, x2.uid] }); ok(P(1).hand.length === 2 && !P(1).hand.includes(x1), '替換 2 張');
  // 離間
  st.alliances = [{ a: 2, b: 3 }, { a: 0, b: 1 }]; const dv = give(1, 'divide');
  ok(!g.cardTargets(1, dv.uid).some(t => t.target === 0), '離間不能拆自己的盟約');
  await g.act(1, { type: 'play', uid: dv.uid, target: 3 }); ok(st.alliances.length === 1, '離間拆掉別人的盟約');
  // 價格與牌組
  ok(g.price(0, 'vault') === 3 && g.price(0, 'investigate') === 3, '完整牌組商店賣擴充牌');
  // v0.5.2：號召、商店牌賣價、破壞自選、不能行動的原因
  P(0).skill = 'rally'; ok(g.price(0, 'recruit') === 2, '號召：招募 2 金幣');
  ok(g.sellPrice({ id: 'recruit', paid: 2 }) === 1 && g.sellPrice({ id: 'recruit' }) === 4, '商店牌賣價＝實付 -1，牌庫牌照原價');
  st.turn = 1; P(1).now = {}; P(2).hand = []; const sh2 = give(2, 'shield'); give(2, 'truce'); give(2, 'wind'); give(2, 'coin');
  const sb = give(1, 'sabotage'); await g.act(1, { type: 'play', uid: sb.uid, target: 2 });
  ok(P(2).hand.length === 2 && P(2).hand.includes(sh2), '破壞：目標棄 2 張，AI 保留藍牌');
  ok(g.whyNot(0, { type: 'attack', target: 1, slot: 0 }) === '還沒輪到你', '不能攻擊的原因：還沒輪到你');
  const g2 = new ctx.G({ names: ['A','B','C','D'], humans: [], full: true, skills: false, io: {} });
  ok(g2.price(0, 'investigate') === null && !g2.st.deck.some(c => c.id === 'investigate'), '關國王技能：沒有調查');
  const g3 = new ctx.G({ names: ['A','B','C','D'], humans: [], io: {} });
  ok(g3.price(0, 'rob') === null && g3.st.deck.length === 38 * 4 - 12, '基本牌組不賣擴充牌，牌數 38×4');
  ok(g.st.deck.length + 0 >= 0 && ctx.S.deckCards(true, true).reduce((a, c) => a + c.weight, 0) === 56, '完整牌組每人權重 56');
})();
