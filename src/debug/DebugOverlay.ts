import type * as THREE from 'three';
import type { PlayerStateName } from '../core/EventBus';

/**
 * Toggleable (F1) technical performance & state telemetry overlay
 * reporting FPS, WebGL draw calls, triangles, player state, and altitude.
 */
export class DebugOverlay {
  private readonly root: HTMLElement;
  private visible = false;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private displayedFps = 60;

  public constructor(root: HTMLElement) {
    this.root = root;
  }

  /** Toggles overlay visibility (bound to F1). */
  public toggle(): void {
    this.visible = !this.visible;
    if (!this.visible) this.root.innerHTML = '';
  }

  /** Updates FPS smoothing and renders telemetry when visible. */
  public update(
    frameDt: number,
    renderer: THREE.WebGLRenderer,
    playerState: PlayerStateName,
    pos: THREE.Vector3,
    vy: number,
    freeCam: boolean,
  ): void {
    this.fpsAccum += frameDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.35) {
      this.displayedFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
    if (!this.visible) return;

    const info = renderer.info.render;
    this.root.innerHTML = `<div class="debug-box">FPS: ${this.displayedFps}
DRAW CALLS: ${info.calls}
TRIANGLES: ${info.triangles}
STATE: ${playerState.toUpperCase()}${freeCam ? ' [FREECAM]' : ''}
POS: ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}
VY: ${vy.toFixed(2)} m/s</div>`;
  }

  public dispose(): void {
    this.root.innerHTML = '';
  }
}
