import { SeededRandom } from '../core/Random';

/** Bank of 45 rage-game fall taunts guaranteed never to repeat back-to-back. */
export const FALL_TAUNTS: readonly string[] = [
  'Gravity: 1, You: 0.',
  'That ledge was optional anyway.',
  'Newton sends his regards.',
  'Bold strategy. Let us see if it pays off.',
  'Express elevator to the lobby.',
  'You were so close. Allegedly.',
  'Altitude is just a social construct.',
  'Have you tried landing ON the platform?',
  'The ground missed you.',
  'Speedrunning in reverse?',
  'Your warranty does not cover that.',
  'VOLT has filed a formal complaint.',
  'Gravity remains undefeated.',
  'Plot twist: down is not up.',
  'A scenic detour back to square one.',
  'Muscle memory left the chat.',
  'Nice airtime. Terrible landing.',
  'The tower remembers everything.',
  'Progress is temporary. Falling is forever.',
  'Checkpoints are for people who reach them.',
  'Almost counted. In another universe.',
  'Precision platforming, imprecise execution.',
  'Do a barrel roll next time.',
  'Did the platform move or did you?',
  'That jump had main-character confidence.',
  'Free-falling with style.',
  'Another donation to the void.',
  'The skyline looks great from down here.',
  'Deep breath. Unclench the keyboard.',
  'Your ghost is laughing at you.',
  'Physics: working as intended.',
  'You found the secret shortcut downward.',
  'Not a bug, just a tragic arc.',
  'Coyote time cannot save that one.',
  'Air dash was on vacation.',
  'The abyss says welcome back.',
  'Ten out of ten on the belly flop.',
  'Climbing is overrated anyway.',
  'At least VOLT looks cute falling.',
  'Remember that height? Neither does the tower.',
  'Slight miscalculation. Very slight.',
  'Maybe hold Space a little longer.',
  'The neon glow softens the emotional blow.',
  'Next attempt is definitely the one.',
  'Terminal velocity achieved. Congrats.',
];

/** Transient notification stack for fall taunts, checkpoints, and 100m milestones. */
export class ToastManager {
  private readonly root: HTMLElement;
  private readonly stack: HTMLElement;
  private readonly rng = new SeededRandom(Date.now() & 0xfffffff);
  private lastTauntIdx = -1;

  public constructor(root: HTMLElement) {
    this.root = root;
    this.stack = document.createElement('div');
    this.stack.className = 'toast-stack';
    this.root.appendChild(this.stack);
  }

  /** Picks a random fall taunt guaranteed not to repeat the previous taunt. */
  public pickNextTaunt(): string {
    const res = this.rng.pickNoRepeat(FALL_TAUNTS, this.lastTauntIdx);
    this.lastTauntIdx = res.index;
    return res.item;
  }

  /** Displays a temporary toast message for `durationMs`. */
  public show(
    text: string,
    kind: 'info' | 'taunt' | 'milestone' = 'info',
    durationMs = 2600,
  ): void {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    this.stack.appendChild(el);
    while (this.stack.children.length > 3) {
      this.stack.firstElementChild?.remove();
    }
    window.setTimeout(() => {
      el.remove();
    }, durationMs);
  }

  public dispose(): void {
    this.root.innerHTML = '';
  }
}
