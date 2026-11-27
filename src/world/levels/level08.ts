import { checkpoint, dashOrb, goal, platform, rotatingBar } from '../LevelDsl';
import type { DashOrbDef, LevelDefinition, PlatformDef } from '../LevelTypes';

function buildSpinnerSpire(): { platforms: PlatformDef[]; orbs: DashOrbDef[] } {
  const platforms: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5)];
  const orbs: DashOrbDef[] = [];
  let angle = 0;
  let y = 0;
  const radius = 11.5;
  for (let i = 1; i <= 54; i += 1) {
    const isOrbGap = i % 6 === 0;
    const prevX = Math.sin(angle) * radius;
    const prevZ = -Math.cos(angle) * radius;
    const prevY = y;

    y += isOrbGap ? 1.7 : 2.15;
    angle += isOrbGap ? 0.68 : 0.42;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;

    if (isOrbGap) {
      orbs.push(dashOrb((prevX + x) / 2, (prevY + y) / 2 + 1.4, (prevZ + z) / 2, 2.4));
    }

    if (i === 18) {
      platforms.push(checkpoint(x, y, z, 4.8, 4.8, 1));
    } else if (i === 38) {
      platforms.push(checkpoint(x, y, z, 4.6, 4.6, 2));
    } else {
      platforms.push(platform(x, y, z, 3.8, 3.8, 'metal'));
      if (i % 4 === 2) {
        const dir = i % 8 === 2 ? 1 : -1;
        platforms.push(rotatingBar(x, y + 1.15, z, 4.6, dir * (1.45 + (i % 3) * 0.25)));
      }
    }
  }
  angle += 0.4;
  y += 2.0;
  platforms.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 5.8, 5.8));
  return { platforms, orbs };
}

const built = buildSpinnerSpire();

/** Level 8: "Spinner Spire" — Rotating hazard sweepers and mid-air dash-orb chains. */
export const level08: LevelDefinition = {
  id: 'level08',
  index: 8,
  name: 'Spinner Spire',
  subtitle: 'Thread rotating laser bars and dash-orb chains',
  parTimeSec: 130,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#240812',
    skyTop: '#0d0618',
    fogColor: '#1a0710',
    primary: '#ff3b5c',
    accent: '#00f7ff',
    platformBase: '#21111a',
  },
  music: { bpm: 132, rootMidi: 44, scale: 'minor' },
  platforms: built.platforms,
  windZones: [],
  dashOrbs: built.orbs,
};
