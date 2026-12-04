# Bark Battle — Experience Redesign, Direction & Implementation Roadmap

## 1. Target Player Experience & Harbour Philosophy

**Core Principle:** *Social fun is a first-class game mechanic.*

Bark Battle shouldn't feel like an audio-analysis tech demo with two dogs standing in a box — it should feel like **an infectious 30-second street-arcade party brawl** where friends laugh out loud before, during, and after every round.

### How Each Harbour Pillar Shapes Our Design
1. **Social Connection:** Friends clicking a room link never hit a dead-end "Room Full" wall — they drop straight into **Live Spectator mode** with a **Crowd Cheer Rail** that fires visible emojis (`😤 🔥 😂 👏 🐶 😎`) across the top of the plaza just like the live stream reactions in `IMG_2622.jpeg`. Players have a **12-second WebSocket reconnect grace window** so momentary drops don't kill a match.
2. **Expression & Personality:** Every dog wears chosen **3D Accessories** (Wizard Hat 🧙, Alpha Crown 👑, Cool Shades 😎, Hero Bandana 🧣, Plaza Flower 🌸), stands in an expressive **3/4 brawler pose** with animated comic **eyebrows**, and triggers **5 expressive 3D Emotes** (`😂 HAHA!`, `🔥 ALPHA!`, `🐶 GOOD BOY!`, `😱 NO WAY!`, `👑 BOW DOWN!`) with floating comic speech bubbles.
3. **Fun & Spontaneity:** The last 10 seconds erupt into **FEVER TIME (1.5x Bark Power!)** — shifting the plaza light to fiery sunset gold-crimson, sounding a battle horn, accelerating the BGM tempo, and letting huge comeback barks flip the bar at the buzzer.
4. **Shared Experiences:** Post-match screens celebrate both players with **Match Superlatives** (*"Purebred Alpha"*, *"Machine-Gun Yipper"*, *"Clutch Comeback"*), **6 unlockable Alpha Milestones**, and a one-click **Copy Match Brag Card** for sharing into group chats.
5. **Immersion & Atmosphere:** The plaza evolves into a living warm dusk street scene with a painted sky dome, Café patio tables & chairs, blooming plaza flowers, drifting dusk dust motes, and responsive procedural pentatonic BGM that shifts seamlessly across Lobby, Battle, and Fever Time.

---

## 2. UX/UI, Mobile-First & Accessibility Standards

- **Open-Center Hero Entry:** On desktop (`>= 860px`), split the entry UI into a compact top header + bottom fighter dock so the **center 3D plaza stays open** and players see their dog swap breeds and try on hats live before hitting Create/Join.
- **Zero-Clip Scrollable Mobile Overlays (`< 860px`):** All overlay screens allow `overflow-y: auto` with safe padding and wrapped control bars so no input, dropdown, or action button ever clips off `390x844` viewports.
- **Mobile Arena Priority:** During active combat on portrait screens, collapse the telemetry footer into a sleek 2-column horizontal strip and place compact tags above a slim tug bar so **>55% of vertical height remains open for the 3D duel**, with responsive camera zoom keeping both dogs centered inside `10%–90%` screen width.
- **Legible Arcade Numerals:** Use `Plus Jakarta Sans` (`font-variant-numeric: tabular-nums; font-weight: 800`) on live `% FIT` and numerical stats while reserving `Bangers` / `Noto Sans JP` for punchy headlines and `叫！`.
- **Inclusive Play:**
  - Host-configurable **Tap-to-Bark Assist (`Space`)** and automatic Solo Warm-Up mic fallback so players without a working mic can still test, spectate, emote, and duel.
  - **Reduced Motion** toggle (auto-respecting `prefers-reduced-motion: reduce`) disabling camera shake, CSS pulse animations, and heavy particle bursts.
  - Full `:focus-visible` keyboard focus rings, shortcuts (`1–5` emotes, `Space` tap-bark), and an `aria-live="polite"` announcer region.

---

## 3. Technical & Quality Standards

- **Zero XSS Surface:** Escape all player-supplied names, room codes, and hints before HTML rendering.
- **Clean GPU Lifecycle:** Dispose geometries and per-rig materials whenever swapping dog breeds or accessories in `BarkArenaScene`.
- **Modern Audio Pipeline:** Capture mono PCM for MediaPipe YAMNet via `AudioWorkletNode` (zero deprecated `ScriptProcessorNode` warnings), with clean fallback if unsupported.
- **Authoritative & Resilient Room State:** Host-only room setting changes (`hostId` check), explicit `LEAVE_ROOM` handler without browser reload, and `sessionToken`-backed `REJOIN_ROOM` recovery.

---

## 4. Implementation Roadmap & Measurable Acceptance Plan

| Sprint | Scope | Key Deliverables | Verification Gate |
| :--- | :--- | :--- | :--- |
| **Sprint 1 (Current)** | `BB-001` – `BB-012` | Mobile/Desktop layout overhaul, 3D framing + hats + eyebrows + dusk plaza, Emotes, Fever Time, Spectators + Cheers, Rejoin grace, Procedural BGM + Audio Mixer, `AudioWorkletNode`, Alpha Profile & Milestones, Accessibility suite. | `npm test` (expanded unit tests) + `npm run build` + Playwright E2E across Desktop (`1280x800`), Mobile (`390x844`), and 3-tab Online PvP + Spectator, with visual screenshot review. |
| **Sprint 2** | `BB-013` – `BB-017` | Best-of-3 & Breed Roulette, Phase 7 Real Human Audio Corpus Playtest, Server-side similarity verification, 2s Best-Bark highlight replay, EN/中文/日本語 UI. | Human playtest cohort (`>= 4` pairs), audio precision/recall benchmarks (`>= 90%` bark precision), anti-tamper tests. |
| **Sprint 3** | `BB-018` – `BB-020` | 3 selectable 3D arena themes, Web Audio stereo panning, opt-in funnel/balance telemetry. | 60 FPS mobile WebGL profiling + multi-arena regression screenshots. |
