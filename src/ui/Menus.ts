import type { QualityPreset, TouchMode, TouchSize, UserSettings } from '../core/Config';
import type { EventBus } from '../core/EventBus';
import type { SaveData } from '../systems/SaveSystem';
import type { LevelDefinition } from '../world/LevelTypes';
import { formatTime } from './Hud';
import { isFullscreenActive } from './OrientationGuard';

/** Callbacks invoked by Menus to drive Game state transitions. */
export interface MenuActions {
  onStartLevel: (levelId: string) => void;
  onStartDaily: () => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onUpdateSettings: (settings: UserSettings) => void;
  onToggleFullscreen: () => void;
  onPhotoCapture: () => void;
  onPhotoExit: () => void;
  onOpenCommunity: () => void;
  onBackToSite?: () => void;
  onScreenChange?: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const FULLSCREEN_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';

/**
 * Renders Title, Pause, Settings, Level Select, Results, and Photo Mode UI screens.
 */
export class Menus {
  private readonly intro = document.getElementById('game-intro');
  private readonly controls = document.getElementById('game-controls');
  private readonly root: HTMLElement;
  private readonly bus: EventBus;
  private readonly actions: MenuActions;
  private readonly levels: readonly LevelDefinition[];
  private returnTo: 'title' | 'pause' = 'title';
  private activeLevelName = '';
  private currentScreen: 'none' | 'title' | 'pause' | 'levels' | 'settings' | 'results' | 'photo' =
    'none';
  private latestSave: SaveData | null = null;

  public constructor(
    root: HTMLElement,
    bus: EventBus,
    levels: readonly LevelDefinition[],
    actions: MenuActions,
  ) {
    this.root = root;
    this.bus = bus;
    this.levels = levels;
    this.actions = actions;
  }

  /** Returns the currently visible menu screen identifier. */
  public getScreen(): string {
    return this.currentScreen;
  }

  /** Clears all menu overlays during active gameplay. */
  public hide(): void {
    this.setCurrentScreen('none');
    this.root.innerHTML = '';
  }

  private setCurrentScreen(screen: 'none' | 'title' | 'pause' | 'levels' | 'settings' | 'results' | 'photo'): void {
    this.currentScreen = screen;
    this.actions.onScreenChange?.();
  }

  /** Refreshes fullscreen label when fullscreen state changes while a menu is open. */
  public syncFullscreenState(): void {
    const btn = this.root.querySelector<HTMLButtonElement>('[data-act="fullscreen"]');
    if (!btn) return;
    const label = btn.querySelector('span');
    if (label) {
      label.textContent = isFullscreenActive() ? 'Exit Full' : 'Fullscreen';
    }
  }

  /** Renders the Title screen with Play Tower, Daily Challenge, Level Select, Settings, and Fullscreen. */
  public showTitle(save: SaveData): void {
    this.latestSave = save;
    this.returnTo = 'title';
    this.setCurrentScreen('title');
    const fsLabel = isFullscreenActive() ? 'Exit Full' : 'Fullscreen';
    const lastLvl = this.levels.find((l) => l.id === save.lastLevelId) ?? this.levels[0];
    const playLabel = lastLvl ? `PLAY · ${lastLvl.name.toUpperCase()}` : 'PLAY TOWER';

    this.root.innerHTML = `
      <div class="menu-backdrop" data-screen="title">
        <div class="menu-panel">
          <div class="menu-header-bar">
            <div class="menu-intro-slot"></div>
            <div class="menu-header-actions">
              <button type="button" class="menu-fullscreen-btn back-site-btn" data-act="back-site" data-testid="btn-back-site" aria-label="Back to game page">&larr; Game Page</button>
              <button type="button" class="menu-fullscreen-btn" data-act="fullscreen" data-testid="btn-menu-fullscreen" aria-label="Toggle fullscreen landscape">
                ${FULLSCREEN_ICON_SVG}<span>${fsLabel}</span>
              </button>
            </div>
          </div>
          <button type="button" class="menu-btn primary" data-act="play" data-testid="btn-play">${escapeHtml(playLabel)}</button>
          <button type="button" class="menu-btn" data-act="daily" data-testid="btn-daily">DAILY CHALLENGE TOWER</button>
          <button type="button" class="menu-btn" data-act="levels" data-testid="btn-levels">LEVEL SELECT (10 TOWERS)</button>
          <button type="button" class="menu-btn" data-act="community" data-testid="btn-community">LEADERBOARD &amp; COMMENTS</button>
          <button type="button" class="menu-btn" data-act="settings" data-testid="btn-settings">SETTINGS</button>
        </div>
      </div>`;
    const introSlot = this.root.querySelector('.menu-intro-slot');
    if (this.intro) introSlot?.replaceWith(this.intro);
    if (this.controls) this.root.querySelector('.menu-panel')?.appendChild(this.controls);
    document.getElementById('game-landing')?.remove();
    this.bindButton('back-site', () => this.actions.onBackToSite?.());
    this.bindButton('fullscreen', () => this.actions.onToggleFullscreen());
    this.bindButton('play', () => this.actions.onStartLevel(save.lastLevelId || 'level01'));
    this.bindButton('daily', () => this.actions.onStartDaily());
    this.bindButton('levels', () => this.showLevelSelect(save));
    this.bindButton('community', () => this.actions.onOpenCommunity());
    this.bindButton('settings', () => this.showSettings(save));
  }

  /** Renders the Pause menu. */
  public showPause(save: SaveData, levelName: string): void {
    this.latestSave = save;
    if (levelName) this.activeLevelName = levelName;
    this.returnTo = 'pause';
    this.setCurrentScreen('pause');
    const fsLabel = isFullscreenActive() ? 'EXIT FULLSCREEN' : 'TOGGLE FULLSCREEN';

    this.root.innerHTML = `
      <div class="menu-backdrop" data-screen="pause">
        <div class="menu-panel">
          <div class="title-logo">PAUSED</div>
          <div class="title-sub">${escapeHtml(this.activeLevelName)}</div>
          <button type="button" class="menu-btn primary" data-act="resume" data-testid="btn-resume">RESUME CLIMB</button>
          <button type="button" class="menu-btn" data-act="restart" data-testid="btn-restart">RESTART LEVEL</button>
          <button type="button" class="menu-btn" data-act="levels">LEVEL SELECT</button>
          <button type="button" class="menu-btn" data-act="settings">SETTINGS</button>
          <button type="button" class="menu-btn" data-act="fullscreen">${fsLabel}</button>
          <button type="button" class="menu-btn danger" data-act="title">MAIN MENU</button>
        </div>
      </div>`;
    this.bindButton('resume', () => this.actions.onResume());
    this.bindButton('restart', () => this.actions.onRestart());
    this.bindButton('levels', () => this.showLevelSelect(save));
    this.bindButton('community', () => this.actions.onOpenCommunity());
    this.bindButton('settings', () => this.showSettings(save));
    this.bindButton('fullscreen', () => {
      this.actions.onToggleFullscreen();
      window.setTimeout(() => this.syncFullscreenState(), 120);
    });
    this.bindButton('title', () => this.actions.onMainMenu());
  }

  /** Handles Escape key when navigating sub-menus while paused. */
  public handleBackNavigation(): boolean {
    if (!this.latestSave) return false;
    if (this.currentScreen === 'levels' || this.currentScreen === 'settings') {
      if (this.returnTo === 'pause') this.showPause(this.latestSave, this.activeLevelName);
      else this.showTitle(this.latestSave);
      return true;
    }
    return false;
  }

  /** Renders the 10-level selector grid with persisted best times, heights, and badges. */
  public showLevelSelect(save: SaveData): void {
    this.latestSave = save;
    this.setCurrentScreen('levels');
    const clearedCount = this.levels.filter(
      (l) => (save.levels[l.id]?.completions ?? 0) > 0,
    ).length;

    const cards = this.levels
      .map((lvl) => {
        const st = save.levels[lvl.id];
        const bestTime = st?.bestTimeSec != null ? formatTime(st.bestTimeSec) : '--:--';
        const bestH = st ? `${st.bestHeightM.toFixed(0)}m` : '0m';
        const cleared = (st?.completions ?? 0) > 0;
        const underPar = st?.bestTimeSec != null && st.bestTimeSec <= lvl.parTimeSec;
        const badge = underPar
          ? '<span class="lvl-badge par">⚡ PAR</span>'
          : cleared
            ? '<span class="lvl-badge clear">★ CLEAR</span>'
            : '';
        return `<button type="button" class="level-card" data-lvl="${escapeHtml(lvl.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <span style="font-weight:800;color:var(--cyan)">${lvl.index}. ${escapeHtml(lvl.name)}</span>
            ${badge}
          </div>
          <div style="font-size:11px;color:var(--muted);margin:3px 0">${escapeHtml(lvl.subtitle)}</div>
          <div style="font-size:11px">BEST: ${bestTime} · PEAK: ${bestH}</div>
        </button>`;
      })
      .join('');

    this.root.innerHTML = `
      <div class="menu-backdrop" data-screen="levels">
        <div class="menu-panel">
          <div class="title-logo" style="font-size:28px">SELECT TOWER</div>
          <div class="title-sub" style="margin-bottom:14px">${clearedCount}/${this.levels.length} TOWERS CONQUERED</div>
          <div class="level-grid">${cards}</div>
          <button type="button" class="menu-btn" data-act="back">BACK</button>
        </div>
      </div>`;

    const buttons = this.root.querySelectorAll<HTMLButtonElement>('[data-lvl]');
    for (const btn of buttons) {
      btn.addEventListener('mouseenter', () =>
        this.bus.emit('ui:hover', { id: btn.dataset.lvl ?? '' }),
      );
      btn.addEventListener('click', () => {
        this.bus.emit('ui:click', { id: btn.dataset.lvl ?? '' });
        if (btn.dataset.lvl) this.actions.onStartLevel(btn.dataset.lvl);
      });
    }
    this.bindButton('back', () => {
      if (this.returnTo === 'pause') this.showPause(save, this.activeLevelName);
      else this.showTitle(save);
    });
  }

  /** Renders the interactive Settings screen persisted via SaveSystem. */
  public showSettings(save: SaveData): void {
    this.latestSave = save;
    this.setCurrentScreen('settings');
    const s = { ...save.settings };
    this.root.innerHTML = `
      <div class="menu-backdrop" data-screen="settings">
        <div class="menu-panel">
          <div class="title-logo" style="font-size:28px">SETTINGS</div>
          <div class="setting-group">AUDIO</div>
          <div class="setting-row"><span>Master Volume (<span id="v-master">${Math.round(s.masterVolume * 100)}</span>%)</span><input type="range" id="s-master" min="0" max="1" step="0.05" value="${s.masterVolume}"></div>
          <div class="setting-row"><span>Music Volume (<span id="v-music">${Math.round(s.musicVolume * 100)}</span>%)</span><input type="range" id="s-music" min="0" max="1" step="0.05" value="${s.musicVolume}"></div>
          <div class="setting-row"><span>SFX Volume (<span id="v-sfx">${Math.round(s.sfxVolume * 100)}</span>%)</span><input type="range" id="s-sfx" min="0" max="1" step="0.05" value="${s.sfxVolume}"></div>

          <div class="setting-group">CAMERA & VISUALS</div>
          <div class="setting-row"><span>Mouse Sensitivity (<span id="v-sens">${s.mouseSensitivity.toFixed(1)}</span>x)</span><input type="range" id="s-sens" min="0.3" max="2.5" step="0.1" value="${s.mouseSensitivity}"></div>
          <div class="setting-row"><span>Field of View (<span id="v-fov">${s.fov}</span>°)</span><input type="range" id="s-fov" min="55" max="95" step="1" value="${s.fov}"></div>
          <div class="setting-row"><span>Quality Preset</span>
            <select id="s-qual">
              <option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low</option>
              <option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${s.quality === 'high' ? 'selected' : ''}>High</option>
            </select>
          </div>
          <div class="setting-row"><span>Bloom Glow</span><input type="checkbox" id="s-bloom" ${s.bloom ? 'checked' : ''}></div>
          <div class="setting-row"><span>Screen Shake</span><input type="checkbox" id="s-shake" ${s.screenShake ? 'checked' : ''}></div>
          <div class="setting-row"><span>Reduce Flashing</span><input type="checkbox" id="s-flash" ${s.reduceFlashing ? 'checked' : ''}></div>
          <div class="setting-row"><span>Show Personal Best Ghost</span><input type="checkbox" id="s-ghost" ${s.showGhost ? 'checked' : ''}></div>

          <div class="setting-group">TOUCH CONTROLS</div>
          <div class="setting-row"><span>Show Touch Controls</span>
            <select id="s-touch-mode" aria-label="Touch controls mode">
              <option value="auto" ${s.touchMode === 'auto' ? 'selected' : ''}>Auto (Phones & Tablets)</option>
              <option value="on" ${s.touchMode === 'on' ? 'selected' : ''}>Always On</option>
              <option value="off" ${s.touchMode === 'off' ? 'selected' : ''}>Off</option>
            </select>
          </div>
          <div class="setting-row"><span>Larger Touch Buttons</span><input type="checkbox" id="s-touch-size" ${s.touchSize === 'large' ? 'checked' : ''}></div>
          <div class="setting-row"><span>Control Opacity (<span id="v-touch-op">${Math.round(s.touchOpacity * 100)}</span>%)</span><input type="range" id="s-touch-op" min="0.4" max="1" step="0.05" value="${s.touchOpacity}"></div>
          <div class="setting-row"><span>Touch Look Speed (<span id="v-touch-sens">${s.touchSensitivity.toFixed(1)}</span>x)</span><input type="range" id="s-touch-sens" min="0.4" max="2.2" step="0.1" value="${s.touchSensitivity}"></div>

          <button type="button" class="menu-btn primary" data-act="back">DONE</button>
        </div>
      </div>`;

    const apply = (): void => {
      const getVal = (id: string): number =>
        Number((this.root.querySelector(`#${id}`) as HTMLInputElement | null)?.value ?? 0);
      const getChk = (id: string): boolean =>
        Boolean((this.root.querySelector(`#${id}`) as HTMLInputElement | null)?.checked);
      const qual =
        ((this.root.querySelector('#s-qual') as HTMLSelectElement | null)
          ?.value as QualityPreset) ?? 'high';
      const touchMode =
        ((this.root.querySelector('#s-touch-mode') as HTMLSelectElement | null)
          ?.value as TouchMode) ?? 'auto';
      const touchSize: TouchSize = getChk('s-touch-size') ? 'large' : 'normal';

      const master = getVal('s-master');
      const music = getVal('s-music');
      const sfx = getVal('s-sfx');
      const mouseSensitivity = getVal('s-sens');
      const fov = getVal('s-fov');
      const touchOpacity = getVal('s-touch-op');
      const touchSensitivity = getVal('s-touch-sens');

      const setTxt = (id: string, txt: string) => {
        const el = this.root.querySelector(`#${id}`);
        if (el) el.textContent = txt;
      };
      setTxt('v-master', String(Math.round(master * 100)));
      setTxt('v-music', String(Math.round(music * 100)));
      setTxt('v-sfx', String(Math.round(sfx * 100)));
      setTxt('v-sens', mouseSensitivity.toFixed(1));
      setTxt('v-fov', String(Math.round(fov)));
      setTxt('v-touch-op', String(Math.round(touchOpacity * 100)));
      setTxt('v-touch-sens', touchSensitivity.toFixed(1));

      const updated: UserSettings = {
        masterVolume: master,
        musicVolume: music,
        sfxVolume: sfx,
        mouseSensitivity,
        fov,
        quality: qual,
        bloom: getChk('s-bloom'),
        screenShake: getChk('s-shake'),
        reduceFlashing: getChk('s-flash'),
        showGhost: getChk('s-ghost'),
        touchMode,
        touchSize,
        touchOpacity,
        touchSensitivity,
      };
      this.actions.onUpdateSettings(updated);
    };

    const inputs = this.root.querySelectorAll('input, select');
    for (const el of inputs) {
      el.addEventListener('change', apply);
      el.addEventListener('input', apply);
    }
    this.bindButton('back', () => {
      if (this.returnTo === 'pause') this.showPause(save, this.activeLevelName);
      else this.showTitle(save);
    });
  }

  /** Renders the Summit Completion Results screen. */
  public showResults(
    level: LevelDefinition,
    timeSec: number,
    falls: number,
    isNewBest: boolean,
    nextLevelId: string | null,
  ): void {
    this.setCurrentScreen('results');
    const underPar = timeSec <= level.parTimeSec;
    this.root.innerHTML = `
      <div class="menu-backdrop" data-screen="results">
        <div class="menu-panel">
          <div class="title-logo">SUMMIT REACHED</div>
          <div class="title-sub">${escapeHtml(level.name)} ${isNewBest ? '· NEW PERSONAL BEST!' : ''}</div>
          <div class="setting-row"><span>Final Time</span><strong style="color:var(--cyan)">${formatTime(timeSec)}</strong></div>
          <div class="setting-row"><span>Par Time</span><span>${formatTime(level.parTimeSec)} ${underPar ? '★ UNDER PAR' : ''}</span></div>
          <div class="setting-row"><span>Total Falls</span><span>${falls}</span></div>
          ${nextLevelId ? '<button type="button" class="menu-btn primary" data-act="next">NEXT TOWER</button>' : ''}
          <button type="button" class="menu-btn" data-act="community">LEADERBOARD &amp; COMMENTS</button>
          <button type="button" class="menu-btn" data-act="restart">CLIMB AGAIN</button>
          <button type="button" class="menu-btn" data-act="title">MAIN MENU</button>
        </div>
      </div>`;
    if (nextLevelId) {
      this.bindButton('next', () => this.actions.onStartLevel(nextLevelId));
    }
    this.bindButton('community', () => this.actions.onOpenCommunity());
    this.bindButton('restart', () => this.actions.onRestart());
    this.bindButton('title', () => this.actions.onMainMenu());
  }

  /** Renders a minimal bottom banner in Photo Mode. */
  public showPhotoBanner(): void {
    this.setCurrentScreen('photo');
    this.root.innerHTML = `
      <div class="photo-banner">
        <span>PHOTO MODE · Frame view & capture</span>
        <button type="button" class="menu-btn primary" style="width:auto;padding:8px 14px;margin:0" data-act="capture">CAPTURE PNG [C]</button>
        <button type="button" class="menu-btn" style="width:auto;padding:8px 14px;margin:0" data-act="exit">EXIT [P]</button>
      </div>`;
    this.bindButton('capture', () => this.actions.onPhotoCapture());
    this.bindButton('exit', () => this.actions.onPhotoExit());
  }

  public dispose(): void {
    this.root.innerHTML = '';
  }

  private bindButton(action: string, handler: () => void): void {
    const btn = this.root.querySelector<HTMLButtonElement>(`[data-act="${action}"]`);
    if (!btn) return;
    btn.addEventListener('mouseenter', () => this.bus.emit('ui:hover', { id: action }));
    btn.addEventListener('click', () => {
      this.bus.emit('ui:click', { id: action });
      handler();
    });
  }
}
