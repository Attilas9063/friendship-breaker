// 卡牌與技能資料、價格、權重、常數（依規劃書 v2.6）
const C = {
  START_HAND: 3, DRAW: 2, START_COINS: 2, INCOME: 1, KILL_COIN: 1, KING_COIN: 2, KING_INCOME: 2, MERCHANT_BONUS: 1,
  ATTACKS: 2, START_PIECES: 5, MAX_PIECES: 10, REVIVE_COST: 10, ALLY_COST: 0, BREAK_COST: 0,
  SELL: true, UPGRADE: true, COMP_BLOCKED: false, // 可賣牌、有職業升級、沒掉棋子不補抽
  SKILLS: true, KING_SCORE: 0, FRESH: false, RAISE_MAX: 10, // FRESH：新棋子保護一輪；RAISE_MAX：祭司復活的棋子上限
  NO_COPY: ['coin', 'tax', 'rob'], CLERK: 2, SWAP_SKILL: 10, SELL_PIECE: 2, SELL_JOB: 3, // NO_COPY：工人不能複製的牌；CLERK：雇員每輪金幣
  RECRUIT: [[1, 4], [4, 6], [7, 8], [9, 10]], // 招募價格：棋子數（含國王）到幾顆為止、多少金幣
  // SKILLS：國王技能總開關（改 true 就全部加回來）；國王存活加分（舊版 1）
  TURN_TIME: 60, COIN_CARD: 5, // TURN_TIME：預設思考時間，開局可改（0＝不限時）
};

// color: blue 回應 / red 直接傷害他人（可以抵抗）/ yellow 影響他人但不直接傷害（不能抵抗）/ green 主動不影響他人 / black 特別強的牌（規劃書 v2.20 第 21 節）
// target: none 無目標 | ownGuard 自己的小兵 | anySlot 他人有棋子的位置 | handPlayer 有手牌的他人 | player 其他玩家 | slotNo 號位 | respond 只能回應
//         standGuard 替身的小兵 | duelPlayer 決鬥的對手| roulette 死亡輪盤 | grenade 手雷 | bomber 自殺客（另帶 own＝自己的小兵） | convertSlot 策反（2 顆以上的他人棋子）
// noShop：商店不賣（noSale 另外表示不能出售）；limit：商店每輪最多買幾張
const CARDS = [
  { id: 'shield', no: '101', name: '護盾', color: 'blue', price: 4, weight: 5, target: 'respond', desc: '被攻擊時打出，擋下這次攻擊。' },
  { id: 'disguise', no: '102', name: '偽裝', color: 'blue', price: 2, weight: 2, target: 'respond', desc: '被窺探或揭露時打出，讓對方得到相反的情報。' },
  { id: 'frame', no: '103', name: '嫁禍', color: 'blue', price: 3, weight: 2, target: 'respond', desc: '被攻擊時打出，把攻擊轉到你指定玩家的同號位，對方可以再擋；得分算原攻擊者的。' },
  { id: 'counter', no: '104', name: '反擊', color: 'blue', price: 2, weight: 2, target: 'respond', desc: '被攻擊後打出，免費攻擊攻擊者一次，對方可以擋。' },
  { id: 'double', no: '401', name: '替身', color: 'green', price: 4, weight: 2, target: 'standGuard', desc: '指定自己的一顆小兵：下次國王被命中時，國王和那顆小兵換位，這次攻擊無效（對方只會看到被「護盾」擋下）。' },
  { id: 'curtain', no: '402', name: '黑幕', color: 'green', price: 3, weight: 3, target: 'none', desc: '到你的下回合之前，所有人窺探你都只看到全黑，揭露也是所有人看到全黑。' },
  { id: 'coin', no: '403', name: '金幣', color: 'green', price: 0, weight: 3, target: 'none', noSale: true, noShop: true, desc: '獲得 5 金幣。' },
  { id: 'peek', no: '404', name: '窺探', color: 'green', price: 3, weight: 3, target: 'anySlot', desc: '偷看一個位置，只有你知道。' },
  { id: 'reveal', no: '301', name: '揭露', color: 'yellow', price: 3, weight: 2, target: 'anySlot', desc: '公開一個位置，所有人都看到。' },
  { id: 'swap', no: '405', name: '換位', color: 'green', price: 3, weight: 3, target: 'ownGuard', desc: '自己的國王與一顆小兵互換位置。' },
  { id: 'steal', no: '201', name: '奪取', color: 'red', price: 3, weight: 2, target: 'handPlayer', desc: '隨機拿走目標的一張手牌。' },
  { id: 'truce', no: '302', name: '停戰', color: 'yellow', price: 5, weight: 2, target: 'player', desc: '指定一人，到你的下回合之前，你們不能互相攻擊。只剩兩人決戰時不能用。' },
  { id: 'scatter', no: '202', name: '散射', color: 'red', price: 5, weight: 1, target: 'slotNo', desc: '攻擊所有對手的同一個號位，每人各自防禦。算 1 次攻擊。' },
  { id: 'wind', no: '303', name: '大風吹', color: 'yellow', price: 6, weight: 1, target: 'none', desc: '所有玩家把手上全部的牌，傳給順時針的下一個人。' },
  { id: 'resist', no: '105', name: '抵抗', color: 'blue', price: 4, weight: 2, target: 'respond', desc: '別人對你用紅色牌時打出，擋下這張牌。黃色牌、黑色牌和攻擊都不能擋。' },
  { id: 'purify', no: '106', name: '淨化', color: 'blue', price: 5, weight: 1, target: 'purify', desc: '消除自己所有的負面效果（繳械、限制、沉默）。在自己的回合使用；被別人用沉默時，可以直接打出擋下。' },
  { id: 'release', no: '107', name: '解除', color: 'blue', price: 5, weight: 1, target: 'release', desc: '在自己的回合使用：全場的通緝和嘲諷立刻取消。' },
  { id: 'bounty', no: '305', name: '懸賞', color: 'yellow', price: 2, weight: 1, target: 'bounty', desc: '自己輸入金額；第一個打掉目標任一顆棋子的人拿走賞金；到你的下回合還沒人拿就退還。' },
  { id: 'investigate', no: '308', name: '調查', color: 'yellow', price: 5, weight: 1, target: 'other', desc: '偷看目標的國王技能。' },
  { id: 'disarm', no: '203', name: '繳械', color: 'red', price: 5, weight: 1, target: 'other', desc: '目標的下一回合不能攻擊。' },
  { id: 'limit', no: '204', name: '限制', color: 'red', price: 5, weight: 1, target: 'other', desc: '目標的下一回合跳過抽牌階段（受擊補償照常）。' },
  { id: 'silence', no: '205', name: '沉默', color: 'red', price: 5, weight: 1, target: 'other', desc: '目標的下一回合不能使用功能牌。' },
  { id: 'taunt', no: '310', name: '嘲諷', color: 'yellow', price: 5, weight: 1, target: 'none', desc: '到你的下回合之前，其他人只能攻擊你（和通緝同時存在時，後打出的優先）。' },
  { id: 'wanted', no: '307', name: '通緝', color: 'yellow', price: 5, weight: 1, target: 'other', desc: '到你的下回合之前，其他人只能攻擊目標玩家（和嘲諷同時存在時，後打出的優先）。' },
  { id: 'sabotage', no: '206', name: '破壞', color: 'red', price: 5, weight: 1, target: 'handPlayer', desc: '目標從自己的手牌中選 2 張棄掉（不到 2 張就全棄）。' },
  { id: 'virus', no: '207', name: '洗牌', color: 'red', price: 3, weight: 1, target: 'handPlayer', desc: '目標棄掉全部手牌，再從公共牌區抽回同樣張數。' },
  { id: 'rob', no: '208', name: '搶劫', color: 'red', price: 6, weight: 1, target: 'other', noShop: true, desc: '拿走目標的全部金幣。商店不賣，只能抽到。' },
  { id: 'tax', no: '304', name: '稅收', color: 'yellow', price: 0, weight: 1, target: 'none', noShop: true, desc: '其他玩家每人給你 1 金幣。商店不賣；賣價＝玩家數 -1。' },
  { id: 'divide', no: '209', name: '離間', color: 'red', price: 5, weight: 1, target: 'allied', desc: '強制解除兩名其他玩家的盟約。' },
  { id: 'shuffle', no: '306', name: '亂序', color: 'yellow', price: 2, weight: 1, target: 'shufflePlayer', desc: '把目標的所有棋子隨機重新排列，大家對他的情報全部失效。' },
  { id: 'intel', no: '309', name: '情報', color: 'yellow', price: 5, weight: 1, target: 'handPlayer', desc: '觀看目標玩家的所有手牌。' },
  { id: 'decoy', no: '406', name: '誘餌', color: 'green', price: 3, weight: 1, target: 'decoyGuard', desc: '偷偷指定自己的一顆小兵：下次有棋子確定要被打掉時，改由這顆頂替倒下。' },
  { id: 'replace', no: '407', name: '替換', color: 'green', price: 2, weight: 2, target: 'none', desc: '丟掉任意張手牌，從公共牌區抽回同樣張數。' },
  // 黑色牌：特別強的牌。整副固定 total 張（不隨人數變多），不能擋、不能複製
  { id: 'duel', no: '001', name: '決鬥', color: 'black', price: 10, weight: 0, total: 2, target: 'duelPlayer', desc: '指定一名對手，兩人各骰一顆骰子，點數小的人失去一半棋子（奇數無條件進位，自己選掉哪幾顆；剩 1 顆就出局）；平手重骰。算 1 次攻擊，不能擋。' },
  { id: 'roulette', no: '002', name: '死亡輪盤', color: 'black', price: 10, weight: 0, total: 2, target: 'roulette', desc: '所有人各骰一顆骰子，點數比你小的人各失去一顆棋子（自己選），盟友也算。不能擋，不算攻擊次數，第一輪不能用。' },
  { id: 'grenade', no: '003', name: '手雷', color: 'black', price: 5, weight: 0, total: 2, limit: 1, target: 'grenade', desc: '丟出後，下次輪到你時爆炸：隨機一名玩家（包含自己和盟友）隨機失去一顆棋子，國王也會。算 1 次攻擊，不能擋。第一輪不能用；商店每輪限買 1 張。' },
  { id: 'bomber', no: '004', name: '自殺客', color: 'black', price: 8, weight: 0, total: 2, limit: 1, target: 'bomber', desc: '選自己的一顆小兵，和一名對手的一顆棋子同歸於盡，可以是國王。算 1 次攻擊，不能擋，坦克也擋不了。第一輪不能用；商店每輪限買 1 張。' },
];
const copyable = c => c.color !== 'black' && !C.NO_COPY.includes(c.id); // 工人可以複製：黑色牌、金幣、稅收、搶劫除外
const COLORS = { blue: '藍色', red: '紅色', yellow: '黃色', green: '綠色', black: '黑色' }; // 圖鑑、商店的排列順序
const COLOR_DESC = {
  blue: '防守用。別人對你行動時才能打出（淨化、解除在自己的回合用）。',
  red: '直接傷害別人。可以用「抵抗」擋；散射算攻擊，用「護盾」擋。',
  yellow: '會影響別人，但不直接傷害人。抵抗、法師、謹慎都不能擋。',
  green: '只影響自己，或偷看情報。',
  black: '特別強的牌。任何方法都不能擋，整副各只有 2 張。',
};
const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));

// 國王技能（都是國王存活時才有效）。active：有勾勾叉叉的主動技能；passive：只顯示說明
const SKILLS = [
  { id: 'merchant', name: '商人', active: false, desc: '每輪額外 +1 金幣；買牌價格 -1（最低 1）；賣牌價格 +1。' },
  { id: 'assassin', name: '刺客', active: false, desc: '每輪攻擊次數 +1。' },
  { id: 'tough', name: '堅韌', active: false, desc: '每輪國王自動獲得 1 個護盾（最多 1 個，不公開）。國王被打死時，公開兇手的國王位置給所有人看，直到他的國王移動。' },
  { id: 'puppet', name: '魁儡', active: true, once: 'round', desc: '每輪一次：國王選一種職業來當，效果立刻生效，到自己的下回合為止。' },
  { id: 'rally', name: '號召', active: false, desc: '每輪輪到自己時，自動招募一顆小兵（滿 10 顆就不再招募）。' },
  { id: 'insight', name: '洞察', active: true, once: 'round', target: 'handPlayer', desc: '每輪一次：看目標玩家的全部手牌。' },
  { id: 'caution', name: '謹慎', active: false, desc: '每輪一次：可以擋下一張對你使用的紅色牌，或擋下散射。對方只會看到「抵抗」或「護盾」，不會知道是謹慎。' },
  { id: 'trick', name: '狡詐', active: true, once: 'round', desc: '每輪一次：當成任一張紅色牌使用，搶劫除外（黃色牌不行）。' },
  { id: 'tank', name: '坦克', active: true, once: 'round', desc: '每輪一次：公開自己國王的位置，獲得 3 次護盾；到你的下回合之前，所有對你的攻擊都強制改打國王。' },
  { id: 'berserk', name: '戰鬥爽', active: true, desc: '在自己的回合棄掉一張紅色牌，換一次攻擊，次數不限。' },
];
const SKILL = Object.fromEntries(SKILLS.map(s => [s.id, s]));

// 升級棋子（規劃書第 21 節）：花錢把小兵升級成職業，價格＝5＋場上職業棋子數；不公開
const JOBS = [
  { id: 'shieldman', name: '盾兵', icon: '🛡️', brief: '每輪自動擋 1 次攻擊', skill: '護盾', desc: '每輪一次：自動幫自己任一顆棋子擋下一次攻擊。' },
  { id: 'warrior', name: '戰士', icon: '⚔️', brief: '每輪攻擊次數 +1', skill: '攻擊', desc: '每輪攻擊次數 +1。' },
  { id: 'priest', name: '祭司', icon: '😇', brief: '每輪復活 1 顆陣亡棋子', skill: '復活', active: true, desc: '每輪一次：按「復活」，從陣亡的棋子中選一顆免費復活（包含國王），保留原本的職業。' },
  { id: 'mage', name: '法師', icon: '🧙', brief: '每輪自動抵抗 1 張紅牌', skill: '抵抗', desc: '每輪一次：自動抵抗一張對你使用的紅色牌。' },
  { id: 'thief', name: '盜賊', icon: '🥷', brief: '每輪多抽 1 張牌', skill: '盜寶', desc: '每輪多抽 1 張牌。' },
  { id: 'clerk', name: '雇員', icon: '💼', brief: '每輪金幣 +2', skill: '賺錢', desc: '每輪金幣 +2。' },
  { id: 'worker', name: '工人', icon: '🔧', brief: '每輪複製 1 張手牌', skill: '複製', active: true, desc: '每輪一次：複製自己手上一張標有「可複製」的牌；複製品用完就消滅，不能出售。' },
];
const JOB = Object.fromEntries(JOBS.map(j => [j.id, j]));
C.UPGRADE_BASE = 5; C.BERSERK_MAX = Infinity; C.JOB_MAX = 2; C.TANK_SHIELDS = 3; C.ROUNDS_PER_PLAYER = 10; // 輪數上限＝開局人數 × 10，到了直接結束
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
const VERSION = 'v2.18';
const NEWS = [
  { date: '2026-12-25', title: 'v2.18', body: '鼓勵進攻：每輪固定收入從 2 金幣改成 1 金幣（國王活著照樣再 +2），打掉別人的小兵得 1 金幣、國王得 2 金幣。' },
  { date: '2026-12-25', title: 'v2.17', body: '新增兩張黑色牌：手雷（下次輪到你時隨機炸一個人，也可能炸到自己）和自殺客（用一顆小兵換對手一顆棋子）。卡牌編號重新排過。主選單多了「對局紀錄」，自動保留最近 10 場。' },
  { date: '2026-12-25', title: 'v2.16', body: '修正 AI 太容易把人當成在演戲：現在要比運氣明顯，才算是你的習慣。' },
  { date: '2026-12-25', title: 'v2.15', body: '「有點屌」和「超扯」會讀你的習慣：演過一次就不太信你，猜到你的招還會嗆聲，結算會寫「AI 對你的觀察」。連續玩（再來一局、同一個房間）會記得上一局的你，回主選單就忘。也學會先騙護盾再打國王、跟盟友集火、把盟友吸乾再翻臉。' },
  { date: '2026-12-25', title: 'v2.14', body: '「超扯」變強：打法是自己跟自己對打幾萬場練出來的，4 人和 8 人局、淘汰和生存各練一套。' },
  { date: '2026-12-25', title: 'v2.13', body: '停戰漲到 5 金幣；生存模式只剩兩人決戰時不能停戰和結盟。單機和房間的每個選項，選到哪個就在右邊顯示說明。' },
  { date: '2026-12-25', title: 'v2.12', body: 'AI 大改版：「一般」以上變聰明很多，會騙牌、會算划不划算、會挑時機背叛，還有 10 種個性（瘋狗、奸商、牆頭草、記仇仔、老狐狸、烏龜、樂子人、戲精、賭徒、尾刀狗），結算才揭曉。主選單可以查 AI 強度和 AI 個性。' },
  { date: '2026-12-25', title: 'v2.11', body: '對局中可以傳表情、對話和貼圖：按自己名字上方的 💬。每 3 秒一次，不想看可以在設定隱藏。' },
  { date: '2026-12-25', title: 'v2.10', body: '結算多了「本局統計」：稱號、每個人的數據、出牌次數，可以一鍵複製。絕交、結盟、決鬥、大風吹、死亡輪盤、國王倒下、出局有動畫。加入音效和背景音樂，可以在設定調整或按 🔊 關掉。' },
  { date: '2026-12-25', title: 'v2.9', body: '牌庫裡的護盾變少：每人份 7 張改成 5 張。商店照樣 4 金幣，想防守就花錢買。' },
  { date: '2026-12-25', title: 'v2.8', body: '紅色牌拆成紅、黃兩種：紅色直接傷害別人，可以抵抗；黃色只影響別人，不能抵抗。黃色有揭露、停戰、大風吹、稅收、懸賞、亂序、通緝、調查、情報、嘲諷。狡詐只能當紅色牌用；戰鬥爽只能棄紅色牌，但不再限制 3 次。' },
  { date: '2026-12-25', title: 'v2.7', body: '新手教學上線：一場約 3～5 分鐘的小對局，邊玩邊學。第一次打開遊戲會問要不要玩，隨時可以跳過。' },
  { date: '2026-12-25', title: 'v2.6', body: '單機遊玩可以選人數（4～8 人）。' },
  { date: '2026-12-25', title: 'v2.5', body: '單機遊玩改成一頁設定：模式、AI 難度、顯示速度、國王技能、思考時間，選好直接開始。' },
  { date: '2026-12-25', title: 'v2.4', body: '被決鬥打掉棋子不再補抽 1 張（死亡輪盤本來就不補抽）。' },
  { date: '2026-12-25', title: 'v2.3', body: '決鬥輸的人失去一半棋子，改成奇數無條件進位（5 顆掉 3 顆）；只剩 1 顆的人輸了會出局，也可以被選為對手。' },
  { date: '2026-12-25', title: 'v2.2', body: '新增黑色牌（特別強、不能擋、整副各只有 2 張，商店賣 10 金幣）。決鬥改成骰骰子，輸的人失去一半棋子。新增「死亡輪盤」：所有人骰骰子，比提出者小的各失去一顆棋子。' },
  { date: '2026-12-25', title: 'v2.1', body: '刪除「招募」卡牌，補小兵統一用「招募」按鈕（價格不變）。現在共 34 種牌。' },
  { date: '2026-12-25', title: 'v2.0', body: '快打版成為正式版，取代舊版 v0.8.1。規則和 v1.10 相同。' },
  { date: '2026-12-25', title: 'v1.10', body: '有新版時會自動更新；玩到一半不會打斷，結束後會提示。洗牌換圖示 🃏。' },
  { date: '2026-12-25', title: 'v1.9', body: '開局改成 2 金幣（第一回合領收入後是 6）。搶劫商店不賣，只能抽到。升級職業、賣掉小兵、升為國王會再確認一次。換掉黑幕、窺探、離間的圖示，其他線條圖示改成彩色。決鬥時，商店不賣的牌算 0。' },
  { date: '2026-12-25', title: 'v1.8', body: '大風吹、稅收、嘲諷任何方法都不能擋，謹慎也不行。' },
  { date: '2026-12-25', title: 'v1.7', body: '國王技能：魁儡改成國王每輪可以當任一種職業；洞察改成每輪看一人的全部手牌；謹慎改成每輪擋一張紅色牌（沒指定你的也能擋）；堅韌的國王被打死時，公開兇手的國王位置，直到他移動。新牌：淨化（消除繳械、限制、沉默）、解除（取消全場通緝和嘲諷）。誘餌改成替死，3 金幣；嘲諷 5 金幣；金幣牌改成 +5。工人可以複製紅色牌（稅收、搶劫除外）。被擋下的人會看到是哪種牌擋的。' },
  { date: '2026-12-25', title: 'v1.6', body: '桌面改成像麻將桌：每個人的棋子排成一排面朝中央，商店在正中間。手牌平放收攏，滑鼠或手指移到哪張就放大哪張；牌名在左上、編號在右上。中間的訊息框拿掉，看右上角。還沒輪到你時也能點棋子和對手看選項。棋子選單改成小格。' },
  { date: '2026-12-25', title: 'v1.5', body: '職業改成 7 種：盾兵、戰士、祭司、法師（自動抵抗）、盜賊（多抽 1 張）、雇員（金幣 +2）、工人（複製手牌）。可以花 10 金幣換國王技能（隨機 3 選 1），也可以賣掉小兵（2 金幣，有職業 3）。棋子上限 10 顆，招募價格依棋子數 4／6／8／10。國王每輪收入 +2。大風吹改成傳全部手牌，搶劫改成拿走全部金幣，滲透改名洗牌；護盾 4、散射 5、大風吹 6、搶劫 6。不再分基本和擴充牌組。棋子改成一排五顆，右上角直接顯示操作訊息。' },
  { date: '2026-12-25', title: 'v1.4', body: '商店也照顏色排列：藍、紅、綠。稅收改標「不販售」。' },
  { date: '2026-12-25', title: 'v1.3', body: '圖鑑照顏色排列：藍、紅、綠，同色照編號。' },
  { date: '2026-12-25', title: 'v1.2', body: '國王技能回來了（10 種）。牧師改名祭司：每輪自己選一顆陣亡的棋子免費復活，包含國王，滿 5 顆也能用。所有新棋子不再有保護。盜賊不能標金幣和稅收；免費牌在別人回合使用也會回到手上。資訊面板會即時更新，也可以手動更新。' },
  { date: '2026-12-24', title: 'v1.1', body: '結盟、絕交免費。停用國王技能（「調查」也跟著停用）。國王存活不再 +1 分：得分＝擊殺數＋存活棋子數，同分時有國王的人獲勝。刪除策反、魅惑。' },
  { date: '2026-12-24', title: 'v1.0', body: '由原版 v0.8.1 複製。被攻擊但沒掉棋子時不補抽；棋子最多 5 顆，招募只能補回空位。其他規則和原版相同。' },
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
