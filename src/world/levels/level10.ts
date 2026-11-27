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
} from '../LevelDsl';
import type { DashOrbDef, LevelDefinition, PlatformDef } from '../LevelTypes';

function buildSummit(): { platforms: PlatformDef[]; orbs: DashOrbDef[] } {
  const platforms: PlatformDef[] = [platform(0, 0, 0, 7, 7, 'metal')];
  const orbs: DashOrbDef[] = [];
  let angle = 0;
  let y = 0;
  const radius = 12.5;

  for (let i = 1; i <= 72; i += 1) {
    const prevWasBounce = i > 1 && (i - 1) % 12 === 8;
    const prevX = Math.sin(angle) * radius;
    const prevZ = -Math.cos(angle) * radius;
    const prevY = y;

    y += prevWasBounce ? 5.6 : 2.1;
    angle += 0.43;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;

    if (i === 24) {
      platforms.push(checkpoint(x, y, z, 4.8, 4.8, 1));
      continue;
    }
    if (i === 48) {
      platforms.push(checkpoint(x, y, z, 4.8, 4.8, 2));
      continue;
    }
    if (i === 62) {
      // Classic late-climb rage-bait fake checkpoint radially beside the real platform.
      platforms.push(
        checkpoint(x + Math.sin(angle) * 4.4, y, z - Math.cos(angle) * 4.4, 4.2, 4.2, 99, true),
      );
    }

    const mod = i % 12;
    if (mod === 2 || mod === 10) {
      platforms.push(crumble(x, y, z, 3.3, 3.3, 0.5, 2.7));
    } else if (mod === 4 || mod === 5) {
      platforms.push(ice(x, y, z, 3.6, 3.6));
    } else if (mod === 6 || mod === 11) {
      const tx = Math.cos(angle) * 2.2;
      const tz = Math.sin(angle) * 2.2;
      platforms.push(
        moving({
          from: [x - tx * 0.5, y, z - tz * 0.5],
          to: [x + tx * 0.5, y, z + tz * 0.5],
          size: [3.3, 0.7, 3.3],
          speed: 1.85,
          phase: i * 0.7,
        }),
      );
    } else if (mod === 8) {
      platforms.push(bounce(x, y, z, 3.5, 3.5, 20.5));
    } else {
      platforms.push(platform(x, y, z, 3.4, 3.4, i % 2 === 0 ? 'glass' : 'metal'));
      if (mod === 3) {
        platforms.push(fake(x + Math.sin(angle) * 4.0, y, z - Math.cos(angle) * 4.0, 3.3, 3.3));
      }
      if (mod === 7) {
        platforms.push(rotatingBar(x, y + 1.15, z, 4.5, 1.85 * (i % 2 === 0 ? 1 : -1)));
      }
      if (mod === 9) {
        orbs.push(dashOrb((prevX + x) / 2, (prevY + y) / 2 + 1.4, (prevZ + z) / 2, 2.2));
      }
    }
  }

  angle += 0.4;
  y += 2.1;
  platforms.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 6.5, 6.5));
  return { platforms, orbs };
}

const built = buildSummit();

/** Level 10: "The Summit" — Grand 176m finale combining every mechanic in the tower. */
export const level10: LevelDefinition = {
  id: 'level10',
  index: 10,
  name: 'The Summit',
  subtitle: 'Everything combined — conquer the neon spire',
  parTimeSec: 240,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#0a0720',
    skyTop: '#03030c',
    fogColor: '#0a0822',
    primary: '#00f0ff',
    accent: '#ffb800',
    platformBase: '#12142a',
  },
  music: { bpm: 140, rootMidi: 45, scale: 'minor' },
  platforms: built.platforms,
  windZones: [
    wind([0, 48, 0], [34, 14, 34], [7.5, 0, 0]),
    wind([0, 108, 0], [34, 14, 34], [-8.5, 0, 2]),
    wind([0, 152, 0], [34, 14, 34], [0, 0, 9.0]),
  ],
  dashOrbs: built.orbs,
};
