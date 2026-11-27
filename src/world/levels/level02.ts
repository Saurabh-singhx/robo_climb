import { checkpoint, dashOrb, goal, platform } from '../LevelDsl';
import type { LevelDefinition, PlatformDef } from '../LevelTypes';

function buildAlley(): PlatformDef[] {
  const list: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5)];
  let angle = 0;
  let y = 0;
  const radius = 10;
  for (let i = 1; i <= 34; i += 1) {
    const longJump = i % 5 === 0;
    y += longJump ? 1.85 : 2.15;
    angle += longJump ? 0.56 : 0.44;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (i === 12) {
      list.push(checkpoint(x, y, z, 4.8, 4.8, 1));
    } else if (i === 24) {
      list.push(checkpoint(x, y, z, 4.6, 4.6, 2));
    } else {
      const w = longJump ? 3.2 : 3.5;
      const d = i % 2 === 0 ? 2.6 : 3.4;
      list.push(platform(x, y, z, w, d, i % 4 === 0 ? 'glass' : 'metal'));
    }
  }
  angle += 0.42;
  y += 2.0;
  list.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 5.8, 5.8));
  return list;
}

/** Level 2: "Neon Alley" — Narrower ledges and first long dash-assisted leaps. */
export const level02: LevelDefinition = {
  id: 'level02',
  index: 2,
  name: 'Neon Alley',
  subtitle: 'Narrow ledges and committed long jumps',
  parTimeSec: 70,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#120826',
    skyTop: '#240836',
    fogColor: '#160a2a',
    primary: '#ff2bd6',
    accent: '#00f0ff',
    platformBase: '#1a122e',
  },
  music: { bpm: 118, rootMidi: 48, scale: 'minor' },
  platforms: buildAlley(),
  windZones: [],
  dashOrbs: [dashOrb(7.5, 22.5, 6.5), dashOrb(-7.5, 51.5, -6.5)],
};
