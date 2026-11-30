import { BgApiError, bgClient } from '../systems/bgClient';
import { toRoboClimbBoardKey, type BackendSync } from '../systems/BackendSync';
import type { CommentItem, LeaderboardEntry } from '../systems/types';
import type { LevelDefinition } from '../world/LevelTypes';
import { renderProfileAvatar } from './avatars';
import { formatTime } from './Hud';

const STYLE_ID = 'rc-community-styles';
const LB_PAGE_SIZE = 10;
const COMMENTS_PAGE_SIZE = 15;

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatMs(ms: number): string {
  return formatTime(ms / 1000);
}

function formatAgo(ts: number): string {
  const diff = Math.round((ts - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(diff, 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .rc-comm-backdrop { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(5, 7, 16, 0.84); backdrop-filter: blur(6px); pointer-events: auto; }
    .rc-comm-card { width: min(740px, 100%); max-height: min(88dvh, 780px); display: flex; flex-direction: column; gap: 12px; background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 12px; padding: 18px; box-shadow: 0 0 32px rgba(0, 240, 255, 0.16); color: var(--text); font-family: var(--font-mono); overflow: hidden; }
    .rc-comm-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .rc-comm-title { font-size: 16px; font-weight: 800; letter-spacing: 0.08em; color: var(--cyan); }
    .rc-comm-handle-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 10px; border-radius: 8px; background: rgba(0, 240, 255, 0.06); border: 1px solid rgba(0, 240, 255, 0.2); }
    .rc-avatar-badge { display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; border: 1.5px solid var(--cyan); flex-shrink: 0; overflow: hidden; box-shadow: inset 0 0 6px rgba(0, 0, 0, 0.45); }
    .rc-player-inline { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
    .rc-comm-input, .rc-comm-textarea { user-select: text; -webkit-user-select: text; background: #070a16; color: var(--text); border: 1px solid rgba(0, 240, 255, 0.32); border-radius: 7px; padding: 8px 10px; font-family: var(--font-mono); font-size: 13px; }
    .rc-comm-input { flex: 1; min-width: 150px; min-height: 36px; }
    .rc-comm-textarea { width: 100%; min-height: 76px; resize: vertical; line-height: 1.4; }
    .rc-comm-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
    .rc-comm-tab { min-height: 38px; padding: 6px 14px; border-radius: 8px; border: 1px solid rgba(0, 240, 255, 0.28); background: rgba(9, 12, 26, 0.9); color: var(--muted); font-family: var(--font-mono); font-size: 12px; font-weight: 700; cursor: pointer; }
    .rc-comm-tab[aria-selected="true"] { background: var(--cyan); color: #050814; border-color: var(--cyan); }
    .rc-comm-scroll { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding-right: 4px; overscroll-behavior: contain; }
    .rc-comm-pills { display: flex; gap: 6px; flex-wrap: wrap; }
    .rc-comm-pill { min-height: 32px; padding: 4px 10px; border-radius: 6px; border: 1px solid rgba(158, 176, 206, 0.28); background: #090d1b; color: var(--muted); font-family: var(--font-mono); font-size: 11px; cursor: pointer; }
    .rc-comm-pill[aria-selected="true"] { border-color: var(--amber); color: var(--amber); background: rgba(255, 184, 0, 0.1); }
    .rc-comm-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .rc-comm-table th { text-align: left; padding: 8px 10px; color: var(--muted); border-bottom: 1px solid rgba(0, 240, 255, 0.2); font-size: 11px; }
    .rc-comm-table td { padding: 8px 10px; border-bottom: 1px solid rgba(158, 176, 206, 0.12); font-variant-numeric: tabular-nums; vertical-align: middle; }
    .rc-comm-me { background: rgba(0, 240, 255, 0.12); }
    .rc-comm-anchor { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--cyan); background: rgba(0, 240, 255, 0.1); display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; font-variant-numeric: tabular-nums; margin-top: 8px; }
    .rc-comm-pagination { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px; flex-wrap: wrap; }
    .rc-comm-page-info { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .rc-comm-btn { min-height: 36px; padding: 6px 12px; border-radius: 7px; border: 1px solid rgba(0, 240, 255, 0.35); background: rgba(0, 240, 255, 0.14); color: var(--text); font-family: var(--font-mono); font-size: 12px; font-weight: 700; cursor: pointer; }
    .rc-comm-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .rc-comm-btn.primary { background: var(--cyan); color: #050814; border-color: var(--cyan); }
    .rc-comm-btn.ghost { background: transparent; border-color: rgba(158, 176, 206, 0.28); color: var(--muted); min-height: 30px; padding: 3px 8px; font-size: 11px; }
    .rc-comm-status { font-size: 11px; color: var(--amber); min-height: 16px; }
    .rc-comm-empty { padding: 18px; text-align: center; color: var(--muted); font-size: 12px; border: 1px dashed rgba(158, 176, 206, 0.25); border-radius: 8px; }

    /* Reddit-style thread tree */
    .rc-reddit-tree { display: flex; flex-direction: column; gap: 10px; }
    .rc-reddit-node { position: relative; border-radius: 8px; padding: 10px 12px; background: rgba(7, 10, 22, 0.85); border: 1px solid rgba(0, 240, 255, 0.16); }
    .rc-reddit-node.is-reply { padding: 8px 0 2px; background: transparent; border: none; border-radius: 0; }
    .rc-reddit-row { display: grid; grid-template-columns: 24px 1fr; gap: 8px; }
    .rc-reddit-gutter { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .rc-reddit-rail-btn { flex: 1; width: 18px; min-height: 16px; padding: 0; border: none; background: transparent; display: flex; justify-content: center; cursor: pointer; }
    .rc-reddit-rail-line { width: 2px; height: 100%; border-radius: 999px; background: rgba(0, 240, 255, 0.22); transition: background 0.14s ease; }
    .rc-reddit-rail-btn:hover .rc-reddit-rail-line { background: var(--cyan); }
    .rc-reddit-main { min-width: 0; }
    .rc-reddit-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 11px; color: var(--muted); }
    .rc-reddit-author { font-size: 12px; font-weight: 700; color: var(--text); }
    .rc-reddit-author.is-me { color: var(--cyan); }
    .rc-reddit-body { margin-top: 5px; font-size: 13px; line-height: 1.48; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; color: var(--text); }
    .rc-reddit-actions { margin-top: 7px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .rc-reddit-pill-btn { display: inline-flex; align-items: center; gap: 4px; min-height: 28px; padding: 2px 9px; border-radius: 999px; border: 1px solid rgba(158, 176, 206, 0.25); background: rgba(9, 13, 27, 0.9); color: var(--muted); font-family: var(--font-mono); font-size: 11px; font-weight: 700; cursor: pointer; }
    .rc-reddit-pill-btn:hover:not(:disabled) { border-color: var(--cyan); color: var(--text); }
    .rc-reddit-pill-btn.active { border-color: var(--cyan); background: rgba(0, 240, 255, 0.16); color: var(--cyan); }
    .rc-reddit-pill-btn.danger:hover:not(:disabled) { border-color: #fb7185; color: #fda4af; }
    .rc-reddit-children { margin-top: 6px; display: flex; flex-direction: column; gap: 6px; }
    .rc-reddit-collapsed-bar { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 6px; background: rgba(0, 240, 255, 0.05); font-size: 11px; color: var(--muted); }
    .rc-reddit-expand-btn { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 5px; border: 1px solid rgba(0, 240, 255, 0.45); background: rgba(0, 240, 255, 0.12); color: var(--cyan); font-family: var(--font-mono); font-size: 12px; font-weight: 800; cursor: pointer; }
    .rc-reddit-reply-form { margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; }
  `;
  document.head.appendChild(style);
}

/** In-game Leaderboard, Comments, and Player Handle modal for Robo Climb. */
export class CommunityModal {
  private readonly host: HTMLElement;
  private readonly backend: BackendSync;
  private readonly levels: readonly LevelDefinition[];
  private overlay: HTMLElement | null = null;
  private activeTab: 'leaderboard' | 'comments' = 'leaderboard';
  private activeBoardKey = 'level:level01';
  private lbOffset = 0;
  private commentsItems: CommentItem[] = [];
  private commentsCursor: number | null = null;
  private commentsLoadingMore = false;
  private replyTarget: { rootId: string; mentionHandle?: string } | null = null;
  private readonly collapsedIds = new Set<string>();
  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.overlay) {
      e.stopPropagation();
      this.close();
    }
  };

  public constructor(
    host: HTMLElement,
    backend: BackendSync,
    levels: readonly LevelDefinition[],
  ) {
    this.host = host;
    this.backend = backend;
    this.levels = levels;
    injectStyles();
  }

  public isOpen(): boolean {
    return this.overlay !== null;
  }

  public open(initialBoardLevelId?: string, tab: 'leaderboard' | 'comments' = 'leaderboard'): void {
    this.activeTab = tab;
    this.lbOffset = 0;
    if (initialBoardLevelId) {
      this.activeBoardKey = toRoboClimbBoardKey(initialBoardLevelId);
    }
    this.close();

    const wrap = document.createElement('div');
    wrap.className = 'rc-comm-backdrop';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Robo Climb leaderboard and comments');
    wrap.innerHTML = `
      <div class="rc-comm-card">
        <div class="rc-comm-head">
          <div class="rc-comm-title">ROBO CLIMB · COMMUNITY</div>
          <button type="button" class="rc-comm-btn" data-comm-close>CLOSE [ESC]</button>
        </div>

        <form class="rc-comm-handle-bar" data-handle-form>
          <span data-handle-avatar>${renderProfileAvatar('guest', 26)}</span>
          <span style="font-size:11px;color:var(--muted)">HANDLE:</span>
          <input class="rc-comm-input" type="text" maxlength="24" minlength="3" placeholder="NeonClimber#4821…" data-handle-input required />
          <button type="submit" class="rc-comm-btn" data-handle-save>SAVE</button>
          <span class="rc-comm-status" data-handle-status></span>
        </form>

        <div class="rc-comm-tabs" role="tablist">
          <button type="button" role="tab" class="rc-comm-tab" data-tab="leaderboard" aria-selected="${this.activeTab === 'leaderboard'}">LEADERBOARD</button>
          <button type="button" role="tab" class="rc-comm-tab" data-tab="comments" aria-selected="${this.activeTab === 'comments'}">COMMENTS</button>
        </div>

        <div class="rc-comm-scroll" data-comm-body></div>
      </div>
    `;

    wrap.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).matches('input, textarea')) {
        e.stopPropagation();
      }
    });
    wrap.querySelector('[data-comm-close]')?.addEventListener('click', () => this.close());
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) this.close();
    });

    for (const btn of wrap.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab === 'comments' ? 'comments' : 'leaderboard';
        for (const t of wrap.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
          t.setAttribute('aria-selected', String(t.dataset.tab === this.activeTab));
        }
        void this.renderActiveTab();
      });
    }

    const handleForm = wrap.querySelector<HTMLFormElement>('[data-handle-form]');
    const handleInput = wrap.querySelector<HTMLInputElement>('[data-handle-input]');
    const handleStatus = wrap.querySelector<HTMLElement>('[data-handle-status]');
    const handleAvatar = wrap.querySelector<HTMLElement>('[data-handle-avatar]');
    handleForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!handleInput || !handleStatus) return;
      const val = handleInput.value.trim();
      if (val.length < 3) {
        handleStatus.textContent = 'Min 3 characters';
        return;
      }
      handleStatus.textContent = 'Saving…';
      try {
        const player = await this.backend.ensureSession();
        const res = await bgClient.updateHandle(val);
        this.backend.setLocalHandle(res.handle);
        if (handleAvatar) {
          handleAvatar.innerHTML = renderProfileAvatar(player?.id ?? res.handle, 26);
        }
        handleStatus.textContent = `Saved: ${res.handle}`;
      } catch (err) {
        handleStatus.textContent = err instanceof BgApiError ? err.message : 'Save failed';
      }
    });

    this.overlay = wrap;
    this.host.appendChild(wrap);
    window.addEventListener('keydown', this.onKeyDown, true);

    void this.backend.ensureSession().then((player) => {
      if (player && this.overlay === wrap) {
        if (handleInput) handleInput.value = player.handle;
        if (handleAvatar) handleAvatar.innerHTML = renderProfileAvatar(player.id || player.handle, 26);
      }
      void this.renderActiveTab();
    });
  }

  public close(): void {
    if (!this.overlay) return;
    window.removeEventListener('keydown', this.onKeyDown, true);
    this.overlay.remove();
    this.overlay = null;
  }

  private async renderActiveTab(): Promise<void> {
    const body = this.overlay?.querySelector<HTMLElement>('[data-comm-body]');
    if (!body) return;
    if (this.activeTab === 'leaderboard') {
      await this.renderLeaderboard(body);
    } else {
      await this.renderComments(body);
    }
  }

  private async renderLeaderboard(container: HTMLElement): Promise<void> {
    const todayKey = new Date().toISOString().slice(0, 10);
    const boards = [
      { key: `daily:${todayKey}`, label: 'Daily' },
      ...this.levels.map((l) => ({ key: `level:${l.id}`, label: `T${String(l.index + 1).padStart(2, '0')}` })),
    ];

    container.innerHTML = `
      <div class="rc-comm-pills" role="tablist" data-lb-pills>
        ${boards
          .map(
            (b) =>
              `<button type="button" class="rc-comm-pill" role="tab" data-board="${escapeHtml(b.key)}" aria-selected="${b.key === this.activeBoardKey}">${escapeHtml(b.label)}</button>`,
          )
          .join('')}
      </div>
      <div data-lb-table-area><div class="rc-comm-empty">Loading leaderboard…</div></div>
    `;

    container.querySelector('[data-lb-pills]')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-board]');
      if (!btn?.dataset.board) return;
      this.activeBoardKey = btn.dataset.board;
      this.lbOffset = 0;
      void this.renderLeaderboard(container);
    });

    const area = container.querySelector<HTMLElement>('[data-lb-table-area]');
    if (!area) return;

    await this.loadLeaderboardPage(area);
  }

  private async loadLeaderboardPage(area: HTMLElement): Promise<void> {
    area.innerHTML = '<div class="rc-comm-empty">Loading leaderboard…</div>';
    try {
      const data = await bgClient.getLeaderboard('robo_climb', this.activeBoardKey, LB_PAGE_SIZE, this.lbOffset);
      if (data.entries.length === 0 && this.lbOffset === 0) {
        area.innerHTML = '<div class="rc-comm-empty">No times recorded on this board yet.</div>';
        return;
      }
      if (data.entries.length === 0 && this.lbOffset > 0) {
        this.lbOffset = Math.max(0, this.lbOffset - LB_PAGE_SIZE);
        await this.loadLeaderboardPage(area);
        return;
      }

      const myId = this.backend.getPlayer()?.id;
      const rowsHtml = data.entries
        .map((row: LeaderboardEntry) => {
          const isMe = myId === row.playerId;
          const falls = typeof row.extra?.falls === 'number' ? `${row.extra.falls}f` : '';
          const avatar = renderProfileAvatar(row.playerId || row.handle, 24);
          return `<tr class="${isMe ? 'rc-comm-me' : ''}"><td>#${row.rank}</td><td><div class="rc-player-inline">${avatar}<span>${escapeHtml(row.handle)}${isMe ? ' (YOU)' : ''}</span></div></td><td style="text-align:right;color:var(--muted)">${falls}</td><td style="text-align:right;color:var(--cyan);font-weight:700">${escapeHtml(formatMs(row.scoreValue))}</td></tr>`;
        })
        .join('');

      const inList = data.me && data.entries.some((e) => e.playerId === data.me?.playerId);
      const anchor =
        data.me && !inList
          ? `<div class="rc-comm-anchor"><span class="rc-player-inline">${renderProfileAvatar(data.me.playerId || data.me.handle, 22)}<span>YOUR RANK: #${data.me.rank} · ${escapeHtml(data.me.handle)}</span></span><strong>${escapeHtml(formatMs(data.me.scoreValue))}</strong></div>`
          : '';

      const pageIndex = Math.floor(data.offset / LB_PAGE_SIZE) + 1;
      const totalPages = Math.max(1, Math.ceil(data.total / LB_PAGE_SIZE));
      const pagination =
        data.total > LB_PAGE_SIZE || data.offset > 0
          ? `<div class="rc-comm-pagination">
              <button type="button" class="rc-comm-btn ghost" data-lb-prev ${data.offset <= 0 ? 'disabled' : ''}>← PREV</button>
              <span class="rc-comm-page-info">PAGE ${pageIndex} / ${totalPages} (${data.total} PLAYERS)</span>
              <button type="button" class="rc-comm-btn ghost" data-lb-next ${!data.hasMore ? 'disabled' : ''}>NEXT →</button>
            </div>`
          : '';

      area.innerHTML = `
        <table class="rc-comm-table">
          <thead><tr><th>#</th><th>PLAYER</th><th style="text-align:right">FALLS</th><th style="text-align:right">TIME</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${anchor}
        ${pagination}
      `;

      area.querySelector('[data-lb-prev]')?.addEventListener('click', () => {
        this.lbOffset = Math.max(0, this.lbOffset - LB_PAGE_SIZE);
        void this.loadLeaderboardPage(area);
      });
      area.querySelector('[data-lb-next]')?.addEventListener('click', () => {
        if (data.hasMore) {
          this.lbOffset += LB_PAGE_SIZE;
          void this.loadLeaderboardPage(area);
        }
      });
    } catch {
      area.innerHTML = '<div class="rc-comm-empty">Unable to reach leaderboard right now.</div>';
    }
  }

  private async renderComments(container: HTMLElement): Promise<void> {
    this.commentsItems = [];
    this.commentsCursor = null;
    this.replyTarget = null;

    container.innerHTML = `
      <form data-c-form style="display:flex;flex-direction:column;gap:8px;">
        <textarea class="rc-comm-textarea" maxlength="500" minlength="2" placeholder="Share Robo Climb routes, times, or feedback…" data-c-input required></textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span class="rc-comm-status" data-c-status></span>
          <button type="submit" class="rc-comm-btn primary" data-c-submit>POST COMMENT</button>
        </div>
      </form>
      <div data-c-list><div class="rc-comm-empty">Loading comments…</div></div>
    `;

    const form = container.querySelector<HTMLFormElement>('[data-c-form]');
    const input = container.querySelector<HTMLTextAreaElement>('[data-c-input]');
    const status = container.querySelector<HTMLElement>('[data-c-status]');
    const submitBtn = container.querySelector<HTMLButtonElement>('[data-c-submit]');
    const listEl = container.querySelector<HTMLElement>('[data-c-list]');
    if (!form || !input || !status || !submitBtn || !listEl) return;

    const renderList = (): void => {
      if (this.commentsItems.length === 0) {
        listEl.innerHTML = '<div class="rc-comm-empty">No comments for Robo Climb yet. Be the first climber to post!</div>';
        return;
      }

      const myId = this.backend.getPlayer()?.id;

      const renderNode = (c: CommentItem, depth: number, rootId: string): string => {
        const isMe = Boolean(myId && myId === c.playerId);
        const isCollapsed = this.collapsedIds.has(c.id);
        const childCount = c.replies?.length ?? 0;
        const avatarSize = depth === 0 ? 24 : 20;
        const avatar = renderProfileAvatar(c.playerId || c.authorHandle, avatarSize);

        if (isCollapsed) {
          return `
            <div class="rc-reddit-node ${depth > 0 ? 'is-reply' : ''}" data-cid="${escapeHtml(c.id)}">
              <div class="rc-reddit-collapsed-bar">
                <button type="button" class="rc-reddit-expand-btn" data-collapse="${escapeHtml(c.id)}" aria-label="Expand comment thread">+</button>
                ${avatar}
                <strong class="rc-reddit-author ${isMe ? 'is-me' : ''}">${escapeHtml(c.authorHandle)}${isMe ? ' (YOU)' : ''}</strong>
                <span>· ${escapeHtml(formatAgo(c.createdAt))}</span>
                <span>(${childCount + 1} ${childCount === 0 ? 'comment' : 'comments'} hidden)</span>
              </div>
            </div>
          `;
        }

        const showReplyBox = depth === 0 && this.replyTarget?.rootId === rootId;
        const prefill = this.replyTarget?.mentionHandle ? `@${this.replyTarget.mentionHandle} ` : '';
        const replyBox = showReplyBox
          ? `<form class="rc-reddit-reply-form" data-r-form="${escapeHtml(rootId)}">
              <input class="rc-comm-input" maxlength="500" minlength="2" placeholder="Write a reply…" value="${escapeHtml(prefill)}" required />
              <button type="submit" class="rc-comm-btn primary">REPLY</button>
              <button type="button" class="rc-comm-btn ghost" data-r-cancel>CANCEL</button>
            </form>`
          : '';

        const childrenHtml =
          childCount > 0
            ? `<div class="rc-reddit-children">${c.replies.map((r) => renderNode(r, depth + 1, rootId)).join('')}</div>`
            : '';

        return `
          <div class="rc-reddit-node ${depth > 0 ? 'is-reply' : ''}" data-cid="${escapeHtml(c.id)}">
            <div class="rc-reddit-row">
              <div class="rc-reddit-gutter">
                ${avatar}
                <button type="button" class="rc-reddit-rail-btn" data-collapse="${escapeHtml(c.id)}" title="Collapse thread" aria-label="Collapse thread">
                  <span class="rc-reddit-rail-line"></span>
                </button>
              </div>
              <div class="rc-reddit-main">
                <div class="rc-reddit-head">
                  <strong class="rc-reddit-author ${isMe ? 'is-me' : ''}">${escapeHtml(c.authorHandle)}${isMe ? ' (YOU)' : ''}</strong>
                  <span>· ${escapeHtml(formatAgo(c.createdAt))}</span>
                </div>
                <div class="rc-reddit-body">${escapeHtml(c.body)}</div>
                <div class="rc-reddit-actions">
                  <button type="button" class="rc-reddit-pill-btn ${c.likedByMe ? 'active' : ''}" data-vote="${escapeHtml(c.id)}" aria-pressed="${c.likedByMe}">
                    ▲ ${c.likesCount}
                  </button>
                  <button type="button" class="rc-reddit-pill-btn" data-reply-root="${escapeHtml(rootId)}" data-reply-author="${escapeHtml(depth > 0 ? c.authorHandle : '')}">
                    REPLY
                  </button>
                  <button type="button" class="rc-reddit-pill-btn" data-collapse="${escapeHtml(c.id)}">
                    [–] HIDE
                  </button>
                  ${
                    isMe
                      ? `<button type="button" class="rc-reddit-pill-btn danger" data-del="${escapeHtml(c.id)}">DELETE</button>`
                      : `<button type="button" class="rc-reddit-pill-btn" data-rep="${escapeHtml(c.id)}">REPORT</button>`
                  }
                </div>
                ${replyBox}
                ${childrenHtml}
              </div>
            </div>
          </div>
        `;
      };

      const loadMoreHtml =
        this.commentsCursor != null
          ? `<div style="display:flex;justify-content:center;padding-top:6px;">
              <button type="button" class="rc-comm-btn ghost" data-c-more ${this.commentsLoadingMore ? 'disabled' : ''}>
                ${this.commentsLoadingMore ? 'LOADING…' : 'LOAD MORE COMMENTS'}
              </button>
            </div>`
          : '';

      listEl.innerHTML = `<div class="rc-reddit-tree">${this.commentsItems.map((c) => renderNode(c, 0, c.id)).join('')}</div>${loadMoreHtml}`;
    };

    const load = async (append = false): Promise<void> => {
      try {
        const res = await bgClient.getComments(
          'game',
          'robo-climb',
          append ? this.commentsCursor : null,
          COMMENTS_PAGE_SIZE,
        );
        this.commentsItems = append ? [...this.commentsItems, ...res.items] : res.items;
        this.commentsCursor = res.nextCursor;
        renderList();
      } catch {
        if (!append) {
          listEl.innerHTML = '<div class="rc-comm-empty">Comments unavailable right now.</div>';
        }
      }
    };

    const findComment = (id: string): CommentItem | null => {
      for (const item of this.commentsItems) {
        if (item.id === id) return item;
        for (const r of item.replies) {
          if (r.id === id) return r;
        }
      }
      return null;
    };

    const removeComment = (id: string): void => {
      this.commentsItems = this.commentsItems
        .filter((c) => c.id !== id)
        .map((c) => ({ ...c, replies: c.replies.filter((r) => r.id !== id) }));
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = input.value.trim();
      if (body.length < 2) return;
      submitBtn.disabled = true;
      submitBtn.textContent = 'POSTING…';
      status.textContent = '';
      try {
        await this.backend.ensureSession();
        await bgClient.postComment({ targetType: 'game', targetId: 'robo-climb', body });
        input.value = '';
        status.textContent = 'Posted!';
        await load(false);
      } catch (err) {
        status.textContent = err instanceof BgApiError ? err.message : 'Failed to post';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'POST COMMENT';
      }
    });

    listEl.addEventListener('click', async (e) => {
      const el = e.target as HTMLElement;

      const moreBtn = el.closest<HTMLButtonElement>('[data-c-more]');
      if (moreBtn && !this.commentsLoadingMore && this.commentsCursor != null) {
        this.commentsLoadingMore = true;
        renderList();
        await load(true);
        this.commentsLoadingMore = false;
        renderList();
        return;
      }

      const collapseBtn = el.closest<HTMLButtonElement>('[data-collapse]');
      if (collapseBtn?.dataset.collapse) {
        const id = collapseBtn.dataset.collapse;
        if (this.collapsedIds.has(id)) {
          this.collapsedIds.delete(id);
        } else {
          this.collapsedIds.add(id);
        }
        renderList();
        return;
      }

      const voteBtn = el.closest<HTMLButtonElement>('[data-vote]');
      if (voteBtn?.dataset.vote) {
        const id = voteBtn.dataset.vote;
        const res = await bgClient.voteComment(id).catch(() => null);
        if (res) {
          const target = findComment(id);
          if (target) {
            target.likedByMe = res.liked;
            target.likesCount = res.likesCount;
          }
          renderList();
        }
        return;
      }

      const replyBtn = el.closest<HTMLButtonElement>('[data-reply-root]');
      if (replyBtn?.dataset.replyRoot) {
        const rootId = replyBtn.dataset.replyRoot;
        const mentionHandle = replyBtn.dataset.replyAuthor || undefined;
        if (
          this.replyTarget?.rootId === rootId &&
          (this.replyTarget.mentionHandle ?? undefined) === mentionHandle
        ) {
          this.replyTarget = null;
        } else {
          this.replyTarget = { rootId, mentionHandle };
        }
        renderList();
        const inputEl = listEl.querySelector<HTMLInputElement>('[data-r-form] input');
        if (inputEl) {
          inputEl.focus();
          inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
        }
        return;
      }

      if (el.closest('[data-r-cancel]')) {
        this.replyTarget = null;
        renderList();
        return;
      }

      const delBtn = el.closest<HTMLButtonElement>('[data-del]');
      if (delBtn?.dataset.del) {
        const id = delBtn.dataset.del;
        await bgClient.deleteComment(id).catch(() => {});
        removeComment(id);
        renderList();
        return;
      }

      const repBtn = el.closest<HTMLButtonElement>('[data-rep]');
      if (repBtn?.dataset.rep) {
        await bgClient.reportComment(repBtn.dataset.rep, 'flagged').catch(() => {});
        repBtn.textContent = 'REPORTED';
        repBtn.disabled = true;
      }
    });

    listEl.addEventListener('submit', async (e) => {
      const rf = (e.target as HTMLElement).closest<HTMLFormElement>('[data-r-form]');
      if (!rf?.dataset.rForm) return;
      e.preventDefault();
      const ri = rf.querySelector('input');
      const body = ri?.value.trim() ?? '';
      if (body.length < 2) return;
      try {
        await this.backend.ensureSession();
        await bgClient.postComment({
          targetType: 'game',
          targetId: 'robo-climb',
          parentId: rf.dataset.rForm,
          body,
        });
        this.replyTarget = null;
        await load(false);
      } catch (err) {
        status.textContent = err instanceof BgApiError ? err.message : 'Reply failed';
      }
    });

    await load(false);
  }

  public dispose(): void {
    this.close();
  }
}
