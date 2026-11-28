import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputManager } from '../../src/core/Input';
import { CameraRig } from '../../src/player/CameraRig';

type ListenerMap = Map<string, Set<(event: unknown) => void>>;

function createEventTarget(): {
  addEventListener: (type: string, fn: (event: unknown) => void) => void;
  removeEventListener: (type: string, fn: (event: unknown) => void) => void;
  emit: (type: string, event: unknown) => void;
} {
  const listeners: ListenerMap = new Map();
  return {
    addEventListener(type, fn) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type, event) {
      for (const fn of listeners.get(type) ?? []) {
        fn(event);
      }
    },
  };
}

describe('Desktop InputManager jump + camera rotation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function setupHarness() {
    const winTarget = createEventTarget();
    const docTarget = createEventTarget();
    const canvasTarget = createEventTarget();

    const docMock = {
      pointerLockElement: null as unknown,
      exitPointerLock: vi.fn(),
      addEventListener: docTarget.addEventListener,
      removeEventListener: docTarget.removeEventListener,
    };
    const winMock = {
      addEventListener: winTarget.addEventListener,
      removeEventListener: winTarget.removeEventListener,
      matchMedia: () => ({ matches: true }),
    };
    const canvasMock = {
      addEventListener: canvasTarget.addEventListener,
      removeEventListener: canvasTarget.removeEventListener,
      requestPointerLock: vi.fn(),
    };

    vi.stubGlobal('window', winMock);
    vi.stubGlobal('document', docMock);
    vi.stubGlobal('navigator', { getGamepads: () => [] });

    const input = new InputManager(
      canvasMock as unknown as HTMLCanvasElement,
      {
        onPauseToggle: vi.fn(),
        onPhotoModeToggle: vi.fn(),
        onPhotoCapture: vi.fn(),
        onDebugToggle: vi.fn(),
        onFreeCamToggle: vi.fn(),
        onToggleFullscreen: vi.fn(),
        onPointerLockLost: vi.fn(),
        onFirstGesture: vi.fn(),
        isGameplayActive: () => true,
      },
      null,
    );

    return { winTarget, docTarget, canvasTarget, docMock, canvasMock, input };
  }

  it('rotates camera via left/right mouse drag and Q/E keys while holding Space to jump', () => {
    const { winTarget, canvasTarget, input } = setupHarness();
    const rig = new CameraRig(16 / 9);
    const preventDefault = vi.fn();

    winTarget.emit('keydown', { code: 'Space', repeat: false, target: null, preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);

    // Left-button drag while Space is held
    canvasTarget.emit('mousedown', { button: 0, clientX: 200, clientY: 200 });
    winTarget.emit('mousemove', { clientX: 260, clientY: 185, movementX: 0, movementY: 0 });
    let snap = input.sample(1 / 60);
    expect(snap.jumpPressed).toBe(true);
    expect(snap.jumpHeld).toBe(true);
    expect(snap.lookDeltaX).toBeGreaterThan(0);
    expect(snap.lookDeltaY).toBeLessThan(0);
    rig.applyLook(snap.lookDeltaX, snap.lookDeltaY);
    const yawAfterLeftDrag = rig.yaw;
    expect(yawAfterLeftDrag).toBeLessThan(0);
    winTarget.emit('mouseup', { button: 0 });

    // Right-button drag while Space remains held
    canvasTarget.emit('mousedown', { button: 2, clientX: 300, clientY: 200 });
    winTarget.emit('mousemove', { clientX: 250, clientY: 200, movementX: 0, movementY: 0 });
    snap = input.sample(1 / 60);
    expect(snap.jumpHeld).toBe(true);
    expect(snap.lookDeltaX).toBeLessThan(0);
    rig.applyLook(snap.lookDeltaX, snap.lookDeltaY);
    expect(rig.yaw).toBeGreaterThan(yawAfterLeftDrag);
    winTarget.emit('mouseup', { button: 2 });

    // Q/E keyboard yaw rotation while Space remains held
    winTarget.emit('keydown', { code: 'KeyE', repeat: false, target: null, preventDefault });
    snap = input.sample(1 / 60);
    expect(snap.jumpHeld).toBe(true);
    expect(snap.lookDeltaX).toBeGreaterThan(0);
    winTarget.emit('keyup', { code: 'KeyE' });
    winTarget.emit('keyup', { code: 'Space' });

    input.dispose();
  });

  it('rotates camera via pointer lock movement while Space is held', () => {
    const { winTarget, docTarget, docMock, canvasMock, input } = setupHarness();
    docMock.pointerLockElement = canvasMock;
    docTarget.emit('pointerlockchange', {});

    winTarget.emit('keydown', {
      code: 'Space',
      repeat: false,
      target: null,
      preventDefault: vi.fn(),
    });
    winTarget.emit('mousemove', { movementX: 45, movementY: -12, clientX: 0, clientY: 0 });

    const snap = input.sample(1 / 60);
    expect(snap.jumpHeld).toBe(true);
    expect(snap.lookDeltaX).toBeGreaterThan(0);
    expect(snap.lookDeltaY).toBeLessThan(0);

    input.dispose();
  });
});
