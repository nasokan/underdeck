"""Writes the card names and small card art the delve loads, from the atlas.
Usage: python3 scripts/delve-assets.py   (needs Pillow; run after the atlas changes)
Reads atlas/index.json and the stock cards' art, writes src/delve/gen/cards.json and src/delve/gen/art.json."""
import base64, io, json
from pathlib import Path
from PIL import Image

index = json.loads(Path('atlas/index.json').read_text())
cards, art = {}, {}
for c in index['cards']:
    if c['id'].startswith('h-'):
        # Hazards keep their family and place in it as the key (h-S1 is the Barricade), whatever rank they hold in the deck.
        img = Path(c['art']['image']) if c['art'].get('hasImage') else None
        if img and img.exists():
            art[c['id'][:4]] = str(img)
        continue
    if c.get('stock') is False or c.get('shelved'):
        continue
    deck = 'p' if c['deck'] == 'player' else 'd'
    values = [{'J': 11, 'Q': 12, 'K': 13, 'A': 14}.get(r) or int(r) for r in c.get('ranks') or [c['rank']]]
    img = Path(c['art']['image']) if c['art'].get('hasImage') else None
    for v in values:
        key = f"{deck}-{c['suit']}-{v}"
        cards[key] = {'name': c['name'], 'flavour': c.get('flavour', '')}
        if img and img.exists():
            art[key] = str(img)
out = Path('src/delve/gen'); out.mkdir(parents=True, exist_ok=True)
done, light = {}, {}
for key, path in art.items():
    if path not in done:
        im = Image.open(path).convert('RGB')
        im.thumbnail((320, 448), Image.LANCZOS)
        buf = io.BytesIO(); im.save(buf, 'JPEG', quality=64, optimize=True)
        done[path] = 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()
        # Is the rank and suit corner mostly bare paper, or does colour or ink run under it?
        w, h = im.size
        px = list(im.crop((int(w * .04), int(h * .03), int(w * .27), int(h * .29))).convert('L').tobytes())
        light[path] = sum(1 for v in px if v > 170) / len(px)
# Each picture is stored once; cards that share a face point at the same entry.
names = {p: f'a{i}' for i, p in enumerate(done)}
(out / 'cards.json').write_text(json.dumps(cards, indent=1, ensure_ascii=False) + '\n')
(out / 'art.json').write_text(json.dumps({'of': {k: names[p] for k, p in art.items()}, 'img': {names[p]: d for p, d in done.items()}, 'field': sorted(names[p] for p in done if light[p] < .6)}) + '\n')
print(f'{len(cards)} card names, {len(done)} pictures, {sum(len(d) for d in done.values()) // 1024} kB')
