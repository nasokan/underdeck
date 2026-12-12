"""Makes small JPEG copies of the finished card art for the atlas page.
Usage: python3 scripts/atlas-thumbs.py   (needs Pillow; run after `npm run atlas`)
Reads atlas/art/**/<name>.png (not the .v2 takes) and writes dist-atlas/art/**/<name>.jpg, 600 px wide."""
from pathlib import Path
from PIL import Image

src, out = Path('atlas/art'), Path('dist-atlas/art')
n = 0
for p in sorted(src.rglob('*.png')):
    if '.v' in p.stem:
        continue
    dest = (out / p.relative_to(src)).with_suffix('.jpg')
    dest.parent.mkdir(parents=True, exist_ok=True)
    im = Image.open(p).convert('RGB')
    im.thumbnail((600, 840), Image.LANCZOS)
    im.save(dest, 'JPEG', quality=82, optimize=True)
    n += 1
print(f'{n} thumbnails in {out}')
