"""Roster Phase Two: game assets for the 20 approved characters.

Usage (from the repo root):
  python tools/roster/roster_assets.py prompt <idle|ko|portrait> [ids...]   write prompt + attach files into art/roster/assets/<id>/
  python tools/roster/roster_assets.py process <idle|ko|portrait> [ids...]  turn <kind>_raw.png into the game files under public/assets/heroes/
  python tools/roster/roster_assets.py contact <idle|ko|portrait>           one review image of every finished file of that kind

The approved design sheets are the only visual source of truth: each prompt attaches the approved revision's art_raw.png.
Codex runs from inside art/roster/assets/<id>/ (see art/roster/README.md). Image work is done by the scripts in
Assignments/Assignment_7/tools, never by hand.
"""
import json, os, subprocess, sys
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MAN = os.path.join(ROOT, 'art', 'roster', 'manifest.json')
ASSETS = os.path.join(ROOT, 'art', 'roster', 'assets')
GAME = os.path.join(ROOT, 'public', 'assets', 'heroes')
TOOLS = os.path.join(ROOT, 'Assignments', 'Assignment_7', 'tools')
REFG = os.path.join(ROOT, 'art', 'roster', 'refs', 'game')
SPRITE_H = 68          # style guide F3: hero 57-75 px
KO_W = 70              # matches the shipped KO poses (66-76 px wide, 30-54 tall)
# KO facing: every KO file must lie head-right. A head-left one is mirrored in the file (cst_03, cst_04, rog_04 were, Dec 9); kHeroKoFacesLeft in src/game/heroMotion.ts stays empty.
KO_MIN_H = 30          # style guide F3: a KO pose is at least 30 px tall, so a flat pose is sized by height instead (wider than 70)

# Weapon standards settled for Phase Two (manifest openQuestions, recommended defaults).
STANDARD = {
    'Healer': 'Staff standard for every Healer: the hoop at the top of the staff is closed, and the green crystal sits in its centre.',
    'Caster': 'Wand: short, dark wood, a brass ferrule, an amethyst tip.',
    'Archer': 'Bow: one plain ash recurve shortbow; a single shooting glove on the draw hand.',
    'Rogue': 'Daggers: twin daggers with round brass pommels.',
}

def load():
    return json.load(open(MAN, encoding='utf-8'))

def chars(m, ids):
    cs = [c for c in m['characters'] if c['status'] == 'Approved']
    return [c for c in cs if not ids or c['id'] in ids]

def approved_raw(c):
    return os.path.join(ROOT, 'art', 'roster', 'work', f"{c['id']}_r{c['revision']}", 'art_raw.png')

def pron(c):
    return ('he', 'his') if c['gender'] == 'Male' else ('she', 'her')

def describe(m, c):
    d, k = c['design'], m['classes'][c['class']]
    he, his = pron(c)
    lines = [
        f"Character: {c['name']} ({d.get('age', 'adult')}), a {c['gender'].lower()} {c['class']}, a novice adventurer.",
        f"Hair: {d['hairstyle']}, {d['hairColor']}. Eyes: {d['eyeColor']}. Skin: {d['skinTone']}. Build: {d['build']}.",
        f"Outfit: {d['outfitColor']}; {d['outfitVariant']}. Detail: {d['detail']}.",
        f"Shared {c['class']} kit: {k['foundation']}",
    ]
    if c['class'] in STANDARD: lines.append(STANDARD[c['class']])
    if d.get('ancestry'): lines.append(f"Ancestry: {d['ancestry']}.")
    return '\n'.join(lines)

COMMON = ("Use your built-in image generation tool, never drawing code. Make ONE image and save it in the current directory as {out}.\n"
          "Background: one flat pure magenta colour (#FF00FF) everywhere behind the figure. No text, frame, floor, ground shadow or glow.\n")

PROPORTION_REF = 'chibi_proportions_ref.png'   # director's proportion reference (Dec 9): big head, short body, ~2.5 heads tall

def prompt_idle(m, c):
    he, his = pron(c)
    refs = ['warrior_sprite_x10.png', 'priest_sprite_x10.png'] if c['gender'] == 'Male' else ['priest_sprite_x10.png', 'mage_sprite_x10.png']
    text = COMMON.format(out='idle_raw.png') + f"""
Subject: a chibi pixel-art game sprite of the character in attached image 1. Image 1 is the approved design sheet and the only source for who {he} is:
match {his} face, hair, colours, outfit, weapon and accessories exactly (the front view is authoritative). Leave out the sheet's close-up panels and any text.
{describe(m, c)}

PROPORTIONS (most important): copy the body proportions of attached image 2 exactly. Image 2 is a proportion guide only: a different character,
so take nothing else from it (not the face, hair, skin, outfit, colours or weapon). The whole figure is only about 2.5 heads tall:
the head with hair is 38-45% of the total height and as wide as the shoulders or wider; big eyes set low in the face; a short torso;
short, thick legs that make up only about a third of the height; small hands and feet. The design sheet in image 1 shows adult proportions:
do NOT keep them; squash the character into this chibi body. A sprite that looks like a small adult with a normal-sized head is wrong.

Style: match attached images 3 and 4, which are sprites from the game enlarged 10x; they also have the right big-head proportions.
Detailed pixel art with several shades per material (not flat vector, not a smooth painting, not 8-bit).
A dark outline tinted toward the neighbouring colour around the whole figure. Soft light from above, darker undersides; muted warm colours.
Pose: standing, full body, three-quarter view turned slightly to the right, feet on one baseline, calm face, weapon held clearly so the silhouette reads.
FACING: the face, eyes, chest and feet point toward the RIGHT edge of the image (the viewer's right), like images 3 and 4. A figure turned left is wrong.
Make the figure large: about 900 px tall, centred, with magenta margin on every side.
"""
    return text, [approved_raw(c), os.path.join(REFG, PROPORTION_REF)] + [os.path.join(REFG, r) for r in refs]

def prompt_ko(m, c):
    he, his = pron(c)
    idle = os.path.join(ASSETS, c['id'], 'idle_x10.png')
    text = COMMON.format(out='ko_raw.png') + f"""
Subject: the knocked-out pose of the pixel-art character in attached image 1 (the game sprite of {c['name']}, enlarged 10x).
Same character, same colours, gear, hair and pixel style. {he.capitalize()} lies flat on {his} back or side, horizontal, eyes closed, as if asleep;
the weapon lies beside {him(c)}. No blood, wounds or tears. Match the knocked-out poses in attached images 2 and 3 (game sprites enlarged 10x):
pixel art with several shades per material, dark tinted outline, the figure much wider than tall.
Make the figure large: about 900 px wide, centred, with magenta margin on every side.
"""
    return text, [idle, os.path.join(REFG, 'warrior_ko_x10.png'), os.path.join(REFG, 'priest_ko_x10.png')]

def him(c):
    return 'him' if c['gender'] == 'Male' else 'her'

def prompt_portrait(m, c):
    he, his = pron(c)
    text = COMMON.format(out='portrait_raw.png') + f"""
Subject: a waist-up anime portrait of the character in attached image 1. Image 1 is the approved design sheet and the only source for who {he} is:
match {his} face, hair, eye colour, skin tone, outfit and accessories exactly.
{describe(m, c)}

Style: match attached images 2 and 3 (portraits already in the game): the same line weight, cel shading, colour finish and level of detail.
Framing: from the top of the head (hair and any headgear fully in view) down to the belt line. No legs. Hands and the weapon may be partly in view.
The face is never cut. Three-quarter or front view, turned slightly to the right, looking toward the viewer, calm confident expression.
Fill the height of the image with the figure, centred, with a little magenta margin on every side.
"""
    return text, [approved_raw(c), os.path.join(ROOT, 'public', 'assets', 'heroes', 'priest_art.webp'),
                  os.path.join(ROOT, 'public', 'assets', 'heroes', 'warrior_art.webp')]

PROMPTS = {'idle': prompt_idle, 'ko': prompt_ko, 'portrait': prompt_portrait}

def cmd_prompt(kind, ids):
    m = load()
    for c in chars(m, ids):
        d = os.path.join(ASSETS, c['id']); os.makedirs(d, exist_ok=True)
        text, files = PROMPTS[kind](m, c)
        for f in files:
            if not os.path.exists(f): sys.exit(f'missing attachment {f}')
        open(os.path.join(d, f'prompt_{kind}.txt'), 'w', encoding='utf-8').write(text)
        rel = ['-i ' + os.path.relpath(f, d).replace('\\', '/') for f in files]
        open(os.path.join(d, f'attach_{kind}.txt'), 'w').write(' '.join(rel))
        print(c['id'], kind, len(files), 'attachments')

def x10(src, dst):
    im = Image.open(src).convert('RGBA'); big = im.resize((im.width * 10, im.height * 10), Image.NEAREST)
    bg = Image.new('RGBA', big.size, (255, 0, 255, 255)); bg.alpha_composite(big); bg.convert('RGB').save(dst)

def run_tool(*a):
    r = subprocess.run([sys.executable, *a], capture_output=True, text=True, cwd=ROOT)
    if r.returncode: sys.exit(r.stderr)
    return r.stdout.strip()

ART_MAX_W = 620        # style guide P4: _art.webp 450-620 px wide

def face_box(art_path):
    """Face square for the 256 px icon: from just above the top of the hair, centred on the head (checked by eye on the contact sheet)."""
    im = Image.open(art_path).convert('RGBA'); a = im.getchannel('A'); W, H = im.size
    top = next(y for y in range(H) if a.crop((0, y, W, y + 1)).getbbox())
    band = a.crop((0, top, W, top + int(H * 0.28))).getbbox()
    cx = (band[0] + band[2]) // 2; size = min(W, int(H * 0.40))
    return cx, top + size // 2, size

def fit_art(art_path, face_path):
    """Trims the portrait to ART_MAX_W around the head (the weapon may be cut, never the face), then cuts the face square from it."""
    im = Image.open(art_path).convert('RGBA')
    cx, cy, size = face_box(art_path)
    if im.width > ART_MAX_W:
        x0 = max(0, min(im.width - ART_MAX_W, cx - ART_MAX_W // 2))
        im = im.crop((x0, 0, x0 + ART_MAX_W, im.height)); im.save(art_path, quality=92); cx -= x0
    x0, y0 = max(0, min(im.width - size, cx - size // 2)), max(0, min(im.height - size, cy - size // 2))
    face = Image.new('RGBA', (size, size), '#3a3640'); crop = im.crop((x0, y0, x0 + size, y0 + size)); face.paste(crop, (0, 0), crop)
    face.convert('RGB').resize((256, 256), Image.LANCZOS).save(face_path, quality=92)
    return im.size, (cx, cy, size)

def cmd_process(kind, ids):
    m = load()
    for c in chars(m, ids):
        d = os.path.join(ASSETS, c['id']); raw = os.path.join(d, f'{kind}_raw.png')
        if not os.path.exists(raw): print(c['id'], 'no', kind, 'raw yet'); continue
        if kind == 'idle':
            out = os.path.join(GAME, f"{c['id']}_sprite.png")
            print(c['id'], run_tool(os.path.join(TOOLS, 'make_sprite.py'), raw, out, 'height', str(SPRITE_H)))
            x10(out, os.path.join(d, 'idle_x10.png'))
        elif kind == 'ko':
            out = os.path.join(GAME, f"{c['id']}_ko.png")
            res = run_tool(os.path.join(TOOLS, 'make_sprite.py'), raw, out, 'width', str(KO_W))
            if Image.open(out).height < KO_MIN_H: res = run_tool(os.path.join(TOOLS, 'make_sprite.py'), raw, out, 'height', str(KO_MIN_H))
            print(c['id'], res)
        else:
            art = os.path.join(GAME, f"{c['id']}_art.webp"); face = os.path.join(GAME, f"{c['id']}_face.webp")
            run_tool(os.path.join(TOOLS, 'make_portrait.py'), raw, art, face, '--face', '0', '0', '10')
            print(c['id'], 'art and face', fit_art(art, face))
        for f in os.listdir(GAME):
            if f.endswith('_compare.png'): os.remove(os.path.join(GAME, f))

def cmd_contact(kind):
    m = load(); cs = chars(m, [])
    files = {'idle': '{}_sprite.png', 'ko': '{}_ko.png', 'portrait': '{}_art.webp', 'face': '{}_face.webp'}[kind]
    S = {'idle': 4, 'ko': 4, 'portrait': 0.25, 'face': 0.75}[kind]
    tiles = []
    for c in cs:
        p = os.path.join(GAME, files.format(c['id']))
        if not os.path.exists(p): continue
        im = Image.open(p).convert('RGBA')
        im = im.resize((max(1, int(im.width * S)), max(1, int(im.height * S))), Image.NEAREST if S >= 1 else Image.LANCZOS)
        tiles.append((c, im))
    if not tiles: sys.exit('nothing to show')
    cw = max(t.width for _, t in tiles) + 20; ch = max(t.height for _, t in tiles) + 40; cols = 5
    sheet = Image.new('RGB', (cw * cols, ch * ((len(tiles) + cols - 1) // cols)), (58, 54, 50)); dr = ImageDraw.Draw(sheet)
    for i, (c, t) in enumerate(tiles):
        x, y = (i % cols) * cw, (i // cols) * ch
        sheet.paste(t, (x + (cw - t.width) // 2, y + ch - 8 - t.height), t)
        dr.text((x + 6, y + 4), f"{c['id']} {c['name']}", fill=(255, 255, 255))
    out = os.path.join(ASSETS, f'contact_{kind}.png'); sheet.save(out); print(out)

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: sys.exit(__doc__)
    if a[0] == 'prompt': cmd_prompt(a[1], a[2:])
    elif a[0] == 'process': cmd_process(a[1], a[2:])
    elif a[0] == 'contact': cmd_contact(a[1])
    else: sys.exit(__doc__)
