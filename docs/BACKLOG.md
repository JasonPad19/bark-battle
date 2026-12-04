# Bark Battle — Experience Excellence Product Backlog

## 1. Backlog Governance & Schema

This backlog manages every initiative identified in [`EXPERIENCE_AUDIT.md`](./EXPERIENCE_AUDIT.md). Work is organized into **Sprint 1** (immediate high-impact P0/P1 implementation & verification), **Sprint 2** (social replayability & Phase 7 human validation), and **Sprint 3** (content expansion & spatial/analytics polish).

### Status Definitions (Strict Definition of Done)
- **`Backlog`**: Scoped with acceptance criteria, scheduled for a future sprint.
- **`In Progress`**: Actively being built.
- **`Implemented`**: Code written and builds cleanly.
- **`Tested`**: Automated unit/integration tests and/or headless browser E2E + visual screenshot verification pass against acceptance criteria.
- **`Validated (Human Playtest)`**: Tested with real human players and real microphones (Phase 7).
- **`Done`**: Both `Tested` and `Validated`.

---

## 2. Sprint 1 Backlog (P0 & P1 — Implemented & Tested)

| ID | Title | Priority | Complexity | Dimension / Pillar | Status | Acceptance Criteria & Verification Evidence |
| :--- | :--- | :---: | :---: | :--- | :---: | :--- |
| **BB-001** | Mobile-First Zero-Clip Overlays & Open-Center Hero Entry | **P0** | Medium | UX/UI, Mobile, Discovery | `Tested` | `390x844` entry `heroTop: 50` (`clippedTop: false`), `overflowY: 'auto'`, lobby `overflowsRight: false`. Desktop `1280x800` & `1024x768` keep `noUtilityOverlap: true`, open gap `324px`/`292px` displaying both 3D dogs, plus dismissible 3-step guide. *(Needs Phase 7 human playtest for `Done`)* |
| **BB-002** | Responsive 3D Camera Framing & Compact Mobile Battle HUD | **P0** | Medium | Visuals, Mobile, Animation | `Tested` | Mobile `390x844` fighting: `leftDogVisible: true` (`x=0.18, y=0.47`), `rightDogVisible: true` (`x=0.82, y=0.47`), `arenaClearGap: 543.1px`, `p2ComboRight: 382 <= 390`. Dogs angled 3/4 (`-0.52 rad` / `-Math.PI+0.52`) with comic eyebrows & mouth glow. *(Needs human playtest)* |
| **BB-003** | Security (XSS Escape), GPU Disposal & Host Authority | **P0** | Low-Med | Technical, Fairness | `Tested` | `escapeHtml` applied on user names/hints; `disposeDogRig` releases Three.js geometries/materials on swap; `tests/roomManager.test.js` verifies non-host `setSettings` rejection. |
| **BB-004** | Social Emotes, 3D Dog Reactions & Comic Speech Bubbles | **P0** | Medium | Harbour #1, #2, #3 | `Tested` | 5 emotes (`😂`, `🔥`, `🐶`, `😱`, `👑`) via click or `1–5` keys, `1.2s` server rate-limit tested in `roomManager.test.js`, anchored `.dog-speech-bubble` verified in Desktop/Mobile screenshots & Spectator Script B (`specSawEmote: true`). |
| **BB-005** | 3D Dog Accessories (Cosmetic Personalization) | **P1** | Medium | Harbour #2, Expression | `Tested` | 6 accessories (`none`, `wizard`, `crown`, `shades`, `bandana`, `flower`) rendered in 3D (`01_desktop_entry.png`, `02_desktop_solo_lobby.png`), persisted in `profileStore`, synced across room players (`roomManager.test.js`). |
| **BB-006** | Fever Time (Last 10s 1.5x Climax) & Near-KO Tension | **P1** | Medium | Game Design, Harbour #3 | `Tested` | `FEVER_MULTIPLIER = 1.5` tested in `roomManager.test.js` (`58.4` push > `1.4x` normal), fiery Fever lighting/pill verified in live capture (`08_pvp_spectator_view.png`), near-KO tick wired at `>=78` / `<=22`. |
| **BB-007** | Live Spectator Mode, Crowd Cheer Rail & 12s Reconnect Grace | **P1** | High | Multiplayer, Harbour #1, #4 | `Tested` | Verified in `roomManager.test.js` and Script B (`roomCode: 3V82M`, `p2GotRejoinNotice: true`, `specRole: "spectator"`, `p1GotCheer: true`, `p2GotCheer: true`). |
| **BB-008** | Procedural Plaza BGM, Audio Mixer & Dusk Plaza Polish | **P1** | Medium | Audio, Visuals, Harbour #5 | `Tested` | Dusk sky dome, cafe patio tables, wildflowers, dust motes verified in screenshots `01–08`; Audio Mixer popover (`audio_visible: true`) + BGM scheduler implemented (`soundFx.js`). *(Real-ear balance needs human playtest)* |
| **BB-009** | Accessibility Suite: Tap-Bark Assist, Reduced Motion, Keyboard & `aria-live` | **P1** | Medium | Accessibility, UX | `Tested` | Tap-Bark (`Space` / button), Reduced Motion toggle + `prefers-reduced-motion`, `:focus-visible`, `#sr-announcer`, and `tabular-nums` implemented & verified across desktop/mobile. |
| **BB-010** | Persistent Alpha Profile, 6 Milestones, Superlatives & Brag Card | **P1** | Low-Med | Progression, Harbour #4 | `Tested` | `tests/profileStore.test.js` (2/2 tests pass) verifies wins, streaks, 6 achievements, superlatives, and brag card formatting; Profile modal verified (`profile_visible: true`). |
| **BB-011** | `AudioWorkletNode` Upgrade for YAMNet | **P1** | Low-Med | Performance, Technical | `Tested` | `yamnetVerifier.js` uses `AudioWorkletNode` via Blob URL; Desktop Playwright verified `hasScriptProcessorWarn: false` & `page_errs: []`. |
| **BB-012** | Clean In-App Leave Room, Mic Calibration States & Pitch Guide | **P1** | Low | UX, Gameplay Clarity | `Tested` | `LEAVE_ROOM` verified in Script B (`specLeftCleanly: true`); calibration busy state captured; `pitchDirection` unit-tested in `barkAnalyzer.test.js` (`low`/`ok`/`high`) & visible (`↑ Higher` in `06_mobile_fighting.png`). |

---

## 3. Sprint 2 & Sprint 3 Backlog (Documented Outstanding)

| ID | Title | Priority | Complexity | Dimension / Pillar | Target Sprint | Status | Acceptance Criteria |
| :--- | :--- | :---: | :---: | :--- | :---: | :---: | :--- |
| **BB-013** | Best-of-3 Tournament Series & Random Breed Roulette | **P2** | Medium | Replayability, Harbour #4 | Sprint 2 | `Backlog` | Host can toggle Single Match vs Best-of-3 series and Breed Roulette (auto-assigns matching random breed per round with round-over transitions). |
| **BB-014** | Phase 7 Real Human Playtest & Real-Audio Classification Corpus | **P2** | Medium | QA, Audio Calibration | Sprint 2 | `Backlog` | Collect 30+ real mic clips (human barks per breed, normal speech, laughter, clapping, ambient noise); tune DSP/YAMNet weights until true-positive bark precision >= 90% and speech false-positive <= 5%; record playtest feedback from >= 4 pairs. |
| **BB-015** | Server-Side Acoustic Feature Sanity & Anti-Tamper Guard | **P2** | High | Multiplayer Anti-Cheat | Sprint 2 | `Backlog` | Client sends raw feature summary (`f0`, `centroid`, `durationMs`, `roughness`, `cadence`, `pitchGlide`, `authToken`); server independently recomputes `computeBreedSimilarity` and rejects impossible telemetry envelopes. |
| **BB-016** | Post-Match 2s "Best Bark" Audio Replay | **P2** | Medium | Harbour #3, Fun | Sprint 2 | `Backlog` | Client buffers the highest-similarity 2-second mic snippet via `MediaRecorder` / ring buffer and lets winner/room replay it with a Play button on the Result screen. |
| **BB-017** | Full EN / 中文 / 日本語 UI Localization Switcher | **P2** | Medium | Inclusivity | Sprint 2 | `Backlog` | Language toggle translates all UI labels, onboarding, hints, emotes, and superlatives without layout overflow. |
| **BB-018** | Selectable Arena Stages (Night Izakaya, Dog Park, Harbour Pier) | **P3** | High | Variety, Harbour #5 | Sprint 3 | `Backlog` | Host picks between 3 stylized 3D arenas with distinct lighting, props, and ambient audio loops. |
| **BB-019** | Stereo Spatial Audio (`PannerNode`) for Corner Barks | **P3** | Low | Audio, Immersion | Sprint 3 | `Backlog` | Left dog SFX/voice pans `-0.55`, right dog pans `+0.55` through Web Audio `StereoPannerNode`. |
| **BB-020** | Opt-In Session Funnel & Breed Win-Rate Telemetry | **P3** | Low-Med | Analytics | Sprint 3 | `Backlog` | Server logs anonymized room completion rate, disconnect rate, average similarity by breed, and round duration balance to `/metrics` JSON endpoint. |
