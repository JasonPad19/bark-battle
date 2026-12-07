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
  },
  ja: {
    langLabel: '日本語',
    subtitle: 'オンライン3D犬鳴きバトル — リアルな鳴き声で広場を制覇！',
    onboard1: '犬種と帽子を選択',
    onboard2: 'お手本を聴いてテスト',
    onboard3: '残り10秒は1.5倍フィーバー！',
    fighterName: 'プレイヤー名',
    dogGear: 'アクセサリー',
    chooseBreed: '犬種を選ぶ',
    hearBark: '🔊 お手本',
    micTitle: 'マイク＆鳴き声チェック',
    enableMic: '🎙 マイクON',
    micReady: '🎙 マイク準備完了',
    micPrompt: 'マイクをONにして犬種への一致度をチェックしよう！',
    createRoom: '対戦ルームを作成',
    orJoin: 'コードで参加 / 観戦する',
    joinBtn: '参加',
    soloBtn: '🤖 AI犬とソロ練習',
    scoring: 'ルール:',
    round: '時間:',
    series: '形式:',
    stage: '会場:',
    tapBark: 'タップ代鳴',
    readyBtn: '鳴く準備OK！',
    cancelReady: '準備解除',
    leaveBtn: '🚪 退出',
    rematchBtn: '同じ部屋で再戦',
    replayBestBark: '🔊 ベストボイス再生',
    copyBrag: '📋 戦績カードをコピー',
    barkNow: '吠えろ！',
    feverBanner: 'フィーバータイム！1.5倍パワー！'
  }
};

export const LANG_ORDER = ['en', 'zh', 'ja'];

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
