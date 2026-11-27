import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CONFIG, type QualityPreset } from '../core/Config';

const NeonPostShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uChromatic: { value: 0.0 },
    uVignette: { value: 0.32 },
    uSpeedLines: { value: 0.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uSpeedLines;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);
      vec2 offset = dir * uChromatic * dist;

      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 col = vec3(r, g, b);

      // Subtle radial speed lines at terminal fall velocity.
      if (uSpeedLines > 0.01) {
        float angle = atan(centered.y, centered.x);
        float streaks = pow(abs(sin(angle * 28.0 + uTime * 18.0)), 14.0);
        float edgeMask = smoothstep(0.28, 0.72, dist);
        col += vec3(0.55, 0.92, 1.0) * streaks * edgeMask * uSpeedLines * 0.45;
      }

      // Soft dark vignette for contrast.
      float vig = smoothstep(0.95, 0.25, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Post-processing pipeline combining UnrealBloomPass, subtle vignette,
 * fall-speed chromatic aberration, and terminal-velocity speed lines.
 */
export class BloomPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly fxPass: ShaderPass;
  private bloomEnabled = true;
  private reduceFlashing = false;

  public constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.x, size.y),
      CONFIG.fx.bloomStrength,
      CONFIG.fx.bloomRadius,
      CONFIG.fx.bloomThreshold,
    );
    this.composer.addPass(this.bloomPass);

    this.fxPass = new ShaderPass(NeonPostShader);
    this.composer.addPass(this.fxPass);
    this.composer.addPass(new OutputPass());
  }

  /** Applies bloom toggle, quality preset, and reduce-flashing accessibility option. */
  public configure(bloom: boolean, quality: QualityPreset, reduceFlashing: boolean): void {
    this.bloomEnabled = bloom && quality !== 'low';
    this.reduceFlashing = reduceFlashing;
    this.bloomPass.enabled = this.bloomEnabled;
    this.bloomPass.strength =
      quality === 'high' ? CONFIG.fx.bloomStrength : CONFIG.fx.bloomStrength * 0.65;
  }

  /** Renders the scene with dynamic fall-speed chromatic aberration and speed lines. */
  public render(fallSpeed: number, timeSec: number): void {
    const fallRatio = THREE.MathUtils.clamp(
      (fallSpeed - 12) / (CONFIG.player.maxFallSpeed - 12),
      0,
      1,
    );
    const speedLineRatio = THREE.MathUtils.clamp(
      (fallSpeed - CONFIG.player.terminalSpeedLinesThreshold) / 14,
      0,
      1,
    );

    const chromatic = this.reduceFlashing ? 0 : fallRatio * CONFIG.fx.maxChromaticAberration;
    const u = this.fxPass.uniforms;
    if (u.uChromatic) u.uChromatic.value = chromatic;
    if (u.uSpeedLines) u.uSpeedLines.value = this.reduceFlashing ? 0 : speedLineRatio;
    if (u.uTime) u.uTime.value = timeSec;

    if (this.bloomEnabled || chromatic > 0.0001 || speedLineRatio > 0.01) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** Resizes internal post-processing render targets. */
  public resize(width: number, height: number): void {
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  /** Releases post-processing framebuffers. */
  public dispose(): void {
    this.composer.dispose();
  }
}
