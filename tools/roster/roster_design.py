"""Phase One character design tool: prompts, labelled design sheets and the approval manifest.

Run from the repo root:
  python tools/roster/roster_design.py prompt  <id>            # write art/roster/work/<id>_r<n>/prompt.txt
  python tools/roster/roster_design.py compose <id>            # raw art + info panel -> sheet path in the manifest
  python tools/roster/roster_design.py approve <id> [note]     # copy to designs/approved/<id>.png, status Approved
  python tools/roster/roster_design.py reject  <id> "feedback" # replace with a new design (spec must be rewritten)
  python tools/roster/roster_design.py revise  <id> "feedback" # same character, requested changes
  python tools/roster/roster_design.py next    <id>            # start the next revision after reject/revise
  python tools/roster/roster_design.py render                  # write art/roster/manifest.md
  python tools/roster/roster_design.py contact <class>         # side-by-side review image of a class batch
"""
import json, shutil, sys, datetime
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art' / 'roster'
MANIFEST = ART / 'manifest.json'
FONTS = Path('C:/Windows/Fonts')
REFS = ['Assignments/Assignment_7/run/round-0/sheet_raw.png',
        'Assignments/Assignment_7/refs/character-sheet-reference.webp',
        'public/assets/heroes/warrior_art.webp']


def load():
    return json.loads(MANIFEST.read_text(encoding='utf-8'))


def save(m):
    MANIFEST.write_text(json.dumps(m, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    render(m)


def char(m, cid):
    for c in m['characters']:
        if c['id'] == cid:
            return c
    sys.exit(f'unknown character id {cid}')


def work_dir(c):
    d = ART / 'work' / f"{c['id']}_r{c['revision']}"
    d.mkdir(parents=True, exist_ok=True)
    return d


def today():
    return datetime.date.today().isoformat()


# ---------------------------------------------------------------- prompt
def prompt(m, cid):
    c = char(m, cid); d = c['design']; k = m['classes'][c['class']]
    pron = 'she' if c['gender'] == 'Female' else 'he'
    who = 'woman' if c['gender'] == 'Female' else 'man'
    lin = d.get('lineage')
    lineage_ref = (f"4. lineage.png: the design sheet of the {lin['hero']}, the hero this character grows into later in the game. "
                   f"Draw the SAME PERSON as a novice: same face, hairstyle, hair colour, eye colour, skin tone and expression style, "
                   f"and echo the {lin['hero']}'s colour scheme in simpler clothes. Do NOT copy the {lin['hero']}'s armour, robes, "
                   f"weapon, halo or other advanced gear; use the basic class gear described below.\n") if lin else ''
    txt = f"""Use the built-in image generation tool (never drawing code, scripts or SVG). Make ONE image, landscape 3:2, saved as art_raw.png in the current directory.

Task: an anime character design sheet for {c['name']}, an adult {who} ({d['age']}), a basic {k['name']} in a fantasy party-battler game. {d['description']}

Attached images, in order:
1. sheet_raw.png: the house design sheet. Copy its LAYOUT, presentation, line weight, cel shading, finish and adult body proportions (about 7 heads tall). Do NOT copy that character.
2. character-sheet-reference.webp: a second layout and rendering reference. Do NOT copy its character, outfit or colours.
3. warrior_art.webp: a portrait already in the game. Match its anime finish.
{lineage_ref}
Layout: a large waist-up view on the left; a full-body turnaround (front, side, back) in a row at the top; four face expressions on the right (neutral, smiling, angry or determined, surprised); {k.get('sheetItems', 'the weapon')} drawn separately in the middle; two or three detail crops of the outfit at the lower right. Plain WHITE background. NO colour swatches, NO text, NO labels, NO frame or border, NO watermark, no floor or ground shadow.

Rendering: clean anime cel shading, thin dark line, soft two-tone shadows, attractive modern anime character design.

The character (same person in every view):
- Build: {d['build']}.
- Hair: {d['hairColor']} ({d['palette']['hair']}), {d['hairstyle']}.
- Eyes: {d['eyeShape']}, {d['eyeColor']} ({d['palette']['eyes']}).
- Skin: {d['skinTone']} ({d['palette']['skin']}).
- Detail: {d['detail']}.
- Personality to show in the poses and faces: {d['personality']}.
- Outfit ({d['outfitColor']} {d['palette']['outfit']} as the main colour): {d['outfitVariant']}.

Class foundation shared by every {k['name']} (must appear exactly like this): {k['foundation']}

Design rules:
- {pron.capitalize()} is a beginning adventurer, not a seasoned veteran: practical, light gear with no full plate, no helmet, no long cloak, no glowing effects. Leave room for later upgrades.
- The outfit may be form-fitting or show skin as described; keep it a believable fantasy adventurer outfit that reads as a {k['name']}.
- The face and hairstyle are clearly visible and identical in every view; the outfit colours match the hex values given.
"""
    p = work_dir(c) / 'prompt.txt'
    p.write_text(txt, encoding='utf-8')
    attach = [Path(r).name for r in REFS]
    for r in REFS:
        shutil.copy(ROOT / r, p.parent / Path(r).name)
    if lin:
        shutil.copy(ROOT / lin['sheet'], p.parent / 'lineage.png'); attach.append('lineage.png')
    (p.parent / 'attach.txt').write_text(' '.join(f'-i {a}' for a in attach), encoding='utf-8')
    print(p)


# ---------------------------------------------------------------- compose
def font(size, bold=False):
    return ImageFont.truetype(str(FONTS / ('segoeuib.ttf' if bold else 'segoeui.ttf')), size)


def wrap(draw, text, f, width):
    words, lines, line = text.split(), [], ''
    for w in words:
        t = (line + ' ' + w).strip()
        if draw.textlength(t, font=f) <= width:
            line = t
        else:
            lines.append(line); line = w
    if line:
        lines.append(line)
    return lines


def compose(m, cid):
    c = char(m, cid); d = c['design']; k = m['classes'][c['class']]
    raw = work_dir(c) / 'art_raw.png'
    art = Image.open(raw).convert('RGB')
    art = art.resize((round(art.width * 1024 / art.height), 1024), Image.LANCZOS)
    PW = 560
    sheet = Image.new('RGB', (art.width + PW, 1024), 'white')
    sheet.paste(art, (0, 0))
    dr = ImageDraw.Draw(sheet)
    x0 = art.width + 28; w = PW - 56; y = 30
    dr.line([(art.width + 8, 24), (art.width + 8, 1000)], fill='#D8D2C4', width=2)
    dr.text((x0, y), c['name'], font=font(54, True), fill='#2A2420'); y += 70
    tag = f"{k['name']}  ·  {c['gender']}  ·  {c['id']}"
    dr.text((x0, y), tag, font=font(24), fill='#6B5E52'); y += 36
    badge = 'STARTER' if c['starter'] else 'RECRUIT'
    bc = '#C9A24A' if c['starter'] else '#8C8C8C'
    bw = dr.textlength(badge, font=font(18, True)) + 24
    dr.rounded_rectangle([x0, y, x0 + bw, y + 30], 8, fill=bc)
    dr.text((x0 + 12, y + 3), badge, font=font(18, True), fill='white')
    dr.text((x0 + bw + 14, y + 3), f"Design revision {c['revision']}", font=font(18), fill='#6B5E52'); y += 48
    for line in wrap(dr, d['description'], font(19), w):
        dr.text((x0, y), line, font=font(19), fill='#3A322C'); y += 25
    y += 10
    rows = [('Hairstyle', d['hairstyle']), ('Hair colour', d['hairColor']), ('Eye shape', d['eyeShape']),
            ('Eye colour', d['eyeColor']), ('Skin tone', d['skinTone']), ('Outfit colour', d['outfitColor']),
            ('Outfit', d['outfitVariant']), ('Weapon', k['weapon'])]
    for label, val in rows:
        dr.text((x0, y), label.upper(), font=font(14, True), fill='#9A8C7E'); y += 19
        for line in wrap(dr, val, font(17), w):
            dr.text((x0, y), line, font=font(17), fill='#2A2420'); y += 22
        y += 6
    # palette swatches
    y = max(y + 6, 1024 - 150)
    dr.text((x0, y), 'PALETTE', font=font(14, True), fill='#9A8C7E'); y += 22
    names = list(d['palette'].items())
    sw = min(58, (w - 6 * (len(names) - 1)) // len(names))
    for i, (n, hexv) in enumerate(names):
        sx = x0 + i * (sw + 6)
        dr.rounded_rectangle([sx, y, sx + sw, y + sw], 6, fill=hexv, outline='#BFB6A8')
        dr.text((sx, y + sw + 4), n, font=font(12), fill='#6B5E52')
        dr.text((sx, y + sw + 19), hexv.upper(), font=font(11), fill='#9A8C7E')
    out = ROOT / c['sheet']
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, optimize=True)
    print(out)


# ---------------------------------------------------------------- review
def set_hist(c, status, feedback=''):
    h = c['history'][-1]
    h['status'] = status
    if feedback:
        h['feedback'] = feedback
    h['date'] = today()


def move_to_rejected(c):
    src = ROOT / c['sheet']
    dst = ART / 'designs' / 'rejected' / src.name
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.exists():
        shutil.move(src, dst)
    c['sheet'] = dst.relative_to(ROOT).as_posix()
    c['history'][-1]['sheet'] = c['sheet']


def approve(m, cid, note=''):
    c = char(m, cid)
    dst = ART / 'designs' / 'approved' / f"{cid}.png"
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(ROOT / c['sheet'], dst)
    c['status'] = 'Approved'; c['approvedSheet'] = dst.relative_to(ROOT).as_posix()
    set_hist(c, 'Approved', note)


def reject(m, cid, feedback, status):
    c = char(m, cid)
    if c['status'] == 'Approved':
        if not feedback.startswith('DIRECTOR:'):
            sys.exit(f'{cid} is approved; reopening it needs feedback starting with DIRECTOR: (an explicit request)')
        (ROOT / c['approvedSheet']).unlink(missing_ok=True)
        c['approvedSheet'] = None
    move_to_rejected(c); c['status'] = status; set_hist(c, status, feedback)


def next_rev(m, cid):
    c = char(m, cid)
    c['revision'] += 1
    c['sheet'] = f"art/roster/designs/review/{cid}_r{c['revision']}.png"
    c['status'] = 'Pending Review'
    c['history'].append({'revision': c['revision'], 'sheet': c['sheet'], 'status': 'Pending Review', 'feedback': ''})


# ---------------------------------------------------------------- views
def render(m):
    out = ['# Character design approval manifest', '',
           'Generated from `manifest.json` by `python tools/roster/roster_design.py render`. Do not edit by hand.', '',
           f"Phase: **{m['phase']}** · current batch: **{m['currentBatch']}**", '',
           '| ID | Name | Gender | Class | Starter | Rev | Status | Review sheet | Approved sheet | Latest feedback |',
           '|---|---|---|---|---|---|---|---|---|---|']
    for c in m['characters']:
        fb = next((h['feedback'] for h in reversed(c['history']) if h.get('feedback')), '')
        out.append(f"| {c['id']} | {c['name'] or '-'} | {c['gender']} | {m['classes'][c['class']]['name']} | "
                   f"{'yes' if c['starter'] else ''} | {c['revision']} | {c['status']} | {c['sheet'] or '-'} | "
                   f"{c['approvedSheet'] or '-'} | {fb} |")
    counts = {}
    for c in m['characters']:
        counts[c['status']] = counts.get(c['status'], 0) + 1
    out += ['', 'Totals: ' + ', '.join(f'{k} {v}' for k, v in counts.items()), '', '## Revision history', '']
    for c in m['characters']:
        for h in c['history']:
            out.append(f"- {c['id']} r{h['revision']}: {h['status']}{' (' + h['date'] + ')' if h.get('date') else ''}"
                       f"{' - ' + h['feedback'] if h.get('feedback') else ''} · `{h['sheet']}`")
    (ART / 'manifest.md').write_text('\n'.join(out) + '\n', encoding='utf-8')


def contact(m, cls):
    cs = [c for c in m['characters'] if c['class'] == cls and c['sheet']]
    ims = [Image.open(ROOT / (c['sheet'])).convert('RGB') for c in cs]
    W = max(i.width for i in ims)
    out = Image.new('RGB', (W * 2, sum(i.height for i in ims[::2])), 'white')
    for n, im in enumerate(ims):
        out.paste(im, ((n % 2) * W, (n // 2) * im.height))
    p = ART / 'designs' / 'review' / f'{cls}_batch.jpg'
    out.thumbnail((3000, 3000)); out.save(p, quality=88)
    print(p)


if __name__ == '__main__':
    a = sys.argv[1:]
    m = load()
    cmd = a[0]
    if cmd == 'prompt': prompt(m, a[1])
    elif cmd == 'compose': compose(m, a[1])
    elif cmd == 'approve': approve(m, a[1], ' '.join(a[2:])); save(m)
    elif cmd == 'reject': reject(m, a[1], ' '.join(a[2:]), 'Rejected'); save(m)
    elif cmd == 'revise': reject(m, a[1], ' '.join(a[2:]), 'Revision Requested'); save(m)
    elif cmd == 'next': next_rev(m, a[1]); save(m)
    elif cmd == 'render': render(m)
    elif cmd == 'contact': contact(m, a[1])
    else: sys.exit(__doc__)
