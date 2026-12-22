const LANG_STORAGE_KEY = 'bark_battle_lang_v1';

export const TRANSLATIONS = {
  en: {
    langLabel: 'EN',
    subtitle: 'Online 3D PvP — Bark like your dog, dominate the plaza!',
    onboard1: 'Pick Dog & Hat',
    onboard2: 'Hear & Test Bark',
    onboard3: 'Last 10s = 1.5x FEVER!',
    fighterName: 'Fighter Name',
    dogGear: 'Dog Hat / Gear',
    chooseBreed: 'Choose Your Dog Kind',
    hearBark: '🔊 Hear Bark',
    micTitle: 'Microphone & Bark Check',
    enableMic: '🎙 Enable Mic',
    micReady: '🎙 Mic Ready',
    micPrompt: 'Enable mic to test how closely your bark matches your breed.',
    createRoom: 'Create Online Battle Room',
    orJoin: 'OR JOIN / SPECTATE WITH CODE',
    joinBtn: 'Join',
    soloBtn: '🤖 Solo Warm-Up vs. AI Dog',
    scoring: 'Scoring:',
    round: 'Round:',
    series: 'Series:',
    stage: 'Stage:',
    tapBark: 'Tap-Bark',
    readyBtn: 'READY TO BARK!',
    cancelReady: 'Cancel Ready',
    leaveBtn: '🚪 Leave',
    rematchBtn: 'Rematch in Same Room',
    replayBestBark: '🔊 Replay My Best Bark',
    copyBrag: '📋 Copy Brag Card',
    barkNow: 'BARK NOW!',
    feverBanner: 'FEVER TIME! 1.5x BARK POWER!'
  },
  zh: {
    langLabel: '中文',
    subtitle: '在线 3D 狗叫对决 — 叫得越像狗，广场推条越猛！',
    onboard1: '选犬种与配饰',
    onboard2: '试听并测麦',
    onboard3: '最后10秒 1.5倍狂热！',
    fighterName: '斗犬昵称',
    dogGear: '狗狗装扮',
    chooseBreed: '选择你的犬种',
    hearBark: '🔊 听叫声',
    micTitle: '麦克风与相似度检测',
    enableMic: '🎙 开启麦克风',
    micReady: '🎙 麦克风就绪',
    micPrompt: '开启麦克风，测试你的叫声与所选犬种有多像！',
    createRoom: '创建在线对战房间',
    orJoin: '或输入房间码加入 / 观战',
    joinBtn: '加入',
    soloBtn: '🤖 单人热身对战 AI 犬',
    scoring: '计分:',
    round: '时长:',
    series: '赛制:',
    stage: '场地:',
    tapBark: '按键代叫',
    readyBtn: '准备开叫！',
    cancelReady: '取消准备',
    leaveBtn: '🚪 离开',
    rematchBtn: '同房再来一局',
    replayBestBark: '🔊 回放我最像的一声',
    copyBrag: '📋 复制战绩炫耀卡',
    barkNow: '开叫！',
    feverBanner: '狂热时间！1.5倍推条威力！'
  }
};

export const LANG_ORDER = ['en', 'zh'];

export function loadLang() {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved && TRANSLATIONS[saved]) return saved;
    }
  } catch {
    // Ignore
  }
  return 'en';
}

export function saveLang(lang) {
  const clean = TRANSLATIONS[lang] ? lang : 'en';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LANG_STORAGE_KEY, clean);
    }
  } catch {
    // Ignore
  }
  return clean;
}

export function tr(lang, key) {
  return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;
}
