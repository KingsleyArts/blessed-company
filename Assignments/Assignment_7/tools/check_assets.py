"""Usage: python check_assets.py <file> [<file> ...] [--strip <frame_w> <frame_h> <frames>] [--glow <px>]
Prints facts an evaluator needs: size, partly transparent pixels, opaque colour count, leftover magenta pixels, strip cell fit."""
import sys
from PIL import Image, ImageFilter
args = sys.argv[1:]; strip = None; glow = 0
if '--glow' in args:
    i = args.index('--glow'); glow = int(args[i + 1]); del args[i:i + 2]
if '--strip' in args:
    i = args.index('--strip'); strip = tuple(int(v) for v in args[i + 1:i + 4]); args = args[:i]
for f in args:
    im = Image.open(f).convert('RGBA'); d = list(im.getdata())
    semi = sum(1 for p in d if 0 < p[3] < 255); op = [p[:3] for p in d if p[3] == 255]
    mag = sum(1 for p in op if p[0] > 200 and p[2] > 200 and p[1] < 80)
    fit = ''
    # partly transparent pixels farther than the allowed glow from any opaque pixel, or inside the outline, are violations
    a = im.getchannel('A'); core = a.point(lambda v: 255 if v == 255 else 0)
    near = core.filter(ImageFilter.MaxFilter(2 * glow + 1)) if glow else core
    bad = sum(1 for (v, c, nr) in zip(a.getdata(), core.getdata(), near.getdata()) if 0 < v < 255 and (not glow or nr == 0))
    glow_txt = f", partly transparent beyond the {glow}px glow {bad}" if glow else ''
    if strip: fit = f" strip cells {strip[0]}x{strip[1]}x{strip[2]}: " + ('fits' if im.size == (strip[0] * strip[2], strip[1]) else 'DOES NOT FIT')
    print(f"{f}: {im.width}x{im.height}, partly transparent {semi}, opaque colours {len(set(op))}, magenta pixels {mag}{glow_txt}{fit}")
