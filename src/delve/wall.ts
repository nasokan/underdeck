// The dungeon wall behind the game: black masonry with grime, and graffiti scratched into it the way real
// medieval walls carry it (tally marks, compass-drawn daisy wheels, crosses, ships, Marian marks, merchants' marks).
// Drawn as one fixed SVG so it never moves with the cards. Decoration only; nothing here is game state.

/** A small fixed generator, so the wall is the same every visit. This is art, not rules randomness. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function stones(): string {
  const r = seeded(41), W = 640, H = 432, rows = 6, rh = H / rows;
  let out = '';
  for (let y = 0; y < rows; y++) {
    let x = y % 2 ? -70 - r() * 40 : -r() * 30;
    while (x < W) {
      const w = 84 + r() * 96, shade = 17 + Math.floor(r() * 9);
      // each block is drawn twice across the seam so the tile repeats cleanly
      for (const dx of [0, W]) {
        out += `<rect x="${(x + dx).toFixed(1)}" y="${(y * rh).toFixed(1)}" width="${w.toFixed(1)}" height="${rh.toFixed(1)}" fill="rgb(${shade},${shade + 4},${shade + 9})"/>`;
      }
      x += w;
    }
  }
  return `<pattern id="wall-stones" width="${W}" height="${H}" patternUnits="userSpaceOnUse"><g stroke="#06080a" stroke-width="5">${out}</g></pattern>`;
}

const tally = (n: number) => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const x = i * 9 + (i % 2) * 1.5;
    d += (i + 1) % 5 === 0 ? `M${x - 40} 27 L${x - 2} 3 ` : `M${x} ${1 + (i % 3)} L${x + 1.5} ${29 - (i % 2) * 2} `;
  }
  return `<path d="${d}"/>`;
};

/** The daisy wheel: six petals struck with a compass inside a circle. The commonest protective mark on medieval walls. */
function daisy(R: number): string {
  let petals = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    petals += `<circle cx="${(R * Math.cos(a)).toFixed(1)}" cy="${(R * Math.sin(a)).toFixed(1)}" r="${R}"/>`;
  }
  return `<g transform="translate(${R + 4} ${R + 4})"><clipPath id="wall-daisy${R}"><circle r="${R}"/></clipPath><circle r="${R}"/><circle r="${R + 3}" stroke-width="1"/><g clip-path="url(#wall-daisy${R})">${petals}</g><circle r="1.2"/></g>`;
}

const cross = '<path d="M30 2 V74 M12 22 H48 M22 74 H38 M16 82 H44 M10 90 H50 M22 74 V82 M38 74 V82 M16 82 V90 M44 82 V90"/>';
const ship = '<path d="M4 58 Q46 82 92 54 L84 70 Q46 86 12 72 Z M46 62 V8 M46 12 L74 20 L72 46 L46 50 M46 8 L58 4 L46 1 M22 60 L46 30 M70 56 L46 30 M0 86 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0"/>';
const marian = '<path d="M2 4 L16 44 L30 4 M18 4 L32 44 L46 4"/>';
const merchant = '<path d="M20 78 V10 L4 30 H36 M10 52 H30 M8 78 H32 M20 62 L32 78 M20 62 L8 78"/>';
const pentangle = '<path d="M30 3 L47 55 L3 23 H57 L13 55 Z"/>';
const compass = '<circle cx="34" cy="34" r="32"/><circle cx="34" cy="34" r="21"/><circle cx="34" cy="34" r="9"/><path d="M34 2 V66 M2 34 H66" stroke-width="1"/>';
const arrow = '<path d="M2 14 H70 M70 14 L56 4 M70 14 L56 24 M2 14 L12 6 M2 14 L12 22 M10 14 L18 7 M10 14 L18 21"/>';
const face = '<path d="M8 20 Q30 -8 52 20 Q58 50 30 62 Q2 50 8 20 Z M18 26 l8 3 M42 26 l-8 3 M22 44 Q30 50 40 43 M12 12 L4 0 M48 12 L56 0"/><circle cx="21" cy="31" r="1.5"/><circle cx="39" cy="31" r="1.5"/>';

/** One scratched mark: placed by percent of the window, a little crooked, at its own size. */
const mark = (x: string, y: string, w: number, h: number, rot: number, body: string, o = 0.3, extra = '') =>
  `<svg x="${x}" y="${y}" width="${w}" height="${h}" overflow="visible" opacity="${o}"><g transform="rotate(${rot} ${w / 2} ${h / 2})" ${extra}>${body}</g></svg>`;
const words = (t: string, size: number) => `<text x="0" y="${size}" font-family="'New Rocker', serif" font-size="${size}" fill="#d9d0bd" stroke="none">${t}</text>`;

export function wallSvg(): string {
  const marks = [
    // the margins beside the monsters
    mark('1.2%', '15%', 78, 78, -6, daisy(34), 0.3),
    mark('88.5%', '13%', 80, 34, 5, tally(9), 0.36),
    mark('90%', '27%', 62, 96, 4, cross, 0.26),
    mark('2.5%', '33%', 50, 48, -9, marian, 0.34),
    mark('-10%', '30%', 100, 30, -5, words('hic fui', 22), 0.22),
    // wider windows show more of the wall
    mark('-7%', '52%', 96, 90, 7, ship, 0.26),
    mark('101%', '48%', 62, 60, -12, pentangle, 0.24),
    mark('-6%', '76%', 40, 84, -4, merchant, 0.26),
    mark('102%', '70%', 72, 30, 9, arrow, 0.24),
    mark('104%', '86%', 60, 64, 6, face, 0.22),
    // below the paper
    mark('6%', '93.5%', 120, 34, -2, tally(14), 0.3),
    mark('46%', '94%', 70, 70, 10, compass, 0.2),
    mark('74%', '94.5%', 110, 30, 3, words('MCCCXLVIII', 20), 0.2),
    mark('30%', '95%', 46, 46, -7, marian, 0.24),
  ].join('');
  return `<svg class="wall" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
    <defs>
      ${stones()}
      <filter id="wall-rough" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="9"/></filter>
      <filter id="wall-grit" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="13"/><feColorMatrix values="0 0 0 0 .86  0 0 0 0 .82  0 0 0 0 .74  0 0 0 2.2 -1.2"/></filter>
      <filter id="wall-grime" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="3" seed="21"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 3.4 -1.5"/></filter>
      <filter id="wall-damp" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.02" numOctaves="2" seed="33"/><feColorMatrix values="0 0 0 0 .16  0 0 0 0 .31  0 0 0 0 .45  0 0 0 2.6 -1.5"/></filter>
      <filter id="wall-scratch" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter>
      <radialGradient id="wall-torch" cx="50%" cy="26%" r="62%"><stop offset="0" stop-color="#f1eadc" stop-opacity=".11"/><stop offset=".55" stop-color="#f1eadc" stop-opacity=".02"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="#0b0e11"/>
    <rect width="100%" height="100%" fill="url(#wall-stones)" filter="url(#wall-rough)"/>
    <rect width="100%" height="100%" filter="url(#wall-damp)" opacity=".5"/>
    <rect width="100%" height="100%" filter="url(#wall-grime)" opacity=".75"/>
    <rect width="100%" height="100%" filter="url(#wall-grit)" opacity=".16"/>
    <rect width="100%" height="100%" fill="url(#wall-torch)"/>
  </svg>
  <svg class="wall-marks" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" overflow="visible"><g fill="none" stroke="#d9d0bd" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" filter="url(#wall-scratch)">${marks}</g></svg>`;
}
