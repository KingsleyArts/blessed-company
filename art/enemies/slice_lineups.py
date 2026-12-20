"""Cuts the director's dungeon lineups (art/enemies/lineups) into one sprite per enemy in public/assets/enemies.
Each lineup is scaled by one factor, so the enemies keep their sizes relative to each other."""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
LINEUPS = {   # file: (scale, ids left to right)
    'infested_forest': (0.25, ['DireWolf', 'GiantSpider', 'ForestTreant', 'FaeSpirit', 'AncientTreant']),
    'forgotten_crypt': (0.19, ['SkeletonWarrior', 'SkeletonArcher', 'Revenant', 'Necromancer', 'Lich']),
    'arcane_ruins': (0.21, ['AnimatedArmor', 'ArcaneSentinel', 'FlameElemental', 'RunicConstruct', 'ArcaneGuardian']),
    'dragons_sanctum': (0.24, ['KoboldWarrior', 'KoboldSorcerer', 'Drake', 'DragonkinKnight', 'AncientDragon']),
    'sunken_temple': (0.27, ['ReefRaider', 'NagaArcher', 'SpinedCrab', 'TideSinger', 'Hydra']),
}

for file, (scale, ids) in LINEUPS.items():
    px = np.array(Image.open(ROOT / 'art/enemies/lineups' / f'{file}.webp').convert('RGBA'))
    labels, count = ndimage.label(px[:, :, 3] > 40, structure=np.ones((3, 3)))
    areas = ndimage.sum(labels > 0, labels, range(1, count + 1))
    centres = ndimage.center_of_mass(labels > 0, labels, range(1, count + 1))
    bodies = sorted(np.argsort(areas)[::-1][:len(ids)], key=lambda i: centres[i][1])
    boxes = ndimage.find_objects(labels)
    owner = {}
    for i in range(count):   # loose parts (sparkles, bubbles) go to the nearest body
        def gap(b):
            (by, bx), (y, x) = boxes[b], centres[i]
            return max(bx.start - x, 0, x - bx.stop) ** 2 + max(by.start - y, 0, y - by.stop) ** 2
        owner[i] = i if i in bodies else min(bodies, key=gap)
    for name, body in zip(ids, bodies):
        mask = np.isin(labels, [i + 1 for i, o in owner.items() if o == body])
        mask = ndimage.binary_dilation(mask) & (px[:, :, 3] > 0)
        ys, xs = np.nonzero(mask)
        cut = np.where(mask[:, :, None], px, 0)[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype(float)
        cut[:, :, :3] *= cut[:, :, 3:] / 255   # premultiplied, so the clear pixels add no colour
        size = (max(1, round(cut.shape[1] * scale)), max(1, round(cut.shape[0] * scale)))
        small = np.stack([np.array(Image.fromarray(cut[:, :, c].astype(np.float32), 'F').resize(size, Image.BOX)) for c in range(4)], axis=2)
        a = small[:, :, 3:]
        rgb = np.clip(small[:, :, :3] * 255 / np.maximum(a, 1), 0, 255)
        out = np.concatenate([rgb, np.where(a >= 110, 255, 0)], axis=2).astype(np.uint8)
        Image.fromarray(out, 'RGBA').save(ROOT / 'public/assets/enemies' / f'{name.lower()}_sprite.png')
        print(name, size)
