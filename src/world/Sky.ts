import * as THREE from 'three';
import type { LevelPalette } from './LevelTypes';

/**
 * Procedural gradient sky dome whose zenith darkens and shifts toward
 * deep space as VOLT climbs higher up the neon tower.
 */
export class Sky {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly geometry: THREE.SphereGeometry;
  private readonly baseBottom = new THREE.Color();
  private readonly baseTop = new THREE.Color();

  public constructor(palette: LevelPalette) {
    this.baseBottom.set(palette.skyBottom);
    this.baseTop.set(palette.skyTop);
    this.geometry = new THREE.SphereGeometry(420, 24, 16);
    this.material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uBottom: { value: this.baseBottom.clone() },
        uTop: { value: this.baseTop.clone() },
        uHorizonGlow: { value: new THREE.Color(palette.accent) },
        uAltitude: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uBottom;
        uniform vec3 uTop;
        uniform vec3 uHorizonGlow;
        uniform float uAltitude;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(vWorldPos.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uBottom, uTop, pow(h, 0.75));
          float band = exp(-abs(vWorldPos.y + 0.06) * 9.0) * (1.0 - uAltitude * 0.45);
          col += uHorizonGlow * band * 0.28;
          col = mix(col, vec3(0.015, 0.015, 0.04), uAltitude * 0.35 * h);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  /** Keeps sky centered around camera and adjusts upper atmosphere darkness by altitude. */
  public update(cameraPos: THREE.Vector3, heightRatio: number): void {
    this.mesh.position.copy(cameraPos);
    const uniform = this.material.uniforms.uAltitude;
    if (uniform) uniform.value = THREE.MathUtils.clamp(heightRatio, 0, 1);
  }

  /** Releases GPU geometry and shader material. */
  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
