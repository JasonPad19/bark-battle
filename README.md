# 叫！ Bark Battle

An online 3D player-vs-player dog-barking battle game built with **Three.js**, **Web Audio API**, **WebSockets**, and **WebRTC**.

Players join an online room, pick a dog breed (Pomeranian, Shiba Inu, Siberian Husky, Bulldog, Chihuahua, or Beagle), and bark into their microphone. A real-time acoustic DSP analyzer evaluates bark authenticity and dog-breed similarity to drive a 30-second tug-of-war showdown in a stylized sepia town plaza.

## Features

- **Stylized 3D Three.js Arena**: Cel-shaded toon materials with dark ink outlines, warm sepia European/Japanese street plaza (`カフェ` / `本屋`), vintage streetlamp, bicycle, strolling silhouettes, and reactive bark shockwave particles.
- **6 Expressive Dog Breeds**: Articulated jaws, fangs, tongues, wide expressive eyes, flapping/perking ears, and distinct acoustic target profiles:
  - **Pomeranian** — High-pitched rapid yips
  - **Shiba Inu** — Crisp expressive mid-high barks
  - **Siberian Husky** — Sustained pitch-sweeping howl-barks
  - **Bulldog** — Deep chesty woofs & raspy growls
  - **Chihuahua** — Ultra-high rapid-fire yaps
  - **Beagle** — Resonant double-baying hunter barks
- **Pure Browser Acoustic Dog-Similarity Engine**: Extracts fundamental pitch (`F0` autocorrelation), spectral centroid, harmonicity vs. noise, onset attack sharpness, burst duration, pitch glide, and bark cadence—rewarding genuine dog-like barks over flat shouting or mic blowing.
- **Online Room PvP + Live Voice**: Create or join 5-character room codes, choose **Target Breed Match** or **Freestyle (Any Dog Kind)** mode, hear your opponent's barks via WebRTC peer audio, and compete on an authoritative tug-of-war power bar with early K.O. support.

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
