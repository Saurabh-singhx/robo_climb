import { checkpoint, crumble, goal, platform } from '../LevelDsl';
import type { LevelDefinition, PlatformDef } from '../LevelTypes';

function buildCrumbleRow(): PlatformDef[] {
  const list: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5)];
  let angle = 0;
  let y = 0;
  const radius = 10.5;
  for (let i = 1; i <= 42; i += 1) {
    y += 2.15;
    angle += 0.44;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (i === 15) {
      list.push(checkpoint(x, y, z, 4.6, 4.6, 1));
    } else if (i === 30) {
      list.push(checkpoint(x, y, z, 4.6, 4.6, 2));
    } else if (i % 4 === 0) {
      list.push(platform(x, y, z, 3.6, 3.6));
    } else {
      const delay = i > 28 ? 0.52 : 0.68;
      list.push(crumble(x, y, z, 3.5, 3.5, delay, 3.0));
    }
  }
  angle += 0.4;
  y += 2.0;
  list.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 5.8, 5.8));
  return list;
}

/** Level 4: "Crumble Row" — High-tempo chain of crumbling platforms. */
export const level04: LevelDefinition = {
  id: 'level04',
  index: 4,
  name: 'Crumble Row',
  subtitle: 'Never hesitate on unstable neon tiles',
  parTimeSec: 90,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#220b0d',
    skyTop: '#16071c',
    fogColor: '#1d0a12',
    primary: '#ff6b35',
    accent: '#ffd166',
    platformBase: '#241418',
  },
  music: { bpm: 126, rootMidi: 43, scale: 'phrygian' },
  platforms: buildCrumbleRow(),
  windZones: [],
  dashOrbs: [],
};
