import * as THREE from 'three';

let surfaceTexture: THREE.DataTexture | undefined;

/** A shared, deterministic worn-panel texture for platform walking surfaces. */
function getSurfaceTexture(): THREE.DataTexture {
  if (surfaceTexture) return surfaceTexture;

  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const noise = ((x * 73 + y * 151) ^ (x * y * 19)) & 31;
      const seam = x % 64 < 2 || y % 64 < 2;
      const scratch = y % 29 === 0 && noise > 25;
      const grain = seam ? 94 + noise / 2 : scratch ? 185 : 145 + noise;
      const offset = (y * size + x) * 4;
      data[offset] = grain;
      data[offset + 1] = grain;
      data[offset + 2] = grain;
      data[offset + 3] = 255;
    }
  }

  surfaceTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  surfaceTexture.colorSpace = THREE.SRGBColorSpace;
  surfaceTexture.magFilter = THREE.LinearFilter;
  surfaceTexture.minFilter = THREE.LinearMipmapLinearFilter;
  surfaceTexture.generateMipmaps = true;
  surfaceTexture.needsUpdate = true;
  return surfaceTexture;
}

/** Only the upper face uses this material; sides keep their original dark finish. */
export function createFloorTopMaterial(
  bodyColor: string,
  opacity = 1,
  ice = false,
): THREE.MeshStandardMaterial {
  const color = new THREE.Color(bodyColor).lerp(new THREE.Color(ice ? '#b5d9e0' : '#89939f'), 0.84);
  return new THREE.MeshStandardMaterial({
    color,
    map: getSurfaceTexture(),
    roughness: ice ? 0.23 : 0.72,
    metalness: ice ? 0.08 : 0.24,
    transparent: opacity < 1,
    opacity,
  });
}
