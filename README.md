# Robo Climb — Neon Ascent

A punishing, precision 3D neon tower platformer built with **Three.js (WebGL2)**, **Rapier3D** (`KinematicCharacterController`), and a **100% procedural Web Audio synthesizer**. Zero external 3D models, textures, or audio files.

**Play Live:** [roboclimb.browsergame.fun](https://roboclimb.browsergame.fun) · **Portal:** [browsergame.fun/games/robo-climb](https://browsergame.fun/games/robo-climb/)

---

## Key Features

- **Precision 3D Platforming:** Fixed 60 Hz simulation with alpha render interpolation, variable-height jumping, coyote time, jump buffering, horizontal air dash, and kinetic velocity transfer from moving platforms.
- **Rapier3D Kinematic Physics:** Ground snapping, 45° slope traversal, autostep, and per-frame collision resolution via `@dimforge/rapier3d-compat`.
- **10 Handcrafted Tower Levels + Daily Tower:** Climb from *First Steps* to *The Summit* (`src/world/levels/level01.ts`–`level10.ts`), or take on the deterministic **UTC Daily Challenge Tower** (`src/systems/DailySeed.ts`).
- **Rich Hazard Ecosystem:** Static ledges, sine-oscillating moving platforms, timed crumble tiles, low-friction ice surfaces, vertical rocket bounce pads, flickering fake platforms, rotating neon laser sweepers, lateral crosswind zones, mid-air dash reset orbs, and checkpoints.
- **Ghost Replays & Speedrun HUD:** Race against your translucent personal-best ghost (`GhostRecorder.ts`) with real-time altitude tracking, par time targets, and fall counters.
- **100% Procedural Audio & Post-Processing:** Height-reactive generative synthwave music, 16 procedural SFX recipes with convolution reverb, `UnrealBloomPass`, chromatic aberration, hitstop freeze frames, and trauma-based screen shake.
- **Photo Mode & Diagnostics:** Freeze action to frame and export full-resolution PNGs (`P` / `C`), inspect runtime telemetry (`F1`), or fly freely with noclip (`F2`).
- **Global Leaderboards & Community:** Syncs runs and threaded comments with `api.browsergame.fun` alongside versioned `localStorage` save migration.

---

## Quick Start

### Prerequisites

- **Node.js** `20+` (see `.nvmrc`)
- **npm**

### Install & Run

```bash
npm install
npm run dev
```

Open `http://localhost:5173`, click **PLAY**, and click the canvas to lock pointer (or drag to orbit the camera).

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port `5173` |
| `npm run build` | Type-check (`tsc --noEmit`) and build production bundle to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run typecheck` | Run strict TypeScript check |
| `npm run lint` | Run ESLint across `src/` and `tests/` |
| `npm run format` | Format `src/` and `tests/` with Prettier |
| `npm run format:check` | Verify Prettier formatting |
| `npm test` | Run Vitest unit suite (8 files, 27 tests) |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run test:e2e` | Run Playwright headless desktop & mobile smoke tests |
| `npm run deploy` | Build production bundle and deploy via Wrangler (`wrangler.jsonc`) |

### Environment Variables

Copy `.env.example` to `.env` if needed:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_POSTHOG_KEY` | *(unset)* | Optional PostHog analytics key (analytics is a no-op if unset) |
| `VITE_POSTHOG_HOST` | `https://us.i.posthog.com` | PostHog ingestion host |
| `VITE_API_URL` | `https://api.browsergame.fun` | Leaderboard & community API base URL |

---

## Controls

| Action | Keyboard / Mouse | Mobile Touch (Landscape) | Gamepad |
| :--- | :--- | :--- | :--- |
| **Move** | `W A S D` or Arrow keys | Left Virtual Joystick | Left Stick |
| **Camera Look** | Mouse (Pointer Lock or drag) | Drag open screen | Right Stick |
| **Jump (hold for height)** | `Space` | Right `JUMP` button | `A` / Cross |
| **Air Dash** | `Shift` | Right `DASH` button | `X` / Square or `RB` |
| **Respawn at Checkpoint** | `R` | Top-right `RESET` button | `Y` / Triangle |
| **Pause / Menu** | `Esc` | Top-right `PAUSE` button | `Start` |
| **Fullscreen** | Title / Pause menu button | Top-left `FULL` button | — |
| **Photo Mode** | `P` (`C` to capture PNG) | — | — |
| **Debug Overlay** | `F1` | — | — |
| **FreeCam (Noclip)** | `F2` (`Shift` fast, `C` down) | — | — |

---

## Project Architecture

```text
src/
├── main.ts                 # Bootstrap entry mounting Game to #game-canvas
├── core/                   # Config, Clock (60 Hz), EventBus, StateMachine, Input, Random, Game
├── player/                 # Pure PlayerController, PlayerStates, PlayerView, CameraRig, Rapier bridge
├── world/
│   ├── levels/             # Handcrafted levels (level01.ts – level10.ts) & registry
│   ├── platforms/          # Static, Moving, Crumble, Ice, BouncePad, Fake, RotatingBar, WindZone, DashOrb, Checkpoint
│   └── ...                 # LevelDsl, LevelTypes, LevelValidator, LevelLoader, Sky, Fog, Skyline
├── audio/                  # Web Audio engine, procedural SFX, convolution reverb, height-reactive synthwave
├── fx/                     # InstancedMesh particles, dash trails, screen shake, hitstop, UnrealBloomPass
├── systems/                # SaveSystem, Progress, GhostRecorder, DailySeed, Analytics, BackendSync, bgClient
├── ui/                     # HUD, Menus, Community modals, Toasts
└── debug/                  # DebugOverlay (F1) & FreeCam (F2)
```

### Further Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Detailed module map and data flow
- [`docs/LEVEL_FORMAT.md`](docs/LEVEL_FORMAT.md) — Level schema and authoring reference
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Engineering and physics design decisions
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — Planned milestones and post-v1 features

---

## Extending Content

### Add a New Level

1. Create `src/world/levels/level11.ts` using the typed DSL helpers from `src/world/LevelDsl.ts`:

```ts
import { checkpoint, goal, moving, platform } from '../LevelDsl';
import type { LevelDefinition } from '../LevelTypes';

export const level11: LevelDefinition = {
  id: 'level11',
  index: 11,
  name: 'Skyline Spire',
  subtitle: 'Custom vertical climb',
  parTimeSec: 90,
  spawn: [0, 1.5, 0],
  palette: {
    skyBottom: '#0b0920',
    skyTop: '#1d0d3a',
    fogColor: '#120b28',
    primary: '#00f0ff',
    accent: '#ff2bd6',
    platformBase: '#13182b',
  },
  music: { bpm: 124, rootMidi: 48, scale: 'minor' },
  platforms: [
    platform(0, 0, 0, 6, 6),
    platform(0, 2.2, -5.5, 4, 4),
    moving({ from: [0, 4.4, -11], to: [4, 4.4, -11], size: [3.5, 0.7, 3.5], speed: 1.6 }),
    checkpoint(0, 6.6, -16, 4.5, 4.5, 1),
    goal(0, 9.0, -21, 5, 5),
  ],
  windZones: [],
  dashOrbs: [],
};
```

2. Register `level11` in `src/world/levels/index.ts` inside `LEVELS`.
3. Run `npm test` — `tests/unit/levelValidation.test.ts` automatically verifies spawn grounding, checkpoint reachability, and physical jump feasibility against `Config.ts`.

### Add a New Platform Type

1. Add a discriminated union member to `PlatformDef` in `src/world/LevelTypes.ts`.
2. Export a builder helper in `src/world/LevelDsl.ts`.
3. Create `src/world/platforms/<Type>.ts` implementing `PlatformRuntime`.
4. Wire the new `kind` in `src/world/LevelLoader.ts` and `src/world/LevelValidator.ts`.
5. Add validation coverage in `tests/unit/levelValidation.test.ts` and run `npm run typecheck && npm test`.

---

## Testing & Deployment

- **Unit Tests (`npm test`):** Covers deterministic RNG, input normalization, touch joystick math, movement physics, Rapier physics world integration, save schema migration, analytics, and automated level reachability validation.
- **E2E Tests (`npm run test:e2e`):** Headless Playwright desktop and mobile smoke checks.
- **Cloudflare Pages / Wrangler:** Pre-configured in `wrangler.jsonc` (`assets.directory: "./dist"`). Build with `npm run build` or deploy directly with `npm run deploy`.
