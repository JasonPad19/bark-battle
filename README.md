# 叫！ Bark Battle

An online 3D player-vs-player dog-barking battle game built with **Three.js**, **Web Audio API + MediaPipe YAMNet**, **WebSockets**, and **WebRTC**.

Players join an online room (or warm up solo against an AI dog), customize their dog breed and 3D accessory, and bark into their microphone. A real-time acoustic DSP + ML pipeline evaluates bark authenticity and breed similarity to drive an arcade tug-of-war showdown—climaxing in **1.5x Fever Time** during the final 10 seconds.

## Features

- **Stylized 3D Dusk Plaza Arena**: Cel-shaded toon materials with dark ink outlines, painted dusk sky dome, warm sepia street plaza (`カフェ` / `本屋` with patio tables), vintage streetlamp, bicycle, drifting dusk motes, and responsive desktop/mobile portrait camera framing.
- **6 Expressive Dog Breeds + 3D Accessories**: Articulated jaws, fangs, tongues, expressive comic eyebrows, wide popping eyes, and 6 selectable accessories (**Wizard Hat**, **Alpha Crown**, **Cool Shades**, **Hero Bandana**, **Plaza Flower**, or **None**):
  - **Pomeranian** — High-pitched rapid yips
  - **Shiba Inu** — Crisp expressive mid-high barks
  - **Siberian Husky** — Sustained pitch-sweeping howl-barks
  - **Bulldog** — Deep chesty woofs & raspy growls
  - **Chihuahua** — Ultra-high rapid-fire yaps
  - **Beagle** — Resonant double-baying hunter barks
- **Hybrid Browser Acoustic Dog-Similarity Engine**: Combines linear-power FFT spectral analysis, `F0` autocorrelation pitch tracking, spectral flux onset sharpness, and non-blocking **MediaPipe YAMNet** (`AudioWorkletNode`) verification, plus live `↑ Higher / ↓ Deeper` pitch tuning indicators.
- **Harbour Social Fun Pillars**:
  - **5 Quick Comic Emotes (`1–5` keys)** with synced 3D dog reactions and floating speech bubbles.
  - **Live Spectator Mode & Crowd Cheer Rail** (`😤 🔥 😂 👏 🐶 😎`) when joining active/full rooms.
  - **FEVER TIME (Final 10s, 1.5x Power)** with fiery sunset lighting, horn SFX, and boosted BGM tempo.
  - **Alpha Profile, 6 Milestones, Match Superlatives & Copyable Brag Card**.
  - **Audio Mixer** (Master volume, procedural Lobby/Battle/Fever BGM, SFX, Opponent Voice), **Tap-to-Bark (`Space`) Accessibility Assist**, **Reduced Motion** support, and **12s WebSocket Reconnect Grace**.

## Quick Start

```bash
npm install
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- WebSocket server: `ws://localhost:3001/ws` (proxied automatically via `/ws`)

## Production Build & Run

```bash
npm run build
npm start
```

## Tests

```bash
npm test
```

## Experience Excellence Documentation

- [`docs/EXPERIENCE_AUDIT.md`](./docs/EXPERIENCE_AUDIT.md) — Baseline experience audit, player journey map, quality scorecard, and top-20 gaps
- [`docs/BACKLOG.md`](./docs/BACKLOG.md) — Prioritized Sprints 1–3 backlog & acceptance tracking
- [`docs/DESIGN_AND_ROADMAP.md`](./docs/DESIGN_AND_ROADMAP.md) — Target Harbour social design, visual/audio standards, and roadmap
- [`docs/FINAL_ASSESSMENT.md`](./docs/FINAL_ASSESSMENT.md) — Before-and-after verification report
