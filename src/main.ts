import { Game } from './core/Game';

const canvas = document.getElementById('game-canvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Robo Climb bootstrap failed: #game-canvas element not found.');
}

try {
  const game = new Game(canvas);
  void game.start();
} catch (err) {
  const menuRoot = document.getElementById('menu-root') ?? document.body;
  const reason = err instanceof Error ? err.message : 'WebGL2 initialization failed.';
  const wrap = document.createElement('div');
  wrap.className = 'menu-backdrop';
  const panel = document.createElement('div');
  panel.className = 'menu-panel';
  const title = document.createElement('div');
  title.className = 'title-logo';
  title.textContent = 'NEON ASCENT';
  const sub = document.createElement('div');
  sub.className = 'title-sub';
  sub.textContent = 'WebGL Graphics Required';
  const desc = document.createElement('p');
  desc.style.cssText = 'font-size:13px;line-height:1.5;color:#9eb0ce;margin-bottom:16px;';
  desc.textContent =
    'Unable to initialize 3D WebGL graphics on this device or browser. Enable hardware acceleration or try another modern browser.';
  const detail = document.createElement('p');
  detail.style.cssText = 'font-size:11px;color:#ff3b5c;margin-bottom:14px;';
  detail.textContent = reason;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'menu-btn primary';
  retry.textContent = 'RETRY';
  retry.onclick = () => window.location.reload();
  panel.append(title, sub, desc, detail, retry);
  wrap.appendChild(panel);
  menuRoot.appendChild(wrap);
}
