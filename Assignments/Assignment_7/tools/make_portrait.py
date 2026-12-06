"""Usage: python make_portrait.py <raw.png> <art_out.webp> <face_out.webp> --face <centre_x> <centre_y> <size> [--bg #RRGGBB]
raw.png: a waist-up anime portrait on flat magenta (#FF00FF).
art_out: trimmed, 1024 px tall, transparent background (soft anti-aliased edge allowed).
face_out: 256x256 square cut from the art (centre and side length in art pixels), on an opaque flat background."""
import sys, os
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import key_magenta

a = sys.argv[1:]; raw, art_out, face_out = a[0], a[1], a[2]
cx, cy, size = (int(v) for v in a[a.index('--face') + 1:a.index('--face') + 4])
bg = a[a.index('--bg') + 1] if '--bg' in a else '#3a3640'
im = key_magenta(Image.open(raw)); im = im.crop(im.getchannel('A').getbbox())
k = 1024 / im.height; art = im.convert('RGBa').resize((round(im.width * k), 1024), Image.LANCZOS).convert('RGBA')
art.save(art_out, quality=92)
x0, y0 = max(0, min(art.width - size, cx - size // 2)), max(0, min(art.height - size, cy - size // 2))
face = Image.new('RGBA', (size, size), bg); crop = art.crop((x0, y0, x0 + size, y0 + size)); face.paste(crop, (0, 0), crop)
face.convert('RGB').resize((256, 256), Image.LANCZOS).save(face_out, quality=92)
print('art', art.size, 'face 256x256 from', (x0, y0, size))
