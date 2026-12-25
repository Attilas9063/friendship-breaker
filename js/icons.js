// 圖示與卡牌圖案佔位（之後換成正式美術）
const ICON = {
  cards: {
    shield: '🛡️', double: '🎎', disguise: '🎭', curtain: '🕶️', frame: '👉', counter: '↩️', coin: '🪙',
    peek: '👀', reveal: '📢', swap: '🔄', steal: '🫳', truce: '🕊️', scatter: '💫', wind: '🌬️',
    bounty: '🎯', spy: '🕵', investigate: '🔍', disarm: '🚫', limit: '⛓️', silence: '🤐', taunt: '😜',
    sabotage: '🔨', virus: '🃏', rob: '💰', tax: '🧾', divide: '💔', decoy: '🪆', purify: '💧', release: '🔓', shuffle: '🔀', intel: '🗂️',
    replace: '♻️', resist: '✋', wanted: '📜', duel: '🤺', roulette: '☠️', grenade: '💣', bomber: '🧨', convert: '🧲',
  },
  skills: { merchant: '💰', assassin: '🗡', tough: '🛡️', puppet: '🎎', rally: '📯', insight: '🔮', caution: '🐢', trick: '🦊', tank: '🏰', charm: '💘', berserk: '🔥' },
  job(id) { return JOB[id] ? JOB[id].icon : ''; },
  card(id) { return ICON.cards[id] || '🂠'; },
  skill(id) { return ICON.skills[id] || '✨'; },
  mark(r) { return { king: '👑', guard: '✖', blocked: '❓' }[r] || '?'; },
  coin: '💰', shop: '⚖', king: '👑', guard: '♟',
};
