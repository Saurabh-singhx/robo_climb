import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { FreeCam } from '../debug/FreeCam';
import { BloomPipeline } from '../fx/Bloom';
import { ParticleSystem } from '../fx/Particles';
import { ScreenShake } from '../fx/ScreenShake';
import { DashTrails } from '../fx/Trails';
import { CameraRig } from '../player/CameraRig';
import { Player } from '../player/Player';
import { PlayerView } from '../player/PlayerView';
import type { GhostSample } from '../systems/SaveSystem';
import { isMobileTouchDevice } from '../ui/OrientationGuard';
import type { LevelDefinition } from '../world/LevelTypes';
import { World } from '../world/World';
import { CONFIG, type UserSettings } from './Config';
import type { EventBus, PlayerStateName, Vec3 } from './EventBus';
import type { InputSnapshot } from './Input';

/**
 * Lazy-loaded Three.js + Rapier3D runtime bundle so the Title screen and
 * Mobile OrientationGuard paint without parsing/initializing WebGL2 or 4 MB WASM.
 */
export class Runtime3D {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene = new THREE.Scene();
  public readonly cameraRig: CameraRig;
  public readonly bloom: BloomPipeline;
  public readonly particles = new ParticleSystem();
  public readonly trails = new DashTrails();
  public readonly shake = new ScreenShake();
  public readonly ghostView = new PlayerView(true);
  public readonly freeCam = new FreeCam();
  public readonly world: World;
  public readonly player: Player;

  private constructor(
    canvas: HTMLCanvasElement,
    bus: EventBus,
    settings: UserSettings,
  ) {
    const isTouch = isMobileTouchDevice();
    const maxDpr = isTouch ? Math.min(CONFIG.perf.maxPixelRatio, 1.5) : CONFIG.perf.maxPixelRatio;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isTouch,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(window.innerWidth, Math.max(1, window.innerHeight));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.cameraRig = new CameraRig(window.innerWidth / Math.max(1, window.innerHeight));
    this.bloom = new BloomPipeline(this.renderer, this.scene, this.cameraRig.camera);

    const hemi = new THREE.HemisphereLight('#a9ddff', '#25203a', 1.15);
    const dir = new THREE.DirectionalLight('#ffffff', 1.3);
    dir.position.set(24, 60, 18);
    const rim = new THREE.DirectionalLight('#ff2bd6', 0.6);
    rim.position.set(-22, 30, -24);
    this.scene.add(hemi, dir, rim);

    this.scene.add(this.particles.root, this.trails.root, this.ghostView.root);
    this.ghostView.root.visible = false;

    this.world = new World(this.scene, bus);
    this.player = new Player(bus);
    this.scene.add(this.player.view.root, this.player.view.blobShadow);
    this.applySettings(settings);
  }

  public static async create(
    canvas: HTMLCanvasElement,
    bus: EventBus,
    settings: UserSettings,
  ): Promise<Runtime3D> {
    await RAPIER.init();
    return new Runtime3D(canvas, bus, settings);
  }

  public loadLevel(level: LevelDefinition): void {
    this.world.loadLevel(level);
    this.player.attachToWorld(this.world.physics, level.spawn);
    this.cameraRig.snapTo(new THREE.Vector3(...level.spawn), 0);
  }

  public applySettings(s: UserSettings): void {
    this.cameraRig.setBaseFov(s.fov);
    this.shake.setEnabled(s.screenShake);
    this.bloom.configure(s.bloom, s.quality, s.reduceFlashing);
    this.world.setQuality(s.quality);
    const isTouch = isMobileTouchDevice();
    const maxDpr = isTouch ? Math.min(CONFIG.perf.maxPixelRatio, 1.5) : CONFIG.perf.maxPixelRatio;
    const pr = s.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(pr);
  }

  public resize(width: number, height: number): void {
    const safeH = Math.max(1, height);
    this.renderer.setSize(width, safeH);
    this.cameraRig.resize(width, safeH);
    this.bloom.resize(width, safeH);
  }

  public syncFreeCam(active: boolean): void {
    this.freeCam.setActive(active, this.cameraRig.camera);
  }

  public updateFreeCam(dt: number, snap: InputSnapshot): void {
    this.freeCam.update(dt, snap, this.cameraRig.camera);
  }

  public updateRenderFrame(
    alpha: number,
    activeDt: number,
    simTime: number,
    isPlaying: boolean,
    ghostPose: Omit<GhostSample, 't'> | null,
  ): {
    posVec: THREE.Vector3;
    pos: Vec3;
    fsmState: PlayerStateName;
    vy: number;
    fallSpeed: number;
    heightRatio: number;
  } {
    if (!this.freeCam.active) {
      this.player.renderUpdate(alpha, activeDt, this.world);
      const shakeOff = this.shake.update(activeDt, simTime);
      const fallSpeed = Math.max(0, -this.player.controller.state.vy);
      const playerCol = this.player.getCollider();
      this.cameraRig.update(
        activeDt,
        this.player.getRenderPosition(),
        this.player.fsm.state === 'dash',
        fallSpeed,
        shakeOff,
        (origin, dir, maxDist) => this.world.raycastObstruction(origin, dir, maxDist, playerCol),
      );
    }

    if (ghostPose) {
      this.ghostView.root.visible = true;
      this.ghostView.root.position.set(ghostPose.x, ghostPose.y, ghostPose.z);
      this.ghostView.update(
        activeDt,
        'run',
        0,
        0,
        0,
        ghostPose.y,
        this.world.levelHeightM,
        ghostPose.yaw,
      );
    } else {
      this.ghostView.root.visible = false;
    }

    const posVec = this.player.getRenderPosition();
    const fallSpeed = isPlaying ? Math.max(0, -this.player.controller.state.vy) : 0;
    const heightRatio = Math.max(
      0,
      Math.min(1, posVec.y / Math.max(40, this.world.levelHeightM)),
    );

    this.particles.update(activeDt);
    this.trails.update(activeDt);
    this.world.renderUpdate(this.cameraRig.camera.position, posVec.y, simTime);
    this.bloom.render(fallSpeed, simTime);

    return {
      posVec,
      pos: [posVec.x, posVec.y, posVec.z],
      fsmState: this.player.fsm.state,
      vy: this.player.controller.state.vy,
      fallSpeed,
      heightRatio,
    };
  }

  public dispose(): void {
    this.world.disposeCurrentLevel();
    this.player.dispose();
    this.ghostView.dispose();
    this.particles.dispose();
    this.trails.dispose();
    this.bloom.dispose();
    this.renderer.dispose();
  }
}
