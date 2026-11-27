import { checkpoint, goal, moving, platform } from '../LevelDsl';
import type { LevelDefinition, PlatformDef } from '../LevelTypes';

function buildGarden(): PlatformDef[] {
  const list: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5, 'glass')];
  let angle = 0;
  let y = 0;
  const radius = 10.5;
  for (let i = 1; i <= 38; i += 1) {
    y += 2.15;
    angle += 0.43;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (i === 14) {
      list.push(checkpoint(x, y, z, 4.8, 4.8, 1));
    } else if (i === 27) {
      list.push(checkpoint(x, y, z, 4.6, 4.6, 2));
    } else if (i % 3 !== 0) {
      const tangentX = Math.cos(angle) * 2.6;
      const tangentZ = Math.sin(angle) * 2.6;
      list.push(
        moving({
          from: [x - tangentX * 0.5, y, z - tangentZ * 0.5],
          to: [x + tangentX * 0.5, y + (i % 4 === 0 ? 1.2 : 0), z + tangentZ * 0.5],
          size: [3.6, 0.7, 3.6],
          speed: 1.3 + (i % 4) * 0.25,
          phase: i * 0.9,
        }),
      );
    } else {
      list.push(platform(x, y, z, 3.6, 3.6, 'glass'));
    }
  }
  angle += 0.4;
  y += 2.0;
  list.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 5.8, 5.8));
  return list;
}

/** Level 3: "Glass Garden" — Kinetic moving platforms with momentum carry jumps. */
export const level03: LevelDefinition = {
  id: 'level03',
  index: 3,
  name: 'Glass Garden',
  subtitle: 'Ride momentum across shifting glass terraces',
  parTimeSec: 85,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#071b24',
    skyTop: '#0a2b38',
    fogColor: '#09212c',
    primary: '#00ffd5',
    accent: '#7b61ff',
    platformBase: '#102430',
  },
  music: { bpm: 120, rootMidi: 50, scale: 'dorian' },
  platforms: buildGarden(),
  windZones: [],
  dashOrbs: [],
};
