"""Shared class VFX for the roster's five basic classes (Phase Two): one short strip per class active ability.
Usage:
  python tools/roster/roster_vfx.py prompt            writes art/roster/assets/vfx_<class>/prompt_vfx.txt (+ attach_vfx.txt) for run_codex.sh
  tools/roster/run_codex.sh vfx 5 vfx_fighter vfx_healer vfx_caster vfx_archer vfx_rogue
  python tools/roster/roster_vfx.py process           make_vfx.py -> public/assets/fx/basic_<class>_<name>.png, prints the strip table lines
  python tools/roster/roster_vfx.py contact           art/roster/assets/contact_vfx.png (each strip beside the closest shipped effect, rule X9)
  python tools/roster/roster_vfx.py prompt-proj       basic-attack projectiles (one still frame each, pointing right): art/roster/assets/proj_<class>/
  tools/roster/run_codex.sh proj 3 proj_healer proj_caster proj_archer
  python tools/roster/roster_vfx.py process-proj      -> public/assets/fx/basic_<class>_proj.png (the game rotates it toward the target)
Rules: Assignments/Assignment_7/style-guide.md part 2 (X1-X10)."""
import os, subprocess, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ASSETS = os.path.join(ROOT, 'art', 'roster', 'assets')
FX = os.path.join(ROOT, 'public', 'assets', 'fx')
TOOLS = os.path.join(ROOT, 'Assignments', 'Assignment_7', 'tools')

# class, ability, effect file name, frames, height px, pivot, where it plays, closest shipped effect, colours, the picture
VFX = [
    ('fighter', 'ShieldBrace', 'brace', 6, 120, 'centre', 'on the fighter', 'shield_in.png',
     'steel grey, light steel, white highlight, crimson accent, one dark outline',
     'a round shield of light that flashes up in front of a fighter and braces: frame 1 a small steel ring, frames 2-3 it grows into a round '
     'shield shape with a white rim and a crimson cross-star in the middle, frame 4 full size with short straight impact lines on its rim, frames 5-6 it shrinks back and fades to a thin ring'),
    ('healer', 'SoothingWave', 'wave', 6, 110, 'bottom', 'at the feet of every ally', 'shield_in.png',
     'pale mint green, leaf green, cream white, small gold highlight, one dark green outline',
     'a soft healing ring that rises from the ground: frame 1 a flat oval ring on the ground, frames 2-4 the ring rises and three small leaf shapes and a diamond-shaped crystal '
     'lift up through it, frame 5 the leaves open at the top, frame 6 only a thin ring remains. Bottom of the ring sits on the same baseline in every frame'),
    ('caster', 'ManaBurst', 'burst', 6, 150, 'centre', 'on the target (a blast around it)', 'arcane_impact.png',
     'violet, light lilac, white core, small brass-gold accent, one dark purple outline',
     'an arcane blast: frame 1 a small white-cored violet star, frames 2-3 it bursts outward into a jagged eight-pointed violet starburst with a ring, frame 4 the widest ring, '
     'frames 5-6 the ring breaks into a few hard-edged violet shards that shrink'),
    ('archer', 'PinningShot', 'pin', 5, 110, 'centre', 'on the target', 'execute_reticle.png',
     'warm gold, ash-wood brown, white highlight, leaf green fletching, one dark brown outline',
     'a pinning arrow strike: frame 1 a short golden arrow flying in from the upper left, frame 2 it strikes the centre with a cross-shaped white flash, frames 3-4 a small golden '
     'ring with four short pin marks around the arrow, frame 5 only the ring, thinner'),
    ('rogue', 'Backstab', 'stab', 6, 120, 'centre', 'on the target', 'execute_slash.png',
     'teal, light silver, white highlight, deep navy, one dark outline',
     'a backstab: two quick crossed dagger slashes forming an X: frame 1 a thin teal line starts top-left, frame 2 the first silver-teal arc crosses the centre, '
     'frame 3 the second arc crosses the other way making an X, frame 4 the X is widest with a small white flash at the crossing, frames 5-6 both arcs thin out and shorten'),
]

def prompt():
    for cls, ability, name, n, h, pivot, where, ref, colours, picture in VFX:
        d = os.path.join(ASSETS, f'vfx_{cls}'); os.makedirs(d, exist_ok=True)
        text = f"""Use your built-in image generation tool, never drawing code. Make ONE image and save it in the current directory as vfx_raw.png.
Background: one flat pure magenta colour (#FF00FF) everywhere. No text, labels, frame lines, grid or numbers.

Subject: a game ability effect for a 2D pixel-art fantasy game, laid out as ONE horizontal row of exactly {n} equal frames (animation frames left to right), evenly spaced
with plenty of magenta between them. The effect is centred on the same point in every frame. It plays {where} for the {cls} class ability "{ability}".
The animation: {picture}.
Colours (at most 7 flat colours plus the outline): {colours}.

Style rules (strict): pixel art with hard crisp edges; every area one flat colour; no gradients, blur, soft shadow, glow, haze, smoke, dust, mist, sparks or particles;
a single dark outline around each shape. Match the weight and finish of attached image 1, an effect already in the game (shown on transparency).
Make each frame large (about 400 px tall) so the whole row fills the image width with magenta margins.
"""
        open(os.path.join(d, 'prompt_vfx.txt'), 'w', encoding='utf-8').write(text)
        open(os.path.join(d, 'attach_vfx.txt'), 'w').write('-i ' + os.path.relpath(os.path.join(FX, ref), d).replace('\\', '/'))
        print(cls, 'prompt written')

def process():
    for cls, ability, name, n, h, pivot, *_ in VFX:
        raw = os.path.join(ASSETS, f'vfx_{cls}', 'vfx_raw.png')
        if not os.path.exists(raw): print(cls, 'no raw yet'); continue
        r = subprocess.run([sys.executable, os.path.join(TOOLS, 'make_vfx.py'), raw, f'basic_{cls}_{name}', str(n), FX, '--height', str(h), '--pivot', pivot],
                           capture_output=True, text=True, cwd=ROOT)
        print(cls, (r.stdout or r.stderr).strip().splitlines()[-1] if (r.stdout or r.stderr) else r.returncode)

# Basic-attack projectiles (director Dec 9: just the projectile as a visual indicator, no cast animation). class, height px, colours, the picture.
PROJ = [
    ('healer', 15, 'pale mint green, leaf green, cream white, one dark green outline',
     'a small diamond-shaped green crystal shard of healing light flying to the right, with a short tapered tail of two leaf-green streaks behind it'),
    ('caster', 16, 'violet, light lilac, white core, one dark purple outline',
     'a small crackling arcane spark bolt flying to the right: a white-cored violet four-pointed star at the front with a short jagged violet tail behind it'),
    ('archer', 8, 'ash-wood tan, steel grey arrowhead, white highlight, leaf green fletching, one dark brown outline',
     'a single wooden arrow flying to the right, perfectly horizontal: steel arrowhead at the right end, straight ash shaft, green feather fletching at the left end'),
]

def prompt_proj():
    for cls, h, colours, picture in PROJ:
        d = os.path.join(ASSETS, f'proj_{cls}'); os.makedirs(d, exist_ok=True)
        text = f"""Use your built-in image generation tool, never drawing code. Make ONE image and save it in the current directory as proj_raw.png.
Background: one flat pure magenta colour (#FF00FF) everywhere. No text, labels, frame lines or grid.

Subject: ONE projectile for a 2D pixel-art fantasy game (the {cls} class's basic attack): {picture}.
It points exactly to the RIGHT and is centred in the image, large (filling about two thirds of the image width), with magenta margins on every side.
Colours (at most 6 flat colours plus the outline): {colours}.

Style rules (strict): pixel art with hard crisp edges; every area one flat colour; no gradients, blur, soft shadow, glow, haze, smoke, sparks or particles;
a single dark outline. Match the finish of attached image 1, a projectile already in the game (shown on transparency).
"""
        open(os.path.join(d, 'prompt_proj.txt'), 'w', encoding='utf-8').write(text)
        open(os.path.join(d, 'attach_proj.txt'), 'w').write('-i ' + os.path.relpath(os.path.join(FX, 'arcane_proj.png'), d).replace(os.sep, '/'))
        print(cls, 'projectile prompt written')

def process_proj():
    for cls, h, *_ in PROJ:
        raw = os.path.join(ASSETS, f'proj_{cls}', 'proj_raw.png')
        if not os.path.exists(raw): print(cls, 'no raw yet'); continue
        r = subprocess.run([sys.executable, os.path.join(TOOLS, 'make_vfx.py'), raw, f'basic_{cls}_proj', '1', FX, '--height', str(h)], capture_output=True, text=True, cwd=ROOT)
        print(cls, (r.stdout or r.stderr).strip().splitlines()[-1])

def contact():
    rows = []
    for cls, ability, name, n, h, pivot, where, ref, *_ in VFX:
        p = os.path.join(FX, f'basic_{cls}_{name}.png')
        if not os.path.exists(p): continue
        a, b = Image.open(p).convert('RGBA'), Image.open(os.path.join(FX, ref)).convert('RGBA')
        row = Image.new('RGBA', (a.width + b.width + 40, max(a.height, b.height) + 10), (40, 38, 44, 255))
        row.alpha_composite(a, (0, 5)); row.alpha_composite(b, (a.width + 40, 5)); rows.append(row)
    if not rows: sys.exit('no strips yet')
    W = max(r.width for r in rows); out = Image.new('RGBA', (W, sum(r.height for r in rows)), (30, 30, 30, 255)); y = 0
    for r in rows: out.alpha_composite(r, (0, y)); y += r.height
    k = min(1.0, 1800 / W); out = out.resize((int(out.width * k), int(out.height * k)))
    path = os.path.join(ASSETS, 'contact_vfx.png'); out.save(path); print(path)

if __name__ == '__main__':
    {'prompt': prompt, 'process': process, 'contact': contact, 'prompt-proj': prompt_proj, 'process-proj': process_proj}[sys.argv[1]]()
