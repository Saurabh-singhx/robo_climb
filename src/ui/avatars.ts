/**
 * Deterministic random SVG profile icon generator keyed by playerId or handle.
 */

const PALETTES = [
  { bg: '#072a36', ring: '#00f0ff', fg: '#80f7ff' },
  { bg: '#2c1e06', ring: '#ffb800', fg: '#ffe082' },
  { bg: '#2b1236', ring: '#e879f9', fg: '#f5d0fe' },
  { bg: '#0d2e20', ring: '#34d399', fg: '#a7f3d0' },
  { bg: '#38121e', ring: '#fb7185', fg: '#fecdd3' },
  { bg: '#161b40', ring: '#818cf8', fg: '#c7d2fe' },
  { bg: '#2f1909', ring: '#fb923c', fg: '#fed7aa' },
  { bg: '#0f2830', ring: '#38bdf8', fg: '#bae6fd' },
] as const;

const GLYPHS = [
  '<rect x="7" y="9" width="10" height="8" rx="2.5" /><line x1="12" y1="5" x2="12" y2="9" /><circle cx="12" cy="4.5" r="1.2" /><circle cx="10" cy="13" r="1" /><circle cx="14" cy="13" r="1" />',
  '<path d="M12 4L18 7.5V13.5C18 17 15.3 19.5 12 20.5C8.7 19.5 6 17 6 13.5V7.5L12 4Z" /><path d="M9 11.5H15M12 11.5V16" />',
  '<path d="M6.5 9.5L8 5.5L10.5 8H13.5L16 5.5L17.5 9.5V14.5C17.5 17 15 19 12 19C9 19 6.5 17 6.5 14.5V9.5Z" /><circle cx="10" cy="12.5" r="1" /><circle cx="14" cy="12.5" r="1" />',
  '<path d="M7 18V11.5C7 8.5 9.2 6 12 6C14.8 6 17 8.5 17 11.5V18L14.5 16.5L12 18L9.5 16.5L7 18Z" /><circle cx="10" cy="11.5" r="1.1" /><circle cx="14" cy="11.5" r="1.1" />',
  '<circle cx="12" cy="12" r="6.5" /><path d="M7.5 10.5H16.5V13.5H7.5Z" /><circle cx="10" cy="12" r="0.9" /><circle cx="14" cy="12" r="0.9" />',
  '<path d="M12 4.5L14.2 9.1L19.2 9.8L15.6 13.3L16.5 18.2L12 15.9L7.5 18.2L8.4 13.3L4.8 9.8L9.8 9.1Z" />',
  '<ellipse cx="12" cy="13.5" rx="7" ry="3.2" /><path d="M8.5 11.5C8.5 8.8 10 7 12 7C14 7 15.5 8.8 15.5 11.5" /><circle cx="9" cy="14" r="0.8" /><circle cx="12" cy="14" r="0.8" /><circle cx="15" cy="14" r="0.8" />',
  '<path d="M12 4.5L18 9L15.5 18.5H8.5L6 9L12 4.5Z" /><circle cx="12" cy="12" r="2.2" />',
] as const;

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Renders an inline SVG geometric profile avatar deterministically from seed. */
export function renderProfileAvatar(seed: string, size = 24): string {
  const hash = hashSeed(seed || 'guest');
  const palette = PALETTES[hash % PALETTES.length] ?? PALETTES[0];
  const glyph = GLYPHS[(hash >>> 4) % GLYPHS.length] ?? GLYPHS[0];
  return `<span class="rc-avatar-badge" style="width:${size}px;height:${size}px;background:${palette.bg};border-color:${palette.ring};color:${palette.fg}" aria-hidden="true"><svg viewBox="0 0 24 24" width="${Math.round(size * 0.72)}" height="${Math.round(size * 0.72)}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyph}</svg></span>`;
}
