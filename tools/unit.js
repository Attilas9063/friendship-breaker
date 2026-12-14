const vm = require('vm'), fs = require('fs'), path = require('path'); let C;
const ctx = { console, setTimeout, clearTimeout, Math, Date, JSON, Promise }; vm.createContext(ctx);
vm.runInContext(['data','icons','state','rules','ai'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'),'utf8')).join('\n')+';this.G=Game;this.S=S;this.C=C;', ctx); C = ctx.C;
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
  P(0).skill = 'tank'; ok(g.skillTargets(0).length > 0, '沉默：國王技能照用');
  P(0).now = { disarm: true }; P(0).attacksLeft = 0; P(0).skill = 'berserk'; give(0, 'rob'); ok(!g.legal(0, { type: 'attack', target: 1, slot: 0 }) && !g.skillTargets(0).length, '繳械：不能攻擊、戰鬥爽也不行'); P(0).skill = null;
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
  // 抵抗（取代保險庫）
  P(0).coins = 10; P(0).hand = []; give(0, 'resist'); const r = give(1, 'rob'); await g.act(1, { type: 'play', uid: r.uid, target: 0 }); ok(P(0).coins === 10 && !P(0).hand.length, '抵抗擋下搶劫');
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
  ok(g.price(0, 'resist') === 4 && g.price(0, 'investigate') === 5 && g.price(0, 'tax') === null && g.price(0, 'spy') === null, '完整牌組商店：抵抗 4、調查 5、稅收不賣、間諜刪除');
  // v0.5.2：號召、商店牌賣價、破壞自選、不能行動的原因
  ok(g.sellPrice({ id: 'recruit', paid: 2 }) === 1 && g.sellPrice({ id: 'recruit' }) === 4, '商店牌賣價＝實付 -1，牌庫牌照原價');
  st.turn = 1; P(1).now = {}; P(2).hand = []; P(2).skill = null; const sh2 = give(2, 'shield'); give(2, 'truce'); give(2, 'wind'); give(2, 'coin');
  const sb = give(1, 'sabotage'); await g.act(1, { type: 'play', uid: sb.uid, target: 2 });
  ok(P(2).hand.length === 2 && P(2).hand.includes(sh2), '破壞：目標棄 2 張，AI 保留藍牌');
  ok(g.whyNot(0, { type: 'attack', target: 1, slot: 0 }) === '還沒輪到你', '不能攻擊的原因：還沒輪到你');
  const g2 = new ctx.G({ names: ['A','B','C','D'], humans: [], full: true, skills: false, io: {} });
  ok(g2.price(0, 'investigate') === null && !g2.st.deck.some(c => c.id === 'investigate'), '關國王技能：沒有調查');
  const g3 = new ctx.G({ names: ['A','B','C','D'], humans: [], io: {} });
  ok(g3.price(0, 'rob') === null && g3.st.deck.length === 38 * 4 - 12, '基本牌組不賣擴充牌，牌數 38×4');
  ok(g.st.deck.length + 0 >= 0 && ctx.S.deckCards(true, true).reduce((a, c) => a + c.weight, 0) === 59, '完整牌組每人權重 59（D2）');
  await d2();
})();

// ---------- D2 規則改版 ----------
async function d2() {
  const N = () => new ctx.G({ names: ['A','B','C','D'], humans: [], full: true, io: {} });
  let g = N(), st = g.st, P = i => st.players[i], give = (i, id) => { const c = ctx.S.newCard(id); P(i).hand.push(c); return c; };
  const reset = () => { st.players.forEach(p => { p.hand = []; p.skill = null; p.now = {}; p.attacksLeft = 2; p.tank = null; p.curtain = false; p.toughShield = false; p.grave = []; p.pieces = Array.from({ length: 5 }, (_, i) => ({ king: i === 0 })); }); st.turn = 0; st.round = 2; st.taunts = []; st.alliances = []; st.truces = []; };
  reset();
  // 通緝與嘲諷：後打出的優先
  const w = give(0, 'wanted'); await g.act(0, { type: 'play', uid: w.uid, target: 2 });
  st.turn = 1; ok(g.legal(1, { type: 'attack', target: 2, slot: 0 }) && !g.legal(1, { type: 'attack', target: 3, slot: 0 }), '通緝：其他人只能攻擊目標');
  st.turn = 3; const tt = give(3, 'taunt'); await g.act(3, { type: 'play', uid: tt.uid });
  st.turn = 1; ok(g.legal(1, { type: 'attack', target: 3, slot: 0 }) && !g.legal(1, { type: 'attack', target: 2, slot: 0 }), '嘲諷後打出：優先於通緝');
  reset();
  // 策反
  const cv = give(0, 'convert'); await g.act(0, { type: 'play', uid: cv.uid, target: 1, slot: 2 });
  ok(ctx.S.alive(P(0)) === 6 && ctx.S.alive(P(1)) === 4 && P(0).kills === 0, '策反：護衛變成自己的，不算擊殺');
  const cv2 = give(0, 'convert'); await g.act(0, { type: 'play', uid: cv2.uid, target: 1, slot: 0 });
  ok(ctx.S.alive(P(1)) === 4 && st.marks.some(m => m.owner === 0 && m.target === 1 && m.slot === 0 && m.result === 'king'), '策反國王失敗，使用者看到是國王');
  P(1).pieces[3].job = 'warrior'; const cv3 = give(0, 'convert'); await g.act(0, { type: 'play', uid: cv3.uid, target: 1, slot: 3 });
  ok(ctx.S.alive(P(1)) === 4, '策反有職業的棋子失敗');
  P(2).pieces = [null, null, { king: true }, null, null]; const cv4 = give(0, 'convert');
  ok(!g.cardTargets(0, cv4.uid).some(t => t.target === 2), '策反：只剩 1 顆的人不能選');
  reset();
  // 決鬥
  const du = give(0, 'duel'), bet = give(0, 'duel'); give(1, 'coin');
  ok(!g.legal(0, { type: 'play', uid: du.uid, target: 1, slot: 1 }), '決鬥要押一張牌');
  await g.act(0, { type: 'play', uid: du.uid, target: 1, slot: 1, bet: bet.uid });
  ok(!P(1).pieces[1] && P(0).kills === 1 && P(0).attacksLeft === 1, '決鬥：買價大的贏，打掉對方同號位，算 1 次攻擊');
  P(0).hand = []; const du2 = give(0, 'duel'), b2 = give(0, 'coin'); give(1, 'rob');
  await g.act(0, { type: 'play', uid: du2.uid, target: 1, slot: 2, bet: b2.uid }); ok(!P(0).pieces[2] && P(1).kills === 1, '決鬥輸了：自己的棋子被打掉，算對方擊殺');
  reset();
  // 替身、黑幕
  const db = give(0, 'double'); await g.act(0, { type: 'play', uid: db.uid, slot: 3 });
  await g.attack(1, 0, 0, 1); ok(ctx.S.alive(P(0)) === 5 && P(0).pieces[3].king && !P(0).pieces[0].king, '替身：國王被命中時換位，攻擊無效');
  const cu = give(0, 'curtain'); await g.act(0, { type: 'play', uid: cu.uid }); st.turn = 1; const pk = give(1, 'peek');
  await g.act(1, { type: 'play', uid: pk.uid, target: 0, slot: 3 }); ok(st.marks.pop().result === 'blocked', '黑幕：窺探只看到全黑');
  reset();
  // 抵抗擋紅牌、不能擋攻擊
  give(1, 'resist'); const ds = give(0, 'disarm'); await g.act(0, { type: 'play', uid: ds.uid, target: 1 }); ok(!P(1).fx.disarm, '抵抗擋下繳械');
  // 國王技能
  reset(); P(0).skill = 'tank'; await g.act(0, { type: 'skill' });
  await g.attack(1, 0, 3, 1); ok(ctx.S.alive(P(0)) === 5 && P(0).tank.shields === 2, '坦克：3 次護盾，攻擊改打國王並被擋下');
  reset(); P(0).skill = 'berserk'; P(0).attacksLeft = 0; const red = give(0, 'rob');
  await g.act(0, { type: 'skill', uid: red.uid }); ok(P(0).attacksLeft === 1 && !P(0).hand.length, '戰鬥爽：棄紅牌換一次攻擊');
  reset(); P(0).skill = 'trick'; P(1).coins = 10; await g.act(0, { type: 'skill', as: 'rob', target: 1 }); ok(P(1).coins === 5 && !g.skillTargets(0).length, '狡詐：當成搶劫，每輪一次');
  reset(); P(0).skill = 'charm'; await g.act(0, { type: 'skill', target: 2, slot: 1 }); ok(ctx.S.alive(P(0)) === 6, '魅惑：免費策反');
  reset(); P(0).skill = 'merchant'; ok(g.price(0, 'shield') === 2 && g.price(0, 'shuffle') === 1 && g.sellPrice({ id: 'shield' }, 0) === 3, '商人：買價 -1（最低 1）、賣價 +1');
  ok(g.sellPrice({ id: 'tax' }) === 3, '稅收賣價＝玩家數 -1');
  reset(); P(1).skill = 'puppet'; await g.attack(0, 1, 0, 0); ok(ctx.S.hasKing(P(1)), '魁儡：國王被打掉，護衛成為新國王');
  // 升級棋子
  reset(); P(0).coins = 20;
  ok(!g.legal(0, { type: 'upgrade', slot: 0, job: 'warrior' }), '國王不能升級');
  await g.act(0, { type: 'upgrade', slot: 1, job: 'shieldman' }); await g.act(0, { type: 'upgrade', slot: 2, job: 'warrior' });
  ok(P(0).coins === 9 && g.upgradePrice(0) === 7, '升級價格 5、6、7…');
  ok(g.view(1).players[0].jobs === null, '升級不公開');
  await g.attack(1, 0, 4, 1); ok(ctx.S.alive(P(0)) === 5 && P(0).pieces[1].spent, '盾兵：自動擋下一次攻擊');
  P(0).hand = []; await g.attack(1, 0, 4, 1); ok(ctx.S.alive(P(0)) === 4, '盾兵每輪一次');
  P(0).pieces[3].job = 'priest'; P(0).pieces[3].king = false; await g.attack(1, 0, 2, 1);
  st.turn = 0; g.turnStartEffects(P(0)); ok(P(0).pieces[2] && P(0).pieces[2].job === 'warrior', '牧師：復活最近被打掉的棋子，保留職業');
  P(0).pieces[3].job = 'thief'; const fr = give(0, 'coin'); await g.act(0, { type: 'thief', uid: fr.uid }); await g.act(0, { type: 'play', uid: fr.uid });
  ok(P(0).hand.includes(fr) && !fr.free, '盜賊：免費的牌打出後回到手上');
  // 職業上限、升級價格、職業不會過期
  reset(); P(0).coins = 50; await g.act(0, { type: 'upgrade', slot: 1, job: 'warrior' }); await g.act(0, { type: 'upgrade', slot: 2, job: 'warrior' });
  ok(!g.legal(0, { type: 'upgrade', slot: 3, job: 'warrior' }) && g.whyNot(0, { type: 'upgrade', slot: 3, job: 'warrior' }).includes('最多 2'), '同職業最多 2 顆');
  for (let i = 0; i < 8; i++) g.turnStartEffects(P(0));
  ok(P(0).pieces[1].job === 'warrior', '職業不會過期');
  P(0).pieces[1] = null; P(0).pieces[2] = null; ok(g.upgradePrice(0) === 5, '升級價格＝5＋場上職業數（死光回到 5）');
  // 招募按鈕：價格＝手下數 +1；新棋子保護一輪
  reset(); P(0).coins = 20; ok(g.recruitPrice(0) === 5 && g.price(0, 'recruit') === null, '招募價格＝手下數 +1（開局 5），商店不賣招募卡');
  P(0).pieces = [{ king: true }, null, null, null, null]; ok(g.recruitPrice(0) === 1, '手下 0 顆時招募 1 金幣');
  await g.act(0, { type: 'recruit' }); await g.act(0, { type: 'recruit' }); ok(P(0).coins === 17 && ctx.S.alive(P(0)) === 3, '招募 1、2 金幣');
  st.turn = 1; P(1).attacksLeft = 2; ok(!g.legal(1, { type: 'attack', target: 0, slot: 1 }), '新棋子：到主人下回合前不能被攻擊');
  await g.attack(1, 0, 1, 1); ok(P(0).pieces[1], '新棋子被散射、反擊打到也擋下');
  g.turnStartEffects(P(0)); st.turn = 1; ok(g.legal(1, { type: 'attack', target: 0, slot: 1 }), '主人的回合開始後保護消失');
  const cvf = give(1, 'convert'); P(2).pieces[3].fresh = true; ok(!g.cardTargets(1, cvf.uid).some(t => t.target === 2 && t.slot === 3), '新棋子不能被策反');
  // 第一輪禁止攻擊
  const g4 = N(); g4.st.players.forEach(p => { p.ai = 'fool'; }); g4.st.turn = 0; g4.st.round = 1; const p0 = g4.st.players[0]; p0.attacksLeft = 0;
  ok(!g4.legal(0, { type: 'attack', target: 1, slot: 0 }) && g4.whyNot(0, { type: 'attack', target: 1, slot: 0 }).includes('第一輪'), '第一輪禁止攻擊');
  // 輪數上限
  const g5 = N(); g5.st.players.forEach(p => { p.ai = 'fool'; }); g5.st.round = g5.maxRounds(); g5.st.turn = 3; g5.st.players.forEach(p => { p.hand = []; });
  try { g5.timeEnd(); } catch (e) {} ok(g5.st.over && g5.st.result.timeUp && g5.st.result.winners.length >= 1, '輪數上限：直接結束比分數');
  ok(g5.maxRounds() === 40, '輪數上限＝人數 × 10（4 人 40 輪）');
  // 攻擊被阻擋：公開訊息不說是什麼擋的
  reset(); const logs = []; g.io.emit = e => logs.push(e); give(1, 'shield');
  await g.attack(0, 1, 2, 0); const pub = logs.filter(e => !e.to).map(e => e.text);
  ok(pub.some(t => t.includes('攻擊被阻擋')) && !pub.some(t => t.includes('護盾')), '攻擊被阻擋：公開訊息不說是護盾');
  give(1, 'resist'); const sl = give(0, 'silence'); await g.act(0, { type: 'play', uid: sl.uid, target: 1 });
  ok(logs.some(e => !e.to && e.text.includes('「沉默」被抵抗')), '卡牌被抵抗的提示');
  g.io.emit = null;
  await surv();
}

// ---------- D3 生存模式 ----------
async function surv() {
  const g = new ctx.G({ names: ['A','B','C','D'], humans: [], full: true, mode: 'surv', io: {} }), st = g.st, P = i => st.players[i];
  st.players.forEach(p => { p.hand = []; p.skill = null; p.pieces = [{ king: true }, null, null, null, null]; });
  st.alliances = [{ a: 2, b: 3, color: '#fff' }];
  await g.attack(2, 0, 0, 2);
  ok(P(0).out && P(0).place === 4 && !st.over, '生存模式：第一人淘汰不結束，變成幽靈');
  ok(!g.targets(1, 'other').some(t => t.target === 0), '幽靈不能被指定');
  ok(g.ghostAct(0, { type: 'prank', target: 1, slot: 0, skin: 'pig' }) && P(1).pieces[0].skin === 'pig' && !g.ghostAct(0, { type: 'prank', target: 1, slot: 0, skin: 'cat' }), '幽靈調皮：每輪一次');
  st.turn = 1; P(1).coins = 10; ok(!g.legal(1, { type: 'ally', target: 0 }) && g.whyNot(1, { type: 'ally', target: 0 }).includes('幽靈'), '不能邀請幽靈結盟');
  await g.attack(2, 1, 0, 2);
  ok(st.final && !st.alliances.length && !g.legal(2, { type: 'ally', target: 3 }), '只剩兩人：解除盟約、不能結盟');
  st.turn = 2; try { await g.attack(2, 3, 0, 2); } catch (e) {}
  ok(st.over && st.result.winners[0] === 2 && st.result.mode === 'surv', '最後活下來的人獲勝');
}
