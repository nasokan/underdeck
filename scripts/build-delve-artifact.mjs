// Builds the delve as one self-contained index.html for hosting as a Claude artifact.
// Usage: npm run delve:artifact   (writes dist-delve/index.html)
import { build } from 'vite';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SEARCH = 'The Delve, 52 against 52, is a single-player dungeon card game prototype. The dungeon is a full deck of 52 monsters and hazards and your party is a full deck of Fighters, Rogues, Mages and Clerics. '
  + 'You face every dungeon card once over four floors, each closed by an Ace, matching characters and the items they carry to monsters and ending hazards with cards of the same suit. '
  + 'It looks like black and bone playing cards with red and blue accents and blackletter titles. Also a solitaire dungeon crawler or roguelike card game with card counting.';
const outDir = 'dist-delve';
const out = await build({ configFile: false, base: './', logLevel: 'warn', build: { outDir, write: false, assetsInlineLimit: 1e7, rollupOptions: { input: { index: 'delve.html' } } } });
const files = (Array.isArray(out) ? out : [out]).flatMap(o => o.output);
const find = (ext) => {
  const hit = files.filter(f => f.fileName.endsWith(ext));
  if (hit.length !== 1) throw new Error(`expected one ${ext} file, found ${hit.length}`);
  return hit[0];
};
let html = find('.html').source.toString();
const js = find('.js').code;
const css = find('.css').source.toString().replace(/,\s*url\((["']?)data:[^)]*\1\)\s*format\(["']woff["']\)/g, '');
if (/url\((?!["']?(data:|#|%23))/.test(css)) throw new Error('the stylesheet still points at an external file');
const swap = (re, text, what) => {
  if (!re.test(html)) throw new Error(`could not find the ${what} tag to inline`);
  html = html.replace(re, () => text);
};
swap(/<script type="module"[^>]*src="[^"]+"[^>]*><\/script>/, '', 'script');
swap(/<link rel="stylesheet"[^>]*href="[^"]+"[^>]*>/, `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`, 'stylesheet');
swap(/<\/title>/, `</title>\n    <meta name="claude:search" content="${SEARCH}" />`, 'title');
swap(/<\/body>/, `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>\n  </body>`, 'body');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir);
writeFileSync(join(outDir, 'index.html'), html);
console.log(`${outDir}/index.html ${(Buffer.byteLength(html) / 1024).toFixed(1)} kB`);
