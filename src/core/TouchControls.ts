export interface TouchJoystickState {
  readonly moveX: number;
  readonly moveZ: number;
  readonly knobX: number;
  readonly knobY: number;
  readonly active: boolean;
  readonly up: boolean;
  readonly down: boolean;
  readonly left: boolean;
  readonly right: boolean;
}

const JOYSTICK_DEADZONE = 0.16;
const TOUCH_LOOK_SCALE = 0.0052;
const BUTTON_LOOK_SLOP_PX = 4;

export interface DragLookTracker {
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  active: boolean;
}

/** Creates a drag-look state tracker for touch surfaces and holdable action buttons. */
export function createDragLookTracker(x: number, y: number, immediate = false): DragLookTracker {
  return { startX: x, startY: y, lastX: x, lastY: y, active: immediate };
}

/**
 * Advances a drag-look tracker and returns scaled camera look deltas once the pointer
 * has moved past `slopPx` (0 for dedicated look surfaces, small slop for buttons so taps stay steady).
 */
export function stepDragLookTracker(
  tracker: DragLookTracker,
  x: number,
  y: number,
  sensitivity: number,
  slopPx = BUTTON_LOOK_SLOP_PX,
): { dx: number; dy: number } | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(sensitivity)) return null;
  if (!tracker.active) {
    if (Math.hypot(x - tracker.startX, y - tracker.startY) < slopPx) {
      return null;
    }
    tracker.active = true;
  }
  const scale = TOUCH_LOOK_SCALE * sensitivity;
  const dx = (x - tracker.lastX) * scale;
  const dy = (y - tracker.lastY) * scale;
  tracker.lastX = x;
  tracker.lastY = y;
  return { dx, dy };
}

/**
 * Pure 360-degree analog virtual joystick evaluator with deadzone rescaling
 * so subtle ledge micro-adjustments and full-speed sprinting feel responsive.
 */
export function computeTouchJoystickState(
  dx: number,
  dy: number,
  maxRadius: number,
): TouchJoystickState {
  if (maxRadius <= 0 || !Number.isFinite(dx) || !Number.isFinite(dy)) {
    return {
      moveX: 0,
      moveZ: 0,
      knobX: 0,
      knobY: 0,
      active: false,
      up: false,
      down: false,
      left: false,
      right: false,
    };
  }

  const dist = Math.hypot(dx, dy);
  const scale = dist > maxRadius ? maxRadius / dist : 1;
  const knobX = dx * scale;
  const knobY = dy * scale;
  const norm = dist / maxRadius;

  if (norm < JOYSTICK_DEADZONE || dist === 0) {
    return {
      moveX: 0,
      moveZ: 0,
      knobX,
      knobY,
      active: false,
      up: false,
      down: false,
      left: false,
      right: false,
    };
  }

  const strength = Math.min(1, (norm - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE));
  const moveX = (dx / dist) * strength;
  const moveZ = (dy / dist) * strength;

  return {
    moveX,
    moveZ,
    knobX,
    knobY,
    active: true,
    up: moveZ < -0.32,
    down: moveZ > 0.32,
    left: moveX < -0.32,
    right: moveX > 0.32,
  };
}

export interface TouchActionHooks {
  onFirstGesture: () => void;
  onJumpDown: () => void;
  onJumpUp: () => void;
  onDashPress: () => void;
  onRespawnPress: () => void;
  onPausePress: () => void;
  onFullscreenPress: () => void;
  onLookDelta: (dx: number, dy: number) => void;
}

const EXPAND_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
const COMPRESS_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>';
const RESPAWN_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
const PAUSE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
const JUMP_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>';
const DASH_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 10-12h-7l0-8Z"/></svg>';

/**
 * Multi-pointer mobile 3D platformer controls:
 * - Bottom-left 360-degree analog virtual joystick
 * - Bottom-right ergonomic Jump (holdable) and Air Dash buttons
 * - Multi-touch camera orbit drag surface across the open viewport
 * - Top-corner Fullscreen, Respawn, and Pause utility buttons
 */
export class TouchControls {
  private readonly container = document.createElement('div');
  private readonly lookSurface = document.createElement('div');
  private readonly joystickZone = document.createElement('div');
  private readonly joystickBase = document.createElement('div');
  private readonly joystickKnob = document.createElement('div');
  private readonly dirIndicators: Record<'up' | 'down' | 'left' | 'right', HTMLSpanElement>;
  private readonly jumpBtn = document.createElement('button');
  private readonly dashBtn = document.createElement('button');
  private readonly fullscreenBtn = document.createElement('button');
  private readonly respawnBtn = document.createElement('button');
  private readonly pauseBtn = document.createElement('button');

  private readonly hooks: TouchActionHooks;
  private joystickPointerId: number | null = null;
  private lookPointerId: number | null = null;
  private lookTracker: DragLookTracker | null = null;
  private activeButtonLookPointerId: number | null = null;
  private readonly buttonDragTrackers = new Map<number, DragLookTracker>();
  private jumpPointerIds = new Set<number>();
  private dashPointerIds = new Set<number>();

  private moveX = 0;
  private moveZ = 0;
  private visible = false;
  private lookSensitivity = 1;

  public readonly clear = (): void => {
    this.joystickPointerId = null;
    this.lookPointerId = null;
    this.lookTracker = null;
    this.activeButtonLookPointerId = null;
    this.buttonDragTrackers.clear();
    this.moveX = 0;
    this.moveZ = 0;
    this.resetJoystickVisual();
    if (this.jumpPointerIds.size > 0) {
      this.jumpPointerIds.clear();
      this.hooks.onJumpUp();
    }
    this.dashPointerIds.clear();
    delete this.jumpBtn.dataset.held;
    delete this.dashBtn.dataset.held;
  };

  private readonly preventContextMenu = (event: Event): void => {
    event.preventDefault();
  };

  public constructor(host: HTMLElement, hooks: TouchActionHooks) {
    this.hooks = hooks;

    this.container.className = 'touch-controls';
    this.container.addEventListener('contextmenu', this.preventContextMenu);

    // Open-screen camera orbit surface (behind buttons & joystick)
    this.lookSurface.className = 'touch-look-surface interactive';
    this.lookSurface.setAttribute('aria-hidden', 'true');
    this.bindLookSurfaceEvents();

    // Top-left Fullscreen toggle button
    this.fullscreenBtn.type = 'button';
    this.fullscreenBtn.className = 'touch-utility-btn touch-fullscreen interactive';
    this.fullscreenBtn.dataset.testid = 'touch-fullscreen';
    this.fullscreenBtn.setAttribute('aria-label', 'Toggle fullscreen landscape');
    this.fullscreenBtn.innerHTML = `${EXPAND_SVG}<span>FULL</span>`;
    this.fullscreenBtn.onpointerdown = (e) => e.stopPropagation();
    this.fullscreenBtn.onclick = () => {
      this.fullscreenBtn.blur();
      this.hooks.onFirstGesture();
      this.hooks.onFullscreenPress();
    };

    // Top-right Respawn button (mobile equivalent of R)
    this.respawnBtn.type = 'button';
    this.respawnBtn.className = 'touch-utility-btn touch-respawn interactive';
    this.respawnBtn.dataset.testid = 'touch-respawn';
    this.respawnBtn.setAttribute('aria-label', 'Respawn at checkpoint');
    this.respawnBtn.innerHTML = `${RESPAWN_SVG}<span>RESET</span>`;
    this.respawnBtn.onpointerdown = (e) => e.stopPropagation();
    this.respawnBtn.onclick = () => {
      this.respawnBtn.blur();
      this.hooks.onFirstGesture();
      this.hooks.onRespawnPress();
    };

    // Top-right Pause button (mobile equivalent of Esc)
    this.pauseBtn.type = 'button';
    this.pauseBtn.className = 'touch-utility-btn touch-pause interactive';
    this.pauseBtn.dataset.testid = 'touch-pause';
    this.pauseBtn.setAttribute('aria-label', 'Pause climb');
    this.pauseBtn.innerHTML = `${PAUSE_SVG}<span>PAUSE</span>`;
    this.pauseBtn.onpointerdown = (e) => e.stopPropagation();
    this.pauseBtn.onclick = () => {
      this.pauseBtn.blur();
      this.hooks.onFirstGesture();
      this.hooks.onPausePress();
    };

    // Bottom-left Virtual Joystick
    this.joystickZone.className = 'touch-joystick-zone interactive';
    this.joystickZone.dataset.testid = 'touch-joystick';
    this.joystickZone.setAttribute('role', 'application');
    this.joystickZone.setAttribute(
      'aria-label',
      'Movement joystick: drag in any direction to steer VOLT',
    );
    this.joystickBase.className = 'touch-joystick-base';

    const ring = document.createElement('span');
    ring.className = 'touch-joystick-ring';
    ring.setAttribute('aria-hidden', 'true');
    this.joystickBase.appendChild(ring);

    const makeDir = (dir: 'up' | 'down' | 'left' | 'right', path: string): HTMLSpanElement => {
      const span = document.createElement('span');
      span.className = `touch-joystick-dir dir-${dir}`;
      span.setAttribute('aria-hidden', 'true');
      span.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
      this.joystickBase.appendChild(span);
      return span;
    };

    this.dirIndicators = {
      up: makeDir('up', 'M4 10l4-4 4 4'),
      down: makeDir('down', 'M4 6l4 4 4-4'),
      left: makeDir('left', 'M10 4L6 8l4 4'),
      right: makeDir('right', 'M6 4l4 4-4 4'),
    };

    this.joystickKnob.className = 'touch-joystick-knob';
    this.joystickKnob.setAttribute('aria-hidden', 'true');
    this.joystickKnob.innerHTML = '<span class="touch-joystick-core"></span>';
    this.joystickBase.appendChild(this.joystickKnob);
    this.joystickZone.appendChild(this.joystickBase);
    this.bindJoystickEvents();

    // Bottom-right Action Cluster (Jump & Dash)
    const actionsCluster = document.createElement('div');
    actionsCluster.className = 'touch-actions-cluster';

    this.configureActionButton(
      this.jumpBtn,
      'jump',
      'Jump (hold for higher arc)',
      JUMP_SVG,
      'JUMP',
    );
    this.configureActionButton(this.dashBtn, 'dash', 'Air Dash', DASH_SVG, 'DASH');
    this.dashBtn.dataset.ready = 'true';

    this.bindActionButtons();
    actionsCluster.append(this.dashBtn, this.jumpBtn);

    this.container.append(
      this.lookSurface,
      this.fullscreenBtn,
      this.respawnBtn,
      this.pauseBtn,
      this.joystickZone,
      actionsCluster,
    );
    host.appendChild(this.container);
    this.setVisible(false);

    window.addEventListener('blur', this.clear);
    window.addEventListener('pointerup', this.onGlobalPointerEnd);
    window.addEventListener('pointercancel', this.onGlobalPointerEnd);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.clear();
  };

  private readonly onGlobalPointerEnd = (event: PointerEvent): void => {
    const id = event.pointerId;
    if (id === this.lookPointerId) {
      this.lookPointerId = null;
      this.lookTracker = null;
    }
    if (id === this.joystickPointerId) {
      this.joystickPointerId = null;
      this.moveX = 0;
      this.moveZ = 0;
      this.resetJoystickVisual();
    }
    this.buttonDragTrackers.delete(id);
    if (this.activeButtonLookPointerId === id) {
      this.activeButtonLookPointerId = null;
    }
    if (this.jumpPointerIds.delete(id) && this.jumpPointerIds.size === 0) {
      delete this.jumpBtn.dataset.held;
      this.hooks.onJumpUp();
    }
    if (this.dashPointerIds.delete(id) && this.dashPointerIds.size === 0) {
      delete this.dashBtn.dataset.held;
    }
  };

  private configureActionButton(
    btn: HTMLButtonElement,
    id: 'jump' | 'dash',
    ariaLabel: string,
    iconSvg: string,
    label: string,
  ): void {
    btn.type = 'button';
    btn.className = `touch-btn touch-btn-${id} interactive`;
    btn.dataset.touch = id;
    btn.dataset.testid = `touch-btn-${id}`;
    btn.setAttribute('aria-label', ariaLabel);

    const iconWrap = document.createElement('span');
    iconWrap.className = 'touch-btn-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = iconSvg;

    const text = document.createElement('span');
    text.className = 'touch-btn-label';
    text.textContent = label;

    btn.append(iconWrap, text);
  }

  private bindActionButtons(): void {
    this.bindDragActionButton(
      this.jumpBtn,
      this.jumpPointerIds,
      () => this.hooks.onJumpDown(),
      () => this.hooks.onJumpUp(),
    );
    this.bindDragActionButton(this.dashBtn, this.dashPointerIds, () => this.hooks.onDashPress());
  }

  private bindDragActionButton(
    btn: HTMLButtonElement,
    pointerIds: Set<number>,
    onDown: () => void,
    onUp?: () => void,
  ): void {
    btn.onpointerdown = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!this.visible) return;
      this.hooks.onFirstGesture();
      try {
        btn.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic environments without pointer capture
      }
      pointerIds.add(event.pointerId);
      this.buttonDragTrackers.set(
        event.pointerId,
        createDragLookTracker(event.clientX, event.clientY, false),
      );
      btn.dataset.held = 'true';
      onDown();
    };

    btn.onpointermove = (event) => {
      if (!this.visible) return;
      const tracker = this.buttonDragTrackers.get(event.pointerId);
      if (!tracker) return;
      event.preventDefault();
      const delta = stepDragLookTracker(
        tracker,
        event.clientX,
        event.clientY,
        this.lookSensitivity,
      );
      if (
        delta &&
        this.lookPointerId === null &&
        (this.activeButtonLookPointerId === null ||
          this.activeButtonLookPointerId === event.pointerId)
      ) {
        this.activeButtonLookPointerId = event.pointerId;
        this.hooks.onLookDelta(delta.dx, delta.dy);
      }
    };

    const release = (event: PointerEvent) => {
      this.buttonDragTrackers.delete(event.pointerId);
      if (this.activeButtonLookPointerId === event.pointerId) {
        this.activeButtonLookPointerId = null;
      }
      if (!pointerIds.delete(event.pointerId)) return;
      if (pointerIds.size === 0) {
        delete btn.dataset.held;
        onUp?.();
      }
    };
    btn.onpointerup = release;
    btn.onpointercancel = release;
    btn.onlostpointercapture = release;
  }

  private bindJoystickEvents(): void {
    const updateFromPointer = (clientX: number, clientY: number) => {
      const rect = this.joystickBase.getBoundingClientRect();
      const width = rect.width > 0 ? rect.width : 126;
      const cx = rect.left + width * 0.5;
      const cy = rect.top + (rect.height > 0 ? rect.height : width) * 0.5;
      const maxRadius = width * 0.42;

      const state = computeTouchJoystickState(clientX - cx, clientY - cy, maxRadius);
      this.moveX = state.moveX;
      this.moveZ = state.moveZ;
      this.joystickKnob.style.transform = `translate3d(${state.knobX.toFixed(1)}px, ${state.knobY.toFixed(1)}px, 0)`;
      this.joystickBase.dataset.active = state.active ? 'true' : 'false';
      this.dirIndicators.up.dataset.lit = state.up ? 'true' : 'false';
      this.dirIndicators.down.dataset.lit = state.down ? 'true' : 'false';
      this.dirIndicators.left.dataset.lit = state.left ? 'true' : 'false';
      this.dirIndicators.right.dataset.lit = state.right ? 'true' : 'false';
    };

    this.joystickZone.onpointerdown = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!this.visible || this.joystickPointerId !== null) return;
      this.hooks.onFirstGesture();
      this.joystickPointerId = event.pointerId;
      try {
        this.joystickZone.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic event environments
      }
      this.joystickKnob.dataset.dragging = 'true';
      updateFromPointer(event.clientX, event.clientY);
    };

    this.joystickZone.onpointermove = (event) => {
      if (event.pointerId !== this.joystickPointerId || !this.visible) return;
      event.preventDefault();
      updateFromPointer(event.clientX, event.clientY);
    };

    const releaseJoystick = (event: PointerEvent) => {
      if (event.pointerId !== this.joystickPointerId) return;
      this.joystickPointerId = null;
      this.moveX = 0;
      this.moveZ = 0;
      this.resetJoystickVisual();
    };

    this.joystickZone.onpointerup = releaseJoystick;
    this.joystickZone.onpointercancel = releaseJoystick;
    this.joystickZone.onlostpointercapture = releaseJoystick;
  }

  private bindLookSurfaceEvents(): void {
    this.lookSurface.onpointerdown = (event) => {
      if (!this.visible || this.lookPointerId !== null) return;
      event.preventDefault();
      this.hooks.onFirstGesture();
      this.lookPointerId = event.pointerId;
      this.lookTracker = createDragLookTracker(event.clientX, event.clientY, true);
      try {
        this.lookSurface.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic environments
      }
    };

    this.lookSurface.onpointermove = (event) => {
      if (event.pointerId !== this.lookPointerId || !this.visible || !this.lookTracker) return;
      event.preventDefault();
      const delta = stepDragLookTracker(
        this.lookTracker,
        event.clientX,
        event.clientY,
        this.lookSensitivity,
        0,
      );
      if (delta) {
        this.hooks.onLookDelta(delta.dx, delta.dy);
      }
    };

    const releaseLook = (event: PointerEvent) => {
      if (event.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
      this.lookTracker = null;
    };

    this.lookSurface.onpointerup = releaseLook;
    this.lookSurface.onpointercancel = releaseLook;
    this.lookSurface.onlostpointercapture = releaseLook;
  }

  private resetJoystickVisual(): void {
    delete this.joystickKnob.dataset.dragging;
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    delete this.joystickBase.dataset.active;
    for (const dir of Object.values(this.dirIndicators)) {
      delete dir.dataset.lit;
    }
  }

  public configure(size: 'normal' | 'large', opacity: number, sensitivity: number): void {
    this.container.dataset.size = size;
    this.container.style.setProperty('--touch-opacity', String(opacity));
    this.lookSensitivity = sensitivity;
  }

  public setFullscreenState(active: boolean): void {
    this.fullscreenBtn.innerHTML = `${active ? COMPRESS_SVG : EXPAND_SVG}<span>${active ? 'EXIT' : 'FULL'}</span>`;
    this.fullscreenBtn.dataset.active = active ? 'true' : 'false';
  }

  public updateHudFeedback(dashReady: boolean): void {
    this.dashBtn.dataset.ready = dashReady ? 'true' : 'false';
  }

  public setVisible(show: boolean): void {
    this.visible = show;
    this.container.hidden = !show;
    if (!show) this.clear();
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public sampleAxis(): { moveX: number; moveZ: number } {
    if (!this.visible) return { moveX: 0, moveZ: 0 };
    return { moveX: this.moveX, moveZ: this.moveZ };
  }

  public dispose(): void {
    window.removeEventListener('blur', this.clear);
    window.removeEventListener('pointerup', this.onGlobalPointerEnd);
    window.removeEventListener('pointercancel', this.onGlobalPointerEnd);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.container.removeEventListener('contextmenu', this.preventContextMenu);
    this.clear();
    this.container.remove();
  }
}
