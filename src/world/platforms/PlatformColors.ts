/** Body and walking-surface colors; neon edge colors are defined separately. */
export const PLATFORM_COLORS = {
  metal: { body: '#77899c', top: '#9aa9b8' },
  glass: { body: '#5e9da7', top: '#87bbc2' },
  moving: { body: '#7c85aa', top: '#a1a9c2' },
  crumble: { body: '#9a6c53', top: '#c09578' },
  ice: { body: '#80b8c6', top: '#b3dce3' },
  bounce: { body: '#749f75', top: '#a1c09e' },
  fake: { body: '#90779e', top: '#b2a0bf' },
  checkpoint: { body: '#7194aa', top: '#9cb3c5' },
  goal: { body: '#aa915e', top: '#d0b986' },
} as const;
