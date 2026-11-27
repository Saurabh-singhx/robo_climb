# NEON ASCENT — Architecture

## Module Map

```text
src/
├── main.ts                 Bootstrap only: mounts Game to #game-canvas
├── core/
│   ├── Config.ts           Single source of truth for all physics, camera, audio, FX tunables
│   ├── EventBus.ts         Typed pub/sub (discriminated event map, zero stringly-typed payloads)
│   ├── StateMachine.ts     Generic finite state machine (used by Game flow & Player states)
│   ├── Clock.ts            Fixed 60Hz accumulator + alpha interpolation calculator
│   ├── Random.ts           Seeded mulberry32 PRNG (deterministic music, particles, daily tower)
│   ├── Input.ts            Keyboard, Mouse (Pointer Lock), Gamepad, Touch -> normalized InputState
│   └── Game.ts             Top-level orchestrator: owns loop, renderer, scene, subsystems
├── player/
│   ├── PlayerController.ts Pure, DOM-free movement math (accel, coyote, buffer, variable jump, dash)
│   ├── PlayerStates/       Idle, Run, Jump, Fall, Land, Slide, Dash, Dead
│   ├── PlayerView.ts       Procedural VOLT mesh, visor eyes, spring antenna, blob shadow, animation
│   ├── CameraRig.ts        Third-person orbit camera with collision pullback, FOV kick, shake
│   └── Player.ts           Bridges Rapier KinematicCharacterController + PlayerController + PlayerView
├── world/
│   ├── LevelTypes.ts       Discriminated unions for platforms, wind zones, dash orbs, level schema
│   ├── LevelDsl.ts         Ergonomic builder helpers for authoring levels in ~100 lines
│   ├── LevelValidator.ts   Pure reachability & schema validator driven by Config physics formulas
│   ├── LevelLoader.ts      Validates and instantiates meshes + Rapier colliders (InstancedMesh statics)
│   ├── World.ts            Owns active Rapier World, platform runtimes, sky, fog, skyline, disposal
│   ├── platforms/          Static, Moving, Crumble, Ice, BouncePad, Fake, RotatingBar, WindZone, DashOrb, Checkpoint
│   ├── levels/             level01.ts ... level10.ts + index.ts
│   └── Sky.ts, Fog.ts, Skyline.ts  Height-reactive atmospheric backdrop and ground city below
├── audio/
│   ├── AudioEngine.ts      AudioContext lifecycle, buses (sfx/music/ambience), compressor, ducking
│   ├── Reverb.ts           Procedural filtered-noise convolution impulse response
│   ├── Synth.ts            Reusable voice primitives (osc, FM, noise, ADSR, biquad filter)
│   ├── Sfx.ts              16 named procedural recipes with pitch/timing/volume jitter
│   └── Music.ts            Seeded bar-quantized generative synthwave with height-reactive layers
├── fx/
│   ├── Particles.ts        Pooled GPU-friendly InstancedMesh particle emitter
│   ├── Trails.ts           Dash afterimage & motion ribbon pool
│   ├── ScreenShake.ts      Trauma-based decaying camera shake
│   ├── HitStop.ts          Brief simulation freeze frames (40–70ms) on hard landings & checkpoints
│   └── Bloom.ts            EffectComposer: RenderPass -> UnrealBloomPass -> Vignette/Chromatic -> OutputPass
├── systems/
│   ├── SaveSystem.ts       Versioned localStorage persistence with schema migration & try/catch safety
│   ├── Progress.ts         Checkpoints, best height/time/falls per level, height milestones
│   ├── GhostRecorder.ts    Sampled position/yaw recorder + translucent VOLT replay
│   └── DailySeed.ts        Deterministic UTC-date seeded procedural tower generator
├── ui/
│   ├── Hud.ts              Height meter, speedrun timer, falls, best height, dash pip, tutorial prompts
│   ├── Menus.ts            Title, Pause, Settings, Level Select, Results, Photo Mode banner
│   └── Toasts.ts           45+ non-repeating fall taunts & milestone popups
└── debug/
    ├── DebugOverlay.ts     F1 overlay: FPS, draw calls, triangles, player state, height
    └── FreeCam.ts          F2 noclip camera for inspecting and building levels
```

## Data Flow

```text
[Input (KB/Mouse/Pad/Touch)]
            │
            ▼
       [Game.ts] ──── Fixed 60Hz Step ────► [World.ts (Rapier Kinematic Platforms)]
            │                                             │
            │                                             ▼
            │                              [Player.ts + PlayerController.ts]
            │                                             │
            │◄────────── Typed Events via EventBus ───────┘
            │    (player:jump, player:land, player:dash, player:fall,
            │     checkpoint:reached, level:complete, platform:crumble, ...)
            │
            ├──► [AudioEngine / Sfx / Music]   (procedural Web Audio + ducking)
            ├──► [FX (Particles / Trails / ScreenShake / HitStop / Bloom)]
            ├──► [Systems (Progress / SaveSystem / GhostRecorder)]
            └──► [UI (Hud / Menus / Toasts / DebugOverlay)]
```

## Key Invariants

1. **Zero circular imports**: `core/` never imports from `player/`, `world/`, `audio/`, `fx/`, `systems/`, or `ui/`. Subsystems communicate via `EventBus`.
2. **Pure testable core**: `PlayerController.ts`, `LevelValidator.ts`, `SaveSystem.ts`, `Random.ts`, `DailySeed.ts`, and `GhostRecorder.ts` have zero DOM or Three.js dependencies.
3. **Clean disposal**: `World.dispose()` releases every Three.js `BufferGeometry`, `Material`, `InstancedMesh`, and frees the Rapier `World` WASM memory on level switch.
