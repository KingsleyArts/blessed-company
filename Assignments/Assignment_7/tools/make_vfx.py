"""Usage: python make_vfx.py <raw.png> <name> <frames> <out_dir> [--height H] [--colors N] [--pivot centre|bottom] [--glow PX] [--glow-colour #RRGGBB]
raw.png: one row of <frames> equal cells of one effect on flat magenta (#FF00FF).
Writes <out_dir>/<name>.png (horizontal strip) and, next to the raw image, <name>_preview.png, and prints the kXStrips line.
With --glow, a soft halo of at most PX pixels is added OUTSIDE the outline (the core stays solid and hard-edged). Without it the strip has no partly transparent pixel.
The strip is solid colours only (at most N, default 8, no dithering), with every pixel fully opaque or fully transparent."""
import sys, os
from PIL import Image, ImageFilter, ImageChops
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import key_magenta, hard_alpha, shrink

a = sys.argv[1:]; raw, name, n, out = a[0], a[1], int(a[2]), a[3]
opt = lambda k, d: a[a.index(k) + 1] if k in a else d
height, ncol, pivot = int(opt('--height', 160)), int(opt('--colors', 8)), opt('--pivot', 'centre')
glow, glow_colour = int(opt('--glow', 0)), opt('--glow-colour', '')
im = key_magenta(Image.open(raw)); cw = im.width // n
cells = [im.crop((i * cw, 0, (i + 1) * cw, im.height)) for i in range(n)]
boxes = [c.getchannel('A').getbbox() for c in cells]
if any(b is None for b in boxes): sys.exit('error: an empty frame cell; frames must be evenly spaced')
fw, fh = max(b[2] - b[0] for b in boxes), max(b[3] - b[1] for b in boxes)
k = height / fh; W, H = round(fw * k) + 4 * glow, round(fh * k) + 4 * glow
strip = Image.new('RGBA', (W * n, H), (0, 0, 0, 0))
for i, (c, b) in enumerate(zip(cells, boxes)):
    f = c.crop(b); s = hard_alpha(shrink(f, (max(1, round(f.width * k)), max(1, round(f.height * k)))))
    x = i * W + (W - s.width) // 2; y = (H - s.height) // 2 if pivot == 'centre' else H - s.height
    strip.paste(s, (x, y), s)
opaque = [p[:3] for p in strip.getdata() if p[3] == 255]
pal = Image.new('RGB', (len(opaque), 1)); pal.putdata(opaque)
q = pal.quantize(colors=ncol, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
rgb = strip.convert('RGB').quantize(palette=q, dither=Image.Dither.NONE).convert('RGB')
out_im = rgb.convert('RGBA'); out_im.putalpha(strip.getchannel('A'))
if glow:
    core = strip.getchannel('A')
    reach = core.filter(ImageFilter.MaxFilter(2 * glow + 1))   # never farther than PX from the outline
    halo = ImageChops.multiply(reach.filter(ImageFilter.GaussianBlur(glow / 2)), reach).point(lambda v: int(v * 0.5))
    halo = ImageChops.multiply(halo, ImageChops.invert(core))   # only outside the outline
    col = tuple(int(glow_colour.lstrip('#')[j:j + 2], 16) for j in (0, 2, 4)) if glow_colour else max({p[:3] for p in out_im.getdata() if p[3] == 255}, key=sum)
    layer = Image.new('RGBA', out_im.size, col + (0,)); layer.putalpha(halo)
    out_im = Image.alpha_composite(layer, out_im)
os.makedirs(out, exist_ok=True); out_im.save(os.path.join(out, name + '.png'))
prev = Image.new('RGBA', (W * n * 3, H * 3), (70, 66, 60, 255)); big = out_im.resize((W * n * 3, H * 3), Image.NEAREST); prev.paste(big, (0, 0), big)
prev.save(os.path.join(os.path.dirname(os.path.abspath(raw)), name + '_preview.png'))   # next to the raw image, never in the game folder
colors = len({p[:3] for p in out_im.getdata() if p[3] == 255}); semi = sum(1 for p in out_im.getdata() if 0 < p[3] < 255)
print(f"s('{name}', {W}, {H}, {n}, {W/2}, {H/2 if pivot=='centre' else H-2})  // colours {colors}, partly transparent pixels {semi}" + (f", glow {glow}px" if glow else ''))
