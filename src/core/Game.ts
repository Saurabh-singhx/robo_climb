import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { AdaptiveMusic } from '../audio/Music';
import { SfxBank } from '../audio/Sfx';
import { DebugOverlay } from '../debug/DebugOverlay';
import { FreeCam } from '../debug/FreeCam';
import { BloomPipeline } from '../fx/Bloom';
import { HitStop } from '../fx/HitStop';
import { ParticleSystem } from '../fx/Particles';
import { ScreenShake } from '../fx/ScreenShake';
import { DashTrails } from '../fx/Trails';
import { CameraRig } from '../player/CameraRig';
import { Player } from '../player/Player';
import { PlayerView } from '../player/PlayerView';
import { generateDailyTower } from '../systems/DailySeed';
import {
  initAnalytics,
  trackEvent,
  trackLevelCompleted,
  trackLevelStarted,
} from '../systems/Analytics';
import { GhostRecorder } from '../systems/GhostRecorder';
import { ProgressTracker } from '../systems/Progress';
import { SaveSystem } from '../systems/SaveSystem';
import { Hud } from '../ui/Hud';
import { Menus } from '../ui/Menus';
import {
  OrientationGuard,
  enterFullscreenAndLandscape,
  exitFullscreen,
  isFullscreenActive,
  isMobileTouchDevice,
} from '../ui/OrientationGuard';
import { ToastManager } from '../ui/Toasts';
import { getLevelById, LEVELS } from '../world/levels';
import type { LevelDefinition } from '../world/LevelTypes';
import { World } from '../world/World';
import { Clock } from './Clock';
import { CONFIG, type UserSettings } from './Config';
import { EventBus, type GameFlowState } from './EventBus';
import { InputManager } from './Input';
import { hashStringToSeed } from './Random';
import { StateMachine } from './StateMachine';

/**
 * Top-level game orchestrator for NEON ASCENT (Robo Climb).
 * Owns the 60 Hz fixed-timestep loop, WebGL2 renderer, EventBus wiring,
 * mobile OrientationGuard + TouchControls, and coordinates World, Player, Audio, FX, Systems, UI, and Debug tools.
 */
export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly bus = new EventBus();
  private readonly clock = new Clock(CONFIG.sim.fixedDt);

  private readonly cameraRig: CameraRig;
  private readonly bloom: BloomPipeline;
  private readonly particles = new ParticleSystem();
  private readonly trails = new DashTrails();
  private readonly shake = new ScreenShake();
  private readonly hitStop = new HitStop();

  private readonly audioEngine = new AudioEngine();
  private readonly sfx: SfxBank;
  private readonly music: AdaptiveMusic;

  private readonly saveSystem = new SaveSystem();
  private readonly progress: ProgressTracker;
  private readonly ghostRecorder = new GhostRecorder();
  private readonly ghostView = new PlayerView(true);

  private readonly hud: Hud;
  private readonly toasts: ToastManager;
  private readonly menus: Menus;
  private readonly debugOverlay: DebugOverlay;
  private readonly freeCam = new FreeCam();
  private readonly input: InputManager;
  private readonly orientationGuard: OrientationGuard;
  private readonly flow: StateMachine<GameFlowState, Game>;

  private world: World | null = null;
  private player: Player | null = null;
  private readyPromise: Promise<void> | null = null;
  private activeLevel: LevelDefinition = LEVELS[0]!;
  private rafId = 0;
  private dashTrailAccum = 0;
  private continuousAudioActive = false;

  private readonly onCanvasClick = (): void => {
    this.audioEngine.unlock();
    if (this.flow.state === 'playing' || this.flow.state === 'photo') {
      this.input.requestPointerLock();
    }
  };

  private readonly onResize = (): void => this.handleResize();

  private readonly onVisibilityChange = (): void => {
    if (document.hidden && this.flow.state === 'playing') {
      this.setFlow('paused');
    }
  };

  public constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.perf.maxPixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    this.cameraRig = new CameraRig(window.innerWidth / Math.max(1, window.innerHeight));
    this.bloom = new BloomPipeline(this.renderer, this.scene, this.cameraRig.camera);

    this.setupLighting();
    this.scene.add(this.particles.root, this.trails.root, this.ghostView.root);
    this.ghostView.root.visible = false;

    this.sfx = new SfxBank(this.audioEngine);
    this.music = new AdaptiveMusic(this.audioEngine);
    this.progress = new ProgressTracker(this.saveSystem, this.bus);

    const hudRoot = document.getElementById('hud-root') ?? document.body;
    const toastRoot = document.getElementById('toast-root') ?? document.body;
    const menuRoot = document.getElementById('menu-root') ?? document.body;
    const debugRoot = document.getElementById('debug-root') ?? document.body;
    const touchRoot = document.getElementById('touch-root');
    const uiOverlayHost = document.getElementById('app') ?? document.body;

    this.hud = new Hud(hudRoot);
    this.toasts = new ToastManager(toastRoot);
    this.debugOverlay = new DebugOverlay(debugRoot);
    this.menus = new Menus(menuRoot, this.bus, LEVELS, {
      onStartLevel: (id) => {
        this.maybeEnterMobileFullscreen();
        void this.startLevel(getLevelById(id));
      },
      onStartDaily: () => {
        this.maybeEnterMobileFullscreen();
        void this.startLevel(generateDailyTower());
      },
      onResume: () => {
        this.maybeEnterMobileFullscreen();
        this.setFlow('playing');
      },
      onRestart: () => {
        this.maybeEnterMobileFullscreen();
        void this.startLevel(this.activeLevel, true);
      },
      onMainMenu: () => this.setFlow('title'),
      onUpdateSettings: (s) => this.progress.saveSettings(s),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onPhotoCapture: () => this.capturePhoto(),
      onPhotoExit: () => this.setFlow('playing'),
    });

    this.input = new InputManager(
      canvas,
      {
        onPauseToggle: () => this.handlePauseShortcut(),
        onPhotoModeToggle: () => this.togglePhotoMode(),
        onPhotoCapture: () => {
          if (this.flow.state === 'photo') this.capturePhoto();
        },
        onDebugToggle: () => this.debugOverlay.toggle(),
        onFreeCamToggle: () => {
          if (this.flow.state === 'playing') {
            this.freeCam.setActive(!this.freeCam.active, this.cameraRig.camera);
          }
        },
        onToggleFullscreen: () => this.toggleFullscreen(),
        onPointerLockLost: () => {
          if (this.flow.state === 'playing') {
            this.setFlow('paused');
          }
        },
        onFirstGesture: () => this.audioEngine.unlock(),
        isGameplayActive: () => this.flow.state === 'playing' || this.flow.state === 'photo',
      },
      touchRoot,
    );

    this.flow = new StateMachine<GameFlowState, Game>(
      'title',
      [
        { name: 'title', onEnter: () => this.enterTitle() },
        { name: 'playing', onEnter: () => this.enterPlaying() },
        { name: 'paused', onEnter: () => this.enterPaused() },
        { name: 'results', onEnter: () => this.enterResults() },
        { name: 'photo', onEnter: () => this.enterPhoto() },
      ],
      (from, to) => this.bus.emit('game:stateChanged', { from, to }),
    );

    this.orientationGuard = new OrientationGuard(uiOverlayHost, {
      onPortraitChange: (portrait) => {
        if (portrait && this.flow.state === 'playing') {
          this.setFlow('paused');
        } else {
          this.syncTouchVisibility();
        }
        requestAnimationFrame(() => this.handleResize());
      },
      onFullscreenChange: (active) => {
        this.input.touch?.setFullscreenState(active);
        this.menus.syncFullscreenState();
        requestAnimationFrame(() => this.handleResize());
      },
    });

    canvas.addEventListener('click', this.onCanvasClick);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  /** Renders Title screen immediately for instant LCP, initializes Rapier WASM, and starts loop. */
  public async start(): Promise<void> {
    initAnalytics();
    this.bindEventBus();
    this.applySettings(this.progress.getSave().settings);
    this.flow.start(this);
    this.rafId = requestAnimationFrame((t) => this.loop(t));

    this.readyPromise = (async () => {
      await RAPIER.init();
      this.world = new World(this.scene, this.bus);
      this.player = new Player(this.bus);
      this.scene.add(this.player.view.root, this.player.view.blobShadow);
      this.world.setQuality(this.progress.getSave().settings.quality);

      // Load Level 1 behind the title screen so the tower is visible immediately.
      if (this.flow.state === 'title') {
        this.loadLevelIntoWorld(LEVELS[0]!);
      }
    })();

    await this.readyPromise;
  }

  /** Starts or restarts a specific level or Daily Tower. */
  public async startLevel(level: LevelDefinition, isRestart = false): Promise<void> {
    this.audioEngine.unlock();
    if (this.readyPromise && (!this.world || !this.player)) {
      await this.readyPromise;
    }
    this.loadLevelIntoWorld(level);
    this.progress.startRun(level.id);
    const stats = this.progress.getLevelStats(level.id);
    this.ghostRecorder.reset(stats.bestGhost);
    this.sfx.setMusicKey(level.music.rootMidi);
    this.music.configure(level.music, hashStringToSeed(level.id));
    this.setFlow('playing');
    trackLevelStarted(level, isMobileTouchDevice(), isRestart);
    this.toasts.show(`${level.name} — ${level.subtitle}`, 'info', 2800);
  }

  private loadLevelIntoWorld(level: LevelDefinition): void {
    if (!this.world || !this.player) return;
    this.activeLevel = level;
    this.world.loadLevel(level);
    this.player.attachToWorld(this.world.physics, level.spawn);
    this.cameraRig.snapTo(new THREE.Vector3(...level.spawn), 0);
  }

  private setFlow(next: GameFlowState): void {
    this.flow.transition(next, this);
  }

  private maybeEnterMobileFullscreen(): void {
    if (isMobileTouchDevice()) {
      void enterFullscreenAndLandscape();
    }
  }

  private toggleFullscreen(): void {
    if (isFullscreenActive()) {
      void exitFullscreen();
    } else {
      void enterFullscreenAndLandscape();
    }
  }

  private syncTouchVisibility(): void {
    const settings = this.progress.getSave().settings;
    const touchEnabled =
      settings.touchMode === 'on' || (settings.touchMode === 'auto' && isMobileTouchDevice());
    const showTouch =
      this.flow.state === 'playing' && touchEnabled && !this.orientationGuard.isPortraitBlocked();

    this.input.touch?.configure(
      settings.touchSize,
      settings.touchOpacity,
      settings.touchSensitivity,
    );
    this.input.touch?.setFullscreenState(isFullscreenActive());
    this.input.touch?.setVisible(showTouch);
    this.hud.setTouchMode(showTouch);
  }

  private stopContinuousAudio(): void {
    if (!this.continuousAudioActive) return;
    this.continuousAudioActive = false;
    this.sfx.updateContinuous(0, 0, 0);
    this.audioEngine.setFallFilter(0);
  }

  private enterTitle(): void {
    this.input.exitPointerLock();
    this.input.clearTransientState();
    this.freeCam.setActive(false, this.cameraRig.camera);
    this.audioEngine.setPaused(true);
    this.stopContinuousAudio();
    this.music.stop();
    this.hud.setVisible(false);
    this.syncTouchVisibility();
    this.menus.showTitle(this.progress.getSave());
  }

  private enterPlaying(): void {
    this.freeCam.setActive(false, this.cameraRig.camera);
    this.input.clearTransientState();
    this.audioEngine.setPaused(false);
    this.menus.hide();
    this.syncTouchVisibility();
    this.hud.setVisible(
      true,
      this.activeLevel.name,
      this.world?.levelHeightM ?? 100,
      this.world?.checkpointCount ?? 0,
    );
    this.clock.reset();
    this.input.requestPointerLock();
  }

  private enterPaused(): void {
    this.input.exitPointerLock();
    this.input.clearTransientState();
    this.audioEngine.setPaused(true);
    this.stopContinuousAudio();
    this.sfx.playUi('pauseIn');
    this.syncTouchVisibility();
    this.menus.showPause(this.progress.getSave(), this.activeLevel.name);
  }

  private enterResults(): void {
    this.input.exitPointerLock();
    this.input.clearTransientState();
    this.audioEngine.setPaused(true);
    this.stopContinuousAudio();
    this.hud.setVisible(false);
    this.syncTouchVisibility();
  }

  private enterPhoto(): void {
    this.hud.setVisible(false);
    this.syncTouchVisibility();
    this.freeCam.setActive(true, this.cameraRig.camera);
    this.menus.showPhotoBanner();
  }

  private handlePauseShortcut(): void {
    if (this.flow.state === 'playing') {
      this.setFlow('paused');
    } else if (this.flow.state === 'paused') {
      if (this.menus.handleBackNavigation()) {
        this.sfx.playUi('click');
        return;
      }
      this.sfx.playUi('pauseOut');
      this.setFlow('playing');
    } else if (this.flow.state === 'title') {
      if (this.menus.handleBackNavigation()) {
        this.sfx.playUi('click');
      }
    }
  }

  private togglePhotoMode(): void {
    if (this.flow.state === 'playing') this.setFlow('photo');
    else if (this.flow.state === 'photo') this.setFlow('playing');
  }

  private capturePhoto(): void {
    const fallSpeed =
      this.player && this.flow.state === 'playing'
        ? Math.max(0, -this.player.controller.state.vy)
        : 0;
    this.bloom.render(fallSpeed, this.clock.simTime);
    const url = this.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `robo-climb-${this.activeLevel.id}-${Date.now()}.png`;
    a.click();
    trackEvent('photo_captured', { levelId: this.activeLevel.id });
    this.toasts.show('Screenshot saved!', 'info', 1800);
  }

  private loop(nowMs: number): void {
    this.rafId = requestAnimationFrame((t) => this.loop(t));
    const settings = this.progress.getSave().settings;
    const isPlaying = this.flow.state === 'playing';
    const world = this.world;
    const player = this.player;

    const { alpha, frameDt } = this.clock.tick(nowMs, (dt) => {
      if (!isPlaying || !world || !player) return;
      if (this.hitStop.consume(dt)) return;

      const snap = this.input.sample(dt);
      if (this.freeCam.active) {
        this.freeCam.update(dt, snap, this.cameraRig.camera);
        return;
      }
      this.cameraRig.applyLook(snap.lookDeltaX, snap.lookDeltaY);
      world.fixedUpdate(dt, this.clock.simTime, settings.reduceFlashing);
      player.fixedUpdate(dt, snap, this.cameraRig.yaw, world);

      const pos = player.getRenderPosition();
      this.progress.update(dt, pos.y);
      this.ghostRecorder.record(
        this.progress.runTimeSec,
        pos.x,
        pos.y,
        pos.z,
        player.controller.state.facingYaw,
      );

      if (player.fsm.state === 'dash') {
        this.dashTrailAccum += dt;
        if (this.dashTrailAccum >= 0.032) {
          this.dashTrailAccum = 0;
          this.trails.spawn([pos.x, pos.y, pos.z], player.controller.state.facingYaw);
        }
      }
    });

    if (this.flow.state === 'photo') {
      const snap = this.input.sample(frameDt);
      this.freeCam.update(frameDt, snap, this.cameraRig.camera);
    }

    const activeDt = isPlaying ? frameDt : 0;

    if (this.flow.state === 'title') {
      const t = nowMs * 0.00025;
      this.cameraRig.camera.position.set(Math.sin(t) * 22, 16, Math.cos(t) * 22);
      this.cameraRig.camera.lookAt(0, 12, 0);
    } else if (!this.freeCam.active && player && world) {
      player.renderUpdate(alpha, activeDt, world);
      const shakeOff = this.shake.update(activeDt, this.clock.simTime);
      const fallSpeed = Math.max(0, -player.controller.state.vy);
      const playerCol = player.getCollider();
      this.cameraRig.update(
        activeDt,
        player.getRenderPosition(),
        player.fsm.state === 'dash',
        fallSpeed,
        shakeOff,
        (origin, dir, maxDist) => world.raycastObstruction(origin, dir, maxDist, playerCol),
      );
    }

    if (world && player) {
      // Update ghost replay mesh.
      const ghostPose =
        isPlaying && settings.showGhost
          ? this.ghostRecorder.sampleReplay(this.progress.runTimeSec)
          : null;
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
          world.levelHeightM,
          ghostPose.yaw,
        );
      } else {
        this.ghostView.root.visible = false;
      }

      const pos = player.getRenderPosition();
      const fallSpeed = isPlaying ? Math.max(0, -player.controller.state.vy) : 0;
      const heightRatio = Math.max(0, Math.min(1, pos.y / Math.max(40, world.levelHeightM)));

      this.particles.update(activeDt);
      this.trails.update(activeDt);
      world.renderUpdate(this.cameraRig.camera.position, pos.y, this.clock.simTime);

      if (isPlaying) {
        this.continuousAudioActive = true;
        this.music.update(frameDt, heightRatio);
        this.audioEngine.setFallFilter(Math.max(0, (fallSpeed - 12) / 24));
        const wp = world.getWindProximity([pos.x, pos.y, pos.z]);
        this.sfx.updateContinuous(fallSpeed, wp.proximity, wp.pan);

        const stats = this.progress.getLevelStats(this.activeLevel.id);
        this.hud.update(
          this.progress.currentHeightM,
          this.progress.runTimeSec,
          this.progress.runFalls,
          stats.bestHeightM,
          player.controller.state.dashAvailable,
          player.getHighestCheckpointOrder(),
          this.activeLevel.prompts,
        );
        this.input.touch?.updateHudFeedback(player.controller.state.dashAvailable);
      }

      this.bloom.render(fallSpeed, this.clock.simTime);
      this.debugOverlay.update(
        frameDt,
        this.renderer,
        player.fsm.state,
        pos,
        player.controller.state.vy,
        this.freeCam.active,
      );
    } else {
      this.bloom.render(0, this.clock.simTime);
    }
  }

  private bindEventBus(): void {
    this.bus.on('player:jump', (e) => {
      this.sfx.playJump(e.consecutiveAirJumps);
      this.particles.burst(e.pos, 10, '#00f0ff', 3.5, 0.35);
    });
    this.bus.on('player:land', (e) => {
      this.sfx.playLand(e.impactSpeed);
      this.particles.burst(e.pos, Math.min(26, Math.round(e.impactSpeed)), '#cceeff', 4.2, 0.45);
      if (e.impactSpeed >= CONFIG.player.hardLandSpeed) {
        this.particles.pulseRing(e.pos, '#00f0ff');
        this.shake.addTrauma(Math.min(0.85, e.impactSpeed / 30));
        this.hitStop.trigger(CONFIG.fx.hitStopLandSec);
      }
    });
    this.bus.on('player:dash', (e) => {
      this.sfx.playDash();
      this.particles.burst(e.pos, 14, '#00f7ff', 6, 0.35);
      this.shake.addTrauma(0.22);
    });
    this.bus.on('player:footstep', (e) => this.sfx.playFootstep(e.surface, e.leftFoot));
    this.bus.on('player:bounce', (e) => {
      this.sfx.playBounce(e.impulse);
      this.particles.pulseRing(e.pos, '#39ff14');
      this.shake.addTrauma(0.32);
    });
    this.bus.on('player:dead', (e) => {
      this.sfx.playDeath();
      this.progress.recordFall();
      this.particles.burst(e.pos, 24, '#ff3b5c', 6.5, 0.65);
      this.shake.addTrauma(0.6);
      this.toasts.show(this.toasts.pickNextTaunt(), 'taunt', 2600);
    });
    this.bus.on('player:respawn', (e) => {
      this.sfx.playRespawn();
      this.particles.pulseRing(e.pos, '#00f0ff');
    });
    this.bus.on('player:bigFall', (e) => {
      this.progress.recordFall();
      this.toasts.show(`-${e.lostMeters}m · ${this.toasts.pickNextTaunt()}`, 'taunt', 2800);
    });
    this.bus.on('checkpoint:reached', (e) => {
      trackEvent('checkpoint_reached', {
        levelId: this.activeLevel.id,
        order: e.order,
        fake: e.fake,
      });
      if (e.fake) {
        this.sfx.playFakeReveal();
        this.toasts.show('FAKE CHECKPOINT! Not saved.', 'taunt', 2400);
      } else {
        this.sfx.playCheckpoint();
        this.progress.recordCheckpoint(e.order);
        this.particles.pulseRing(e.pos, '#39ff14');
        this.hitStop.trigger(CONFIG.fx.hitStopCheckpointSec);
        this.toasts.show(`CHECKPOINT ${e.order} REACHED`, 'milestone', 2200);
      }
    });
    this.bus.on('orb:collected', (e) => {
      this.sfx.playOrbCollect();
      this.particles.burst(e.pos, 16, '#00f7ff', 5.5, 0.4);
    });
    this.bus.on('platform:crumbleStart', () => this.sfx.playCrumbleStart());
    this.bus.on('platform:crumbleBreak', (e) => {
      this.sfx.playCrumbleBreak();
      this.particles.burst(e.pos, 18, '#ff6b35', 5.2, 0.55);
    });
    this.bus.on('platform:fakeReveal', () => this.sfx.playFakeReveal());
    this.bus.on('milestone:reached', (e) => {
      this.sfx.playMilestone();
      trackEvent('milestone_reached', { levelId: this.activeLevel.id, meters: e.meters });
      this.toasts.show(`${e.meters}m ALTITUDE REACHED!`, 'milestone', 2600);
    });
    this.bus.on('level:complete', () => {
      if (this.flow.state !== 'playing') return;
      this.sfx.playLevelComplete();
      const { isNewBest } = this.progress.recordCompletion(this.ghostRecorder.getRecordedSamples());
      trackLevelCompleted(
        this.activeLevel,
        this.progress.runTimeSec,
        this.progress.runFalls,
        isNewBest,
      );
      const next = LEVELS.find((l) => l.index === this.activeLevel.index + 1);
      this.setFlow('results');
      this.menus.showResults(
        this.activeLevel,
        this.progress.runTimeSec,
        this.progress.runFalls,
        isNewBest,
        next?.id ?? null,
      );
    });
    this.bus.on('settings:changed', (e) => this.applySettings(e.settings));
    this.bus.on('ui:hover', () => this.sfx.playUi('hover'));
    this.bus.on('ui:click', () => this.sfx.playUi('click'));
  }

  private applySettings(s: UserSettings): void {
    this.audioEngine.applySettings(s);
    this.input.setSensitivity(s.mouseSensitivity);
    this.cameraRig.setBaseFov(s.fov);
    this.shake.setEnabled(s.screenShake);
    this.bloom.configure(s.bloom, s.quality, s.reduceFlashing);
    this.world?.setQuality(s.quality);
    const pr =
      s.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, CONFIG.perf.maxPixelRatio);
    this.renderer.setPixelRatio(pr);
    this.syncTouchVisibility();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#a9ddff', '#25203a', 1.15);
    const dir = new THREE.DirectionalLight('#ffffff', 1.3);
    dir.position.set(24, 60, 18);
    const rim = new THREE.DirectionalLight('#ff2bd6', 0.6);
    rim.position.set(-22, 30, -24);
    this.scene.add(hemi, dir, rim);
  }

  private handleResize(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.renderer.setSize(w, h);
    this.cameraRig.resize(w, h);
    this.bloom.resize(w, h);
  }

  /** Cleanly releases all resources, listeners, and animation frames. */
  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.orientationGuard.dispose();
    this.world?.disposeCurrentLevel();
    this.player?.dispose();
    this.ghostView.dispose();
    this.particles.dispose();
    this.trails.dispose();
    this.bloom.dispose();
    this.audioEngine.dispose();
    this.input.dispose();
    this.hud.dispose();
    this.menus.dispose();
    this.toasts.dispose();
    this.debugOverlay.dispose();
    this.renderer.dispose();
  }
}
