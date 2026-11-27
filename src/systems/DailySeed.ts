import { hashStringToSeed, SeededRandom } from '../core/Random';
import {
  bounce,
  checkpoint,
  crumble,
  dashOrb,
  fake,
  goal,
  ice,
  moving,
  platform,
  rotatingBar,
  wind,
} from '../world/LevelDsl';
import type { DashOrbDef, LevelDefinition, PlatformDef, WindZoneDef } from '../world/LevelTypes';

/** Returns a deterministic YYYY-MM-DD UTC date string for the daily challenge. */
export function getUtcDateKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Deterministically generates a playable Daily Challenge tower from the UTC date,
 * reusing all standard platform types and guaranteed to pass LevelValidator.
 */
export function generateDailyTower(date: Date = new Date()): LevelDefinition {
  const dateKey = getUtcDateKey(date);
  const seed = hashStringToSeed(`NEON-ASCENT-DAILY-${dateKey}`);
  const rng = new SeededRandom(seed);

  const platforms: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5, 'metal')];
  const windZones: WindZoneDef[] = [];
  const dashOrbs: DashOrbDef[] = [];

  let angle = 0;
  let y = 0;
  const radius = 11;
  const steps = 42;
  let prevBounce = false;

  for (let i = 1; i <= steps; i += 1) {
    const prevX = Math.sin(angle) * radius;
    const prevZ = -Math.cos(angle) * radius;
    const prevY = y;

    y += prevBounce ? 5.4 : rng.range(1.85, 2.2);
    angle += rng.range(0.38, 0.48);
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    prevBounce = false;

    if (i === 15) {
      platforms.push(checkpoint(x, y, z, 4.8, 4.8, 1));
      continue;
    }
    if (i === 30) {
      platforms.push(checkpoint(x, y, z, 4.8, 4.8, 2));
      continue;
    }

    const roll = rng.next();
    if (roll < 0.16) {
      platforms.push(crumble(x, y, z, 3.5, 3.5, 0.58, 3.0));
    } else if (roll < 0.3) {
      platforms.push(ice(x, y, z, 3.8, 3.8));
    } else if (roll < 0.44) {
      platforms.push(
        moving({
          from: [x - 1.4, y, z],
          to: [x + 1.4, y, z],
          size: [3.5, 0.7, 3.5],
          speed: rng.range(1.3, 1.9),
          phase: rng.range(0, Math.PI * 2),
        }),
      );
    } else if (roll < 0.54 && i < steps - 2) {
      platforms.push(bounce(x, y, z, 3.6, 3.6, 20.5));
      prevBounce = true;
    } else {
      platforms.push(platform(x, y, z, 3.6, 3.6, roll < 0.75 ? 'metal' : 'glass'));
      if (roll > 0.88) {
        platforms.push(rotatingBar(x, y + 1.15, z, 4.2, rng.range(1.3, 1.8)));
      } else if (roll > 0.8) {
        platforms.push(fake(x + Math.sin(angle) * 4.1, y, z - Math.cos(angle) * 4.1, 3.3, 3.3));
      }
      if (i % 9 === 0) {
        dashOrbs.push(dashOrb((prevX + x) / 2, (prevY + y) / 2 + 1.3, (prevZ + z) / 2));
      }
    }
  }

  windZones.push(wind([0, y * 0.45, 0], [30, 12, 30], [rng.range(-7.5, 7.5), 0, rng.range(-3, 3)]));

  angle += 0.4;
  y += 2.0;
  platforms.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 6, 6));

  const palettes = [
    {
      skyBottom: '#0a1226',
      skyTop: '#1f0b30',
      fogColor: '#0f1028',
      primary: '#00f0ff',
      accent: '#ff2bd6',
      platformBase: '#13182d',
    },
    {
      skyBottom: '#1c0916',
      skyTop: '#081224',
      fogColor: '#160b1c',
      primary: '#ffbe0b',
      accent: '#00ffd5',
      platformBase: '#1d1424',
    },
    {
      skyBottom: '#071c1b',
      skyTop: '#160a2e',
      fogColor: '#0b1822',
      primary: '#39ff14',
      accent: '#ff3b5c',
      platformBase: '#112224',
    },
  ] as const;

  const chosenPalette = rng.pick(palettes);

  return {
    id: `daily-${dateKey}`,
    index: 0,
    name: `Daily Tower (${dateKey})`,
    subtitle: 'Seeded daily climb — same tower worldwide today',
    parTimeSec: 110,
    spawn: [0, 1.4, 0],
    palette: chosenPalette,
    music: {
      bpm: rng.int(118, 134),
      rootMidi: rng.pick([43, 45, 48, 50, 52]),
      scale: rng.pick(['minor', 'dorian', 'phrygian']),
    },
    platforms,
    windZones,
    dashOrbs,
  };
}
