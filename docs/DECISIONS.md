# NEON ASCENT — Engineering & Design Decisions

Every non-obvious technical and design choice made during development is recorded here.

## 1. KinematicCharacterController Over Dynamic Rigid Body
- **Decision**: Player movement uses pure math in `PlayerController.ts` integrated with Rapier's `KinematicCharacterController` (`computeColliderMovement`) instead of a dynamic rigid body.
- **Why**: Rage platformers demand frame-exact air control, crisp coyote time, variable jump cutoffs, and zero physics-solver bounce or edge snagging. Kinematic sweeps give us deterministic slope snapping, autostep, and clean moving-platform carry velocity.

## 2. Pure Logic Separation for Unit Testing
- **Decision**: `PlayerController`, `LevelValidator`, `SaveSystem`, `Random`, `DailySeed`, and `GhostRecorder` contain zero imports from `three`, `@dimforge/rapier3d-compat`, or browser DOM globals.
- **Why**: Allows Vitest (running in Node) to test movement curves, coyote/buffer windows, all 10 levels' mathematical reachability, and save-schema migrations in milliseconds without WebGL or WASM overhead.

## 3. Static Platform Instancing & Edge Glow Readability
- **Decision**: All `static` platforms in a level are rendered via a single `THREE.InstancedMesh` for dark bodies plus a single `THREE.InstancedMesh` for glowing top-edge trims, while keeping individual Rapier fixed colliders.
- **Why**: Keeps draw calls minimal (targeting 60 fps on mid-tier laptops) while preserving crisp neon silhouette edges so players can accurately judge depth and landing bounds in 3D space.

## 4. Built-in `three/examples/jsm/postprocessing` Pipeline
- **Decision**: Used Three.js's built-in `EffectComposer`, `RenderPass`, `UnrealBloomPass`, custom `ShaderPass` (vignette + fall-speed chromatic aberration), and `OutputPass` rather than adding a separate `postprocessing` npm package.
- **Why**: Keeps dependencies minimal (`three` + `@dimforge/rapier3d-compat` only at runtime) and guarantees version lockstep with `three@0.187.0`.

## 5. Procedural Audio Architecture & Anti-Fatigue Rules
- **Decision**: Every SFX voice routes through `sfxBus` with a shared procedural convolution reverb send, master `DynamicsCompressorNode`, and sidechain-style music bus ducking (-3 dB on heavy landings, checkpoints, and level completion). Every trigger applies 3–5% pitch variation, slight gain/timing jitter, and a last-variant guard so consecutive hits never sound identical.
- **Why**: Eliminates listening fatigue during repeated climb attempts while keeping zero audio file dependencies.

## 6. Fair Rage-Bait Design (Level 7: Liar's Lane)
- **Decision**: Fake platforms and fake checkpoints exhibit a subtle, readable visual tell (faint periodic opacity/emissive micro-flicker and slightly desaturated hue) and emit a comedic descending "bloop" when triggered.
- **Why**: Rage games feel exhilarating when traps are learnable and fair rather than arbitrary.

## 7. Save Schema Versioning & Resilient Storage
- **Decision**: `SaveSystem` stores a versioned JSON payload (`version: 2`) with explicit migration from `v1` and wraps all `localStorage` access in `try/catch` with an in-memory fallback.
- **Why**: Prevents crashes in private-browsing modes or quota-exceeded browsers and guarantees player progress survives future schema upgrades.

## 8. Pinned Current Stable Dependencies
- **Decision**: Pinned exact versions (`three@0.187.0`, `@dimforge/rapier3d-compat@0.21.0`, `vite@8.3.8`, `typescript@6.0.2`, `vitest@5.1.1`, `@playwright/test@1.65.1`, `eslint@10.15.0`, `prettier@3.10.1`) in `package.json`.
- **Why**: Ensures reproducible builds and eliminates surprise breaking changes across environments.


## Portrait browsing and visible HTML — December 2, 2026
- Keep the existing title menu usable in portrait. Require landscape only after a play action; remember the chosen mode/level, start it after rotation, and provide a Back to menu action that cancels the pending launch.
- Render the game title, summary, controls, and guide link in `index.html`, then move the same DOM elements into the interactive menu. Content remains visible without JavaScript and the menu retains a single H1 when revisited.
- Preserve gameplay orientation protection: rotating during play pauses the game. Returning to the title menu disables the guard.
- Verify portrait, landscape, desktop, narrow 320px layouts, and JavaScript-disabled content in Chromium. Google indexing and physical-device fullscreen behavior are not guaranteed by these checks.
