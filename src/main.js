import './styles/main.css';
import { BREEDS, BREED_LIST } from '../shared/breeds.js';
import { MATCH_MODES, MSG, ROOM_STATES } from '../shared/protocol.js';
import { RoomManager } from '../server/roomManager.js';
import { BarkAnalyzer } from './audio/barkAnalyzer.js';
import { soundFx } from './audio/soundFx.js';
import { GameClient } from './net/gameClient.js';
import { VoicePeer } from './net/voicePeer.js';
import { BarkArenaScene } from './scene/BarkArenaScene.js';

const el = (id) => document.getElementById(id);

const appState = {
  youId: null,
  room: null,
  selectedBreedId: 'pomeranian',
  selectedMicId: null,
  micEnabled: false,
  micMutedRemote: false,
  lastCountdown: null,
  lastRoomState: null,
  calloutTimer: null,
  lastLobbyTelemetryAt: 0,
  lastFightTelemetryAt: 0,
  soloMode: false,
  soloManager: null,
  soloTickTimer: null,
  soloAiTimer: null
};

const arenaHost = el('arena-canvas-host');
const arena = new BarkArenaScene(arenaHost);
const analyzer = new BarkAnalyzer();
const client = new GameClient();
const voicePeer = new VoicePeer((signal) => client.sendRtcSignal(signal));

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

function renderBreedPicker() {
  const grid = el('breed-grid');
  const pillRow = el('lobby-breed-pills');
  grid.innerHTML = '';
  pillRow.innerHTML = '';

  for (const breed of BREED_LIST) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `breed-card-btn ${breed.id === appState.selectedBreedId ? 'selected' : ''}`;
    btn.innerHTML = `
      <span class="breed-card-name">${breed.name}</span>
      <span class="breed-card-sub">${breed.jpName} · ${breed.cnName}</span>
    `;
    btn.addEventListener('click', () => selectBreed(breed.id));
    grid.appendChild(btn);

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `breed-pill-btn ${breed.id === appState.selectedBreedId ? 'selected' : ''}`;
    pill.textContent = breed.name;
    pill.addEventListener('click', () => selectBreed(breed.id));
    pillRow.appendChild(pill);
  }

  updateBreedHint();
}

function updateBreedHint() {
  const b = BREEDS[appState.selectedBreedId] || BREEDS.pomeranian;
  el('selected-breed-hint').textContent = `${b.tagline} — Tip: ${b.barkHint}`;
}

function selectBreed(breedId) {
  appState.selectedBreedId = breedId;
  const mode = appState.room?.settings?.mode || MATCH_MODES.BREED_TARGET;
  analyzer.setTarget(breedId, mode);
  renderBreedPicker();

  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.updatePlayer(appState.youId, { breedId });
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else if (appState.room) {
    client.updatePlayer({ breedId });
  } else {
    arena.setDogBreed(0, breedId);
  }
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
    // Ignore device enumeration errors
  }
}

async function ensureMicEnabled(deviceId = appState.selectedMicId) {
  try {
    el('lobby-mic-status').textContent = 'Calibrating room noise... stay quiet for 0.6s!';
    const stream = await analyzer.enableMicrophone(deviceId);
    appState.micEnabled = true;
    appState.selectedMicId = deviceId;
    voicePeer.setLocalStream(stream);
    await populateMicDevices();
    el('btn-enable-mic').textContent = '🎙 Mic Ready';
    el('btn-lobby-mic').textContent = '🎙 Mic Active';
    el('lobby-mic-status').textContent = 'Mic active! Bark now to preview your breed similarity.';
    soundFx.ensureContext();
    return true;
  } catch (err) {
    el('lobby-mic-status').textContent = `Microphone error: ${err?.message || 'Permission denied'}`;
    showError('Microphone access is required for barking battles. Please allow mic permission.');
    return false;
  }
}

function showError(msg) {
  const banner = el('entry-error');
  banner.textContent = msg;
  banner.classList.remove('hidden');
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
  const xBase = slot === 0 ? 27 : 73;
  const xJitter = (Math.random() - 0.5) * 8;
  const yBase = 48 + (Math.random() - 0.5) * 6;
  node.style.left = `${xBase + xJitter}%`;
  node.style.top = `${yBase}%`;
  host.appendChild(node);
  setTimeout(() => node.remove(), 960);
}

function updateComboStrip(stripId, comboCount) {
  const children = el(stripId).children;
  for (let i = 0; i < children.length; i++) {
    children[i].classList.toggle('active', i < comboCount);
  }
}

function updateTelemetryCard(slot, { similarityPct, pitchFit, toneFit, authPct, hint }) {
  const prefix = slot === 0 ? 'p1' : 'p2';
  el(`${prefix}-tel-score`).textContent = `${similarityPct}% FIT`;
  el(`${prefix}-bar-pitch`).style.width = `${Math.round(pitchFit * 100)}%`;
  el(`${prefix}-bar-tone`).style.width = `${Math.round(toneFit * 100)}%`;
  el(`${prefix}-bar-auth`).style.width = `${authPct}%`;
  if (hint) el(`${prefix}-tel-hint`).textContent = hint;
}

function playSamplePreview() {
  soundFx.playBreedSample(appState.selectedBreedId);
  const you = appState.room?.players?.find((p) => p.id === appState.youId);
  const slot = you ? you.slot : 0;
  arena.triggerBark(slot, { jawOpen: 0.9, similarity: 0.9, isBurst: true });
}

function syncRoomUI(room) {
  appState.room = room;
  const p1 = room.players.find((p) => p.slot === 0);
  const p2 = room.players.find((p) => p.slot === 1);
  const you = room.players.find((p) => p.id === appState.youId);

  if (you) {
    appState.selectedBreedId = you.breedId;
    analyzer.setTarget(you.breedId, room.settings.mode);
    renderBreedPicker();
  }

  if (p1 && arena.dogBreeds[0] !== p1.breedId) arena.setDogBreed(0, p1.breedId);
  if (p2 && arena.dogBreeds[1] !== p2.breedId) arena.setDogBreed(1, p2.breedId);

  el('entry-screen').classList.add('hidden');
  const inLobby = room.state === ROOM_STATES.LOBBY;
  const inCountdown = room.state === ROOM_STATES.COUNTDOWN;
  const inFight = room.state === ROOM_STATES.FIGHTING;
  const inResult = room.state === ROOM_STATES.FINISHED;

  el('room-lobby-screen').classList.toggle('hidden', !inLobby);
  el('battle-hud').classList.toggle('hidden', inLobby);
  el('center-burst').classList.toggle('hidden', !inCountdown && !inFight);
  el('fight-footer').classList.toggle('hidden', !inFight);
  el('result-screen').classList.toggle('hidden', !inResult);

  el('lobby-room-code').textContent = room.code;
  el('select-match-mode').value = room.settings.mode;
  el('select-round-seconds').value = String(room.settings.roundSeconds);

  el('slot0-name').textContent = p1 ? `${p1.name}${p1.id === appState.youId ? ' (You)' : ''}` : 'Waiting...';
  el('slot0-breed').textContent = p1 ? `${BREEDS[p1.breedId].name} (${BREEDS[p1.breedId].cnName})` : '--';
  el('slot0-ready').textContent = p1 ? (p1.ready ? 'READY!' : 'Not Ready') : 'Waiting';
  el('slot0-ready').classList.toggle('ready', Boolean(p1?.ready));

  el('slot1-name').textContent = p2 ? `${p2.name}${p2.id === appState.youId ? ' (You)' : ''}` : 'Waiting for Opponent...';
  el('slot1-breed').textContent = p2 ? `${BREEDS[p2.breedId].name} (${BREEDS[p2.breedId].cnName})` : 'Share code to invite!';
  el('slot1-ready').textContent = p2 ? (p2.ready ? 'READY!' : 'Not Ready') : 'Waiting';
  el('slot1-ready').classList.toggle('ready', Boolean(p2?.ready));

  if (you) {
    el('btn-ready-toggle').textContent = you.ready ? 'Cancel Ready' : 'READY TO BARK!';
  }

  el('hud-p1-name').textContent = p1 ? p1.name : 'Left Dog';
  el('hud-p1-breed').textContent = p1 ? BREEDS[p1.breedId].name : '--';
  el('hud-p2-name').textContent = p2 ? p2.name : 'Right Dog';
  el('hud-p2-breed').textContent = p2 ? BREEDS[p2.breedId].name : '--';

  const bal = Math.max(0, Math.min(100, room.balance));
  el('tug-left-fill').style.width = `${bal}%`;
  el('tug-right-fill').style.width = `${100 - bal}%`;
  el('tug-needle').style.left = `${bal}%`;
  el('tug-bar').classList.toggle('danger', inFight && (bal >= 80 || bal <= 20));

  const timerEl = el('round-timer');
  timerEl.textContent = inCountdown ? String(room.countdownRemaining) : String(room.remainingSeconds);
  timerEl.classList.toggle('urgent', inFight && room.remainingSeconds <= 5);

  updateComboStrip('p1-combo-strip', p1?.stats?.combo || 0);
  updateComboStrip('p2-combo-strip', p2?.stats?.combo || 0);

  el('p1-tel-title').textContent = p1?.id === appState.youId ? 'YOU (LEFT)' : `${p1?.name || 'LEFT'}`;
  el('p2-tel-title').textContent = p2?.id === appState.youId ? 'YOU (RIGHT)' : `${p2?.name || 'RIGHT'}`;
  el('fight-mode-pill').textContent =
    room.settings.mode === MATCH_MODES.FREESTYLE ? 'Freestyle Any Dog' : 'Target Breed Match';

  if (inCountdown && appState.lastCountdown !== room.countdownRemaining) {
    appState.lastCountdown = room.countdownRemaining;
    popCenterKanji(String(room.countdownRemaining));
    soundFx.playCountdownTick(room.countdownRemaining);
  }

  if (inFight && appState.lastRoomState !== ROOM_STATES.FIGHTING) {
    appState.lastCountdown = null;
    arena.resetToIdle();
    popCenterKanji('叫！');
    showCenterCallout('BARK NOW!');
    soundFx.playCountdownTick(0);
    if (!appState.soloMode && you?.slot === 0 && appState.micEnabled) {
      voicePeer.initiateCall();
    }
  }

  if (inLobby && appState.lastRoomState !== ROOM_STATES.LOBBY) {
    arena.resetToIdle();
  }

  if (inResult && appState.lastRoomState !== ROOM_STATES.FINISHED) {
    renderResultScreen(room);
  }

  appState.lastRoomState = room.state;
}

function renderResultScreen(room) {
  const p1 = room.players.find((p) => p.slot === 0);
  const p2 = room.players.find((p) => p.slot === 1);
  const you = room.players.find((p) => p.id === appState.youId);

  arena.setMatchOutcome(room.winnerSlot);

  const winner = room.players.find((p) => p.slot === room.winnerSlot);
  const youWon = you && winner && you.id === winner.id;
  soundFx.playVictory(Boolean(youWon));

  if (room.winnerSlot === -1 || !winner) {
    el('result-badge').textContent = 'DRAW!';
    el('result-headline').textContent = 'Deadlocked Barking Duel!';
  } else {
    el('result-badge').textContent = room.winReason === 'KO' ? 'K.O. ALPHA BARK!' : youWon ? 'VICTORY!' : 'DEFEAT!';
    el('result-headline').textContent = `${winner.name} (${BREEDS[winner.breedId].name}) Wins!`;
  }

  el('result-subline').textContent =
    room.winReason === 'KO'
      ? 'Overwhelming breed-accurate barking pushed the bar to total domination!'
      : `Final Plaza Dominance: ${room.balance}% Left vs ${Math.round((100 - room.balance) * 10) / 10}% Right`;

  for (const [idx, p] of [[0, p1], [1, p2]]) {
    const card = el(`result-card-${idx}`);
    if (!p) {
      card.innerHTML = '<strong>Empty Slot</strong>';
      continue;
    }
    const isWin = p.slot === room.winnerSlot;
    card.classList.toggle('winner', isWin);
    const bestBreedName = BREEDS[p.stats.bestMatchedBreedId]?.name || BREEDS[p.breedId].name;
    card.innerHTML = `
      <div style="font-weight:800;font-size:1.05rem;margin-bottom:4px">
        ${isWin ? '👑 ' : ''}${p.name} · ${BREEDS[p.breedId].name}
      </div>
      <div style="font-size:0.84rem;line-height:1.55;font-weight:700;color:#4a2c1c">
        Avg Dog Similarity: <strong>${p.stats.avgSimilarity}%</strong><br/>
        Best Single Bark: <strong>${p.stats.bestBarkSimilarity}%</strong> (${bestBreedName})<br/>
        Crisp Bark Bursts: <strong>${p.stats.barkCount}</strong> · Power: <strong>${p.stats.totalPower}</strong>
      </div>
    `;
  }
}

// ==================== SOLO WARM-UP VS. AI DOG ====================
function stopSoloTimers() {
  clearInterval(appState.soloTickTimer);
  clearInterval(appState.soloAiTimer);
  appState.soloTickTimer = null;
  appState.soloAiTimer = null;
}

function startSoloPractice() {
  stopSoloTimers();
  appState.soloMode = true;
  const mgr = new RoomManager();
  appState.soloManager = mgr;
  appState.youId = 'solo_you';

  const name = el('input-player-name').value.trim() || 'Player 1';
  const aiBreed = appState.selectedBreedId === 'shiba' ? 'pomeranian' : 'shiba';
  const room = mgr.createRoom('solo_you', { name, breedId: appState.selectedBreedId });
  mgr.joinRoom('solo_ai', room.code, { name: `AI ${BREEDS[aiBreed].name}`, breedId: aiBreed });
  mgr.setReady('solo_ai', true);

  syncRoomUI(mgr.serializeRoom(room));
  el('room-notice').textContent = 'Solo Warm-Up mode: Click "READY TO BARK!" to spar against the AI dog.';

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

    const sim = 0.64 + Math.random() * 0.23;
    const auth = 0.72 + Math.random() * 0.2;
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
      if (!appState.micMutedRemote) soundFx.playBreedSample(bId);
      syncRoomUI(appState.soloManager.serializeRoom(res.room));
    }
  }, 1450);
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

  updateTelemetryCard(bark.slot, {
    similarityPct: Math.round(bark.breedSimilarity * 100),
    pitchFit: bark.breedSimilarity,
    toneFit: bark.authenticity,
    authPct: Math.round(bark.authenticity * 100),
    hint: bark.hint
  });
}

// ==================== NETWORK EVENTS ====================
client.on('connection', ({ connected }) => {
  const pill = el('ws-status-pill');
  pill.textContent = connected ? 'Online Ready' : 'Reconnecting...';
  pill.classList.toggle('online', connected);
  pill.classList.toggle('offline', !connected);
});

client.on(MSG.ROOM_STATE, (data) => {
  if (appState.soloMode) return;
  if (data.youId) appState.youId = data.youId;
  if (data.notice) el('room-notice').textContent = data.notice;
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

client.on(MSG.RTC_SIGNAL, (data) => {
  voicePeer.handleSignal(data.signal);
});

client.on(MSG.ERROR, (data) => {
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

  if (!appState.room || appState.room.state === ROOM_STATES.LOBBY || appState.room.state === ROOM_STATES.FIGHTING) {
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

  if (appState.room?.state === ROOM_STATES.FIGHTING) {
    if (sample.isBarkBurst && sample.authenticity >= 0.36) {
      soundFx.playBarkImpact(sample.breedSimilarity);
      const bName = BREEDS[sample.matchedBreedId]?.name || 'Dog';
      if (simPct >= 60) {
        popCenterKanji('叫！');
        showCenterCallout(`${simPct}% ${bName.toUpperCase()}!`);
        spawnFloatingPopup(yourSlot, `${simPct}% ${bName.toUpperCase()}!`, simPct >= 82);
      }
    }

    if (sample.isBarkBurst || now - appState.lastFightTelemetryAt >= 75) {
      appState.lastFightTelemetryAt = now;
      updateTelemetryCard(yourSlot, {
        similarityPct: simPct,
        pitchFit: sample.breakdown.pitchFit,
        toneFit: sample.breakdown.toneFit,
        authPct,
        hint: sample.hint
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
        hint: sample.hint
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

// ==================== UI EVENT WIRING ====================
el('btn-enable-mic').addEventListener('click', () => ensureMicEnabled());
el('btn-lobby-mic').addEventListener('click', () => ensureMicEnabled());
el('select-mic-device').addEventListener('change', (e) => {
  ensureMicEnabled(e.target.value);
});

el('btn-sample-bark').addEventListener('click', playSamplePreview);
el('btn-lobby-sample-bark').addEventListener('click', playSamplePreview);

el('btn-create-room').addEventListener('click', async () => {
  appState.soloMode = false;
  stopSoloTimers();
  if (!appState.micEnabled) {
    const ok = await ensureMicEnabled();
    if (!ok) return;
  }
  const name = el('input-player-name').value.trim() || 'Player 1';
  client.createRoom({ name, breedId: appState.selectedBreedId });
});

el('btn-join-room').addEventListener('click', async () => {
  appState.soloMode = false;
  stopSoloTimers();
  const code = el('input-room-code').value.trim().toUpperCase();
  if (!code) {
    showError('Enter a room code to join.');
    return;
  }
  if (!appState.micEnabled) {
    const ok = await ensureMicEnabled();
    if (!ok) return;
  }
  const name = el('input-player-name').value.trim() || 'Player 2';
  client.joinRoom({ code, name, breedId: appState.selectedBreedId });
});

el('btn-solo-practice').addEventListener('click', async () => {
  if (!appState.micEnabled) {
    const ok = await ensureMicEnabled();
    if (!ok) return;
  }
  startSoloPractice();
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

el('select-match-mode').addEventListener('change', (e) => {
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.setSettings(appState.youId, { mode: e.target.value });
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setSettings({ mode: e.target.value });
  }
});

el('select-round-seconds').addEventListener('change', (e) => {
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.setSettings(appState.youId, { roundSeconds: Number(e.target.value) });
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setSettings({ roundSeconds: Number(e.target.value) });
  }
});

el('btn-ready-toggle').addEventListener('click', async () => {
  if (!appState.micEnabled) {
    const ok = await ensureMicEnabled();
    if (!ok) return;
  }
  const you = appState.room?.players?.find((p) => p.id === appState.youId);
  if (appState.soloMode && appState.soloManager) {
    const res = appState.soloManager.setReady(appState.youId, !(you?.ready), Date.now());
    if (res.room) syncRoomUI(appState.soloManager.serializeRoom(res.room));
  } else {
    client.setReady(!(you?.ready));
  }
});

el('btn-toggle-voice').addEventListener('click', () => {
  appState.micMutedRemote = !appState.micMutedRemote;
  voicePeer.setRemoteMuted(appState.micMutedRemote);
  el('btn-toggle-voice').textContent = appState.micMutedRemote
    ? '🔇 Opponent Voice: OFF'
    : '🔊 Opponent Voice: ON';
});

el('btn-rematch').addEventListener('click', () => {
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

el('btn-leave-room').addEventListener('click', () => {
  stopSoloTimers();
  appState.soloMode = false;
  voicePeer.resetPeer();
  window.location.href = window.location.pathname;
});

const params = new URLSearchParams(window.location.search);
const urlRoom = params.get('room');
if (urlRoom) {
  el('input-room-code').value = urlRoom.toUpperCase().slice(0, 6);
}

initComboStrips();
renderBreedPicker();
client.connect();
audioLoop();
