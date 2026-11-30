import { BgApiError, bgClient } from '../systems/bgClient';
import { toRoboClimbBoardKey, type BackendSync } from '../systems/BackendSync';
import type { CommentItem, LeaderboardEntry } from '../systems/types';
import type { LevelDefinition } from '../world/LevelTypes';
import { formatTime } from './Hud';

const STYLE_ID = 'rc-community-styles';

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
    .rc-comm-card { width: min(720px, 100%); max-height: min(88dvh, 760px); display: flex; flex-direction: column; gap: 12px; background: var(--panel-bg); border: 1px solid var(--panel-border); border-radius: 12px; padding: 18px; box-shadow: 0 0 32px rgba(0, 240, 255, 0.16); color: var(--text); font-family: var(--font-mono); overflow: hidden; }
    .rc-comm-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .rc-comm-title { font-size: 16px; font-weight: 800; letter-spacing: 0.08em; color: var(--cyan); }
    .rc-comm-handle-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 10px; border-radius: 8px; background: rgba(0, 240, 255, 0.06); border: 1px solid rgba(0, 240, 255, 0.2); }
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
    .rc-comm-table td { padding: 8px 10px; border-bottom: 1px solid rgba(158, 176, 206, 0.12); font-variant-numeric: tabular-nums; }
    .rc-comm-me { background: rgba(0, 240, 255, 0.12); }
    .rc-comm-anchor { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--cyan); background: rgba(0, 240, 255, 0.1); display: flex; justify-content: space-between; font-size: 12px; font-variant-numeric: tabular-nums; }
    .rc-comm-btn { min-height: 36px; padding: 6px 12px; border-radius: 7px; border: 1px solid rgba(0, 240, 255, 0.35); background: rgba(0, 240, 255, 0.14); color: var(--text); font-family: var(--font-mono); font-size: 12px; font-weight: 700; cursor: pointer; }
    .rc-comm-btn.primary { background: var(--cyan); color: #050814; border-color: var(--cyan); }
    .rc-comm-btn.ghost { background: transparent; border-color: rgba(158, 176, 206, 0.28); color: var(--muted); min-height: 30px; padding: 3px 8px; font-size: 11px; }
    .rc-comm-item { padding: 10px; border-radius: 8px; border: 1px solid rgba(158, 176, 206, 0.2); background: rgba(7, 10, 22, 0.85); display: flex; flex-direction: column; gap: 6px; }
    .rc-comm-item-head { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--muted); }
    .rc-comm-item-body { font-size: 13px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
    .rc-comm-replies { margin-left: 14px; padding-left: 10px; border-left: 2px solid rgba(0, 240, 255, 0.25); display: flex; flex-direction: column; gap: 8px; }
    .rc-comm-status { font-size: 11px; color: var(--amber); min-height: 16px; }
    .rc-comm-empty { padding: 18px; text-align: center; color: var(--muted); font-size: 12px; border: 1px dashed rgba(158, 176, 206, 0.25); border-radius: 8px; }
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
  private replyToId: string | null = null;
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
        await this.backend.ensureSession();
        const res = await bgClient.updateHandle(val);
        this.backend.setLocalHandle(res.handle);
        handleStatus.textContent = `Saved: ${res.handle}`;
      } catch (err) {
        handleStatus.textContent = err instanceof BgApiError ? err.message : 'Save failed';
      }
    });

    this.overlay = wrap;
    this.host.appendChild(wrap);
    window.addEventListener('keydown', this.onKeyDown, true);

    void this.backend.ensureSession().then((player) => {
      if (player && handleInput && this.overlay === wrap) {
        handleInput.value = player.handle;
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
      void this.renderLeaderboard(container);
    });

    const area = container.querySelector<HTMLElement>('[data-lb-table-area]');
    if (!area) return;

    try {
      const data = await bgClient.getLeaderboard('robo_climb', this.activeBoardKey, 20);
      if (data.entries.length === 0) {
        area.innerHTML = '<div class="rc-comm-empty">No times recorded on this board yet.</div>';
        return;
      }

      const myId = this.backend.getPlayer()?.id;
      const rowsHtml = data.entries
        .map((row: LeaderboardEntry) => {
          const isMe = myId === row.playerId;
          const falls = typeof row.extra?.falls === 'number' ? `${row.extra.falls}f` : '';
          return `<tr class="${isMe ? 'rc-comm-me' : ''}"><td>#${row.rank}</td><td>${escapeHtml(row.handle)}${isMe ? ' (YOU)' : ''}</td><td style="text-align:right;color:var(--muted)">${falls}</td><td style="text-align:right;color:var(--cyan);font-weight:700">${escapeHtml(formatMs(row.scoreValue))}</td></tr>`;
        })
        .join('');

      const inList = data.me && data.entries.some((e) => e.playerId === data.me?.playerId);
      const anchor =
        data.me && !inList
          ? `<div class="rc-comm-anchor"><span>YOUR RANK: #${data.me.rank} · ${escapeHtml(data.me.handle)}</span><strong>${escapeHtml(formatMs(data.me.scoreValue))}</strong></div>`
          : '';

      area.innerHTML = `
        <table class="rc-comm-table">
          <thead><tr><th>#</th><th>PLAYER</th><th style="text-align:right">FALLS</th><th style="text-align:right">TIME</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${anchor}
      `;
    } catch {
      area.innerHTML = '<div class="rc-comm-empty">Unable to reach leaderboard right now.</div>';
    }
  }

  private async renderComments(container: HTMLElement): Promise<void> {
    container.innerHTML = `
      <form data-c-form style="display:flex;flex-direction:column;gap:8px;">
        <textarea class="rc-comm-textarea" maxlength="500" minlength="2" placeholder="Share tower routes, times, or feedback…" data-c-input required></textarea>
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

    const load = async () => {
      try {
        const res = await bgClient.getComments('game', 'robo-climb', null, 20);
        if (res.items.length === 0) {
          listEl.innerHTML = '<div class="rc-comm-empty">No comments yet. Be the first climber to post!</div>';
          return;
        }
        const myId = this.backend.getPlayer()?.id;
        const renderItem = (c: CommentItem, isReply = false): string => {
          const isMe = myId === c.playerId;
          const replies = !isReply
            ? `<div class="rc-comm-replies">${c.replies.map((r) => renderItem(r, true)).join('')}</div>`
            : '';
          const replyBox =
            !isReply && this.replyToId === c.id
              ? `<form data-r-form="${escapeHtml(c.id)}" style="display:flex;gap:6px;margin-top:4px;"><input class="rc-comm-input" maxlength="500" minlength="2" placeholder="Write a reply…" required /><button type="submit" class="rc-comm-btn primary">SEND</button></form>`
              : '';
          return `
            <div class="rc-comm-item">
              <div class="rc-comm-item-head">
                <strong style="color:var(--text)">${escapeHtml(c.authorHandle)}${isMe ? ' (YOU)' : ''}</strong>
                <span>${escapeHtml(formatAgo(c.createdAt))}</span>
              </div>
              <div class="rc-comm-item-body">${escapeHtml(c.body)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="rc-comm-btn ghost" data-vote="${escapeHtml(c.id)}">${c.likedByMe ? '♥' : '♡'} ${c.likesCount}</button>
                ${!isReply ? `<button type="button" class="rc-comm-btn ghost" data-reply="${escapeHtml(c.id)}">REPLY</button>` : ''}
                ${isMe ? `<button type="button" class="rc-comm-btn ghost" data-del="${escapeHtml(c.id)}">DELETE</button>` : `<button type="button" class="rc-comm-btn ghost" data-rep="${escapeHtml(c.id)}">REPORT</button>`}
              </div>
              ${replyBox}
              ${replies}
            </div>
          `;
        };
        listEl.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;">${res.items.map((c) => renderItem(c)).join('')}</div>`;
      } catch {
        listEl.innerHTML = '<div class="rc-comm-empty">Comments unavailable right now.</div>';
      }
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
        await load();
      } catch (err) {
        status.textContent = err instanceof BgApiError ? err.message : 'Failed to post';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'POST COMMENT';
      }
    });

    listEl.addEventListener('click', async (e) => {
      const el = e.target as HTMLElement;
      const voteBtn = el.closest<HTMLButtonElement>('[data-vote]');
      if (voteBtn?.dataset.vote) {
        await bgClient.voteComment(voteBtn.dataset.vote).catch(() => {});
        await load();
        return;
      }
      const replyBtn = el.closest<HTMLButtonElement>('[data-reply]');
      if (replyBtn?.dataset.reply) {
        this.replyToId = this.replyToId === replyBtn.dataset.reply ? null : replyBtn.dataset.reply;
        await load();
        return;
      }
      const delBtn = el.closest<HTMLButtonElement>('[data-del]');
      if (delBtn?.dataset.del) {
        await bgClient.deleteComment(delBtn.dataset.del).catch(() => {});
        await load();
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
        await bgClient.postComment({
          targetType: 'game',
          targetId: 'robo-climb',
          parentId: rf.dataset.rForm,
          body,
        });
        this.replyToId = null;
        await load();
      } catch (err) {
        status.textContent = err instanceof BgApiError ? err.message : 'Reply failed';
      }
    });

    await load();
  }

  public dispose(): void {
    this.close();
  }
}
