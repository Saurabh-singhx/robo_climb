import { Game } from './core/Game';

function initHeroVideoWebVitals(): void {
  const video = document.querySelector<HTMLVideoElement>('#site-showcase video');
  if (!video) return;
  const reducedMotion =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
  if (reducedMotion || saveData) {
    video.autoplay = false;
    video.pause();
    return;
  }
  let userPaused = false;
  let autoPausing = false;
  let inView = true;
  const syncPlayback = () => {
    const onSite = document.body.dataset.view === 'site';
    if (!onSite || !inView || document.hidden) {
      if (!video.paused) {
        autoPausing = true;
        video.pause();
        autoPausing = false;
      }
    } else if (!userPaused && video.paused) {
      void video.play().catch(() => {});
    }
  };
  video.addEventListener('pause', () => {
    if (!autoPausing && document.body.dataset.view === 'site' && inView && !document.hidden) userPaused = true;
  });
  video.addEventListener('play', () => {
    userPaused = false;
  });
  if (typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        syncPlayback();
      },
      { threshold: 0.15 },
    );
    observer.observe(video);
  }
  new MutationObserver(syncPlayback).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
  document.addEventListener('visibilitychange', syncPlayback);
  syncPlayback();
}

const canvas = document.getElementById('game-canvas');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Robo Climb bootstrap failed: #game-canvas element not found.');
}

initHeroVideoWebVitals();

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
  title.textContent = 'ROBO CLIMB';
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
