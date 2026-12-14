// 卡牌與技能資料、價格、權重、常數（依規劃書 v2.6）
const C = {
  START_HAND: 3, DRAW: 2, START_COINS: 6, INCOME: 2, KING_INCOME: 1, MERCHANT_BONUS: 1,
  ATTACKS: 2, START_PIECES: 5, MAX_PIECES: 10, REVIVE_COST: 10, ALLY_COST: 4, BREAK_COST: 4,
  TURN_TIME: 60, COIN_CARD: 6, // TURN_TIME：預設思考時間，開局可改（0＝不限時）
};

// color: blue 回應 / red 主動影響他人 / green 主動不影響他人（規劃書 v2.20 第 21 節）
// target: none 無目標 | ownGuard 自己的小兵 | anySlot 他人有棋子的位置 | handPlayer 有手牌的他人 | player 其他玩家 | slotNo 號位 | respond 只能回應
//         standGuard 替身的小兵 | duelSlot 決鬥（雙方都有棋子的號位）| convertSlot 策反（2 顆以上的他人棋子）
// noShop：商店不賣（noSale 另外表示不能出售）
const CARDS = [
  { id: 'shield', no: '101', name: '護盾', color: 'blue', price: 3, weight: 7, basic: true, target: 'respond', desc: '被攻擊時打出，擋下這次攻擊。' },
  { id: 'disguise', no: '103', name: '偽裝', color: 'blue', price: 2, weight: 2, basic: true, target: 'respond', desc: '被窺探或揭露時打出，讓對方得到相反的情報。' },
  { id: 'frame', no: '105', name: '嫁禍', color: 'blue', price: 3, weight: 2, basic: true, target: 'respond', desc: '被攻擊時打出，把攻擊轉到你指定玩家的同號位，對方可以再擋；得分算原攻擊者的。' },
  { id: 'counter', no: '106', name: '反擊', color: 'blue', price: 2, weight: 2, basic: true, target: 'respond', desc: '被攻擊後打出，免費攻擊攻擊者一次，對方可以擋。' },
  { id: 'double', no: '102', name: '替身', color: 'green', price: 4, weight: 2, basic: true, target: 'standGuard', desc: '指定自己的一顆小兵：下次國王被命中時，國王和那顆小兵換位，這次攻擊無效（畫面只顯示「攻擊無效」）。' },
  { id: 'curtain', no: '104', name: '黑幕', color: 'green', price: 3, weight: 3, basic: true, target: 'none', desc: '到你的下回合之前，所有人窺探你都只看到全黑，揭露也是所有人看到全黑。' },
  { id: 'coin', no: '301', name: '金幣', color: 'green', price: 0, weight: 3, basic: true, target: 'none', noSale: true, noShop: true, desc: '獲得 6 金幣。' },
  { id: 'peek', no: '302', name: '窺探', color: 'green', price: 3, weight: 3, basic: true, target: 'anySlot', desc: '偷看一個位置，只有你知道。' },
  { id: 'reveal', no: '201', name: '揭露', color: 'red', price: 3, weight: 2, basic: true, target: 'anySlot', desc: '公開一個位置，所有人都看到。' },
  { id: 'swap', no: '303', name: '換位', color: 'green', price: 3, weight: 3, basic: true, target: 'ownGuard', desc: '自己的國王與一顆小兵互換位置。' },
  { id: 'recruit', no: '304', name: '招募', color: 'green', price: 5, weight: 3, basic: true, target: 'none', noShop: true, desc: '免費補一顆小兵：有空位先補空位，沒有就新增位置（最多 10 顆）。新棋子到你下回合前受保護。商店不賣（改用自己區域的「招募」按鈕，價格＝手下數 +1）。' },
  { id: 'steal', no: '202', name: '奪取', color: 'red', price: 3, weight: 2, basic: true, target: 'handPlayer', desc: '隨機拿走目標的一張手牌。' },
  { id: 'truce', no: '203', name: '停戰', color: 'red', price: 3, weight: 2, basic: true, target: 'player', desc: '指定一人，到你的下回合之前，你們不能互相攻擊。' },
  { id: 'scatter', no: '204', name: '散射', color: 'red', price: 4, weight: 1, basic: true, target: 'slotNo', desc: '攻擊所有對手的同一個號位，每人各自防禦。算 1 次攻擊。' },
  { id: 'wind', no: '205', name: '大風吹', color: 'red', price: 3, weight: 1, basic: true, target: 'none', desc: '所有玩家各選一張手牌，傳給左邊的人。' },
  // 擴充牌組（完整牌組才會出現）
  { id: 'resist', no: '108', name: '抵抗', color: 'blue', price: 4, weight: 2, exp: true, target: 'respond', desc: '被紅色功能牌指定時打出，擋下這次效果（不能擋攻擊）。' },
  { id: 'bounty', no: '214', name: '懸賞', color: 'red', price: 2, weight: 1, exp: true, target: 'bounty', desc: '自己輸入金額；第一個打掉目標任一顆棋子的人拿走賞金；到你的下回合還沒人拿就退還。' },
  { id: 'investigate', no: '220', name: '調查', color: 'red', price: 5, weight: 1, exp: true, target: 'other', desc: '偷看目標的國王技能。' },
  { id: 'disarm', no: '206', name: '繳械', color: 'red', price: 5, weight: 1, exp: true, target: 'other', desc: '目標的下一回合不能攻擊。' },
  { id: 'limit', no: '207', name: '限制', color: 'red', price: 5, weight: 1, exp: true, target: 'other', desc: '目標的下一回合跳過抽牌階段（受擊補償照常）。' },
  { id: 'silence', no: '208', name: '沉默', color: 'red', price: 5, weight: 1, exp: true, target: 'other', desc: '目標的下一回合不能使用功能牌。' },
  { id: 'taunt', no: '209', name: '嘲諷', color: 'red', price: 3, weight: 1, exp: true, target: 'none', desc: '到你的下回合之前，其他人只能攻擊你（和通緝同時存在時，後打出的優先）。' },
  { id: 'wanted', no: '217', name: '通緝', color: 'red', price: 5, weight: 1, exp: true, target: 'other', desc: '到你的下回合之前，其他人只能攻擊目標玩家（和嘲諷同時存在時，後打出的優先）。' },
  { id: 'duel', no: '218', name: '決鬥', color: 'red', price: 6, weight: 1, exp: true, target: 'duelSlot', desc: '指定一個雙方都有棋子的號位，兩人各暗選一張手牌比買價，輸的人那個號位的棋子被打掉；平手沒事。比完兩張都棄掉。算 1 次攻擊，不能用防禦牌擋。' },
  { id: 'convert', no: '219', name: '策反', color: 'red', price: 5, weight: 1, exp: true, target: 'convertSlot', desc: '指定別人的一顆棋子變成你的。只能策反沒有職業的小兵，國王或有職業的棋子會失敗（你會看到它是什麼）。不算擊殺。' },
  { id: 'sabotage', no: '210', name: '破壞', color: 'red', price: 5, weight: 1, exp: true, target: 'handPlayer', desc: '目標從自己的手牌中選 2 張棄掉（不到 2 張就全棄）。' },
  { id: 'virus', no: '211', name: '滲透', color: 'red', price: 3, weight: 1, exp: true, target: 'handPlayer', desc: '目標棄掉全部手牌，再從公共牌區抽回同樣張數。' },
  { id: 'rob', no: '212', name: '搶劫', color: 'red', price: 4, weight: 1, exp: true, target: 'other', desc: '搶走目標 50% 的金幣（無條件捨去）。' },
  { id: 'tax', no: '213', name: '稅收', color: 'red', price: 0, weight: 1, exp: true, target: 'none', noShop: true, desc: '其他玩家每人給你 1 金幣。商店不賣；賣價＝玩家數 -1。' },
  { id: 'divide', no: '215', name: '離間', color: 'red', price: 5, weight: 1, exp: true, target: 'allied', desc: '強制解除兩名其他玩家的盟約。' },
  { id: 'shuffle', no: '216', name: '亂序', color: 'red', price: 2, weight: 1, exp: true, target: 'shufflePlayer', desc: '把目標的所有棋子隨機重新排列，大家對他的情報全部失效。' },
  { id: 'intel', no: '221', name: '情報', color: 'red', price: 5, weight: 1, exp: true, target: 'handPlayer', desc: '觀看目標玩家的所有手牌。' },
  { id: 'decoy', no: '305', name: '誘餌', color: 'green', price: 2, weight: 1, exp: true, target: 'decoyGuard', desc: '偷偷指定一顆小兵，下一次被窺探或揭露時顯示成國王。' },
  { id: 'replace', no: '306', name: '替換', color: 'green', price: 2, weight: 2, exp: true, target: 'none', desc: '丟掉任意張手牌，從公共牌區抽回同樣張數。' },
];
const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));

// 國王技能（都是國王存活時才有效）。active：有勾勾叉叉的主動技能；passive：只顯示說明
const SKILLS = [
  { id: 'merchant', name: '商人', active: false, desc: '每輪額外 +1 金幣；買牌價格 -1（最低 1）；賣牌價格 +1。' },
  { id: 'assassin', name: '刺客', active: false, desc: '每輪攻擊次數 +1。' },
  { id: 'tough', name: '堅韌', active: false, desc: '每輪國王自動獲得 1 個護盾（最多 1 個，不公開）。' },
  { id: 'puppet', name: '魁儡', active: false, desc: '國王被打掉時，選一顆小兵成為新國王；每輪限用一次，下次輪到自己時重置。' },
  { id: 'rally', name: '號召', active: false, desc: '每輪輪到自己時，自動招募一顆小兵（10 顆就不再招募）。' },
  { id: 'insight', name: '洞察', active: true, once: 'round', target: 'handPlayer', desc: '輪到自己時，得知所有玩家的國王位置；每輪一次，可以看目標玩家隨機一張手牌。' },
  { id: 'caution', name: '謹慎', active: false, desc: '抽牌階段多抽 1 張；每輪一次，被攻擊、窺探或指定時，可以當成任一張藍色牌使用（回應視窗裡直接選）。' },
  { id: 'trick', name: '狡詐', active: true, once: 'round', desc: '每輪一次：當成任一張紅色牌使用（從清單直接選效果）。' },
  { id: 'tank', name: '坦克', active: true, once: 'round', desc: '每輪一次：公開自己國王的位置，獲得 3 次護盾；到你的下回合之前，所有對你的攻擊都強制改打國王。' },
  { id: 'charm', name: '魅惑', active: true, once: 'round', target: 'convertSlot', desc: '每輪一次：免費使用策反（只能策反沒有職業的小兵）。' },
  { id: 'berserk', name: '戰鬥爽', active: true, desc: '在自己的回合棄掉一張紅色牌，換一次攻擊；每回合最多 3 次。' },
];
const SKILL = Object.fromEntries(SKILLS.map(s => [s.id, s]));

// 升級棋子（規劃書第 21 節）：花錢把小兵升級成職業，價格＝5＋場上職業棋子數；不公開
const JOBS = [
  { id: 'shieldman', name: '盾兵', icon: '🛡️', desc: '每輪一次：自動幫自己任一顆棋子擋下一次攻擊。' },
  { id: 'warrior', name: '戰士', icon: '⚔️', desc: '每輪攻擊次數 +1。' },
  { id: 'priest', name: '牧師', icon: '😇', desc: '每輪一次：棋子少於 5 顆時，輪到自己時免費復活最近被打掉的那顆（保留原本的職業）。' },
  { id: 'mage', name: '魔法師', icon: '🧙', desc: '每輪多抽 1 張牌。' },
  { id: 'thief', name: '盜賊', icon: '🥷', desc: '每輪一次：選一張手牌標「免費」，那張牌打出後回到手上（標記消失）。' },
];
const JOB = Object.fromEntries(JOBS.map(j => [j.id, j]));
C.UPGRADE_BASE = 5; C.BERSERK_MAX = 3; C.JOB_MAX = 2; C.TANK_SHIELDS = 3; C.ROUNDS_PER_PLAYER = 10; // 輪數上限＝開局人數 × 10，到了直接結束
// D3 生存模式：幽靈技能（每輪各一次，純外觀）
const SKINS = [['dog', '🐶', '狗'], ['cat', '🐱', '貓'], ['rabbit', '🐰', '兔子'], ['pig', '🐷', '豬'], ['ghost', '👻', '鬼魂']];
const TRASH = [['poop', '💩', '大便'], ['egg', '🥚', '雞蛋'], ['trash', '🗑', '垃圾']];
const MODES = [['elim', '淘汰模式：第一人淘汰就結束，比分數'], ['surv', '生存模式：最後活下來的人獲勝，淘汰的人變成幽靈']];

const AI_LEVELS = [
  { id: 'fool', name: '傻子' }, { id: 'dumb', name: '笨笨的' },
  { id: 'normal', name: '一般' }, { id: 'smart', name: '有點屌' },
  { id: 'crazy', name: '超扯' },
];
const TURN_TIMES = [[30, '30 秒'], [60, '60 秒'], [90, '90 秒'], [0, '不限時']];
const ALLY_COLORS = ['#e0a030', '#30b0a0', '#c060d0', '#6090e0', '#e06070', '#80b040'];
const VERSION = '試玩回饋修正（v0.8.1，規則 v2.21）';
const NEWS = [
  { date: '2026-12-14', title: 'v0.8.1 試玩回饋修正', body: '「護衛」改名「小兵」。自己的棋子圍著商店排一圈。職業直接換掉棋子的樣子（🛡️⚔️😇🧙🥷）並換外框顏色。招募改成按鈕，價格＝手下數 +1；升級價格＝5＋場上職業數。招募、號召、牧師復活的新棋子保護一輪。第一輪禁止攻擊。最多「人數 × 10」輪（4 人 40 輪、8 人 80 輪），到了直接結束。坦克護盾改回 3 次。職業不再有 5 輪限制。修正活人可以邀請幽靈結盟。' },
  { date: '2026-12-14', title: 'v0.8 生存模式', body: '新增生存模式（最後活下來的人獲勝），原本的玩法改名淘汰模式；單機開局、房間設定都可以選。生存模式被淘汰的人變成幽靈，每輪可以用調皮、怨念、搗蛋各一次。只剩兩人時盟約和停戰自動解除，不能再結盟。職業同種最多 2 顆、最多存續 5 輪；坦克護盾改 4 次；擋下攻擊一律顯示「攻擊被阻擋」、卡牌被擋一律顯示「被抵抗」。' },
  { date: '2026-12-14', title: 'v0.7 規則改版', body: '新增抵抗、通緝、決鬥、策反；替身、黑幕改成主動打出；調查、情報改紅色，情報改成看目標全部手牌；病毒改名滲透；刪除間諜、保險庫；多張牌改價。國王技能改成 11 種（新增坦克、魅惑、戰鬥爽，刪除幻影、自爆，其他技能加強）。新增升級棋子：盾兵、戰士、牧師、魔法師、盜賊，點自己的小兵就能升級（不公開）。' },
  { date: '2026-12-14', title: 'v0.6 8 人', body: '單機可選 3～7 個 AI，連線房間最多 8 人（房主設定 4～8 人，空位由 AI 補）。座位改成弧形：對手只顯示名字和棋子，點一下在畫面中央看詳細；手牌數、擊殺、盟約、狀態都在資訊面板（ⓘ）。思考時間改成 30、60、90 秒或不限時，預設 60 秒。' },
  { date: '2026-12-14', title: 'v0.5.2 試玩回饋修正', body: '卡牌改價、左上角加編號（藍 101、紅 201、綠 301 起）；不能行動時會顯示原因；商店金幣不足的牌變暗，仍可看說明；資訊面板加更新提示；號召改成招募 2 金幣，商店買的牌賣價＝實付 -1；破壞改成目標自己選 2 張棄掉。' },
  { date: '2026-12-14', title: 'v0.5.1 暫停與思考時間', body: '新增暫停按鈕（右上角 ⏸；連線版只有房主能按）。每回合思考時間可選 60、90、120 秒或不限時，預設 90 秒：單機開局時選，連線版由房主在房間設定選。' },
  { date: '2026-12-14', title: 'v0.5 擴充牌組', body: '加入擴充牌組 17 種牌（懸賞、間諜、調查、繳械、限制、沉默、嘲諷、破壞、病毒、搶劫、稅收、離間、誘餌、亂序、情報、替換、保險庫）。單機版開局、連線版房間設定可以選「基本牌組」或「完整牌組」。新增 AI 難度「超扯」。' },
  { date: '2026-12-14', title: 'v0.4 連線版', body: '開放創建房間與加入房間：分享連結就能和朋友一起玩，4 人桌空位由 AI 補上。房主設定 AI 難度、顯示速度、國王技能。開局選國王限時 60 秒，全員準備才開始。玩家斷線時由 AI 代打，重新連上後交回。' },
  { date: '2026-12-14', title: 'v0.3.1 試玩回饋修正', body: '開局可自選國王位置；一人只能有一個盟友；中央一次只顯示一則訊息，至少 1 秒；可以出售手牌（買價 -1）；手牌多時不再擠到兩側。' },
  { date: '2026-12-13', title: '試玩版第二版', body: '套用規劃書 v2.6：基本牌組 15 種、10 種國王技能、商店、結盟、國王復活、4 級 AI、全新介面。尚未開放連線、擴充牌組與新手教學。' },
];
