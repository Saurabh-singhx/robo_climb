import { AudioEngine } from '../audio/AudioEngine';
import { AdaptiveMusic } from '../audio/Music';
import { SfxBank } from '../audio/Sfx';
import { DebugOverlay } from '../debug/DebugOverlay';
import { HitStop } from '../fx/HitStop';
import { generateDailyTower } from '../systems/DailySeed';
import {
  initAnalytics,
  trackEvent,
  trackLevelCompleted,
  trackLevelStarted,
} from '../systems/Analytics';
import { BackendSync } from '../systems/BackendSync';
import { GhostRecorder } from '../systems/GhostRecorder';
import { ProgressTracker } from '../systems/Progress';
import { SaveSystem } from '../systems/SaveSystem';
import { CommunityModal } from '../ui/CommunityModal';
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
import { Clock } from './Clock';
import { CONFIG, type UserSettings } from './Config';
import { EventBus, type GameFlowState } from './EventBus';
import { InputManager } from './Input';
import { hashStringToSeed } from './Random';
import type { Runtime3D } from './Runtime3D';
import { StateMachine } from './StateMachine';

/**
 * Top-level game orchestrator for NEON ASCENT (Robo Climb).
 * Owns the 60 Hz fixed-timestep loop, WebGL2 renderer, EventBus wiring,
 * mobile OrientationGuard + TouchControls, and coordinates World, Player, Audio, FX, Systems, UI, and Debug tools.
 */
export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly bus = new EventBus();
  private readonly clock = new Clock(CONFIG.sim.fixedDt);
  private readonly hitStop = new HitStop();

  private readonly audioEngine = new AudioEngine();
  private readonly sfx: SfxBank;
  private readonly music: AdaptiveMusic;

  private readonly saveSystem = new SaveSystem();
  private readonly backendSync = new BackendSync();
  private readonly progress: ProgressTracker;
  private readonly ghostRecorder = new GhostRecorder();

  private readonly hud: Hud;
  private readonly toasts: ToastManager;
  private readonly menus: Menus;
  private readonly communityModal: CommunityModal;
  private readonly debugOverlay: DebugOverlay;
  private readonly input: InputManager;
  private readonly orientationGuard: OrientationGuard;
  private readonly flow: StateMachine<GameFlowState, Game>;
  private readonly isEmbedMode = new URLSearchParams(window.location.search).get('embed') === '1';
  private gameOpened = this.isEmbedMode;

  private runtime: Runtime3D | null = null;
  private runtimePromise: Promise<Runtime3D> | null = null;
  private activeLevel: LevelDefinition = LEVELS[0]!;
  private levelLaunchGen = 0;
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
    } else if (document.hidden) {
      this.stopLoop();
    } else if (this.shouldRunLoop()) {
      this.ensureLoopRunning();
    }
  };

  public constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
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
    this.communityModal = new CommunityModal(menuRoot, this.backendSync, LEVELS);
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
      onOpenCommunity: () => this.communityModal.open(this.activeLevel.id),
      onBackToSite: () => this.closeGameMenu(),
      onScreenChange: () => this.syncBodyView(),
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
          if (this.flow.state === 'playing' && this.runtime) {
            this.runtime.syncFreeCam(!this.runtime.freeCam.active);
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
      onCancel: () => {
        this.orientationGuard.setEnabled(false);
        if (this.flow.state === 'title') this.menus.showTitle(this.progress.getSave());
        else this.setFlow('title');
        this.syncBodyView();
        document.querySelector<HTMLButtonElement>('[data-testid="btn-play"]')?.focus();
      },
      onPortraitChange: (portrait) => {
        if (portrait && this.flow.state === 'playing') {
          this.setFlow('paused');
        } else {
          this.syncTouchVisibility();
          if (!portrait) this.ensureLoopRunning();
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

  /** Renders Title screen immediately for instant LCP without loading WebGL2/Rapier WASM upfront. */
  public async start(): Promise<void> {
    initAnalytics();
    void this.backendSync.ensureSession();
    if (this.isEmbedMode) {
      document.body.dataset.embed = 'true';
    }
    this.bindSiteOpenButtons();
    this.bindEventBus();
    this.applySettings(this.progress.getSave().settings);
    this.flow.start(this);
    this.syncBodyView();
  }

  private ensureRuntime(): Promise<Runtime3D> {
    if (this.runtime) return Promise.resolve(this.runtime);
    if (!this.runtimePromise) {
      this.runtimePromise = import('./Runtime3D')
        .then(({ Runtime3D }) =>
          Runtime3D.create(this.canvas, this.bus, this.progress.getSave().settings),
        )
        .then((rt) => {
          this.runtime = rt;
          return rt;
        })
        .catch((err) => {
          this.runtimePromise = null;
          throw err;
        });
    }
    return this.runtimePromise;
  }

  /** Starts or restarts a specific level or Daily Tower. */
  public async startLevel(level: LevelDefinition, isRestart = false): Promise<void> {
    if (this.orientationGuard.requestPlay(() => { void this.startLevel(level, isRestart); })) {
      this.syncBodyView();
      return;
    }
    this.audioEngine.unlock();
    const gen = ++this.levelLaunchGen;
    let rt: Runtime3D;
    try {
      rt = await this.ensureRuntime();
    } catch {
      this.toasts.show('WebGL2 graphics required to enter the 3D tower.', 'taunt', 4000);
      return;
    }
    if (gen !== this.levelLaunchGen) return;

    this.activeLevel = level;
    rt.loadLevel(level);
    this.progress.startRun(level.id);
    const stats = this.progress.getLevelStats(level.id);
    this.ghostRecorder.reset(stats.bestGhost);
    this.sfx.setMusicKey(level.music.rootMidi);
    this.music.configure(level.music, hashStringToSeed(level.id));
    this.setFlow('playing');
    trackLevelStarted(level, isMobileTouchDevice(), isRestart);
    void this.backendSync.beginLevelRun(level.id);
    this.toasts.show(`${level.name} — ${level.subtitle}`, 'info', 2800);
  }

  private shouldRunLoop(): boolean {
    if (document.hidden || this.orientationGuard.isPortraitBlocked()) return false;
    return this.flow.state === 'playing' || this.flow.state === 'photo';
  }

  private ensureLoopRunning(): void {
    if (this.rafId === 0 && this.shouldRunLoop() && this.runtime) {
      this.clock.reset();
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
  }

  private stopLoop(): void {
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private bindSiteOpenButtons(): void {
    document.querySelectorAll<HTMLElement>('[data-open-game]').forEach((el) => {
      el.addEventListener('click', () => this.openGameMenu());
    });
  }

  public openGameMenu(): void {
    this.gameOpened = true;
    this.syncBodyView();
    document.querySelector<HTMLButtonElement>('[data-testid="btn-play"]')?.focus();
  }

  public closeGameMenu(): void {
    if (this.isEmbedMode) return;
    this.gameOpened = false;
    this.syncBodyView();
    window.scrollTo(0, 0);
    document.getElementById('btn-open-game')?.focus();
  }

  private syncBodyView(): void {
    const isSiteView =
      !this.gameOpened &&
      !this.isEmbedMode &&
      this.flow.state === 'title' &&
      this.menus.getScreen() === 'title' &&
      !this.orientationGuard.isPortraitBlocked();
    const view = isSiteView ? 'site' : 'game';
    document.body.dataset.view = view;
    if (view === 'game') {
      window.scrollTo(0, 0);
    }
    this.handleResize();
  }

  private setFlow(next: GameFlowState): void {
    this.flow.transition(next, this);
    this.orientationGuard.setEnabled(next !== 'title' && next !== 'results');
    this.syncBodyView();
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
    ++this.levelLaunchGen;
    this.stopLoop();
    this.input.exitPointerLock();
    this.input.clearTransientState();
    this.runtime?.syncFreeCam(false);
    this.audioEngine.setPaused(true);
    this.stopContinuousAudio();
    this.music.stop();
    this.hud.setVisible(false);
    this.syncTouchVisibility();
    this.menus.showTitle(this.progress.getSave());
  }

  private enterPlaying(): void {
    this.runtime?.syncFreeCam(false);
    this.input.clearTransientState();
    this.audioEngine.setPaused(false);
    this.menus.hide();
    this.syncTouchVisibility();
    this.hud.setVisible(
      true,
      this.activeLevel.name,
      this.runtime?.world.levelHeightM ?? 100,
      this.runtime?.world.checkpointCount ?? 0,
    );
    this.clock.reset();
    this.input.requestPointerLock();
    this.ensureLoopRunning();
  }

  private enterPaused(): void {
    this.stopLoop();
    this.input.exitPointerLock();
    this.input.clearTransientState();
    this.audioEngine.setPaused(true);
    this.stopContinuousAudio();
    this.sfx.playUi('pauseIn');
    this.syncTouchVisibility();
    this.menus.showPause(this.progress.getSave(), this.activeLevel.name);
  }

  private enterResults(): void {
    this.stopLoop();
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
    this.runtime?.syncFreeCam(true);
    this.menus.showPhotoBanner();
    this.ensureLoopRunning();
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
    if (!this.runtime) return;
    const fallSpeed =
      this.flow.state === 'playing'
        ? Math.max(0, -this.runtime.player.controller.state.vy)
        : 0;
    this.runtime.bloom.render(fallSpeed, this.clock.simTime);
    const url = this.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `robo-climb-${this.activeLevel.id}-${Date.now()}.png`;
    a.click();
    trackEvent('photo_captured', { levelId: this.activeLevel.id });
    this.toasts.show('Screenshot saved!', 'info', 1800);
  }

  private loop(nowMs: number): void {
    this.rafId = 0;
    const rt = this.runtime;
    if (!rt || !this.shouldRunLoop()) return;

    const settings = this.progress.getSave().settings;
    const isPlaying = this.flow.state === 'playing';
    const world = rt.world;
    const player = rt.player;

    const { alpha, frameDt } = this.clock.tick(nowMs, (dt) => {
      if (!isPlaying) return;
      if (this.hitStop.consume(dt)) return;

      const snap = this.input.sample(dt);
      if (rt.freeCam.active) {
        rt.updateFreeCam(dt, snap);
        return;
      }
      rt.cameraRig.applyLook(snap.lookDeltaX, snap.lookDeltaY);
      world.fixedUpdate(dt, this.clock.simTime, settings.reduceFlashing);
      player.fixedUpdate(dt, snap, rt.cameraRig.yaw, world);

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
          rt.trails.spawn([pos.x, pos.y, pos.z], player.controller.state.facingYaw);
        }
      }
    });

    if (this.flow.state === 'photo') {
      const snap = this.input.sample(frameDt);
      rt.updateFreeCam(frameDt, snap);
    }

    const activeDt = isPlaying ? frameDt : 0;
    const ghostPose =
      isPlaying && settings.showGhost
        ? this.ghostRecorder.sampleReplay(this.progress.runTimeSec)
        : null;

    const frame = rt.updateRenderFrame(
      alpha,
      activeDt,
      this.clock.simTime,
      isPlaying,
      ghostPose,
    );

    if (isPlaying) {
      this.continuousAudioActive = true;
      this.music.update(frameDt, frame.heightRatio);
      this.audioEngine.setFallFilter(Math.max(0, (frame.fallSpeed - 12) / 24));
      const wp = world.getWindProximity(frame.pos);
      this.sfx.updateContinuous(frame.fallSpeed, wp.proximity, wp.pan);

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

    this.debugOverlay.update(
      frameDt,
      rt.renderer,
      frame.fsmState,
      frame.posVec,
      frame.vy,
      rt.freeCam.active,
    );

    if (this.shouldRunLoop()) {
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
  }

  private bindEventBus(): void {
    this.bus.on('player:jump', (e) => {
      this.sfx.playJump(e.consecutiveAirJumps);
      this.runtime?.particles.burst(e.pos, 10, '#00f0ff', 3.5, 0.35);
    });
    this.bus.on('player:land', (e) => {
      this.sfx.playLand(e.impactSpeed);
      this.runtime?.particles.burst(
        e.pos,
        Math.min(26, Math.round(e.impactSpeed)),
        '#cceeff',
        4.2,
        0.45,
      );
      if (e.impactSpeed >= CONFIG.player.hardLandSpeed) {
        this.runtime?.particles.pulseRing(e.pos, '#00f0ff');
        this.runtime?.shake.addTrauma(Math.min(0.85, e.impactSpeed / 30));
        this.hitStop.trigger(CONFIG.fx.hitStopLandSec);
      }
    });
    this.bus.on('player:dash', (e) => {
      this.sfx.playDash();
      this.runtime?.particles.burst(e.pos, 14, '#00f7ff', 6, 0.35);
      this.runtime?.shake.addTrauma(0.22);
    });
    this.bus.on('player:footstep', (e) => this.sfx.playFootstep(e.surface, e.leftFoot));
    this.bus.on('player:bounce', (e) => {
      this.sfx.playBounce(e.impulse);
      this.runtime?.particles.pulseRing(e.pos, '#39ff14');
      this.runtime?.shake.addTrauma(0.32);
    });
    this.bus.on('player:dead', (e) => {
      this.sfx.playDeath();
      this.progress.recordFall();
      this.runtime?.particles.burst(e.pos, 24, '#ff3b5c', 6.5, 0.65);
      this.runtime?.shake.addTrauma(0.6);
      this.toasts.show(this.toasts.pickNextTaunt(), 'taunt', 2600);
    });
    this.bus.on('player:respawn', (e) => {
      this.sfx.playRespawn();
      this.runtime?.particles.pulseRing(e.pos, '#00f0ff');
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
        this.runtime?.particles.pulseRing(e.pos, '#39ff14');
        this.hitStop.trigger(CONFIG.fx.hitStopCheckpointSec);
        this.toasts.show(`CHECKPOINT ${e.order} REACHED`, 'milestone', 2200);
      }
    });
    this.bus.on('orb:collected', (e) => {
      this.sfx.playOrbCollect();
      this.runtime?.particles.burst(e.pos, 16, '#00f7ff', 5.5, 0.4);
    });
    this.bus.on('platform:crumbleStart', () => this.sfx.playCrumbleStart());
    this.bus.on('platform:crumbleBreak', (e) => {
      this.sfx.playCrumbleBreak();
      this.runtime?.particles.burst(e.pos, 18, '#ff6b35', 5.2, 0.55);
    });
    this.bus.on('platform:fakeReveal', () => this.sfx.playFakeReveal());
    this.bus.on('milestone:reached', (e) => {
      this.sfx.playMilestone();
      trackEvent('milestone_reached', { levelId: this.activeLevel.id, meters: e.meters });
      this.backendSync.trackMilestone(this.activeLevel.id, e.meters);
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
      void this.backendSync.finishLevelRun(
        this.activeLevel.id,
        this.progress.runTimeSec,
        this.progress.runFalls,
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
    this.runtime?.applySettings(s);
    this.syncTouchVisibility();
  }

  private handleResize(): void {
    this.runtime?.resize(window.innerWidth, window.innerHeight);
  }

  /** Cleanly releases all resources, listeners, and animation frames. */
  public dispose(): void {
    this.stopLoop();
    this.canvas.removeEventListener('click', this.onCanvasClick);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.orientationGuard.dispose();
    this.runtime?.dispose();
    this.audioEngine.dispose();
    this.input.dispose();
    this.hud.dispose();
    this.menus.dispose();
    this.communityModal.dispose();
    this.toasts.dispose();
    this.debugOverlay.dispose();
  }
}
