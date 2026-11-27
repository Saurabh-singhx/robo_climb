import { checkpoint, crumble, fake, goal, platform } from '../LevelDsl';
import type { LevelDefinition, PlatformDef } from '../LevelTypes';

function buildLiarsLane(): PlatformDef[] {
  const list: PlatformDef[] = [platform(0, 0, 0, 6.5, 6.5)];
  let angle = 0;
  let y = 0;
  const radius = 10.5;
  for (let i = 1; i <= 50; i += 1) {
    y += 2.15;
    angle += 0.42;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    if (i === 16) {
      list.push(checkpoint(x, y, z, 4.6, 4.6, 1));
    } else if (i === 28) {
      // Rage-bait fake checkpoint placed radially beside the real route with subtle flicker tell.
      list.push(
        checkpoint(x + Math.sin(angle) * 4.4, y, z - Math.cos(angle) * 4.4, 4.2, 4.2, 99, true),
      );
      list.push(platform(x, y, z, 3.6, 3.6, 'glass'));
    } else if (i === 36) {
      list.push(checkpoint(x, y, z, 4.6, 4.6, 2));
    } else {
      if (i % 4 === 0) {
        // Place a tempting flickering fake decoy radially beside the real platform.
        list.push(fake(x + Math.sin(angle) * 4.2, y + 0.1, z - Math.cos(angle) * 4.2, 3.6, 3.6));
      }
      if (i % 6 === 0) {
        list.push(crumble(x, y, z, 3.4, 3.4, 0.6, 3.0));
      } else {
        list.push(platform(x, y, z, 3.5, 3.5, i % 3 === 0 ? 'glass' : 'metal'));
      }
    }
  }
  angle += 0.4;
  y += 2.0;
  list.push(goal(Math.sin(angle) * radius, y, -Math.cos(angle) * radius, 5.8, 5.8));
  return list;
}

/** Level 7: "Liar's Lane" — Holographic fake platforms and fake checkpoints with fair visual tells. */
export const level07: LevelDefinition = {
  id: 'level07',
  index: 7,
  name: "Liar's Lane",
  subtitle: 'Watch for the flicker — trust nothing twice',
  parTimeSec: 115,
  spawn: [0, 1.4, 0],
  palette: {
    skyBottom: '#1c0824',
    skyTop: '#0b0618',
    fogColor: '#170720',
    primary: '#ff2bd6',
    accent: '#ffbe0b',
    platformBase: '#1d1229',
  },
  music: { bpm: 125, rootMidi: 49, scale: 'phrygian' },
  platforms: buildLiarsLane(),
  windZones: [],
  dashOrbs: [],
};
