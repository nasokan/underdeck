// Small ink glyphs for buttons, drawn on a 24-unit grid. They inherit the button's text color.
const g = (body: string) => `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
const s = (d: string, w = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const f = (d: string) => `<path d="${d}" fill="currentColor"/>`;

export const GLYPH = {
  blade: g(f('M20.5 2 L21.8 3.4 L9.6 16.4 L7.4 14.2Z') + s('M5.4 12.4 L11.4 18.4', 2.4) + s('M7.6 16.4 L3 21', 2.6)),
  fist: g(f('M5 10.4 C5 8.6 7 8 8 9 C8.4 7 11 6.8 11.6 8.4 C12.4 6.8 15 7 15.4 8.8 C16.6 7.8 19 8.6 19 10.6 V15 C19 19.4 16.2 22 12 22 C8 22 5 19.6 5 15.6Z') + s('M8.4 2.6 V4.6 M12 1.6 V4 M15.6 2.6 V4.6', 1.6)),
  banner: g(s('M5 22 V2.6', 2.2) + f('M6.4 3.4 H20 L16.6 8 L20 12.6 H6.4Z')),
  flask: g(f('M9 2 H15 V4 H14 V8.4 L19.4 18.4 C20.4 20.2 19.2 22 17.2 22 H6.8 C4.8 22 3.6 20.2 4.6 18.4 L10 8.4 V4 H9Z')),
  hilt: g(s('M12 21.4 V8', 2.6) + s('M7.4 16 H16.6', 2.2) + f('M10 8.6 L12 2 L14 8.6Z')),
  heart: g(f('M12 21 C5 15.6 2.6 12.4 2.6 8.8 C2.6 5.8 5 4 7.4 4 C9.4 4 11 5 12 6.8 C13 5 14.6 4 16.6 4 C19 4 21.4 5.8 21.4 8.8 C21.4 12.4 19 15.6 12 21Z')),
  shield: g(f('M12 2 L20.4 5 V11.6 C20.4 16.6 17 20.4 12 22.2 C7 20.4 3.6 16.6 3.6 11.6 V5Z')),
  flame: g(f('M12.6 2 C13.6 6 18.4 8.4 18.4 14 C18.4 18.6 15.4 22 12 22 C8.6 22 5.6 18.8 5.6 14.6 C5.6 11.6 7.4 9.6 8.6 8 C9 10 9.8 11 11 11.6 C10.4 8 11 4.6 12.6 2Z')),
  mask: g(f('M3 5 C8 7 16 7 21 5 V11 C21 16.6 17.4 20.6 12 20.6 C6.6 20.6 3 16.6 3 11Z') + `<path d="M6.6 10.6 C8 9.4 9.6 9.6 10.4 11 M13.6 11 C14.4 9.6 16 9.4 17.4 10.6 M8.6 15 C10.6 17 13.4 17 15.4 15" fill="none" stroke="var(--glyph-cut, #f6efdc)" stroke-width="1.5" stroke-linecap="round"/>`),
  cross: g(s('M5.4 5.4 L18.6 18.6 M18.6 5.4 L5.4 18.6', 2.6)),
  door: g(f('M5 22 V9 C5 4.6 8 2 12 2 C16 2 19 4.6 19 9 V22Z') + `<circle cx="15.4" cy="13.4" r="1.3" fill="var(--glyph-cut, #f6efdc)"/>`),
  stairs: g(s('M3 6 H8.4 V11 H13.6 V16 H18.8 V21 H22', 2.4)),
  dice: g(`<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="2.6" fill="currentColor"/><g fill="var(--glyph-cut, #f6efdc)"><circle cx="8.4" cy="8.4" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="15.6" cy="15.6" r="1.6"/></g>`),
  book: g(f('M3 4.6 C6 3.4 9 3.4 11.4 5 V21 C9 19.6 6 19.6 3 20.6Z M21 4.6 C18 3.4 15 3.4 12.6 5 V21 C15 19.6 18 19.6 21 20.6Z')),
  quill: g(f('M21 2.6 C13.6 3 8.6 7.6 7 14.6 L9.2 16.8 C16.2 15.4 20.8 10.4 21 2.6Z') + s('M7.4 16.4 L3 21', 2)),
} as const;
export type GlyphKey = keyof typeof GLYPH;

// Larger emblems for shop goods, on the same 24-unit grid.
const scroll = (mark: string) => g(f('M3 3.4 H21 V6.6 H3Z M3 17.4 H21 V20.6 H3Z') + s('M5.4 6.6 V17.4 M18.6 6.6 V17.4', 1.6) + mark);
export const GOOD_ART: Record<string, string> = {
  tonic: g(f('M9.4 1.6 H14.6 V4.4 H13.8 V7.4 C17 8.4 18.6 11 18.6 14.4 V20 C18.6 21.2 17.8 22 16.6 22 H7.4 C6.2 22 5.4 21.2 5.4 20 V14.4 C5.4 11 7 8.4 10.2 7.4 V4.4 H9.4Z') + `<path d="M12 11.6 V18.4 M8.6 15 H15.4" fill="none" stroke="var(--glyph-cut)" stroke-width="2.2"/>`),
  sigil: g(s('M12 2.4 L21.6 12 L12 21.6 L2.4 12Z', 1.8) + s('M12 6.4 L17.6 12 L12 17.6 L6.4 12Z', 1.2)),
  purge: GLYPH.flame,
  gild: scroll(f('M12 9 A3 3 0 1 0 12.01 9Z')),
  hone: scroll(s('M8.6 15 L15.4 9 M13.4 9 H15.4 V11', 1.6)),
  hallow: scroll(s('M12 8.6 V15.6 M9.4 11 H14.6', 1.8)),
  armory: g(f('M2.6 6 H21.4 V9 H2.6Z M2.6 18 H21.4 V21 H2.6Z') + s('M4.6 9 V18 M9.6 9 V18 M14.4 9 V18 M19.4 9 V18', 1.6) + s('M8 3 L16 3', 2)),
  apoth: g(f('M2.6 6 H21.4 V9 H2.6Z M2.6 18 H21.4 V21 H2.6Z') + s('M4.6 9 V18 M19.4 9 V18', 1.6) + s('M12 10.6 V16.4 M9.2 13.5 H14.8', 2) + s('M8 3 L16 3', 2)),
  bounty: g(f('M12 2.6 C7 2.6 4 6 4 10.4 C4 13 5.2 14.8 7 16 V19.4 H17 V16 C18.8 14.8 20 13 20 10.4 C20 6 17 2.6 12 2.6Z') + `<path d="M8.9 9.2 A1.7 1.9 0 1 0 8.91 9.2Z M15.1 9.2 A1.7 1.9 0 1 0 15.11 9.2Z M12 13.2 L13 15.2 H11Z M10 17 V19.4 M12 17 V19.4 M14 17 V19.4" fill="var(--glyph-cut)" stroke="var(--glyph-cut)" stroke-width=".8"/>` + s('M7 21.6 H17', 1.6)),
};
