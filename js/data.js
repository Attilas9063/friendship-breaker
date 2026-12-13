// 卡牌與技能資料、價格、權重、常數（依規劃書 v2.6）
const C = {
  START_HAND: 3, DRAW: 2, START_COINS: 6, INCOME: 2, KING_INCOME: 1, MERCHANT_BONUS: 2,
  ATTACKS: 2, START_PIECES: 5, MAX_PIECES: 10, REVIVE_COST: 10, ALLY_COST: 4, BREAK_COST: 4,
  TURN_TIME: 90, COIN_CARD: 6, // TURN_TIME：預設思考時間，開局可改（0＝不限時）
};

// color: blue 回應 / red 主動影響他人 / green 主動不影響他人
// target: none 無目標 | ownGuard 自己的護衛 | anySlot 他人有棋子的位置 | handPlayer 有手牌的他人 | player 其他玩家 | slotNo 號位 | respond 只能回應
const CARDS = [
  { id: 'shield', name: '護盾', color: 'blue', price: 3, weight: 7, basic: true, target: 'respond', desc: '被攻擊時打出，擋下這次攻擊。' },
  { id: 'double', name: '替身', color: 'blue', price: 4, weight: 2, basic: true, target: 'respond', desc: '國王被命中時打出：國王偷偷和一顆護衛換位，由護衛倒下，不公開。' },
  { id: 'disguise', name: '偽裝', color: 'blue', price: 3, weight: 2, basic: true, target: 'respond', desc: '被窺探或揭露時打出，讓對方得到相反的情報。' },
  { id: 'curtain', name: '黑幕', color: 'blue', price: 3, weight: 3, basic: true, target: 'respond', desc: '被窺探或揭露時打出，讓對方什麼都看不到。' },
  { id: 'frame', name: '嫁禍', color: 'blue', price: 4, weight: 2, basic: true, target: 'respond', desc: '被攻擊時打出，把攻擊轉到你指定玩家的同號位，對方可以再擋；得分算原攻擊者的。' },
  { id: 'counter', name: '反擊', color: 'blue', price: 4, weight: 2, basic: true, target: 'respond', desc: '被攻擊後打出，免費攻擊攻擊者一次，對方可以擋。' },
  { id: 'coin', name: '金幣', color: 'green', price: 0, weight: 3, basic: true, target: 'none', noSale: true, desc: '獲得 6 金幣。' },
  { id: 'peek', name: '窺探', color: 'green', price: 4, weight: 3, basic: true, target: 'anySlot', desc: '偷看一個位置，只有你知道。' },
  { id: 'reveal', name: '揭露', color: 'red', price: 5, weight: 2, basic: true, target: 'anySlot', desc: '公開一個位置，所有人都看到。' },
  { id: 'swap', name: '換位', color: 'green', price: 5, weight: 3, basic: true, target: 'ownGuard', desc: '自己的國王與一顆護衛互換位置。' },
  { id: 'recruit', name: '招募', color: 'green', price: 5, weight: 3, basic: true, target: 'none', desc: '補一顆護衛：有空位先補空位，沒有就新增位置（最多 10 顆）。' },
  { id: 'steal', name: '奪取', color: 'red', price: 5, weight: 2, basic: true, target: 'handPlayer', desc: '隨機拿走目標的一張手牌。' },
  { id: 'truce', name: '停戰', color: 'red', price: 3, weight: 2, basic: true, target: 'player', desc: '指定一人，到你的下回合之前，你們不能互相攻擊。' },
  { id: 'scatter', name: '散射', color: 'red', price: 5, weight: 1, basic: true, target: 'slotNo', desc: '攻擊所有對手的同一個號位，每人各自防禦。算 1 次攻擊。' },
  { id: 'wind', name: '大風吹', color: 'red', price: 2, weight: 1, basic: true, target: 'none', desc: '所有玩家各選一張手牌，傳給左邊的人。' },
  // 擴充牌組（完整牌組才會出現）
  { id: 'bounty', name: '懸賞', color: 'red', price: 3, weight: 1, exp: true, target: 'bounty', desc: '自己輸入金額；第一個打掉目標任一顆棋子的人拿走賞金；到你的下回合還沒人拿就退還。' },
  { id: 'spy', name: '間諜', color: 'green', price: 5, weight: 1, exp: true, target: 'handPlayer', desc: '看目標手上藍、紅、綠三色牌各有幾張，看不到是哪幾張。' },
  { id: 'investigate', name: '調查', color: 'green', price: 2, weight: 1, exp: true, target: 'other', desc: '偷看目標的國王技能。' },
  { id: 'disarm', name: '繳械', color: 'red', price: 5, weight: 1, exp: true, target: 'other', desc: '目標的下一回合不能攻擊。' },
  { id: 'limit', name: '限制', color: 'red', price: 3, weight: 1, exp: true, target: 'other', desc: '目標的下一回合跳過抽牌階段（受擊補償照常）。' },
  { id: 'silence', name: '沉默', color: 'red', price: 4, weight: 1, exp: true, target: 'other', desc: '目標的下一回合不能使用功能牌。' },
  { id: 'taunt', name: '嘲諷', color: 'red', price: 3, weight: 1, exp: true, target: 'none', desc: '到你的下回合之前，其他人只能攻擊你。' },
  { id: 'sabotage', name: '破壞', color: 'red', price: 5, weight: 1, exp: true, target: 'handPlayer', desc: '隨機棄掉目標 2 張手牌。' },
  { id: 'virus', name: '病毒', color: 'red', price: 4, weight: 1, exp: true, target: 'handPlayer', desc: '目標棄掉全部手牌，再從公共牌區抽回同樣張數。' },
  { id: 'rob', name: '搶劫', color: 'red', price: 5, weight: 1, exp: true, target: 'other', desc: '搶走目標 50% 的金幣（無條件捨去）。' },
  { id: 'tax', name: '稅收', color: 'red', price: 3, weight: 1, exp: true, target: 'none', desc: '其他玩家每人給你 1 金幣。' },
  { id: 'divide', name: '離間', color: 'red', price: 3, weight: 1, exp: true, target: 'allied', desc: '強制解除兩名其他玩家的盟約。' },
  { id: 'decoy', name: '誘餌', color: 'green', price: 2, weight: 1, exp: true, target: 'decoyGuard', desc: '偷偷指定一顆護衛，下一次被窺探或揭露時顯示成國王。' },
  { id: 'shuffle', name: '亂序', color: 'red', price: 3, weight: 1, exp: true, target: 'shufflePlayer', desc: '把目標的所有棋子隨機重新排列，大家對他的情報全部失效。' },
  { id: 'intel', name: '情報', color: 'green', price: 2, weight: 1, exp: true, target: 'none', desc: '看公共牌區最上面 3 張，可以重新排順序。' },
  { id: 'replace', name: '替換', color: 'green', price: 3, weight: 2, exp: true, target: 'none', desc: '丟掉任意張手牌，從公共牌區抽回同樣張數。' },
  { id: 'vault', name: '保險庫', color: 'blue', price: 3, weight: 1, exp: true, target: 'respond', desc: '被搶劫時打出，抵消這次搶劫，兩張牌都丟掉。' },
];
const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));

// active: 有勾勾叉叉的主動技能；passive: 只顯示說明
const SKILLS = [
  { id: 'merchant', name: '商人', active: false, desc: '國王存活時，每回合額外 +2 金幣。' },
  { id: 'assassin', name: '刺客', active: true, once: 'game', desc: '一局一次：本回合攻擊上限 +1。' },
  { id: 'tough', name: '堅韌', active: false, desc: '每輪自動獲得 1 個護盾（最多 1 個），有護盾時棋子出現藍色外框。' },
  { id: 'puppet', name: '魁儡', active: false, desc: '國王被打掉時，選一顆護衛成為新國王（保留技能），一局一次。' },
  { id: 'phantom', name: '幻影', active: true, once: 'round', target: 'ownGuard', desc: '每輪一次：免費讓國王與一顆護衛換位。' },
  { id: 'rally', name: '號召', active: false, desc: '招募費用減半。' },
  { id: 'insight', name: '洞察', active: true, once: 'round', target: 'anySlot', desc: '每輪一次：免費窺探一個位置。' },
  { id: 'caution', name: '謹慎', active: false, desc: '抽牌階段多抽 1 張。' },
  { id: 'trick', name: '奸詐', active: false, desc: '每輪一次：被窺探或揭露時，自動給出相反的情報。' },
  { id: 'bomb', name: '自爆', active: true, once: 'game', target: 'anySlot', desc: '一局一次：犧牲國王，指定一個位置，命中的棋子同時被銷毀，任何效果都擋不住。' },
];
const SKILL = Object.fromEntries(SKILLS.map(s => [s.id, s]));

const AI_LEVELS = [
  { id: 'fool', name: '傻子' }, { id: 'dumb', name: '笨笨的' },
  { id: 'normal', name: '一般' }, { id: 'smart', name: '有點屌' },
  { id: 'crazy', name: '超扯' },
];
const TURN_TIMES = [[60, '60 秒'], [90, '90 秒'], [120, '120 秒'], [0, '不限時']];
const SEAT_NAMES = ['南', '西', '北', '東'];
const ALLY_COLORS = ['#e0a030', '#30b0a0', '#c060d0', '#6090e0', '#e06070', '#80b040'];
const VERSION = '擴充牌組版（v0.5.1，規則 v2.13）';
const NEWS = [
  { date: '2026-12-14', title: 'v0.5.1 暫停與思考時間', body: '新增暫停按鈕（右上角 ⏸；連線版只有房主能按）。每回合思考時間可選 60、90、120 秒或不限時，預設 90 秒：單機開局時選，連線版由房主在房間設定選。' },
  { date: '2026-12-14', title: 'v0.5 擴充牌組', body: '加入擴充牌組 17 種牌（懸賞、間諜、調查、繳械、限制、沉默、嘲諷、破壞、病毒、搶劫、稅收、離間、誘餌、亂序、情報、替換、保險庫）。單機版開局、連線版房間設定可以選「基本牌組」或「完整牌組」。新增 AI 難度「超扯」。' },
  { date: '2026-12-14', title: 'v0.4 連線版', body: '開放創建房間與加入房間：分享連結就能和朋友一起玩，4 人桌空位由 AI 補上。房主設定 AI 難度、顯示速度、國王技能。開局選國王限時 60 秒，全員準備才開始。玩家斷線時由 AI 代打，重新連上後交回。' },
  { date: '2026-12-14', title: 'v0.3.1 試玩回饋修正', body: '開局可自選國王位置；一人只能有一個盟友；中央一次只顯示一則訊息，至少 1 秒；可以出售手牌（買價 -1）；手牌多時不再擠到兩側。' },
  { date: '2026-12-13', title: '試玩版第二版', body: '套用規劃書 v2.6：基本牌組 15 種、10 種國王技能、商店、結盟、國王復活、4 級 AI、全新介面。尚未開放連線、擴充牌組與新手教學。' },
];
