import { checkpoint, goal, ice, platform, wind } from '../LevelDsl';
import type { LevelDefinition, PlatformDef } from '../LevelTypes';

function buildSlipStream(): PlatformDef[] {
  const list: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5)];
  let angle = 0;
  let y = 0;
  const radius = 11;
  for (let i = 1; i <= 46; i += 1) {
    y += 2.15;
    angle += 0.42;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (i === 16) {
      list.push(checkpoint(x, y, z, 4.8, 4.8, 1));
    } else if (i === 32) {
      list.push(checkpoint(x, y, z, 4.8, 4.8, 2));
    } else if (i % 5 === 0) {
      list.push(platform(x, y, z, 3.8, 3.8, 'glass'));
    } else {
      list.push(ice(x, y, z, 4.1, 4.1));
    }
  }
  angle += 0.4;
  y += 2.0;
  list.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 5.8, 5.8));
  return list;
}

/** Level 5: "Slip Stream" — Ice surfaces combined with lateral crosswind zones. */
export const level05: LevelDefinition = {
  id: 'level05',
  index: 5,
  name: 'Slip Stream',
  subtitle: 'Low-friction ice decks under crosswind gusts',
  parTimeSec: 105,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#07172a',
    skyTop: '#0d2b45',
    fogColor: '#091f36',
    primary: '#7ef9ff',
    accent: '#48bfe3',
    platformBase: '#11253a',
  },
  music: { bpm: 122, rootMidi: 52, scale: 'dorian' },
  platforms: buildSlipStream(),
  windZones: [
    wind([0, 22, 0], [28, 10, 28], [6.5, 0, 0]),
    wind([0, 52, 0], [28, 12, 28], [-7.5, 0, 2.5]),
    wind([0, 82, 0], [28, 12, 28], [0, 0, -8.0]),
  ],
  dashOrbs: [],
};
