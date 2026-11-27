# ROBO CLIMB — NEON ASCENT

A punishing, precision 3D neon tower platformer built with Three.js (WebGL2), Rapier3D (`KinematicCharacterController`), and a fully procedural Web Audio synthesizer. Zero external assets, zero runtime network requests.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173`, click **PLAY**, and click the canvas to lock pointer (or drag to orbit camera).

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server on port 5173 |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across `src/` and `tests/` |
| `npm run format:check` | Verify Prettier formatting across `src/` and `tests/` |
| `npm test` | Run Vitest unit tests (movement, touch joystick, level validator, save migration, RNG) |
| `npm run test:e2e` | Run Playwright headless desktop & mobile smoke tests |

## Controls

| Action | Keyboard / Mouse | Mobile Touch (Landscape) | Gamepad |
| --- | --- | --- | --- |
| Move | `W A S D` or Arrow keys | Left Virtual Joystick | Left Stick |
| Look | Mouse (pointer lock or drag) | Drag open screen | Right Stick |
| Jump (hold for higher) | `Space` | Right `JUMP` button | `A` / Cross |
| Air Dash | `Shift` | Right `DASH` button | `X` / Square or `RB` |
| Respawn at Checkpoint | `R` | Top-right `RESET` button | `Y` / Triangle |
| Pause / Menu | `Esc` | Top-right `PAUSE` button | `Start` |
| Fullscreen | Title / Pause menu button | Top-left `FULL` button | — |
| Photo Mode | `P` (press `C` to capture PNG) | — | — |
| Debug Overlay | `F1` | — | — |
| FreeCam (Noclip) | `F2` (`Shift` fast, `C` down) | — | — |

## How to Add a New Level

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

2. Register `level11` in `src/world/levels/index.ts` inside the `LEVELS` array.
3. Run `npm test` — `tests/unit/levelValidation.test.ts` automatically validates that the spawn sits on solid ground, every checkpoint is reachable, and every consecutive jump is within VOLT's physical capabilities derived from `Config.ts`.

## How to Add a New Platform Type

1. **Schema**: Add a new discriminated union member to `PlatformDef` in `src/world/LevelTypes.ts`.
2. **DSL helper**: Export a concise builder function in `src/world/LevelDsl.ts`.
3. **Runtime class**: Create `src/world/platforms/<Type>.ts` implementing `PlatformRuntime` (`update(dt, simTime, reduceFlashing)`, `dispose()`).
4. **Factory wiring**: Handle the new `kind` in `src/world/LevelLoader.ts` and `src/world/LevelValidator.ts`.
5. **Test**: Add unit tests in `tests/unit/levelValidation.test.ts` and verify with `npm run typecheck && npm test`.
