import { CONFIG } from './Config';
import { TouchControls } from './TouchControls';

/** Normalized per-frame player input state consumed by PlayerController and CameraRig. */
export interface InputSnapshot {
  moveX: number;
  moveZ: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  respawnPressed: boolean;
  sprintHeld: boolean;
  descendHeld: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
}

/** Action callback hooks for non-movement global shortcuts. */
export interface InputCallbacks {
  onPauseToggle: () => void;
  onPhotoModeToggle: () => void;
  onPhotoCapture: () => void;
  onDebugToggle: () => void;
  onFreeCamToggle: () => void;
  onToggleFullscreen: () => void;
  onPointerLockLost: () => void;
  onFirstGesture: () => void;
  isGameplayActive?: () => boolean;
}

/**
 * Unified input handler supporting keyboard, mouse (Pointer Lock + drag fallback),
 * standard Gamepad API, and mobile multi-touch virtual joystick + Jump/Dash buttons.
 */
export class InputManager {
  public readonly touch: TouchControls | null;

  private readonly keys = new Set<string>();
  private jumpQueued = false;
  private dashQueued = false;
  private respawnQueued = false;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private touchJumpHeld = false;
  private prevPadJump = false;
  private prevPadDash = false;
  private prevPadRespawn = false;
  private prevPadPause = false;
  private sensitivityScale = 1;
  private pointerLocked = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;
  private readonly cleanups: Array<() => void> = [];

  public constructor(
    canvas: HTMLCanvasElement,
    callbacks: InputCallbacks,
    touchRoot: HTMLElement | null,
  ) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.touch = touchRoot
      ? new TouchControls(touchRoot, {
          onFirstGesture: () => this.callbacks.onFirstGesture(),
          onJumpDown: () => {
            this.touchJumpHeld = true;
            this.jumpQueued = true;
          },
          onJumpUp: () => {
            this.touchJumpHeld = false;
          },
          onDashPress: () => {
            this.dashQueued = true;
          },
          onRespawnPress: () => {
            this.respawnQueued = true;
          },
          onPausePress: () => {
            this.callbacks.onPauseToggle();
          },
          onFullscreenPress: () => {
            this.callbacks.onToggleFullscreen();
          },
          onLookDelta: (dx, dy) => {
            this.lookDeltaX += dx;
            this.lookDeltaY += dy;
          },
        })
      : null;
    this.bindEvents();
  }

  /** Updates user mouse sensitivity multiplier from settings. */
  public setSensitivity(scale: number): void {
    this.sensitivityScale = scale;
  }

  /** Clears queued inputs and held touch/key state across flow transitions. */
  public clearTransientState(): void {
    this.keys.clear();
    this.jumpQueued = false;
    this.dashQueued = false;
    this.respawnQueued = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.touchJumpHeld = false;
    this.draggingLook = false;
    this.touch?.clear();
  }

  /** Requests pointer lock on fine-pointer desktop devices for third-person orbit look. */
  public requestPointerLock(): void {
    const finePointer =
      typeof window === 'undefined'
        ? true
        : (window.matchMedia?.('(pointer: fine)').matches ?? true);
    if (!finePointer) {
      return;
    }
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        const result = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (result && typeof result.catch === 'function') {
          void result.catch(() => {});
        }
      } catch {
        // Fallback drag-look remains active when pointer lock is unavailable.
      }
    }
  }

  /** Releases pointer lock when opening menus or pausing. */
  public exitPointerLock(): void {
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      this.pointerLocked = false;
      document.exitPointerLock();
    }
  }

  /** Returns whether the pointer is currently locked to the game canvas. */
  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  /** Reads and resets one-shot press flags and camera look deltas for a simulation tick. */
  public sample(dt: number): InputSnapshot {
    const touchAxis = this.touch?.sampleAxis() ?? { moveX: 0, moveZ: 0 };
    let moveX = touchAxis.moveX;
    let moveZ = touchAxis.moveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;

    let jumpHeld = this.keys.has('Space') || this.touchJumpHeld;
    let jumpPressed = this.jumpQueued;
    let dashPressed = this.dashQueued;
    let respawnPressed = this.respawnQueued;
    const sprintHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const descendHeld = this.keys.has('KeyC') || this.keys.has('ControlLeft');
    let lookX = this.lookDeltaX;
    let lookY = this.lookDeltaY;

    const keyLookSpeed = CONFIG.camera.gamepadSensitivity * this.sensitivityScale * dt;
    if (this.keys.has('KeyQ')) lookX -= keyLookSpeed;
    if (this.keys.has('KeyE')) lookX += keyLookSpeed;

    const pad = navigator.getGamepads?.()[0] ?? null;
    if (pad) {
      const deadzone = 0.16;
      const lx = Math.abs(pad.axes[0] ?? 0) > deadzone ? (pad.axes[0] ?? 0) : 0;
      const ly = Math.abs(pad.axes[1] ?? 0) > deadzone ? (pad.axes[1] ?? 0) : 0;
      const rx = Math.abs(pad.axes[2] ?? 0) > deadzone ? (pad.axes[2] ?? 0) : 0;
      const ry = Math.abs(pad.axes[3] ?? 0) > deadzone ? (pad.axes[3] ?? 0) : 0;
      moveX += lx;
      moveZ += ly;
      const padLook = CONFIG.camera.gamepadSensitivity * this.sensitivityScale * dt;
      lookX += rx * padLook;
      lookY += ry * padLook;

      const padJump = Boolean(pad.buttons[0]?.pressed);
      const padDash = Boolean(pad.buttons[2]?.pressed || pad.buttons[5]?.pressed);
      const padRespawn = Boolean(pad.buttons[3]?.pressed);
      const padPause = Boolean(pad.buttons[9]?.pressed);

      jumpHeld = jumpHeld || padJump;
      if (padJump && !this.prevPadJump) jumpPressed = true;
      if (padDash && !this.prevPadDash) dashPressed = true;
      if (padRespawn && !this.prevPadRespawn) respawnPressed = true;
      if (padPause && !this.prevPadPause) this.callbacks.onPauseToggle();

      this.prevPadJump = padJump;
      this.prevPadDash = padDash;
      this.prevPadRespawn = padRespawn;
      this.prevPadPause = padPause;
    }

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    this.jumpQueued = false;
    this.dashQueued = false;
    this.respawnQueued = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    return {
      moveX,
      moveZ,
      jumpHeld,
      jumpPressed,
      dashPressed,
      respawnPressed,
      sprintHeld,
      descendHeld,
      lookDeltaX: lookX,
      lookDeltaY: lookY,
    };
  }

  /** Releases all DOM event listeners and touch overlay. */
  public dispose(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
    this.touch?.dispose();
  }

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent): void => {
      this.callbacks.onFirstGesture();
      if (e.code === 'F1') {
        e.preventDefault();
        this.callbacks.onDebugToggle();
        return;
      }
      if (e.code === 'F2') {
        e.preventDefault();
        this.callbacks.onFreeCamToggle();
        return;
      }
      const target = e.target as HTMLElement | null;
      const editingField =
        typeof HTMLInputElement !== 'undefined' &&
        (target instanceof HTMLInputElement ||
          target instanceof HTMLSelectElement ||
          target instanceof HTMLTextAreaElement);
      if (
        !editingField &&
        (this.callbacks.isGameplayActive?.() ?? true) &&
        (e.code === 'Space' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight')
      ) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (e.code === 'Space') this.jumpQueued = true;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dashQueued = true;
        if (e.code === 'KeyR') this.respawnQueued = true;
        if (e.code === 'Escape') this.callbacks.onPauseToggle();
        if (e.code === 'KeyP') this.callbacks.onPhotoModeToggle();
        if (e.code === 'KeyC') this.callbacks.onPhotoCapture();
      }
      this.keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      this.keys.delete(e.code);
    };

    const onMouseDown = (e: MouseEvent): void => {
      if (this.pointerLocked || (e.button !== 0 && e.button !== 2)) return;
      this.draggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    };

    const onContextMenu = (e: Event): void => {
      if (this.callbacks.isGameplayActive?.() ?? true) {
        e.preventDefault();
      }
    };

    const onMouseUp = (): void => {
      this.draggingLook = false;
    };

    const onMouseMove = (e: MouseEvent): void => {
      const scale = CONFIG.camera.mouseSensitivity * this.sensitivityScale;
      if (this.pointerLocked) {
        this.lookDeltaX += e.movementX * scale;
        this.lookDeltaY += e.movementY * scale;
        return;
      }
      if (this.draggingLook) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.lookDeltaX += dx * scale * 1.35;
        this.lookDeltaY += dy * scale * 1.35;
      }
    };

    const onPointerLockChange = (): void => {
      const wasLocked = this.pointerLocked;
      const nowLocked = document.pointerLockElement === this.canvas;
      this.pointerLocked = nowLocked;
      if (wasLocked && !nowLocked) {
        this.callbacks.onPointerLockLost();
      }
    };

    const onBlur = (): void => {
      this.keys.clear();
      this.draggingLook = false;
      this.touchJumpHeld = false;
      this.jumpQueued = false;
      this.dashQueued = false;
      this.respawnQueued = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    this.canvas.addEventListener('mousedown', onMouseDown);
    this.canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    this.cleanups.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      this.canvas.removeEventListener('mousedown', onMouseDown);
      this.canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
    });
  }
}
