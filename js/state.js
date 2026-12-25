// 遊戲狀態：開局、牌庫與棄牌堆、座位、金幣、棋子、標記、計分。不碰畫面。
const S = {
  uid: 0,
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  pick(a) { return a[Math.floor(Math.random() * a.length)]; },
  newCard(id, shop = false) { return { uid: ++S.uid, id, shop }; },

  create({ names, humanIndex = 0, humans, aiLevel = 'normal', skills = true, mode = 'elim' }) {
    skills = skills && C.SKILLS; // 國王技能總開關
    const n = names.length, hum = humans || [humanIndex]; // 連線版可以有多名真人
    const deck = [];
    S.deckCards(skills).forEach(c => { for (let i = 0; i < c.weight * n + (c.total || 0); i++) deck.push(S.newCard(c.id)); });
    S.shuffle(deck);
    const skillIds = S.shuffle(SKILLS.map(s => s.id));
    const order = S.shuffle([...Array(n).keys()]); // 開局隨機座位
    const players = order.map((who, seat) => {
      const pieces = Array.from({ length: C.START_PIECES }, () => ({ king: false }));
      pieces[Math.floor(Math.random() * C.START_PIECES)].king = true;
      return {
        id: seat, seat, who, name: names[who], human: hum.includes(who), ai: hum.includes(who) ? null : aiLevel,
        pieces, coins: C.START_COINS, hand: [], kills: 0,
        skill: skills ? skillIds[seat] : null, used: {}, toughShield: false,
        attacksLeft: 0, attackMax: C.ATTACKS, fx: {}, now: {}, grave: [], upgrades: 0, curtain: false, tank: null, out: false, ghost: {},
      };
    });
    const st = { players, deck, discard: [], turn: 0, turnCount: 0, round: 1, alliances: [], truces: [], marks: [], log: [], over: false, result: null, allyColor: 0, skillsOn: skills, taunts: [], bounties: [], grenades: [], seq: 0, mode, final: false,
      stat: { t0: Date.now(), level: (AI_LEVELS.find(l => l.id === aiLevel) || {}).name || aiLevel, card: {}, vs: players.map(() => Array(n).fill(0)), p: players.map(() => ({ kill: 0, lost: 0, atk: 0, blocked: 0, def: 0, blk: 0, stab: 0, brk: 0, ally: 0, kings: 0, dwin: 0, dlose: 0, spend: 0, used: 0 })) } }; // 本局統計（js/stats.js 顯示）
    players.forEach(p => S.draw(st, p, C.START_HAND));
    return st;
  },

  // 這局用到的牌：全部（關掉國王技能時不放調查）
  deckCards(skills) { return CARDS.filter(c => skills || c.id !== 'investigate'); },

  // 牌庫抽完時，把棄牌堆洗牌當成新牌庫；商店牌不會進棄牌堆
  draw(st, p, n) {
    const got = [];
    for (let i = 0; i < n; i++) {
      if (!st.deck.length) { if (!st.discard.length) break; st.deck = S.shuffle(st.discard); st.discard = []; }
      const c = st.deck.pop(); p.hand.push(c); got.push(c); (st.stat.card[c.id] ||= [0, 0, 0, 0])[0]++;
    }
    return got;
  },
  discard(st, card) { if (!card.shop && !card.copy) st.discard.push(card); }, // 商店牌、工人的複製品用完即銷毀
  removeCard(p, uid) { const i = p.hand.findIndex(c => c.uid === uid); return i < 0 ? null : p.hand.splice(i, 1)[0]; },

  alive(p) { return p.pieces.filter(x => x).length; },
  kingSlot(p) { return p.pieces.findIndex(x => x && x.king); },
  hasKing(p) { return S.kingSlot(p) >= 0; },
  guardSlots(p) { return p.pieces.map((x, i) => (x && !x.king ? i : -1)).filter(i => i >= 0); },
  pieceSlots(p) { return p.pieces.map((x, i) => (x ? i : -1)).filter(i => i >= 0); },
  jobCount(p, id) { return p.pieces.filter(x => x && !x.king && x.job === id).length; }, // 活著的某職業棋子數（算上限用）
  jobs(p, id) { return S.jobCount(p, id) + (S.kingAs(p, id) ? 1 : 0); }, // 能力有幾份：棋子＋魁儡的國王
  kingAs(p, id) { return p.kingJob === id && S.skillOn(p, 'puppet'); },
  skillOn(p, id) { return p.skill === id && S.hasKing(p); }, // 國王倒下就失去技能

  allied(st, a, b) { return st.alliances.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a)); },
  allyOf(st, pid) { return st.alliances.filter(x => x.a === pid || x.b === pid).map(x => (x.a === pid ? x.b : x.a)); },
  truced(st, a, b) { return st.truces.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a)); },
  others(st, pid) { return st.players.filter(p => p.id !== pid && !p.out); }, // 生存模式：淘汰的人（幽靈）不算
  leftOf(st, pid) { return st.players[(pid + 1) % st.players.length]; }, // 順時針下一位

  setKing(p, slot) { p.pieces.forEach((x, i) => { if (x) x.king = i === slot; }); },
  scoreOf(p) { const a = S.alive(p); return p.kills + a + (S.hasKing(p) ? C.KING_SCORE : 0); },
  publicScore(p) { return p.kills + S.alive(p); }, // 不含國王（不公開）

  // 這位玩家合法能知道的資訊（畫面和 AI 都只能讀這個）
  view(st, pid) {
    const me = st.players[pid];
    return {
      me: pid, turn: st.turn, round: st.round, over: st.over, result: st.result,
      deckCount: st.deck.length, discardCount: st.discard.length,
      alliances: st.alliances.map(x => ({ ...x })), truces: st.truces.map(x => ({ ...x })),
      skillsOn: st.skillsOn, mode: st.mode, final: st.final, taunts: st.taunts.map(x => ({ ...x })), bounties: st.bounties.map(x => ({ ...x })), grenades: st.grenades.map(x => ({ ...x })),
      players: st.players.map(p => {
        const own = p.id === pid || st.over;
        return {
          id: p.id, name: p.name, seat: p.seat, human: p.human, bot: !!p.ai, kills: p.kills,
          kingJob: p.id === pid ? p.kingJob || null : null, grave: p.id === pid ? p.grave.map(x => ({ ...x })) : [], handCount: p.hand.length, alive: S.alive(p), toughShield: p.id === pid ? p.toughShield : false, // 堅韌護盾不公開
          curtain: !!p.curtain, tank: p.tank ? { slot: S.kingSlot(p), shields: p.tank.shields } : null, // 黑幕、坦克公開
          jobs: own ? p.pieces.map(x => (x && x.job) || null) : null, stands: p.id === pid ? p.pieces.map((x, i) => (x && x.stand ? i : -1)).filter(i => i >= 0) : null,
          upgrades: p.id === pid ? p.upgrades : null, out: !!p.out, place: p.place || null, ghost: p.id === pid ? { ...p.ghost } : null,
          skins: p.pieces.map(x => (x && x.skin) || null), fresh: p.pieces.map((x, i) => (x && x.fresh ? i : -1)).filter(i => i >= 0), // 新棋子保護公開
          pieces: p.pieces.map(x => (!x ? 'empty' : own ? (x.king ? 'king' : 'guard') : 'piece')),
          hand: p.id === pid ? p.hand.map(c => ({ ...c })) : null,
          coins: p.id === pid ? p.coins : null,
          skill: own ? p.skill : null, used: p.id === pid ? { ...p.used } : null,
          attacksLeft: p.id === pid ? p.attacksLeft : null,
          fx: { ...p.fx }, now: { ...p.now }, // 繳械、限制、沉默公開（下回合／本回合）
          decoys: p.id === pid ? p.pieces.map((x, i) => (x && x.decoy ? i : -1)).filter(i => i >= 0) : null,
        };
      }),
      // 窺探只給本人；揭露所有人看得到；只在使用者的回合內存在
      marks: [...st.marks.filter(m => m.owner === pid || m.public).map(m => ({ ...m })), // 後面是被堅韌揭露的國王：沒移動就一直顯示
        ...st.players.filter(p => p.exposed != null && S.kingSlot(p) === p.exposed).map(p => ({ owner: -1, target: p.id, slot: p.exposed, result: 'king', public: true }))],
    };
  },
};
