import {
  bounce,
  checkpoint,
  crumble,
  dashOrb,
  goal,
  ice,
  moving,
  platform,
  rotatingBar,
  wind,
} from '../LevelDsl';
import type { DashOrbDef, LevelDefinition, PlatformDef } from '../LevelTypes';

function buildStaticStorm(): { platforms: PlatformDef[]; orbs: DashOrbDef[] } {
  const platforms: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5)];
  const orbs: DashOrbDef[] = [];
  let angle = 0;
  let y = 0;
  const radius = 12;

  for (let i = 1; i <= 60; i += 1) {
    const prevWasBounce = i > 1 && (i - 1) % 10 === 7;
    const prevX = Math.sin(angle) * radius;
    const prevZ = -Math.cos(angle) * radius;
    const prevY = y;

    y += prevWasBounce ? 5.6 : 2.1;
    angle += 0.44;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;

    // Only ONE checkpoint early on -> long, punishing no-checkpoint upper stretch.
    if (i === 18) {
      platforms.push(checkpoint(x, y, z, 4.6, 4.6, 1));
      continue;
    }

    const mod = i % 10;
    if (mod === 2 || mod === 5) {
      platforms.push(crumble(x, y, z, 3.3, 3.3, 0.52, 2.8));
    } else if (mod === 3 || mod === 4) {
      platforms.push(ice(x, y, z, 3.6, 3.6));
    } else if (mod === 6) {
      platforms.push(
        moving({
          from: [x - 1.6, y, z],
          to: [x + 1.6, y, z],
          size: [3.3, 0.7, 3.3],
          speed: 1.75,
          phase: i,
        }),
      );
    } else if (mod === 7) {
      platforms.push(bounce(x, y, z, 3.4, 3.4, 20.5));
    } else {
      platforms.push(platform(x, y, z, 3.4, 3.4, 'metal'));
      if (mod === 9) {
        platforms.push(rotatingBar(x, y + 1.15, z, 4.2, 1.7));
      }
      if (mod === 0) {
        orbs.push(dashOrb((prevX + x) / 2, (prevY + y) / 2 + 1.3, (prevZ + z) / 2));
      }
    }
  }
  angle += 0.4;
  y += 2.0;
  platforms.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 5.8, 5.8));
  return { platforms, orbs };
}

const built = buildStaticStorm();

/** Level 9: "Static Storm" — Mixed hazards and a punishing single-checkpoint stretch. */
export const level09: LevelDefinition = {
  id: 'level09',
  index: 9,
  name: 'Static Storm',
  subtitle: 'One checkpoint. Every hazard. Zero mercy.',
  parTimeSec: 165,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#0a0b24',
    skyTop: '#1c0528',
    fogColor: '#0e0a24',
    primary: '#a855f7',
    accent: '#00f0ff',
    platformBase: '#15122b',
  },
  music: { bpm: 136, rootMidi: 42, scale: 'phrygian' },
  platforms: built.platforms,
  windZones: [
    wind([0, 65, 0], [32, 14, 32], [8.5, 0, -2]),
    wind([0, 118, 0], [32, 16, 32], [-8.5, 0, 3]),
  ],
  dashOrbs: built.orbs,
};
