import * as THREE from 'three';
import { SeededRandom } from '../core/Random';

function makeTexture(data: Uint8Array, width: number, height: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** One small, tiled ground texture replaces the separate full-size grid geometry. */
export function createGroundTexture(primaryColor: string, seed: number): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const rng = new SeededRandom(seed ^ 0x5f3759df);
  const tint = new THREE.Color(primaryColor).getHex();
  const accent = [(tint >> 16) & 255, (tint >> 8) & 255, tint & 255];
  const panelWear = Array.from({ length: 64 }, () => rng.range(-3, 4));

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4;
      const panel = Math.floor(y / 32) * 8 + Math.floor(x / 32);
      const grain = ((x * 71 + y * 137) ^ (x * y * 13)) & 7;
      const base = 30 + (panelWear[panel] ?? 0) + grain * 0.45;
      const seam = x % 32 < 2 || y % 32 < 2;
      const worn = (x * 17 + y * 29) % 257 < 3;
      const grid = x % 64 === 0 || y % 64 === 0;
      for (let channel = 0; channel < 3; channel += 1) {
        const foundation = base + (channel === 2 ? 9 : channel === 1 ? 3 : 0);
        data[offset + channel] = grid
          ? Math.round(foundation * 0.7 + (accent[channel] ?? 0) * 0.1)
          : Math.round(seam ? foundation * 0.55 : worn ? foundation + 7 : foundation);
      }
      data[offset + 3] = 255;
    }
  }

  const texture = makeTexture(data, size, size);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(12, 12);
  texture.needsUpdate = true;
  return texture;
}

/** Dark facade and sparse lit-window mask shared by every building instance. */
export function createFacadeTextures(seed: number): {
  color: THREE.DataTexture;
  lights: THREE.DataTexture;
} {
  const width = 128;
  const height = 256;
  const colorData = new Uint8Array(width * height * 4);
  const lightData = new Uint8Array(width * height * 4);
  const rng = new SeededRandom(seed ^ 0x7c4a3f21);
  const litWindows = Array.from({ length: 8 * 20 }, () => rng.next() < 0.22);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const column = Math.floor(x / 16);
      const row = Math.floor(y / 12);
      const mullion = x % 16 < 2 || y % 12 < 2;
      const window = x % 16 >= 5 && x % 16 < 12 && y % 12 >= 3 && y % 12 < 9;
      const lit = row < 20 && window && litWindows[row * 8 + column];
      const grain = ((x * 23 + y * 47) ^ (x * y)) & 7;
      const facade = mullion ? 34 : window ? 41 + grain : 53 + grain;
      colorData[offset] = facade;
      colorData[offset + 1] = facade + 4;
      colorData[offset + 2] = facade + 13;
      colorData[offset + 3] = 255;
      const light = lit ? 205 : 0;
      lightData[offset] = light;
      lightData[offset + 1] = light;
      lightData[offset + 2] = light;
      lightData[offset + 3] = 255;
    }
  }

  return {
    color: makeTexture(colorData, width, height),
    lights: makeTexture(lightData, width, height),
  };
}
