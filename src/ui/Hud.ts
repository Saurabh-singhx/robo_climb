import type { TutorialPrompt } from '../world/LevelTypes';

/** Formats elapsed seconds as MM:SS.cc for speedrun readability. */
export function formatTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}

/**
 * Minimalist neon HUD displaying current altitude, summit progress bar,
 * speedrun timer, fall counter, checkpoints, personal best height, dash pip, and tutorial prompts.
 */
export class Hud {
  private readonly root: HTMLElement;
  private visible = false;
  private touchMode = false;
  private targetHeightM = 100;
  private totalCheckpoints = 0;

  private heightEl: HTMLElement | null = null;
  private targetEl: HTMLElement | null = null;
  private progressFillEl: HTMLElement | null = null;
  private timerEl: HTMLElement | null = null;
  private fallsEl: HTMLElement | null = null;
  private bestEl: HTMLElement | null = null;
  private chkEl: HTMLElement | null = null;
  private dashPipEl: HTMLElement | null = null;
  private dashLabelEl: HTMLElement | null = null;
  private promptEl: HTMLElement | null = null;
  private lastHeightText = '';
  private lastPctText = '';
  private lastTimerText = '';
  private lastFalls = -1;
  private lastChkText = '';
  private lastBestText = '';
  private lastDashReady: boolean | null = null;
  private lastDashLabel = '';
  private lastPromptText: string | null = null;

  public constructor(root: HTMLElement) {
    this.root = root;
  }

  /** Adjusts HUD padding and hint text when mobile touch controls are visible. */
  public setTouchMode(active: boolean): void {
    this.touchMode = active;
    this.root.classList.toggle('with-touch', active);
  }

  /** Shows or hides the HUD (hidden on Title, Results, and Photo Mode). */
  public setVisible(
    visible: boolean,
    levelName = '',
    targetHeightM = 100,
    totalCheckpoints = 0,
  ): void {
    this.visible = visible;
    this.targetHeightM = Math.max(1, targetHeightM);
    this.totalCheckpoints = totalCheckpoints;
    this.lastHeightText = '';
    this.lastPctText = '';
    this.lastTimerText = '';
    this.lastFalls = -1;
    this.lastChkText = '';
    this.lastBestText = '';
    this.lastDashReady = null;
    this.lastDashLabel = '';
    this.lastPromptText = null;
    if (!visible) {
      this.root.innerHTML = '';
      this.heightEl = null;
      return;
    }
    this.root.innerHTML = `
      <div class="hud-bar">
        <div class="hud-card hud-altitude-card">
          <div class="hud-height" id="hud-height">0.0 m</div>
          <div class="hud-sub" id="hud-target"></div>
          <div class="hud-progress-track"><div class="hud-progress-fill" id="hud-progress-fill"></div></div>
        </div>
        <div class="hud-card hud-metrics">
          <div><div class="hud-sub">TIME</div><div class="hud-metric-val" id="hud-timer">00:00.00</div></div>
          <div><div class="hud-sub">FALLS</div><div class="hud-metric-val" id="hud-falls">0</div></div>
          <div><div class="hud-sub">CHK</div><div class="hud-metric-val" id="hud-chk">0/${totalCheckpoints}</div></div>
          <div><div class="hud-sub">BEST</div><div class="hud-metric-val" id="hud-best">0.0 m</div></div>
        </div>
      </div>
      <div class="hud-prompt" id="hud-prompt" style="display:none"></div>
      <div class="hud-dash" id="hud-dash-pill">
        <span class="dash-pip" id="hud-dash-pip"></span>
        <span id="hud-dash-label">AIR DASH [SHIFT]</span>
      </div>
      <div class="hud-back-hint">PRESS <kbd>ESC</kbd> TO PAUSE</div>`;

    this.heightEl = this.root.querySelector('#hud-height');
    this.targetEl = this.root.querySelector('#hud-target');
    this.progressFillEl = this.root.querySelector('#hud-progress-fill');
    this.timerEl = this.root.querySelector('#hud-timer');
    this.fallsEl = this.root.querySelector('#hud-falls');
    this.chkEl = this.root.querySelector('#hud-chk');
    this.bestEl = this.root.querySelector('#hud-best');
    this.dashPipEl = this.root.querySelector('#hud-dash-pip');
    this.dashLabelEl = this.root.querySelector('#hud-dash-label');
    this.promptEl = this.root.querySelector('#hud-prompt');
    if (this.targetEl) {
      this.targetEl.textContent = `${levelName} · SUMMIT ${this.targetHeightM}m`;
    }
  }

  /** Updates live numeric readouts and contextual tutorial prompt without re-creating DOM. */
  public update(
    heightM: number,
    timeSec: number,
    falls: number,
    bestHeightM: number,
    dashReady: boolean,
    checkpointOrder: number,
    prompts?: readonly TutorialPrompt[],
  ): void {
    if (!this.visible) return;
    const heightText = `${heightM.toFixed(1)} m`;
    if (this.heightEl && heightText !== this.lastHeightText) {
      this.lastHeightText = heightText;
      this.heightEl.textContent = heightText;
    }
    if (this.progressFillEl) {
      const pct = Math.max(0, Math.min(100, (heightM / this.targetHeightM) * 100));
      const pctText = `${pct.toFixed(1)}%`;
      if (pctText !== this.lastPctText) {
        this.lastPctText = pctText;
        this.progressFillEl.style.width = pctText;
      }
    }
    const timerText = formatTime(timeSec);
    if (this.timerEl && timerText !== this.lastTimerText) {
      this.lastTimerText = timerText;
      this.timerEl.textContent = timerText;
    }
    if (this.fallsEl && falls !== this.lastFalls) {
      this.lastFalls = falls;
      this.fallsEl.textContent = String(falls);
    }
    if (this.chkEl) {
      const clampedChk = Math.min(this.totalCheckpoints, checkpointOrder);
      const chkText = `${clampedChk}/${this.totalCheckpoints}`;
      if (chkText !== this.lastChkText) {
        this.lastChkText = chkText;
        this.chkEl.textContent = chkText;
      }
    }
    const bestText = `${bestHeightM.toFixed(1)} m`;
    if (this.bestEl && bestText !== this.lastBestText) {
      this.lastBestText = bestText;
      this.bestEl.textContent = bestText;
    }
    if (this.dashPipEl && dashReady !== this.lastDashReady) {
      this.lastDashReady = dashReady;
      this.dashPipEl.classList.toggle('empty', !dashReady);
    }
    const dashLabel = this.touchMode
      ? dashReady
        ? 'DASH READY'
        : 'DASH SPENT'
      : dashReady
        ? 'AIR DASH [SHIFT]'
        : 'AIR DASH [LAND]';
    if (this.dashLabelEl && dashLabel !== this.lastDashLabel) {
      this.lastDashLabel = dashLabel;
      this.dashLabelEl.textContent = dashLabel;
    }

    if (this.promptEl) {
      const active = prompts?.find((p) => heightM >= p.minY && heightM <= p.maxY);
      const nextPrompt = active ? (this.touchMode ? toMobilePrompt(active.text) : active.text) : null;
      if (nextPrompt !== this.lastPromptText) {
        this.lastPromptText = nextPrompt;
        if (nextPrompt !== null) {
          this.promptEl.style.display = 'block';
          this.promptEl.textContent = nextPrompt;
        } else {
          this.promptEl.style.display = 'none';
        }
      }
    }
  }

  public dispose(): void {
    this.root.innerHTML = '';
  }
}

function toMobilePrompt(text: string): string {
  if (text.includes('WASD')) {
    return 'LEFT JOYSTICK to steer · Hold JUMP for higher leaps · Drag screen to look';
  }
  if (text.includes('SHIFT')) {
    return 'Tap DASH in mid-air · Recharges on landing or Dash Orbs';
  }
  if (text.includes('Press R')) {
    return 'Tap RESET top-right anytime to respawn at your last checkpoint';
  }
  return text;
}
