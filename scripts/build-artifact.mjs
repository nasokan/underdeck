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

const url = process.argv[2] || DEFAULT_URL;
const outDir = 'dist-artifact';
process.env.VITE_SHARE_BASE = url;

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
swap(/<\/title>/, `</title>\n    <meta name="claude:search" content="${SEARCH}" />`, 'title');
// The module must run after #app exists, so it goes at the end of the body.
swap(/<\/body>/, `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>\n  </body>`, 'body');

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir);
writeFileSync(join(outDir, 'index.html'), html);
console.log(`${outDir}/index.html ${(Buffer.byteLength(html) / 1024).toFixed(1)} kB, seed links point at ${url}`);
