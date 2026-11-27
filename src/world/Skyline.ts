import * as THREE from 'three';
import type { QualityPreset } from '../core/Config';
import { SeededRandom } from '../core/Random';
import { createFacadeTextures, createGroundTexture } from './CityTextures';
import type { LevelPalette } from './LevelTypes';

/**
 * Distant cyberpunk city skyline, textured ground far below, and
 * floating neon cubes/signs that create a strong vertical sense of height.
 */
export class Skyline {
  public readonly root = new THREE.Group();
  private readonly buildings: THREE.InstancedMesh;
  private readonly rooftops: THREE.InstancedMesh;
  private readonly floatingCubes: THREE.InstancedMesh;
  private readonly floatOrigins: Array<{
    x: number;
    y: number;
    z: number;
    phase: number;
    scale: number;
  }> = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly dummy = new THREE.Object3D();

  public constructor(palette: LevelPalette, seed: number, towerHeight: number) {
    const rng = new SeededRandom(seed);

    // Detailed ground remains a single plane and a small repeating texture.
    const floorGeo = this.trackGeo(new THREE.PlaneGeometry(420, 420, 1, 1));
    const groundTexture = this.trackTexture(createGroundTexture(palette.primary, seed));
    const floorMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: groundTexture, side: THREE.FrontSide }),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -18;
    this.root.add(floor);

    // Facade and roof detail remain instanced rather than adding a mesh per window.
    const bldgCount = 96;
    const bldgGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const facade = createFacadeTextures(seed);
    this.trackTexture(facade.color);
    this.trackTexture(facade.lights);
    const bldgMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: facade.color,
        emissive: palette.primary,
        emissiveMap: facade.lights,
        emissiveIntensity: 0.32,
        roughness: 0.82,
      }),
    );
    const roofMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#172033', roughness: 0.88, metalness: 0.12 }),
    );
    this.buildings = new THREE.InstancedMesh(
      bldgGeo,
      [bldgMat, bldgMat, roofMat, roofMat, bldgMat, bldgMat],
      bldgCount,
    );
    const roofGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    this.rooftops = new THREE.InstancedMesh(roofGeo, roofMat, bldgCount / 3);
    for (let i = 0; i < bldgCount; i += 1) {
      // The first 48 instances cover the whole ring, so Low quality stays balanced.
      const ringPosition = i < 48 ? i / 48 : (i - 48 + 0.5) / 48;
      const angle = ringPosition * Math.PI * 2 + rng.range(-0.08, 0.08);
      const radius = rng.range(58, 165);
      const w = rng.range(6, 16);
      const h = rng.range(18, 72);
      const d = rng.range(6, 16);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const rotation = rng.range(0, Math.PI);
      this.dummy.position.set(x, -18 + h / 2, z);
      this.dummy.scale.set(w, h, d);
      this.dummy.rotation.set(0, rotation, 0);
      this.dummy.updateMatrix();
      this.buildings.setMatrixAt(i, this.dummy.matrix);
      const shade = rng.range(0.78, 1.12);
      this.buildings.setColorAt(i, new THREE.Color().setRGB(shade, shade, shade));

      if (i % 3 === 0) {
        const roofHeight = rng.range(1.5, 4.5);
        this.dummy.position.set(x, -18 + h + roofHeight / 2, z);
        this.dummy.scale.set(w * 0.4, roofHeight, d * 0.4);
        this.dummy.updateMatrix();
        this.rooftops.setMatrixAt(i / 3, this.dummy.matrix);
      }
    }
    this.buildings.instanceMatrix.needsUpdate = true;
    if (this.buildings.instanceColor) this.buildings.instanceColor.needsUpdate = true;
    this.rooftops.instanceMatrix.needsUpdate = true;
    this.root.add(this.buildings, this.rooftops);

    // Floating ambient neon cubes & vertical neon signs rising alongside the tower.
    const cubeCount = 64;
    const cubeGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const cubeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.accent,
        emissive: palette.accent,
        emissiveIntensity: 0.65,
        roughness: 0.25,
      }),
    );
    this.floatingCubes = new THREE.InstancedMesh(cubeGeo, cubeMat, cubeCount);
    for (let i = 0; i < cubeCount; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const radius = rng.range(18, 52);
      const y = rng.range(4, Math.max(70, towerHeight + 20));
      const scale = rng.range(0.6, 2.2);
      this.floatOrigins.push({
        x: Math.cos(angle) * radius,
        y,
        z: Math.sin(angle) * radius,
        phase: rng.range(0, Math.PI * 2),
        scale,
      });
    }
    this.root.add(this.floatingCubes);
  }

  /** Reduces distant geometry and animated accents for slower devices. */
  public setQuality(quality: QualityPreset): void {
    this.buildings.count = quality === 'low' ? 48 : quality === 'medium' ? 72 : 96;
    this.rooftops.count = this.buildings.count / 3;
    this.floatingCubes.count = quality === 'low' ? 16 : quality === 'medium' ? 32 : 64;
  }

  /** Gently animates floating neon cubes around the tower. */
  public update(timeSec: number): void {
    for (let i = 0; i < this.floatingCubes.count; i += 1) {
      const item = this.floatOrigins[i];
      if (!item) continue;
      this.dummy.position.set(item.x, item.y + Math.sin(timeSec * 0.7 + item.phase) * 1.4, item.z);
      this.dummy.rotation.set(timeSec * 0.3 + item.phase, timeSec * 0.45, 0);
      this.dummy.scale.setScalar(item.scale);
      this.dummy.updateMatrix();
      this.floatingCubes.setMatrixAt(i, this.dummy.matrix);
    }
    this.floatingCubes.instanceMatrix.needsUpdate = true;
  }

  /** Releases all GPU geometries and materials. */
  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private trackTexture<T extends THREE.Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }
}
