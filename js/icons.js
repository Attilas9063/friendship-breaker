// 圖示與卡牌圖案佔位（之後換成正式美術）
const ICON = {
  cards: {
    shield: '🛡', double: '🎎', disguise: '🎭', curtain: '🌫', frame: '👉', counter: '↩', coin: '🪙',
    peek: '👁', reveal: '📢', swap: '🔄', recruit: '➕', steal: '🫳', truce: '🕊', scatter: '💫', wind: '🌬',
    bounty: '🎯', spy: '🕵', investigate: '🔍', disarm: '🚫', limit: '⛓', silence: '🤐', taunt: '😜',
    sabotage: '🔨', virus: '🦠', rob: '💰', tax: '🧾', divide: '✂', decoy: '🪆', shuffle: '🔀', intel: '📜',
    replace: '♻', vault: '🔐',
  },
  skills: { merchant: '💰', assassin: '🗡', tough: '🛡', puppet: '🎎', phantom: '👻', rally: '📯', insight: '🔮', caution: '🐢', trick: '🦊', bomb: '💥' },
  card(id) { return ICON.cards[id] || '🂠'; },
  skill(id) { return ICON.skills[id] || '✨'; },
  mark(r) { return { king: '👑', guard: '✖', blocked: '❓' }[r] || '?'; },
  coin: '💰', shop: '⚖', king: '👑', guard: '♟',
};
