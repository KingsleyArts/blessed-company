"""Usage: python make_sprite.py <raw.png> <out.png> height|width <size>
Removes the magenta background, shrinks to game size with hard pixels, prints format facts and writes <out>_compare.png."""
import sys, glob, os
from PIL import Image, ImageDraw, ImageFilter
raw, out, axis, size = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
here = os.path.dirname(os.path.abspath(__file__))
im = Image.open(raw).convert('RGBA'); W, H = im.size; px = im.load()
for y in range(H):
    for x in range(W):
        r, g, b, a = px[x, y]
        if r > 180 and b > 180 and g < 90: px[x, y] = (0, 0, 0, 0)
near = im.getchannel('A').filter(ImageFilter.MinFilter(7)).load()
for y in range(H):
    for x in range(W):
        r, g, b, a = px[x, y]
        if a and near[x, y] == 0 and min(r, b) - g > 25: px[x, y] = (min(r, g + 12), g, min(b, g + 12), a)
c = im.crop(im.getchannel('A').getbbox())
k = size / (c.height if axis == 'height' else c.width)
s = c.convert('RGBa').resize((round(c.width * k), round(c.height * k)), Image.BOX).convert('RGBA')
p = s.load()
for y in range(s.height):
    for x in range(s.width):
        r, g, b, a = p[x, y]; p[x, y] = (r, g, b, 255) if a >= 128 else (0, 0, 0, 0)
s = s.crop(s.getbbox()); s.save(out)
print('size', s.size, 'partly transparent pixels', sum(1 for q in s.getdata() if 0 < q[3] < 255))
kind = 'ko' if axis == 'width' else 'sprite'
items = [('new', s)] + [(os.path.basename(f), Image.open(f).convert('RGBA')) for f in sorted(glob.glob(f'{here}/refs/*_{kind}.png'))]
S, cw, ch = 6, 620, 560
sheet = Image.new('RGB', (cw * len(items), ch), (70, 66, 60)); d = ImageDraw.Draw(sheet)
for i, (n, q) in enumerate(items):
    b = q.resize((q.width * S, q.height * S), Image.NEAREST)
    sheet.paste(b, (i * cw + (cw - b.width) // 2, ch - 10 - b.height), b); d.text((i * cw + 8, 6), n, fill=(255, 255, 255))
sheet.save(out[:-4] + '_compare.png')
