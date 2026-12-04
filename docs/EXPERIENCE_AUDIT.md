# Bark Battle — Baseline Game Experience Audit & Player Journey

**Project:** `JasonPad19/bark-battle`
**Baseline Commit:** `3d287ad`
**Audit Methods:** Full source review (`index.html`, `src/*`, `server/*`, `shared/*`), Vitest suite (`9/9`), and live headless Chrome (`1280x800` desktop + `390x844` mobile) Playwright inspection with screenshots.

---

## 1. Executive Summary

Bark Battle has a compelling core hook — two players face off in a comic sepia Three.js plaza, bark into their microphones, and battle on a tug-of-war power bar driven by Web Audio DSP + optional MediaPipe YAMNet dog-vs-speech verification.

However, auditing the live experience as a real player reveals major friction and missed opportunities across **mobile playability**, **first-impression staging**, **social fun (Harbour pillars)**, **audio/visual polish**, and **session reliability**:
1. **Mobile (`390x844`) is severely broken:** The entry modal (`945.8px` tall) clips off both top (`-50.9px`) and bottom (`894.9px`) with no scroll; the lobby `Round` selector clips off the right edge; and during combat, both 3D dogs sit almost completely **off-screen** while stacked HUD panels crush the playable arena down to `304px` (`36%` of screen height).
2. **Desktop First Impression Hides the Hero:** On `1280x800`, the opaque entry card sits centered over the arena (`top: 159px..641px`), completely covering both 3D dogs so changing breeds feels disconnected.
3. **Weak Social & Spontaneity Loop (Harbour Gaps):** Once players join a room, there are no emotes, no avatar accessories/personalization, no spectator mode or crowd cheers (despite `IMG_2622.jpeg` featuring cheering emojis), no late-match climax ("Fever Time"), and no post-match superlatives or progression.
4. **Audio, Accessibility & Reliability Gaps:** No background music or master/SFX/BGM volume mixer; `ScriptProcessorNode` deprecation warning in Chrome; no keyboard/tap accessibility option for mic-blocked users; no Reduced Motion support; no WebSocket reconnect grace window; and unescaped player names in `result-card` `innerHTML`.

---

## 2. End-to-End Player Journey Map

```mermaid
flowchart TD
    A["Discover Game"] --> B["Enter Game (Title & Breed Pick)"]
    B --> C["Understand Rules & Mic Calibration"]
    C --> D["First Interaction (Create / Join / Solo)"]
    D --> E["Core Gameplay (Countdown & Bark Duel)"]
    E --> F["Social Interaction (Voice, Emotes, Crowd)"]
    F --> G["Progress & Rewards (Results, Milestones)"]
    G --> H{"Continue Playing?"}
    H -->|Yes| E
    H -->|No| I["Session Completion"]
    I --> J["Return Motivation"]
    J --> B
```

### Stage-by-Stage Audit

| Journey Stage | Player Expectations | Friction Found in Baseline | Emotional Response | Delight Opportunities |
| :--- | :--- | :--- | :--- | :--- |
| **1. Discover & Enter** | Immediately see expressive 3D dogs in a lively plaza and pick a fighter effortlessly. | Centered opaque modal hides both 3D dogs on desktop; clips top/bottom (`-50.9px`/`894.9px`) and cannot scroll on mobile (`390x844`). | Confusion on mobile; flat first impression on desktop. | Open-center hero layout showing 3D dogs reacting live as breeds & hats are swapped; scrollable mobile sheets. |
| **2. Understand Rules & Mic Check** | Know how to win in <5 seconds and hear/test the target bark cleanly. | Users must read small subtitle + breed tip text; no visual 3-step onboarding; no pitch-tuning arrow (`↑ Higher` / `↓ Deeper`); Create/Join/Solo stall awkwardly during 650ms calibration with no button feedback. | Slight uncertainty on why a bark scored 40% vs 85%. | 3-step visual strip, clear calibration busy state, live pitch direction guide, and Tap-to-Bark accessibility fallback. |
| **3. First Interaction (Lobby)** | Share a link, customize dog personality, goof around while waiting for a friend. | No hats/accessories; no emotes while waiting; non-hosts can override host settings; `Round` select overflows right edge on `390px` mobile; no spectator slot if a 3rd friend clicks the link. | Dead air while waiting for P2; 3rd friend gets a hard "room full" error. | 3D accessories (Wizard Hat, Crown, Shades, Bandana, Flower), waiting-room emotes, host lock, and Live Spectator + Crowd Cheer mode! |
| **4. Core Gameplay (30s Duel)** | Fast, hilarious, legible action with escalating tension and clear dog reactions. | Static camera/lighting for entire 30s; mobile dogs off-screen; mobile HUD leaves only `304px` gap; right combo badges & popups clip off mobile screen; no late-round comeback mechanic. | Intense early, repetitive late; unusable on portrait phones. | Responsive portrait camera framing, compact mobile HUD (`>480px` clear arena), **Fever Time (last 10s, 1.5x push + fiery sky + faster BGM)**, and 3/4 expressive dog angles with eyebrows. |
| **5. Social Interaction** | Laugh, taunt, react, and include friends watching. | Only raw WebRTC voice (no quick text/animation emotes, no crowd reactions). | Quiet if one player mutes voice. | 5 quick comic Emotes (`1–5` keys) with 3D animations & speech bubbles above dogs + Spectator emoji cheer rail. |
| **6. Progress & Rewards** | Celebrate the duel with memorable stats, unlockables, and shareable bragging rights. | Plain stats card, page-reload to exit, XSS risk on player names, zero persistence/streaks/achievements. | Abrupt finish; low return incentive. | Persistent Alpha Profile, 6 Milestones, fun Match Superlatives, Copyable Brag Card, and clean in-app Leave Room. |

---

## 3. Baseline Quality Scorecard (1–5 Scale)

*Scale: `1 — Broken`, `2 — Basic`, `3 — Good`, `4 — Excellent`, `5 — Exceptional`*

### Master Prompt Dimensions (A–J)

| Dimension | Score | Evidence Supporting Score | Identified Problems | Player Impact | Complexity | Acceptance Criteria (Target >= 4) |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **A. Game Concept & Experience** | **3** | Unique barking duel USP, 6 breeds, Target vs Freestyle, Solo AI warm-up. | Flat pacing across 30s; no comeback tension or spectator party loop. | Matches feel one-note after 15s; 3rd friends excluded. | Medium | Fever Time 1.5x climax + Spectators + Superlatives live & tested. |
| **B. Gameplay Mechanics** | **3** | Linear FFT + YAMNet verifier + quality² anti-spam (`tests/barkAnalyzer.test.js`, `roomManager.test.js`). | No pitch direction arrow (`↑`/`↓`); no mic-free fallback for Solo/Host-enabled rooms; non-host can mutate settings. | Players unsure how to adjust pitch; mic-less visitors blocked from trying Solo. | Medium | Pitch indicator live; host-locked settings; optional Tap-Bark Assist (`Space`). |
| **C. Player Experience & UX** | **2** | Desktop fits (`880x481`), has sample bark & mic select. | Mobile entry clips (`-50.9px..894.9px`), unscrollable; mobile lobby clips `Round`; desktop hides 3D dogs; no calibration busy state; `btn-leave-room` forces reload; `Bangers` `1`/`7` legibility issue in `% FIT`. | Mobile players literally cannot reach buttons; high friction. | Medium | Zero clipping/scroll traps on `390x844`; open hero entry on desktop; tabular-nums scores; clean Leave Room. |
| **D. Visual Design & Graphics** | **3** | Faithful sepia comic HUD, toon outlines, Cafe/Bookstore signs, bicycle. | Entry blocks 3D dogs; flat background sky; spikey ground cones; no dusk atmosphere or Fever shift. | Looks sparse compared to rich hand-drawn reference. | Medium | Sky gradient dome, patio cafe tables, flowers, dust motes, Fever lighting shift, 3D accessories. |
| **E. Animation & Interaction** | **3** | Jaw flap, eyes pop, hitRecoil, shockwaves, victory hop. | Dogs stand mostly profile (`0.24 rad`), hiding expressive faces; no eyebrows; no emote animations; `setDogBreed` leaks GPU geometries. | Faces less expressive than reference; memory leak on swaps. | Medium | 3/4 expressive facing, eyebrows, 5 emote animations, GPU disposal on dog swap. |
| **F. Audio & Sound Design** | **2** | Procedural breed bark preview, countdown ticks, WebRTC P2P voice. | Zero background music; no volume/SFX/BGM mixer; `ScriptProcessorNode` deprecation warning; `playNearKoTick` defined in `soundFx.js` but unused. | Silent dead air in lobby & between barks; browser warning. | Medium | Procedural BGM (lobby/battle/fever), Audio Mixer modal, `AudioWorkletNode`, active near-KO ticks. |
| **G. Multiplayer & Social** | **2** | 5-char rooms, WebSocket state sync, WebRTC voice, disconnect resets room. | Immediate room reset on brief WS blip (no rejoin grace); no spectators; no emotes; host settings unprotected. | Brief mobile network drops kill match; no party banter. | High | 12s rejoin grace via `sessionToken`, spectator mode + cheers, rate-limited emotes, host authority. |
| **H. Progression & Engagement** | **1** | Only ephemeral per-match stats (`barkCount`, `avgSimilarity`). | Zero saved profile, win streaks, achievements, unlocks, or shareable summary. | Zero reason to return after 1–2 rounds. | Low-Med | Persistent `localStorage` Alpha Profile, 6 Milestones, Match Superlatives, Copy Brag Card. |
| **I. Performance & Technical** | **2** | Vite build passes, 9 Vitest tests pass, 0 `pageerror`s on desktop. | XSS via `innerHTML` on `result-card`; Three.js GPU leak on `setDogBreed`; `ScriptProcessorNode` deprecated; noisy `ROOM_STATE` on every telemetry tick; mobile canvas unoptimized. | Security & memory hygiene risks; console deprecation. | Medium | Escaped UI rendering, GPU disposal, `AudioWorkletNode`, zero JS/deprecation warnings. |
| **J. Accessibility & Inclusivity** | **2** | High-contrast ink-on-parchment palette, semantic `<header>`/`<main>`. | Mic-only hard gate; no Reduced Motion toggle; no keyboard shortcuts or `:focus-visible`; no `aria-live` status updates; poor number legibility in display font. | Excludes non-mic, keyboard-only, or motion-sensitive players. | Medium | Tap-Bark Assist, Reduced Motion mode (`prefers-reduced-motion` + toggle), `1–5`/`Space` shortcuts, `:focus-visible`, `aria-live`. |

### Harbour-Specific Experience Pillars (Baseline)

| Harbour Pillar | Baseline Score | Rationale & Evidence |
| :--- | :---: | :--- |
| **1. Social Connection** | **2** | Has room codes + raw WebRTC voice, but no spectators, no cheers, no emotes, no host role clarity, and disconnects break rooms immediately. |
| **2. Expression & Personality** | **3** | 6 expressive breeds exist, but zero hats/accessories, no emote animations, and desktop entry hides the dogs. |
| **3. Fun & Spontaneity** | **2** | Good core bark concept + floating callouts, but lacks Fever Time reversals, comic speech bubbles, and funny superlatives. |
| **4. Shared Experiences** | **2** | Strict 2-player cap locks out friends watching in the room; no shared brag card or room banter loop. |
| **5. Immersion & Atmosphere** | **3** | Sepia plaza foundation is charming, but flat background sky, sparse foreground props, and zero music weaken presence. |

---

## 4. Top 20 Prioritized Improvement Opportunities (Gap Analysis)

| Rank | ID | Opportunity | Priority | Dimension / Pillar |
| :---: | :--- | :--- | :---: | :--- |
| 1 | `BB-001` | Mobile-First Zero-Clip Overlays & Open-Center Hero Entry | **P0** | UX/UI, Mobile, First Impression |
| 2 | `BB-002` | Responsive 3D Camera Framing & Compact Mobile Battle HUD | **P0** | Visual, Animation, Mobile |
| 3 | `BB-003` | Security (XSS Escape), GPU Disposal & Host Settings Authority | **P0** | Technical, Fairness |
| 4 | `BB-004` | Social Emotes, 3D Dog Reactions & Comic Speech Bubbles | **P0** | Harbour #1, #2, #3 |
| 5 | `BB-005` | 3D Dog Accessories (Wizard Hat, Crown, Shades, Bandana, Flower) | **P1** | Harbour #2, Expression |
| 6 | `BB-006` | Fever Time (Last 10s 1.5x Climax) & Near-KO Tension Audio/FX | **P1** | Game Design, Harbour #3 |
| 7 | `BB-007` | Live Spectator Mode, Crowd Cheer Rail & 12s Reconnect Grace | **P1** | Multiplayer, Harbour #1, #4 |
| 8 | `BB-008` | Procedural Plaza BGM, Audio Mixer & Dusk Plaza Polish | **P1** | Audio, Visuals, Harbour #5 |
| 9 | `BB-009` | Accessibility Suite: Tap-Bark Assist, Reduced Motion, Keyboard & `aria-live` | **P1** | Accessibility, UX |
| 10 | `BB-010` | Persistent Alpha Profile, 6 Milestones, Superlatives & Brag Card | **P1** | Progression, Harbour #4 |
| 11 | `BB-011` | `AudioWorkletNode` Upgrade for YAMNet (Remove `ScriptProcessorNode`) | **P1** | Performance, Technical |
| 12 | `BB-012` | Clean In-App Room Exit, Mic Calibration States & Pitch Guide (`↑`/`↓`) | **P1** | UX, Gameplay Clarity |
| 13 | `BB-013` | Best-of-3 Tournament Series & Random Breed Roulette Mode | **P2** | Replayability, Harbour #4 |
| 14 | `BB-014` | Phase 7 Human Playtest & Real Dog/Speech Audio Validation Corpus | **P2** | QA, Scoring Calibration |
| 15 | `BB-015` | Server-Side Acoustic Feature Verification / Anti-Tamper | **P2** | Multiplayer Anti-Cheat |
| 16 | `BB-016` | Post-Match 2-Second "Best Bark" Audio Replay | **P2** | Harbour #3, Fun |
| 17 | `BB-017` | Full EN / 中文 / 日本語 UI Localization Switcher | **P2** | Inclusivity, Accessibility |
| 18 | `BB-018` | Selectable Arena Themes (Night Izakaya, Dog Park, Harbour Pier) | **P3** | Variety, Harbour #5 |
| 19 | `BB-019` | Stereo Spatial Audio (`PannerNode`) for Left/Right Corner Barks | **P3** | Audio, Immersion |
| 20 | `BB-020` | Opt-In Session Funnel & Breed Balance Telemetry | **P3** | Analytics, Live Ops |
