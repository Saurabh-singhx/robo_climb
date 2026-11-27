import { checkpoint, dashOrb, goal, platform } from '../LevelDsl';
import type { LevelDefinition, PlatformDef } from '../LevelTypes';

function buildSteps(): PlatformDef[] {
  const list: PlatformDef[] = [platform(0, 0, 0, 7, 7, 'metal')];
  let angle = 0;
  let y = 0;
  const radius = 8.5;
  for (let i = 1; i <= 29; i += 1) {
    y += 2.1;
    angle += 0.42;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (i === 10) {
      list.push(checkpoint(x, y, z, 5.2, 5.2, 1));
    } else if (i === 20) {
      list.push(checkpoint(x, y, z, 5.0, 5.0, 2));
    } else {
      const size = i < 8 ? 4.8 : i < 18 ? 4.2 : 3.8;
      list.push(platform(x, y, z, size, size, i % 3 === 0 ? 'glass' : 'metal'));
    }
  }
  angle += 0.4;
  y += 2.1;
  list.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 6, 6));
  return list;
}

/** Level 1: "First Steps" — Tutorial ascent introducing jump, coyote time, and air dash. */
export const level01: LevelDefinition = {
  id: 'level01',
  index: 1,
  name: 'First Steps',
  subtitle: 'Learn jump height, coyote time, and air dash',
  parTimeSec: 55,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#081024',
    skyTop: '#100a2a',
    fogColor: '#0b1228',
    primary: '#00f0ff',
    accent: '#ff2bd6',
    platformBase: '#12182b',
  },
  music: { bpm: 112, rootMidi: 45, scale: 'minor' },
  platforms: buildSteps(),
  windZones: [],
  dashOrbs: [dashOrb(0, 44.5, 8.5)],
  prompts: [
    { minY: -2, maxY: 8, text: 'WASD to move · SPACE to jump (hold longer = higher jump)' },
    {
      minY: 12,
      maxY: 22,
      text: 'COYOTE TIME: You can still jump a split-second after leaving a ledge',
    },
    {
      minY: 26,
      maxY: 40,
      text: 'Press SHIFT in mid-air to AIR DASH · Recharges on landing or Dash Orbs',
    },
    {
      minY: 46,
      maxY: 64,
      text: 'Press R anytime to respawn at your last checkpoint · Reach the gold beacon!',
    },
  ],
};
