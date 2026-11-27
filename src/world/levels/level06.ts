import { bounce, checkpoint, goal, platform } from '../LevelDsl';
import type { LevelDefinition, PlatformDef } from '../LevelTypes';

function buildBounceHouse(): PlatformDef[] {
  const list: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5)];
  let angle = 0;
  let y = 0;
  const radius = 10;
  for (let i = 1; i <= 32; i += 1) {
    const isBouncePrev = i > 1 && (i - 1) % 2 === 1;
    y += isBouncePrev ? 5.8 : 1.9;
    angle += 0.44;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (i === 12) {
      list.push(checkpoint(x, y, z, 4.8, 4.8, 1));
    } else if (i === 24) {
      list.push(checkpoint(x, y, z, 4.8, 4.8, 2));
    } else if (i % 2 === 1) {
      list.push(bounce(x, y, z, 3.6, 3.6, 20.5));
    } else {
      list.push(platform(x, y, z, 4.0, 4.0, 'metal'));
    }
  }
  angle += 0.4;
  y += 2.0;
  list.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 6, 6));
  return list;
}

/** Level 6: "Bounce House" — High-altitude vertical chains powered by spring pads. */
export const level06: LevelDefinition = {
  id: 'level06',
  index: 6,
  name: 'Bounce House',
  subtitle: 'Vertical rocket ascents via neon spring pads',
  parTimeSec: 95,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#081e12',
    skyTop: '#0d142a',
    fogColor: '#091a16',
    primary: '#39ff14',
    accent: '#00f0ff',
    platformBase: '#112219',
  },
  music: { bpm: 128, rootMidi: 46, scale: 'minor' },
  platforms: buildBounceHouse(),
  windZones: [],
  dashOrbs: [],
};
