# NEON ASCENT — Level Format Reference

Levels are pure TypeScript data objects conforming to `LevelDefinition` (`src/world/LevelTypes.ts`), authored concisely via helpers in `src/world/LevelDsl.ts` and validated at load time by `src/world/LevelValidator.ts`.

## Top-Level `LevelDefinition`

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Unique identifier (e.g. `'level01'`, `'daily-2026-11-24'`) |
| `index` | `number` | 1-based display index (`1..10`, or `0` for Daily Tower) |
| `name` | `string` | Display title |
| `subtitle` | `string` | Short tagline shown on Level Select and intro toast |
| `parTimeSec` | `number` | Target speedrun par time in seconds |
| `spawn` | `[x, y, z]` | Starting world position for VOLT (must sit above a solid platform) |
| `palette` | `LevelPalette` | `skyBottom`, `skyTop`, `fogColor`, `primary`, `accent`, `platformBase` |
| `music` | `LevelMusicConfig` | `{ bpm, rootMidi, scale: 'minor' \| 'dorian' \| 'phrygian' }` |
| `platforms` | `PlatformDef[]` | Ordered progression of platforms, checkpoints, hazards, and goal |
| `windZones` | `WindZoneDef[]` | Optional lateral force volumes |
| `dashOrbs` | `DashOrbDef[]` | Floating mid-air dash recharge orbs |
| `prompts` | `TutorialPrompt[]` | Optional height-triggered on-screen hints (used in Level 1) |

## Platform Discriminated Union (`PlatformDef`)

| `kind` | Key Properties | Behavior |
| --- | --- | --- |
| `static` | `pos`, `size`, `surface?: 'metal' \| 'glass'` | Solid fixed platform; instanced for performance |
| `moving` | `from`, `to`, `size`, `speed`, `phase?` | Kinematic sine-oscillating platform; carries player velocity |
| `crumble` | `pos`, `size`, `delaySec?`, `respawnSec?` | Shakes on touch, breaks after delay, respawns |
| `ice` | `pos`, `size` | Low-friction sliding surface |
| `bounce` | `pos`, `size`, `impulse?` | Launches player upward with fixed impulse |
| `fake` | `pos`, `size` | Visual tell (subtle flicker); turns intangible on contact |
| `rotatingBar` | `pos`, `length`, `radius`, `speedRad` | Spinning neon sweeper hazard |
| `checkpoint` | `pos`, `size`, `order`, `fake?` | Saves respawn point (or rage-bait fake checkpoint if `fake: true`) |
| `goal` | `pos`, `size` | Summit beacon; triggers level completion |

## Reachability Validation Rules

`validateLevel(level, config)` computes VOLT's physical capabilities directly from `Config.ts`:
- **Max jump height** `H_max = v_jump^2 / (2 * g)`
- **Max horizontal jump + dash reach** derived from air time, `maxRunSpeed`, and `dashDistance`
- Verifies:
  1. Required fields present and non-empty.
  2. Spawn rests directly above a solid platform.
  3. At least one `goal` platform exists.
  4. Every real checkpoint and consecutive main-path solid platform is reachable (accounting for `bounce` pads and nearby `dashOrbs`).
