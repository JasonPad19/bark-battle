import './styles/main.css';
import { ARENAS } from '../shared/arenas.js';
import { BREEDS, BREED_LIST } from '../shared/breeds.js';
import { ACCESSORIES, ACCESSORY_LIST, CHEER_EMOJIS, EMOTES, EMOTE_LIST } from '../shared/cosmetics.js';
import { MATCH_MODES, MSG, ROOM_STATES } from '../shared/protocol.js';
import { RoomManager } from '../server/roomManager.js';
import { BarkAnalyzer } from './audio/barkAnalyzer.js';
import { soundFx } from './audio/soundFx.js';
import { LANG_ORDER, loadLang, saveLang, tr } from './i18n/translations.js';
import { GameClient } from './net/gameClient.js';
import { VoicePeer } from './net/voicePeer.js';
import { BarkArenaScene } from './scene/BarkArenaScene.js';
import {
  ACHIEVEMENTS,
  buildBragCardText,
  computeMatchSuperlatives,
  loadProfile,
  recordMatchOutcome,
  updateProfilePrefs
} from './state/profileStore.js';

const el = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const initialProfile = loadProfile();
const prefersReduced =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

const appState = {
  youId: null,
  role: 'player', // 'player' | 'spectator'
  room: null,
  profile: initialProfile,
  lang: loadLang(),
  selectedBreedId: BREEDS[initialProfile.favoriteBreed] ? initialProfile.favoriteBreed : 'pomeranian',
  selectedAccessoryId: ACCESSORIES[initialProfile.preferredAccessory]
    ? initialProfile.preferredAccessory
    : 'none',
  selectedMicId: null,
  micEnabled: false,
  micCalibrating: false,
  micMutedRemote: false,
  reducedMotion: Boolean(initialProfile.reducedMotion || prefersReduced),
  lastCountdown: null,
  lastRoomState: null,
  lastFeverActive: false,
  lastNearKoTickAt: 0,
  lastTapBarkAt: 0,
  recordedFinishMatchKey: null,
  calloutTimer: null,
  lastLobbyTelemetryAt: 0,
  lastFightTelemetryAt: 0,
  soloMode: false,
  soloDifficulty: 'brawler',
  soloManager: null,
  soloTickTimer: null,
  soloAiTimer: null
};

const arenaHost = el('arena-canvas-host');
const arena = new BarkArenaScene(arenaHost);
const analyzer = new BarkAnalyzer();
const client = new GameClient();
const voicePeer = new VoicePeer((signal) => client.sendRtcSignal(signal));

// Expose read-only inspection helper for verification
if (typeof window !== 'undefined') {
  window.__BARK_BATTLE_DEBUG__ = {
    getDogScreenPositions: () => arena.getDogScreenPositions(),
    getState: () => ({
      role: appState.role,
      soloMode: appState.soloMode,
      roomState: appState.room?.state || null,
      feverActive: Boolean(appState.room?.feverActive),
      arenaTheme: appState.room?.settings?.arenaTheme || 'plaza',
      lang: appState.lang
    })
  };
}

function announce(msg) {
  const sr = el('sr-announcer');
  if (sr) sr.textContent = msg;
}

function applyReducedMotion(enabled, persist = true) {
  appState.reducedMotion = Boolean(enabled);
  document.documentElement.classList.toggle('reduced-motion', appState.reducedMotion);
  arena.setReducedMotion(appState.reducedMotion);
  const btn = el('btn-reduced-motion');
  if (btn) {
    btn.setAttribute('aria-pressed', String(appState.reducedMotion));
    btn.textContent = appState.reducedMotion ? '♿ Reduced' : '♿ Motion';
  }
  if (persist) {
    appState.profile = updateProfilePrefs({ reducedMotion: appState.reducedMotion });
  }
}

function applyLanguage(lang) {
  appState.lang = saveLang(lang);
  const t = (key) => tr(appState.lang, key);
  const setText = (id, text) => {
    const node = el(id);
    if (node) node.textContent = text;
  };
  setText('btn-cycle-lang', `🌐 ${t('langLabel')}`);
  const sub = document.querySelector('.title-sub');
  if (sub) sub.textContent = t('subtitle');
  setText('btn-sample-bark', t('hearBark'));
  setText('btn-enable-mic', appState.micEnabled ? t('micReady') : t('enableMic'));
  setText('btn-create-room', t('createRoom'));
  setText('btn-join-room', t('joinBtn'));
  setText('btn-solo-practice', t('soloBtn'));
  setText('btn-leave-lobby', t('leaveBtn'));
  setText('btn-replay-best-bark', t('replayBestBark'));
  setText('btn-copy-brag', t('copyBrag'));
  setText('btn-rematch', t('rematchBtn'));
}

function updateRoundPips(room) {
  const isBo3 = room?.settings?.seriesType === 'bo3';
  const seriesPill = el('series-pill');
  const p1Pips = el('p1-round-pips');
  const p2Pips = el('p2-round-pips');
  if (!seriesPill || !p1Pips || !p2Pips) return;

  seriesPill.classList.toggle('hidden', !isBo3);
  if (!isBo3) {
    p1Pips.innerHTML = '';
    p2Pips.innerHTML = '';
    return;
  }

  seriesPill.textContent = `R${room.roundNumber || 1}/3`;
  const wins = room.roundWins || [0, 0];
  p1Pips.innerHTML = [0, 1]
    .map((i) => `<span class="round-pip left ${i < (wins[0] || 0) ? 'won' : ''}"></span>`)
    .join('');
  p2Pips.innerHTML = [0, 1]
    .map((i) => `<span class="round-pip right ${i < (wins[1] || 0) ? 'won' : ''}"></span>`)
    .join('');
}

function refreshUtilitySummary() {
  const p = appState.profile;
  el('util-wins-label').textContent = `${p.wins}W`;
}

function initComboStrips() {
  for (const stripId of ['p1-combo-strip', 'p2-combo-strip']) {
    const strip = el(stripId);
    strip.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const badge = document.createElement('div');
      badge.className = 'combo-badge';
      badge.textContent = '😤';
      strip.appendChild(badge);
    }
  }
}

function renderBreedAndAccessoryPickers() {
  const grid = el('breed-grid');
  const pillRow = el('lobby-breed-pills');
  const accGrid = el('accessory-grid');
  const lobbyAccRow = el('lobby-accessory-pills');

  grid.innerHTML = '';
  pillRow.innerHTML = '';
  accGrid.innerHTML = '';
  lobbyAccRow.innerHTML = '';

  for (const breed of BREED_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `breed-card-btn ${breed.id === appState.selectedBreedId ? 'selected' : ''}`;
    btn.innerHTML = `
      <span class="breed-card-name">${escapeHtml(breed.name)}</span>
      <span class="breed-card-sub">${escapeHtml(breed.jpName)} · ${escapeHtml(breed.cnName)}</span>
    `;
    btn.addEventListener('click', () => {
      soundFx.playClick();
      selectBreed(breed.id);
    });
    grid.appendChild(btn);

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `breed-pill-btn ${breed.id === appState.selectedBreedId ? 'selected' : ''}`;
    pill.textContent = breed.name;
    pill.addEventListener('click', () => {
      soundFx.playClick();
      selectBreed(breed.id);
    });
    pillRow.appendChild(pill);
  }

  for (const acc of ACCESSORY_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `acc-pill-btn ${acc.id === appState.selectedAccessoryId ? 'selected' : ''}`;
    btn.title = acc.name;
    btn.textContent = acc.id === 'none' ? 'None' : `${acc.emoji}`;
    btn.addEventListener('click', () => {
      soundFx.playClick();
      selectAccessory(acc.id);
    });
    accGrid.appendChild(btn);

    const lBtn = document.createElement('button');
    lBtn.type = 'button';
    lBtn.className = `breed-pill-btn ${acc.id === appState.selectedAccessoryId ? 'selected' : ''}`;
    lBtn.textContent = `${acc.emoji} ${acc.name}`;
    lBtn.addEventListener('click', () => {
      soundFx.playClick();
      selectAccessory(acc.id);
    });
    lobbyAccRow.appendChild(lBtn);
  }

  updateBreedHint();
}

function updateBreedHint() {
  const b = BREEDS[appState.selectedBreedId] || BREEDS.pomeranian;
  el('selected-breed-hint').textContent = `${b.tagline} — Tip: ${b.barkHint}`;
}

function selectBreed(breedId) {
  appState.selectedBreedId = breedId;
  appState.profile = updateProfilePrefs({ favoriteBreed: breedId });
  const mode = appState.room?.settings?.mode || MATCH_MODES.BREED_TARGET;
  analyzer.setTarget(breedId, mode);
  renderBreedAndAccessoryPickers();

  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.updatePlayer(appState.youId, { breedId });
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else if (appState.room && appState.role === 'player') {
    client.updatePlayer({ breedId });
  } else {
    arena.setDogBreed(0, breedId, appState.selectedAccessoryId);
  }
}

function selectAccessory(accessoryId) {
  appState.selectedAccessoryId = accessoryId;
  appState.profile = updateProfilePrefs({ preferredAccessory: accessoryId });
  renderBreedAndAccessoryPickers();

  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.updatePlayer(appState.youId, { accessoryId });
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else if (appState.room && appState.role === 'player') {
    client.updatePlayer({ accessoryId });
  } else {
    arena.setDogBreed(0, appState.selectedBreedId, accessoryId);
  }
}

function renderEmoteAndCheerBars() {
  for (const barId of ['lobby-emote-bar', 'battle-emote-bar', 'result-emote-bar']) {
    const bar = el(barId);
    bar.innerHTML = '';
    for (const em of EMOTE_LIST) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'emote-btn';
      btn.title = `${em.label} (Key ${em.key})`;
      btn.textContent = barId === 'battle-emote-bar' ? `${em.emoji}` : `${em.emoji} ${em.label}`;
      btn.addEventListener('click', () => triggerLocalEmote(em.id));
      bar.appendChild(btn);
    }
  }

  for (const rowId of ['spectator-cheer-row', 'lobby-cheer-row']) {
    const row = el(rowId);
    row.innerHTML = '';
    for (const emoji of CHEER_EMOJIS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cheer-btn';
      btn.textContent = emoji;
      btn.addEventListener('click', () => {
        if (appState.soloMode) {
          spawnCheerFloat('You', emoji);
          soundFx.playCheerPop();
        } else {
          client.sendCheer(emoji);
        }
      });
      row.appendChild(btn);
    }
  }
}

function triggerLocalEmote(emoteId) {
  const em = EMOTES[emoteId];
  if (!em) return;
  if (appState.role === 'spectator') return;

  if (appState.soloMode || !appState.room) {
    const you = appState.room?.players?.find((p) => p.id === appState.youId);
    const slot = you ? you.slot : 0;
    handleEmoteEvent({ slot, emoteId: em.id, emoji: em.emoji, label: em.label, anim: em.anim });
    return;
  }

  client.sendEmote(emoteId);
}

function handleEmoteEvent(evt) {
  const em = EMOTES[evt.emoteId] || evt;
  arena.triggerEmote(evt.slot, em.anim || 'laugh');
  soundFx.playEmote(evt.emoteId, evt.slot);

  const pos = arena.getDogScreenPositions();
  const anchor = evt.slot === 0 ? pos.left : pos.right;
  const xPct = anchor ? Math.max(16, Math.min(84, anchor.x * 100)) : evt.slot === 0 ? 28 : 72;
  const yPct = anchor ? Math.max(20, Math.min(62, anchor.y * 100 - 4)) : 42;

  const host = el('emote-bubbles');
  const bubble = document.createElement('div');
  bubble.className = 'dog-speech-bubble';
  bubble.textContent = `${em.emoji} ${em.label}`;
  bubble.style.left = `${xPct}%`;
  bubble.style.top = `${yPct}%`;
  host.appendChild(bubble);
  setTimeout(() => bubble.remove(), 1450);
}

function spawnCheerFloat(name, emoji) {
  const rail = el('cheer-rail');
  const item = document.createElement('div');
  item.className = 'cheer-float';
  item.textContent = `${emoji} ${name}`;
  item.style.left = `${16 + Math.random() * 68}%`;
  rail.appendChild(item);
  setTimeout(() => item.remove(), 1650);
}

async function populateMicDevices() {
  try {
    const devices = await analyzer.getAudioInputDevices();
    const sel = el('select-mic-device');
    if (!devices || devices.length <= 1) {
      sel.classList.add('hidden');
      return;
    }
    sel.innerHTML = '';
    for (const d of devices) {
      const opt = document.createElement('option');
      opt.value = d.deviceId;
      opt.textContent = d.label || `Microphone ${sel.length + 1}`;
      if (d.deviceId === appState.selectedMicId) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.classList.remove('hidden');
  } catch {
    // Ignore enumeration error
  }
}

function setActionButtonsBusy(busy, label = null) {
  const ids = [
    'btn-enable-mic',
    'btn-create-room',
    'btn-join-room',
    'btn-solo-practice',
    'btn-ready-toggle'
  ];
  for (const id of ids) {
    const btn = el(id);
    if (btn) btn.disabled = busy;
  }
  if (label) el('lobby-mic-status').textContent = label;
}

async function ensureMicEnabled(deviceId = appState.selectedMicId) {
  if (appState.micCalibrating) return false;
  appState.micCalibrating = true;
  setActionButtonsBusy(true, 'Calibrating room noise... stay quiet for 0.6s!');

  try {
    soundFx.ensureContext();
    soundFx.startBgm(appState.room?.state === ROOM_STATES.FIGHTING ? 'battle' : 'lobby');
    const stream = await analyzer.enableMicrophone(deviceId);
    appState.micEnabled = true;
    appState.selectedMicId = deviceId;
    voicePeer.setLocalStream(stream);
    await populateMicDevices();
    el('btn-enable-mic').textContent = '🎙 Mic Ready';
    el('btn-lobby-mic').textContent = '🎙 Mic Active';
    el('lobby-mic-status').textContent = 'Mic active! Bark now to preview your breed similarity.';
    return true;
  } catch (err) {
    el('lobby-mic-status').textContent = `Mic unavailable (${err?.message || 'Permission denied'}). Tap-to-Bark available in Solo or Tap-Enabled rooms.`;
    return false;
  } finally {
    appState.micCalibrating = false;
    setActionButtonsBusy(false);
  }
}

function showError(msg) {
  const banner = el('entry-error');
  banner.textContent = msg;
  banner.classList.remove('hidden');
  announce(msg);
  setTimeout(() => banner.classList.add('hidden'), 5000);
}

function showCenterCallout(text) {
  const callout = el('center-callout');
  callout.textContent = text;
  callout.classList.remove('hidden');
  clearTimeout(appState.calloutTimer);
  appState.calloutTimer = setTimeout(() => callout.classList.add('hidden'), 1100);
}

function popCenterKanji(label = '叫！') {
  const kanji = el('center-kanji');
  kanji.textContent = label;
  kanji.classList.remove('pop');
  void kanji.offsetWidth;
  kanji.classList.add('pop');
  setTimeout(() => kanji.classList.remove('pop'), 180);
}

function spawnFloatingPopup(slot, text, isCrit = false) {
  const host = el('floating-popups');
  const node = document.createElement('div');
  node.className = `bark-hit-popup ${isCrit ? 'crit' : ''}`;
  node.textContent = text;

  const pos = arena.getDogScreenPositions();
  const anchor = slot === 0 ? pos.left : pos.right;
  const basePct = anchor ? anchor.x * 100 : slot === 0 ? 27 : 73;
  const clampedX = Math.max(22, Math.min(78, basePct + (Math.random() - 0.5) * 6));
  const yPct = Math.max(28, Math.min(60, (anchor ? anchor.y * 100 : 48) - 4));

  node.style.left = `${clampedX}%`;
  node.style.top = `${yPct}%`;
  host.appendChild(node);
  setTimeout(() => node.remove(), 960);
}

function updateComboStrip(stripId, comboCount) {
  const children = el(stripId).children;
  for (let i = 0; i < children.length; i++) {
    children[i].classList.toggle('active', i < comboCount);
  }
}

function updatePitchBadge(slot, direction, volume = 0) {
  const badge = el(slot === 0 ? 'p1-pitch-badge' : 'p2-pitch-badge');
  if (!badge) return;
  if (volume < 0.08) {
    badge.textContent = '';
    return;
  }
  if (direction === 'low') badge.textContent = '↑ Higher';
  else if (direction === 'high') badge.textContent = '↓ Deeper';
  else badge.textContent = '✓ Pitch';
}

function updateTelemetryCard(slot, { similarityPct, pitchFit, toneFit, authPct, hint, pitchDirection, volume }) {
  const prefix = slot === 0 ? 'p1' : 'p2';
  el(`${prefix}-tel-score`).textContent = `${similarityPct}% FIT`;
  el(`${prefix}-bar-pitch`).style.width = `${Math.round(pitchFit * 100)}%`;
  el(`${prefix}-bar-tone`).style.width = `${Math.round(toneFit * 100)}%`;
  el(`${prefix}-bar-auth`).style.width = `${authPct}%`;
  if (hint) el(`${prefix}-tel-hint`).textContent = hint;
  if (typeof pitchDirection === 'string') {
    updatePitchBadge(slot, pitchDirection, volume ?? 0.5);
  }
}

function playSamplePreview() {
  soundFx.ensureContext();
  const you = appState.room?.players?.find((p) => p.id === appState.youId);
  const slot = you ? you.slot : 0;
  soundFx.playBreedSample(appState.selectedBreedId, slot);
  arena.triggerBark(slot, { jawOpen: 0.9, similarity: 0.9, isBurst: true });
}

function returnToEntryUI() {
  appState.room = null;
  appState.role = 'player';
  appState.soloMode = false;
  appState.lastRoomState = null;
  appState.lastCountdown = null;
  appState.lastFeverActive = false;
  stopSoloTimers();
  voicePeer.resetPeer();

  arena.resetToIdle();
  arena.setArenaTheme('plaza');
  arena.setDogBreed(0, appState.selectedBreedId, appState.selectedAccessoryId);
  arena.setDogBreed(1, appState.selectedBreedId === 'shiba' ? 'pomeranian' : 'shiba', 'none');
  soundFx.setBgmMode('lobby');
  updateRoundPips(null);

  el('arena-vignette').classList.remove('fever');
  el('rematch-status-pill').textContent = '';
  el('entry-screen').classList.remove('hidden');
  el('room-lobby-screen').classList.add('hidden');
  el('battle-hud').classList.add('hidden');
  el('center-burst').classList.add('hidden');
  el('fight-footer').classList.add('hidden');
  el('result-screen').classList.add('hidden');
}

function syncRoomUI(room) {
  if (!room) {
    returnToEntryUI();
    return;
  }

  appState.room = room;
  const p1 = room.players.find((p) => p.slot === 0);
  const p2 = room.players.find((p) => p.slot === 1);
  const you = room.players.find((p) => p.id === appState.youId);
  const isSpec = !you && room.spectators?.some((s) => s.id === appState.youId);
  appState.role = isSpec ? 'spectator' : 'player';

  if (you) {
    appState.selectedBreedId = you.breedId;
    appState.selectedAccessoryId = you.accessoryId || 'none';
    analyzer.setTarget(you.breedId, room.settings.mode);
    renderBreedAndAccessoryPickers();
    voicePeer.setOpponentSlot(you.slot === 0 ? 1 : 0);
  }

  const themeId = room.settings?.arenaTheme || 'plaza';
  arena.setArenaTheme(ARENAS[themeId] ? themeId : 'plaza');

  if (p1 && (arena.dogBreeds[0] !== p1.breedId || arena.dogAccessories[0] !== (p1.accessoryId || 'none'))) {
    arena.setDogBreed(0, p1.breedId, p1.accessoryId || 'none');
  }
  if (p2 && (arena.dogBreeds[1] !== p2.breedId || arena.dogAccessories[1] !== (p2.accessoryId || 'none'))) {
    arena.setDogBreed(1, p2.breedId, p2.accessoryId || 'none');
  }

  el('entry-screen').classList.add('hidden');
  const inLobby = room.state === ROOM_STATES.LOBBY;
  const inCountdown = room.state === ROOM_STATES.COUNTDOWN;
  const inFight = room.state === ROOM_STATES.FIGHTING;
  const inRoundOver = room.state === ROOM_STATES.ROUND_OVER;
  const inResult = room.state === ROOM_STATES.FINISHED;

  el('room-lobby-screen').classList.toggle('hidden', !inLobby);
  el('battle-hud').classList.toggle('hidden', inLobby);
  el('center-burst').classList.toggle('hidden', !inCountdown && !inFight && !inRoundOver);
  el('fight-footer').classList.toggle('hidden', !inFight);
  el('result-screen').classList.toggle('hidden', !inResult);

  // Lobby updates
  el('lobby-room-code').textContent = room.code;
  el('lobby-spectator-pill').textContent = `👁 ${room.spectatorCount || 0}`;
  el('select-match-mode').value = room.settings.mode;
  el('select-series-type').value = room.settings.seriesType || 'bo1';
  el('select-arena-theme').value = ARENAS[themeId] ? themeId : 'plaza';
  el('select-round-seconds').value = String(room.settings.roundSeconds);
  el('chk-allow-tap-bark').checked = Boolean(room.settings.allowTapBark);

  const isHost = Boolean(you && (you.isHost || room.hostId === you.id || appState.soloMode));
  el('select-match-mode').disabled = !isHost;
  el('select-series-type').disabled = !isHost;
  el('select-arena-theme').disabled = !isHost;
  el('select-round-seconds').disabled = !isHost;
  el('chk-allow-tap-bark').disabled = !isHost;

  const p1Acc = ACCESSORIES[p1?.accessoryId || 'none'];
  const p2Acc = ACCESSORIES[p2?.accessoryId || 'none'];
  el('slot0-name').textContent = p1
    ? `${p1.name}${p1.id === appState.youId ? ' (You)' : ''}${p1.isHost ? ' ★' : ''}`
    : 'Waiting...';
  el('slot0-breed').textContent = p1
    ? `${BREEDS[p1.breedId].name} (${BREEDS[p1.breedId].cnName}) ${p1Acc && p1Acc.id !== 'none' ? p1Acc.emoji : ''}`
    : '--';
  el('slot0-ready').textContent = p1 ? (p1.connected === false ? 'Reconnecting...' : p1.ready ? 'READY!' : 'Not Ready') : 'Waiting';
  el('slot0-ready').classList.toggle('ready', Boolean(p1?.ready));

  el('slot1-name').textContent = p2
    ? `${p2.name}${p2.id === appState.youId ? ' (You)' : ''}${p2.isHost ? ' ★' : ''}`
    : 'Waiting for Opponent...';
  el('slot1-breed').textContent = p2
    ? `${BREEDS[p2.breedId].name} (${BREEDS[p2.breedId].cnName}) ${p2Acc && p2Acc.id !== 'none' ? p2Acc.emoji : ''}`
    : 'Share code to invite!';
  el('slot1-ready').textContent = p2 ? (p2.connected === false ? 'Reconnecting...' : p2.ready ? 'READY!' : 'Not Ready') : 'Waiting';
  el('slot1-ready').classList.toggle('ready', Boolean(p2?.ready));

  el('lobby-customizers').classList.toggle('hidden', isSpec || room.settings.mode === MATCH_MODES.ROULETTE);
  el('lobby-spectator-cheer-bar').classList.toggle('hidden', !isSpec);
  el('btn-ready-toggle').classList.toggle('hidden', isSpec);
  if (you) {
    el('btn-ready-toggle').textContent = you.ready ? tr(appState.lang, 'cancelReady') : tr(appState.lang, 'readyBtn');
  }

  // Top Battle HUD
  el('hud-p1-name').textContent = p1 ? p1.name : 'Left Dog';
  el('hud-p1-breed').textContent = p1 ? BREEDS[p1.breedId].name : '--';
  el('hud-p2-name').textContent = p2 ? p2.name : 'Right Dog';
  el('hud-p2-breed').textContent = p2 ? BREEDS[p2.breedId].name : '--';
  updateRoundPips(room);

  const bal = Math.max(0, Math.min(100, room.balance));
  el('tug-left-fill').style.width = `${bal}%`;
  el('tug-right-fill').style.width = `${100 - bal}%`;
  el('tug-needle').style.left = `${bal}%`;
  el('tug-bar').setAttribute('aria-valuenow', String(Math.round(bal)));
  const danger = inFight && (bal >= 78 || bal <= 22);
  el('tug-bar').classList.toggle('danger', danger);
  if (danger && Date.now() - appState.lastNearKoTickAt >= 680) {
    appState.lastNearKoTickAt = Date.now();
    soundFx.playNearKoTick();
  }

  const timerEl = el('round-timer');
  timerEl.textContent = inCountdown ? String(room.countdownRemaining) : String(room.remainingSeconds);
  timerEl.classList.toggle('urgent', inFight && room.remainingSeconds <= 5);

  // Fever Time FX
  const feverOn = Boolean(inFight && room.feverActive);
  el('fever-pill').classList.toggle('hidden', !feverOn);
  el('arena-vignette').classList.toggle('fever', feverOn);
  if (feverOn && !appState.lastFeverActive) {
    arena.setFeverMode(true);
    soundFx.playFeverHorn();
    soundFx.setBgmMode('fever');
    popCenterKanji('🔥叫！');
    showCenterCallout(tr(appState.lang, 'feverBanner'));
    announce('Fever Time! Final 10 seconds at 1.5x bark power!');
  } else if (!feverOn && appState.lastFeverActive) {
    arena.setFeverMode(false);
  }
  appState.lastFeverActive = feverOn;

  updateComboStrip('p1-combo-strip', p1?.stats?.combo || 0);
  updateComboStrip('p2-combo-strip', p2?.stats?.combo || 0);

  el('p1-tel-title').textContent = p1?.id === appState.youId ? 'YOU (L)' : `${p1?.name || 'LEFT'}`;
  el('p2-tel-title').textContent = p2?.id === appState.youId ? 'YOU (R)' : `${p2?.name || 'RIGHT'}`;
  el('fight-mode-pill').textContent =
    room.settings.mode === MATCH_MODES.ROULETTE
      ? 'Breed Roulette'
      : room.settings.mode === MATCH_MODES.FREESTYLE
        ? 'Freestyle'
        : 'Target Breed';

  // Role-specific fight footer controls
  el('battle-emote-bar').classList.toggle('hidden', isSpec);
  el('spectator-bar').classList.toggle('hidden', !isSpec);
  const tapVisible = !isSpec && (room.settings.allowTapBark || !appState.micEnabled);
  el('btn-tap-bark').classList.toggle('hidden', !tapVisible);

  // State transitions
  if (inCountdown && appState.lastRoomState === ROOM_STATES.LOBBY) {
    analyzer.resetBestBarkClip();
  }

  if (inCountdown && appState.lastCountdown !== room.countdownRemaining) {
    appState.lastCountdown = room.countdownRemaining;
    appState.recordedFinishMatchKey = null;
    popCenterKanji(String(room.countdownRemaining));
    soundFx.playCountdownTick(room.countdownRemaining);
    announce(`Starting in ${room.countdownRemaining}`);
  }

  if (inFight && appState.lastRoomState !== ROOM_STATES.FIGHTING) {
    appState.lastCountdown = null;
    appState.recordedFinishMatchKey = null;
    if ((room.roundNumber || 1) === 1 && appState.lastRoomState === ROOM_STATES.LOBBY) {
      analyzer.resetBestBarkClip();
    }
    arena.resetToIdle();
    soundFx.setBgmMode(feverOn ? 'fever' : 'battle');
    popCenterKanji('叫！');
    showCenterCallout(tr(appState.lang, 'barkNow'));
    soundFx.playCountdownTick(0);
    announce('Battle started! Bark now!');
    if (!appState.soloMode && you?.slot === 0 && appState.micEnabled) {
      voicePeer.initiateCall();
    }
  }

  if (inRoundOver && appState.lastRoomState !== ROOM_STATES.ROUND_OVER) {
    const rw = room.players.find((p) => p.slot === room.roundWinnerSlot);
    const msg = rw
      ? `ROUND ${room.roundNumber || 1}: ${rw.name} WINS! Next round in 3s...`
      : `ROUND ${room.roundNumber || 1} DRAW! Next round in 3s...`;
    popCenterKanji('勝！');
    showCenterCallout(msg);
    soundFx.playVictory(Boolean(you && rw && you.id === rw.id));
    announce(msg);
  }

  if (inLobby && appState.lastRoomState !== ROOM_STATES.LOBBY) {
    arena.resetToIdle();
    soundFx.setBgmMode('lobby');
  }

  if (inResult && appState.lastRoomState !== ROOM_STATES.FINISHED) {
    soundFx.setBgmMode('lobby');
    renderResultScreen(room);
  }

  const votes = room.rematchVotes || [];
  const rematchPill = el('rematch-status-pill');
  if (rematchPill) {
    if (!inResult || votes.length === 0) {
      rematchPill.textContent = '';
    } else if (you && votes.includes(you.id)) {
      rematchPill.textContent = `Rematch requested (${votes.length}/2) — Waiting for opponent...`;
    } else {
      rematchPill.textContent = `Opponent wants a rematch! (${votes.length}/2)`;
    }
  }

  appState.lastRoomState = room.state;
}

function renderResultScreen(room) {
  const p1 = room.players.find((p) => p.slot === 0);
  const p2 = room.players.find((p) => p.slot === 1);
  const you = room.players.find((p) => p.id === appState.youId);

  arena.setMatchOutcome(room.winnerSlot);

  const winner = room.players.find((p) => p.slot === room.winnerSlot);
  const youWon = Boolean(you && winner && you.id === winner.id);
  soundFx.playVictory(you ? youWon : room.winnerSlot !== -1);

  if (room.winnerSlot === -1 || !winner) {
    el('result-badge').textContent = 'DRAW!';
    el('result-headline').textContent = 'Deadlocked Barking Duel!';
  } else {
    el('result-badge').textContent =
      room.winReason === 'KO' ? 'K.O. ALPHA BARK!' : youWon ? 'VICTORY!' : you ? 'DEFEAT!' : 'MATCH COMPLETE!';
    el('result-headline').textContent = `${winner.name} (${BREEDS[winner.breedId].name}) Wins!`;
  }

  el('result-subline').textContent =
    room.winReason === 'KO'
      ? 'Overwhelming breed-accurate barking pushed the bar to total domination!'
      : `Final Plaza Dominance: ${room.balance}% Left vs ${Math.round((100 - room.balance) * 10) / 10}% Right`;

  // Persist profile progression & unlock milestones once per finished round
  const matchKey = `${room.code}_${room.winnerSlot}_${p1?.stats?.totalPower}_${p2?.stats?.totalPower}`;
  const unlocksBanner = el('result-unlocks');
  unlocksBanner.classList.add('hidden');
  if (you && appState.recordedFinishMatchKey !== matchKey) {
    appState.recordedFinishMatchKey = matchKey;
    const { profile, newlyUnlocked } = recordMatchOutcome({
      won: youWon,
      isKo: room.winReason === 'KO',
      breedId: you.breedId,
      bestBarkSimilarity: you.stats.bestBarkSimilarity,
      maxCombo: you.stats.maxCombo || 0,
      reachedFever: Boolean(room.everReachedFever)
    });
    appState.profile = profile;
    refreshUtilitySummary();
    if (newlyUnlocked.length > 0) {
      unlocksBanner.textContent = `🏅 Unlocked: ${newlyUnlocked
        .map((a) => `${a.emoji} ${a.title}`)
        .join(' · ')}`;
      unlocksBanner.classList.remove('hidden');
    }
  }

  // Superlatives
  const supRow = el('result-superlatives');
  supRow.innerHTML = '';
  for (const award of computeMatchSuperlatives(room)) {
    const chip = document.createElement('span');
    chip.className = 'superlative-chip';
    chip.textContent = `${award.emoji} ${award.title}: ${award.detail}`;
    supRow.appendChild(chip);
  }

  // Safe escaped player stat cards
  for (const [idx, p] of [[0, p1], [1, p2]]) {
    const card = el(`result-card-${idx}`);
    if (!p) {
      card.innerHTML = '<strong>Empty Slot</strong>';
      continue;
    }
    const isWin = p.slot === room.winnerSlot;
    card.classList.toggle('winner', isWin);
    const bestBreedName = BREEDS[p.stats.bestMatchedBreedId]?.name || BREEDS[p.breedId].name;
    const acc = ACCESSORIES[p.accessoryId || 'none'];
    const accTag = acc && acc.id !== 'none' ? ` ${acc.emoji}` : '';

    card.innerHTML = `
      <div style="font-weight:800;font-size:1.02rem;margin-bottom:4px">
        ${isWin ? '👑 ' : ''}${escapeHtml(p.name)}${accTag} · ${escapeHtml(BREEDS[p.breedId].name)}
      </div>
      <div style="font-size:0.82rem;line-height:1.55;font-weight:700;color:#4a2c1c;font-variant-numeric:tabular-nums">
        Avg Dog Similarity: <strong>${p.stats.avgSimilarity}%</strong><br/>
        Best Single Bark: <strong>${p.stats.bestBarkSimilarity}%</strong> (${escapeHtml(bestBreedName)})<br/>
        Crisp Bark Bursts: <strong>${p.stats.barkCount}</strong> · Power: <strong>${p.stats.totalPower}</strong>
      </div>
    `;
  }

  const bestClip = analyzer.getBestBarkClip();
  el('btn-replay-best-bark').classList.toggle('hidden', !bestClip);
  el('btn-rematch').classList.toggle('hidden', appState.role === 'spectator');
  announce(el('result-headline').textContent);
}

function sendTapBarkBurst() {
  if (!appState.room || appState.room.state !== ROOM_STATES.FIGHTING) return;
  if (appState.role === 'spectator') return;
  if (!appState.room.settings.allowTapBark && appState.micEnabled) return;

  const now = Date.now();
  if (now - appState.lastTapBarkAt < 250) return;
  appState.lastTapBarkAt = now;

  const bId = appState.selectedBreedId;
  const sim = 0.72 + Math.random() * 0.14;
  const you = appState.room.players.find((p) => p.id === appState.youId);
  const slot = you ? you.slot : 0;

  soundFx.playBreedSample(bId, slot);
  arena.triggerBark(slot, { jawOpen: 0.9, similarity: sim, isBurst: true });
  spawnFloatingPopup(slot, `${Math.round(sim * 100)}% ${BREEDS[bId].name.toUpperCase()}!`, false);

  const payload = {
    volume: 0.72,
    jawOpen: 0.88,
    authenticity: 0.82,
    breedSimilarity: sim,
    matchedBreedId: bId,
    f0Hz: BREEDS[bId].acousticProfile.f0Target,
    durationMs: BREEDS[bId].acousticProfile.durationTarget,
    isBarkBurst: true,
    hint: `Tap-bark (${BREEDS[bId].name})`
  };

  updateTelemetryCard(slot, {
    similarityPct: Math.round(sim * 100),
    pitchFit: sim,
    toneFit: 0.82,
    authPct: 82,
    hint: payload.hint,
    pitchDirection: 'ok',
    volume: 0.72
  });

  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.processBarkTelemetry(appState.youId, payload, now);
    if (res) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.sendBarkTelemetry(payload);
  }
}

// ==================== SOLO WARM-UP VS. AI DOG ====================
const SOLO_AI_PRESETS = {
  chill: { intervalMs: 1900, minSim: 0.52, maxSim: 0.68, minAuth: 0.62 },
  brawler: { intervalMs: 1400, minSim: 0.64, maxSim: 0.84, minAuth: 0.72 },
  alpha: { intervalMs: 950, minSim: 0.76, maxSim: 0.93, minAuth: 0.82 }
};

function stopSoloTimers() {
  clearInterval(appState.soloTickTimer);
  clearInterval(appState.soloAiTimer);
  appState.soloTickTimer = null;
  appState.soloAiTimer = null;
}

function startSoloPractice({ micFallback = false } = {}) {
  stopSoloTimers();
  appState.soloMode = true;
  appState.role = 'player';
  const difficultyId = el('select-solo-difficulty')?.value || appState.soloDifficulty || 'brawler';
  appState.soloDifficulty = SOLO_AI_PRESETS[difficultyId] ? difficultyId : 'brawler';
  const aiPreset = SOLO_AI_PRESETS[appState.soloDifficulty];

  const mgr = new RoomManager();
  appState.soloManager = mgr;
  appState.youId = 'solo_you';

  const name = el('input-player-name').value.trim() || 'Player 1';
  const aiBreed = appState.selectedBreedId === 'shiba' ? 'pomeranian' : 'shiba';
  const aiAcc = aiBreed === 'pomeranian' ? 'wizard' : 'bandana';

  const room = mgr.createRoom('solo_you', {
    name,
    breedId: appState.selectedBreedId,
    accessoryId: appState.selectedAccessoryId
  });
  if (micFallback) {
    mgr.setSettings('solo_you', { allowTapBark: true });
  }
  mgr.joinRoom('solo_ai', room.code, {
    name: `AI ${BREEDS[aiBreed].name}`,
    breedId: aiBreed,
    accessoryId: aiAcc
  });
  mgr.setReady('solo_ai', true);

  syncRoomUI(mgr.serializeRoom(room));
  soundFx.setBgmMode('lobby');
  el('room-notice').textContent = micFallback
    ? `Mic unavailable — Tap-to-Bark enabled (${appState.soloDifficulty.toUpperCase()} AI)!`
    : `Solo Warm-Up (${appState.soloDifficulty.toUpperCase()} AI): Click "READY TO BARK!" to spar.`;

  appState.soloTickTimer = setInterval(() => {
    if (!appState.soloMode || !appState.soloManager) return;
    const { stateUpdates } = appState.soloManager.tick(Date.now());
    for (const r of stateUpdates) {
      syncRoomUI(appState.soloManager.serializeRoom(r));
    }
  }, 150);

  appState.soloAiTimer = setInterval(() => {
    if (!appState.soloMode || !appState.soloManager) return;
    const activeRoom = appState.soloManager.getRoomByPlayer('solo_you');
    if (!activeRoom || activeRoom.state !== ROOM_STATES.FIGHTING) return;

    const sim = aiPreset.minSim + Math.random() * (aiPreset.maxSim - aiPreset.minSim);
    const auth = aiPreset.minAuth + Math.random() * 0.16;
    const aiPlayer = activeRoom.players.find((p) => p.id === 'solo_ai');
    const bId = aiPlayer?.breedId || 'shiba';

    const res = appState.soloManager.processBarkTelemetry(
      'solo_ai',
      {
        volume: 0.72,
        jawOpen: 0.85,
        authenticity: auth,
        breedSimilarity: sim,
        matchedBreedId: bId,
        f0Hz: BREEDS[bId].acousticProfile.f0Target,
        durationMs: BREEDS[bId].acousticProfile.durationTarget,
        isBarkBurst: true,
        hint: `AI ${BREEDS[bId].name} bark!`
      },
      Date.now()
    );

    if (res) {
      handleIncomingBark(res.broadcastBark);
      if (!appState.micMutedRemote) soundFx.playBreedSample(bId, 1);
      syncRoomUI(appState.soloManager.serializeRoom(res.room));
    }

    if (Math.random() < 0.16) {
      const pick = Math.random() < 0.5 ? 'haha' : 'alpha';
      const em = EMOTES[pick];
      handleEmoteEvent({ slot: 1, emoteId: em.id, emoji: em.emoji, label: em.label, anim: em.anim });
    }
  }, aiPreset.intervalMs);
}

function handleIncomingBark(bark) {
  arena.triggerBark(bark.slot, {
    jawOpen: bark.jawOpen,
    similarity: bark.breedSimilarity,
    isBurst: bark.isBarkBurst
  });

  if (bark.isBarkBurst && bark.authenticity >= 0.36) {
    const simPct = Math.round(bark.breedSimilarity * 100);
    const breedName = BREEDS[bark.matchedBreedId]?.name || 'Dog';
    if (simPct >= 62) {
      popCenterKanji('叫！');
      showCenterCallout(`${simPct}% ${breedName.toUpperCase()}!`);
      const pushLabel = bark.pushDelta > 0 ? ` (+${bark.pushDelta})` : '';
      spawnFloatingPopup(bark.slot, `${simPct}% ${breedName.toUpperCase()}${pushLabel}`, simPct >= 82);
    }
  }

  const silent = bark.volume < 0.06;
  updateTelemetryCard(bark.slot, {
    similarityPct: silent ? 0 : Math.round(bark.breedSimilarity * 100),
    pitchFit: silent ? 0 : bark.breedSimilarity,
    toneFit: silent ? 0 : bark.authenticity,
    authPct: silent ? 0 : Math.round(bark.authenticity * 100),
    hint: silent ? 'Bark into your mic!' : bark.hint
  });
}

// ==================== NETWORK EVENTS ====================
client.on('connection', ({ connected }) => {
  const pill = el('ws-status-pill');
  pill.textContent = connected ? 'Online Ready' : 'Reconnecting...';
  pill.classList.toggle('online', connected);
  pill.classList.toggle('offline', !connected);
  if (!connected) {
    el('util-ping-pill')?.classList.add('hidden');
  }
});

client.on('latency', ({ rttMs }) => {
  const pingEl = el('util-ping-pill');
  if (!pingEl) return;
  pingEl.textContent = `${rttMs}ms`;
  pingEl.classList.remove('hidden', 'good', 'warn', 'bad');
  pingEl.classList.add(rttMs <= 80 ? 'good' : rttMs <= 160 ? 'warn' : 'bad');
});

client.on(MSG.ROOM_STATE, (data) => {
  if (appState.soloMode) return;
  if (data.youId) appState.youId = data.youId;
  if (data.notice) el('room-notice').textContent = data.notice;
  if (data.room === null) {
    returnToEntryUI();
    return;
  }
  if (data.room) syncRoomUI(data.room);
});

client.on(MSG.MATCH_RESULT, (data) => {
  if (appState.soloMode) return;
  if (data.youId) appState.youId = data.youId;
  if (data.room) syncRoomUI(data.room);
});

client.on(MSG.OPPONENT_BARK, (bark) => {
  if (appState.soloMode) return;
  handleIncomingBark(bark);
});

client.on(MSG.EMOTE_EVENT, (evt) => {
  if (appState.soloMode) return;
  handleEmoteEvent(evt);
});

client.on(MSG.CHEER_EVENT, (evt) => {
  if (appState.soloMode) return;
  spawnCheerFloat(evt.name, evt.emoji);
  soundFx.playCheerPop();
});

client.on(MSG.RTC_SIGNAL, (data) => {
  voicePeer.handleSignal(data.signal);
});

client.on(MSG.ERROR, (data) => {
  if (data.roomClosed || data.rejoinFailed) {
    returnToEntryUI();
  }
  showError(data.message || 'Server error.');
  el('room-notice').textContent = data.message || '';
});

// ==================== REAL-TIME AUDIO LOOP ====================
function audioLoop() {
  requestAnimationFrame(audioLoop);
  if (!appState.micEnabled || analyzer.isCalibrating) return;

  const now = performance.now();
  const sample = analyzer.sampleFrame(now);
  if (!sample) return;

  const simPct = Math.round(sample.breedSimilarity * 100);
  const authPct = Math.round(sample.authenticity * 100);
  const you = appState.room?.players?.find((p) => p.id === appState.youId);
  const yourSlot = you ? you.slot : 0;

  if (
    appState.role === 'player' &&
    (!appState.room || appState.room.state === ROOM_STATES.LOBBY || appState.room.state === ROOM_STATES.FIGHTING)
  ) {
    arena.triggerBark(yourSlot, {
      jawOpen: sample.jawOpen,
      similarity: sample.breedSimilarity,
      isBurst: sample.isBarkBurst && sample.volume > 0.1
    });
  }

  if (!appState.room || appState.room.state === ROOM_STATES.LOBBY) {
    if (now - appState.lastLobbyTelemetryAt > 55) {
      appState.lastLobbyTelemetryAt = now;
      el('lobby-mic-fill').style.width = `${Math.round(sample.volume * 100)}%`;
      el('lobby-sim-badge').textContent = sample.volume > 0.08 ? `${simPct}%` : '--%';
      const mlNote = sample.mlStatus === 'ready' && sample.mlDogScore !== null
        ? ` · ML Dog: ${sample.mlDogScore}%`
        : '';
      el('lobby-mic-status').textContent =
        sample.volume > 0.08
          ? `${sample.hint} (Pitch: ${sample.f0Hz || '--'} Hz · Auth: ${authPct}%${mlNote})`
          : 'Mic active! Bark now to preview your breed similarity.';
    }
  }

  if (appState.room?.state === ROOM_STATES.FIGHTING && appState.role === 'player') {
    if (sample.isBarkBurst && sample.authenticity >= 0.36) {
      soundFx.playBarkImpact(sample.breedSimilarity, yourSlot);
      const bName = BREEDS[sample.matchedBreedId]?.name || 'Dog';
      if (simPct >= 60) {
        popCenterKanji('叫！');
        showCenterCallout(`${simPct}% ${bName.toUpperCase()}!`);
        spawnFloatingPopup(yourSlot, `${simPct}% ${bName.toUpperCase()}!`, simPct >= 82);
      }
    }

    if (sample.isBarkBurst || now - appState.lastFightTelemetryAt >= 75) {
      appState.lastFightTelemetryAt = now;
      const silent = sample.volume < 0.06;
      updateTelemetryCard(yourSlot, {
        similarityPct: silent ? 0 : simPct,
        pitchFit: silent ? 0 : sample.breakdown.pitchFit,
        toneFit: silent ? 0 : sample.breakdown.toneFit,
        authPct: silent ? 0 : authPct,
        hint: silent ? 'Bark into your mic!' : sample.hint,
        pitchDirection: sample.pitchDirection,
        volume: sample.volume
      });

      const payload = {
        volume: sample.volume,
        jawOpen: sample.jawOpen,
        authenticity: sample.authenticity,
        breedSimilarity: sample.breedSimilarity,
        matchedBreedId: sample.matchedBreedId,
        f0Hz: sample.f0Hz,
        durationMs: sample.durationMs,
        isBarkBurst: sample.isBarkBurst,
        hint: sample.hint,
        features: sample.features,
        rawSignal: sample.rawSignal
      };

      if (appState.soloMode && appState.soloManager) {
        const res = appState.soloManager.processBarkTelemetry(appState.youId, payload, Date.now());
        if (res) syncRoomUI(appState.soloManager.serializeRoom(res.room));
      } else {
        client.sendBarkTelemetry(payload);
      }
    }
  }
}

// ==================== PROFILE & UTILITY MODALS ====================
function openProfileModal() {
  const p = appState.profile;
  el('profile-summary-grid').innerHTML = `
    <div class="stat-tile"><span class="stat-tile-val">${p.wins}</span><span class="stat-tile-lbl">Wins</span></div>
    <div class="stat-tile"><span class="stat-tile-val">${p.matchesPlayed}</span><span class="stat-tile-lbl">Matches</span></div>
    <div class="stat-tile"><span class="stat-tile-val">${p.bestWinStreak}</span><span class="stat-tile-lbl">Best Streak</span></div>
    <div class="stat-tile"><span class="stat-tile-val">${p.bestSimilarity}%</span><span class="stat-tile-lbl">Peak Bark</span></div>
  `;

  const list = el('profile-achievements-list');
  list.innerHTML = '';
  for (const a of ACHIEVEMENTS) {
    const unlocked = p.unlockedAchievements.includes(a.id);
    const card = document.createElement('div');
    card.className = `ach-card ${unlocked ? 'unlocked' : ''}`;
    card.innerHTML = `
      <span class="ach-emoji">${a.emoji}</span>
      <div>
        <div style="font-weight:800;font-size:0.82rem">${escapeHtml(a.title)}</div>
        <div style="font-size:0.72rem;font-weight:700;color:#5b3824">${escapeHtml(a.desc)}</div>
      </div>
    `;
    list.appendChild(card);
  }
  el('profile-modal').classList.remove('hidden');
}

// ==================== UI EVENT WIRING ====================
el('btn-enable-mic').addEventListener('click', () => ensureMicEnabled());
el('btn-lobby-mic').addEventListener('click', () => ensureMicEnabled());
el('select-mic-device').addEventListener('change', (e) => {
  ensureMicEnabled(e.target.value);
});

el('btn-sample-bark').addEventListener('click', playSamplePreview);
el('btn-lobby-sample-bark').addEventListener('click', playSamplePreview);
el('btn-tap-bark').addEventListener('click', sendTapBarkBurst);

el('input-player-name').value = appState.profile.name || 'Doggo 1';
el('input-player-name').addEventListener('change', (e) => {
  const clean = e.target.value.trim().slice(0, 18) || 'Doggo 1';
  appState.profile = updateProfilePrefs({ name: clean });
});

if (appState.profile.onboardingDismissed) {
  el('onboarding-strip').classList.add('hidden');
}
el('btn-dismiss-onboarding').addEventListener('click', () => {
  el('onboarding-strip').classList.add('hidden');
  appState.profile = updateProfilePrefs({ onboardingDismissed: true });
});

el('btn-open-profile').addEventListener('click', () => {
  soundFx.playClick();
  openProfileModal();
});
el('btn-close-profile').addEventListener('click', () => {
  el('profile-modal').classList.add('hidden');
});

el('btn-open-audio').addEventListener('click', () => {
  soundFx.ensureContext();
  const pop = el('audio-popover');
  const opening = pop.classList.contains('hidden');
  pop.classList.toggle('hidden', !opening);
  el('btn-open-audio').setAttribute('aria-expanded', String(opening));
});

el('range-master-vol').value = String(Math.round(soundFx.masterVolume * 100));
el('chk-bgm-enabled').checked = soundFx.bgmEnabled;
el('chk-sfx-enabled').checked = soundFx.sfxEnabled;

el('range-master-vol').addEventListener('input', (e) => {
  soundFx.setMasterVolume(Number(e.target.value) / 100);
});
el('chk-bgm-enabled').addEventListener('change', (e) => {
  soundFx.ensureContext();
  soundFx.setBgmEnabled(e.target.checked);
});
el('chk-sfx-enabled').addEventListener('change', (e) => {
  soundFx.setSfxEnabled(e.target.checked);
});
el('chk-voice-enabled').addEventListener('change', (e) => {
  appState.micMutedRemote = !e.target.checked;
  voicePeer.setRemoteMuted(appState.micMutedRemote);
  el('btn-toggle-voice').textContent = appState.micMutedRemote ? '🔇 Voice: OFF' : '🔊 Voice: ON';
});

el('btn-reduced-motion').addEventListener('click', () => {
  applyReducedMotion(!appState.reducedMotion, true);
});

el('btn-create-room').addEventListener('click', async () => {
  appState.soloMode = false;
  stopSoloTimers();
  soundFx.playClick();
  if (!appState.micEnabled) {
    await ensureMicEnabled();
  }
  const name = el('input-player-name').value.trim() || 'Player 1';
  client.createRoom({
    name,
    breedId: appState.selectedBreedId,
    accessoryId: appState.selectedAccessoryId
  });
});

el('btn-join-room').addEventListener('click', async () => {
  appState.soloMode = false;
  stopSoloTimers();
  soundFx.playClick();
  const code = el('input-room-code').value.trim().toUpperCase();
  if (!code) {
    showError('Enter a room code to join.');
    return;
  }
  if (!appState.micEnabled) {
    await ensureMicEnabled();
  }
  const name = el('input-player-name').value.trim() || 'Player 2';
  client.joinRoom({
    code,
    name,
    breedId: appState.selectedBreedId,
    accessoryId: appState.selectedAccessoryId,
    allowSpectator: true
  });
});

el('btn-solo-practice').addEventListener('click', async () => {
  soundFx.playClick();
  let micOk = appState.micEnabled;
  if (!micOk) {
    micOk = await ensureMicEnabled();
  }
  startSoloPractice({ micFallback: !micOk });
});

el('btn-copy-invite').addEventListener('click', () => {
  if (!appState.room) return;
  const url = `${window.location.origin}?room=${appState.room.code}`;
  navigator.clipboard?.writeText(url).then(() => {
    el('room-notice').textContent = `Copied invite link for room ${appState.room.code}!`;
  }).catch(() => {
    el('room-notice').textContent = `Share room code: ${appState.room.code}`;
  });
});

el('btn-cycle-lang').addEventListener('click', () => {
  soundFx.playClick();
  const idx = LANG_ORDER.indexOf(appState.lang);
  const next = LANG_ORDER[(idx + 1) % LANG_ORDER.length];
  applyLanguage(next);
});

el('select-match-mode').addEventListener('change', (e) => {
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.setSettings(appState.youId, { mode: e.target.value });
    appState.soloManager.setReady('solo_ai', true);
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setSettings({ mode: e.target.value });
  }
});

el('select-series-type').addEventListener('change', (e) => {
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.setSettings(appState.youId, { seriesType: e.target.value });
    appState.soloManager.setReady('solo_ai', true);
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setSettings({ seriesType: e.target.value });
  }
});

el('select-arena-theme').addEventListener('change', (e) => {
  const themeId = e.target.value;
  arena.setArenaTheme(themeId);
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.setSettings(appState.youId, { arenaTheme: themeId });
    appState.soloManager.setReady('solo_ai', true);
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setSettings({ arenaTheme: themeId });
  }
});

el('select-round-seconds').addEventListener('change', (e) => {
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.setSettings(appState.youId, { roundSeconds: Number(e.target.value) });
    appState.soloManager.setReady('solo_ai', true);
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setSettings({ roundSeconds: Number(e.target.value) });
  }
});

el('chk-allow-tap-bark').addEventListener('change', (e) => {
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.setSettings(appState.youId, { allowTapBark: e.target.checked });
    appState.soloManager.setReady('solo_ai', true);
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setSettings({ allowTapBark: e.target.checked });
  }
});

el('btn-ready-toggle').addEventListener('click', async () => {
  soundFx.ensureContext();
  if (!appState.micEnabled && !appState.room?.settings?.allowTapBark) {
    await ensureMicEnabled();
  }
  const you = appState.room?.players?.find((p) => p.id === appState.youId);
  if (appState.soloMode && appState.soloManager) {
    appState.soloManager.setReady('solo_ai', true, Date.now());
    const res = appState.soloManager.setReady(appState.youId, !(you?.ready), Date.now());
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setReady(!(you?.ready));
  }
});

el('btn-toggle-voice').addEventListener('click', () => {
  appState.micMutedRemote = !appState.micMutedRemote;
  voicePeer.setRemoteMuted(appState.micMutedRemote);
  el('chk-voice-enabled').checked = !appState.micMutedRemote;
  el('btn-toggle-voice').textContent = appState.micMutedRemote ? '🔇 Voice: OFF' : '🔊 Voice: ON';
});

el('btn-replay-best-bark').addEventListener('click', () => {
  soundFx.ensureContext();
  const clip = analyzer.getBestBarkClip();
  if (!clip) return;
  soundFx.playPcmClip(clip.samples, clip.sampleRate);
  const you = appState.room?.players?.find((p) => p.id === appState.youId);
  const slot = you ? you.slot : 0;
  arena.triggerBark(slot, { jawOpen: 0.9, similarity: clip.similarity, isBurst: true });
});

el('btn-copy-brag').addEventListener('click', () => {
  if (!appState.room) return;
  const you = appState.room.players.find((p) => p.id === appState.youId);
  const text = buildBragCardText(appState.room, you ? you.slot : 0);
  navigator.clipboard?.writeText(text).then(() => {
    el('btn-copy-brag').textContent = '✓ Copied!';
    setTimeout(() => {
      el('btn-copy-brag').textContent = tr(appState.lang, 'copyBrag');
    }, 1800);
  }).catch(() => {});
});

el('btn-rematch').addEventListener('click', () => {
  soundFx.playClick();
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.rematch(appState.youId);
    if (res.room) {
      appState.soloManager.setReady('solo_ai', true);
      syncRoomUI(appState.soloManager.serializeRoom(res.room));
    }
  } else {
    client.rematch();
  }
});

function handleLeaveRoom() {
  soundFx.playClick();
  if (appState.soloMode) {
    returnToEntryUI();
  } else {
    client.leaveRoom();
    returnToEntryUI();
  }
}

el('btn-leave-lobby').addEventListener('click', handleLeaveRoom);
el('btn-leave-room').addEventListener('click', handleLeaveRoom);
el('btn-leave-spectate').addEventListener('click', handleLeaveRoom);

// Keyboard accessibility shortcuts (1-5 Emotes, Space Tap-Bark, Esc closes popovers)
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === 'Escape') {
    el('audio-popover').classList.add('hidden');
    el('profile-modal').classList.add('hidden');
    return;
  }

  const emoteMatch = EMOTE_LIST.find((em) => em.key === e.key);
  if (emoteMatch && appState.room) {
    triggerLocalEmote(emoteMatch.id);
    return;
  }

  if (e.code === 'Space' && appState.room?.state === ROOM_STATES.FIGHTING) {
    if (appState.room.settings.allowTapBark || !appState.micEnabled) {
      e.preventDefault();
      sendTapBarkBurst();
    }
  }
});

const params = new URLSearchParams(window.location.search);
const urlRoom = params.get('room');
if (urlRoom) {
  el('input-room-code').value = urlRoom.toUpperCase().slice(0, 6);
}

applyReducedMotion(appState.reducedMotion, false);
applyLanguage(appState.lang);
refreshUtilitySummary();
initComboStrips();
renderBreedAndAccessoryPickers();
renderEmoteAndCheerBars();
arena.setDogBreed(0, appState.selectedBreedId, appState.selectedAccessoryId);
client.connect();
audioLoop();
