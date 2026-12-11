// Builds Underdeck as one self-contained index.html for hosting as a Claude artifact.
// Usage: npm run build:artifact -- [artifact URL]
// The script, stylesheet and fonts are inlined, and seed links point at the artifact's own address.
import { build } from 'vite';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULT_URL = 'https://claude.ai/artifact/AGH5sXUKtPp6qFMtwM6MAU';
const SEARCH = 'Underdeck is a single-player roguelike deckbuilder card game built on the rules of the solo card game Scoundrel. '
  + 'You crawl eight depths and 24 floors of a 52-card dungeon, fighting monsters with weapons, drinking potions, chaining kills for Glory and buying relics between floors. '
  + 'It looks like an inked paper map with woodcut card art. Also a dungeon crawler, solitaire card game or roguelite with seeded and daily runs.';

// `--fulldeck` builds the shared-deck journey instead: its own title, its own save keys, its own folder.
const full = process.argv.includes('--fulldeck');
const url = process.argv.slice(2).find(a => !a.startsWith('--')) || DEFAULT_URL;
const outDir = full ? 'dist-fulldeck' : 'dist-artifact';
process.env.VITE_SHARE_BASE = url;
if (full) process.env.VITE_FULLDECK = '1';
const FULL_SEARCH = 'Fulldeck is a single-player roguelike card game played with one deck of 52 cards and two Jokers that you carry through three venues: '
  + 'the Underdeck dungeon, the Labyrinth and the Overdeck tower. Cards you gild, temper, purge or recruit in one place change in all of them. '
  + 'Three seasons, a town hub, seals on cards and a paper and ink look. A first playable.';

const out = await build({ logLevel: 'warn', build: { outDir, emptyOutDir: true, write: false, assetsInlineLimit: 1e7 } });
const files = (Array.isArray(out) ? out : [out]).flatMap(o => o.output);
const find = (ext) => {
  const hit = files.filter(f => f.fileName.endsWith(ext));
  if (hit.length !== 1) throw new Error(`expected one ${ext} file, found ${hit.length}`);
  return hit[0];
};
let html = find('.html').source.toString();
const js = find('.js').code;
// Fonts are inlined as data URIs. Keep only the woff2 copy of each face.
const css = find('.css').source.toString().replace(/,\s*url\((["']?)data:[^)]*\1\)\s*format\(["']woff["']\)/g, '');
if (/url\((?!["']?(data:|#|%23))/.test(css)) throw new Error('the stylesheet still points at an external file');

const swap = (re, text, what) => {
  if (!re.test(html)) throw new Error(`could not find the ${what} tag to inline`);
  html = html.replace(re, () => text);
};
swap(/<script type="module"[^>]*src="[^"]+"[^>]*><\/script>/, '', 'script');
swap(/<link rel="stylesheet"[^>]*href="\.\/assets\/[^"]+"[^>]*>/, `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`, 'stylesheet');
if (full) html = html.replace(/<title>[^<]*<\/title>/, '<title>Fulldeck</title>').replace(/<meta name="description"[^>]*>/, '<meta name="description" content="Fulldeck: one deck of cards carried through a dungeon, a labyrinth and a tower." />').replace(/<meta property="og:[^>]*>\s*/g, '');
swap(/<\/title>/, `</title>\n    <meta name="claude:search" content="${full ? FULL_SEARCH : SEARCH}" />`, 'title');
// The module must run after #app exists, so it goes at the end of the body.
swap(/<\/body>/, `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>\n  </body>`, 'body');

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir);
writeFileSync(join(outDir, 'index.html'), html);
console.log(`${outDir}/index.html ${(Buffer.byteLength(html) / 1024).toFixed(1)} kB, seed links point at ${url}`);
