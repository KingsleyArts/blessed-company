// Placeholder behavior icons, drawn in code (behavior plan, step 2a): each a different silhouette, readable without colour.
import type Phaser from 'phaser';

export function tacticIcon(g: Phaser.GameObjects.Graphics, icon: string, x: number, y: number, r: number, alpha = 1): void {
  g.fillStyle(0x000000, 0.8 * alpha).fillCircle(x, y, r);
  g.lineStyle(Math.max(1, r * 0.1), 0xffffff, 0.9 * alpha).strokeCircle(x, y, r);
  const w = Math.max(1.5, r * 0.16);
  g.lineStyle(w, 0xffffff, alpha).fillStyle(0xffffff, alpha);
  if (icon === 'bow') {   // a bow with its arrow
    g.beginPath();
    g.arc(x - r * 0.3, y, r * 0.68, -Math.PI * 0.45, Math.PI * 0.45);
    g.strokePath();
    g.lineBetween(x - r * 0.2, y - r * 0.66, x - r * 0.2, y + r * 0.66);   // the string
    g.lineBetween(x - r * 0.55, y, x + r * 0.55, y);
    g.fillTriangle(x + r * 0.72, y, x + r * 0.35, y - r * 0.24, x + r * 0.35, y + r * 0.24);
  } else if (icon === 'skull') {
    g.fillCircle(x, y - r * 0.12, r * 0.48);
    g.fillRect(x - r * 0.26, y + r * 0.2, r * 0.52, r * 0.36);
    g.fillStyle(0x000000, alpha).fillCircle(x - r * 0.19, y - r * 0.12, r * 0.14).fillCircle(x + r * 0.19, y - r * 0.12, r * 0.14);
  } else if (icon === 'lone') {   // one figure, apart from the rest
    g.fillCircle(x, y - r * 0.3, r * 0.22);
    g.fillTriangle(x, y - r * 0.08, x - r * 0.34, y + r * 0.55, x + r * 0.34, y + r * 0.55);
    g.lineBetween(x - r * 0.68, y - r * 0.3, x - r * 0.68, y + r * 0.3);
    g.lineBetween(x + r * 0.68, y - r * 0.3, x + r * 0.68, y + r * 0.3);
  } else if (icon === 'crosshair') {
    g.strokeCircle(x, y, r * 0.44);
    g.lineBetween(x - r * 0.72, y, x - r * 0.2, y).lineBetween(x + r * 0.2, y, x + r * 0.72, y);
    g.lineBetween(x, y - r * 0.72, x, y - r * 0.2).lineBetween(x, y + r * 0.2, x, y + r * 0.72);
  } else if (icon === 'cross') {
    g.fillRect(x - r * 0.18, y - r * 0.62, r * 0.36, r * 1.24);
    g.fillRect(x - r * 0.62, y - r * 0.18, r * 1.24, r * 0.36);
  } else if (icon === 'blade') {   // point up, with a guard and a grip
    g.fillTriangle(x, y - r * 0.72, x - r * 0.18, y + r * 0.18, x + r * 0.18, y + r * 0.18);
    g.fillRect(x - r * 0.45, y + r * 0.18, r * 0.9, r * 0.14);
    g.fillRect(x - r * 0.1, y + r * 0.3, r * 0.2, r * 0.36);
  } else if (icon === 'shield') {
    g.fillPoints([{ x: x - r * 0.5, y: y - r * 0.55 }, { x: x + r * 0.5, y: y - r * 0.55 }, { x: x + r * 0.5, y: y + r * 0.05 }, { x, y: y + r * 0.66 }, { x: x - r * 0.5, y: y + r * 0.05 }] as Phaser.Math.Vector2[], true);
  } else if (icon === 'alert') {   // an exclamation mark
    g.fillTriangle(x - r * 0.22, y - r * 0.68, x + r * 0.22, y - r * 0.68, x, y + r * 0.2);
    g.fillCircle(x, y + r * 0.5, r * 0.17);
  } else if (icon === 'wall') {   // two courses of bricks
    g.fillRect(x - r * 0.6, y - r * 0.36, r * 0.56, r * 0.32).fillRect(x + r * 0.06, y - r * 0.36, r * 0.54, r * 0.32);
    g.fillRect(x - r * 0.6, y + r * 0.06, r * 0.24, r * 0.32).fillRect(x - r * 0.28, y + r * 0.06, r * 0.56, r * 0.32).fillRect(x + r * 0.36, y + r * 0.06, r * 0.24, r * 0.32);
  } else if (icon === 'link') {   // two joined
    g.fillCircle(x - r * 0.42, y, r * 0.24).fillCircle(x + r * 0.42, y, r * 0.24);
    g.lineBetween(x - r * 0.42, y, x + r * 0.42, y);
  } else if (icon === 'guard') {   // a watchtower
    g.fillRect(x - r * 0.3, y - r * 0.2, r * 0.6, r * 0.82);
    g.fillRect(x - r * 0.46, y - r * 0.62, r * 0.24, r * 0.36).fillRect(x - r * 0.12, y - r * 0.62, r * 0.24, r * 0.36).fillRect(x + r * 0.22, y - r * 0.62, r * 0.24, r * 0.36);
  } else if (icon === 'burst') {   // a blast over a crowd: rays from the middle
    g.fillCircle(x, y, r * 0.2);
    for (let k = 0; k < 8; ++k) { const a = (k * Math.PI) / 4; g.lineBetween(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.32, x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72); }
  } else if (icon === 'heart') {
    g.fillCircle(x - r * 0.25, y - r * 0.15, r * 0.3).fillCircle(x + r * 0.25, y - r * 0.15, r * 0.3);
    g.fillTriangle(x - r * 0.52, y - r * 0.02, x + r * 0.52, y - r * 0.02, x, y + r * 0.62);
  } else if (icon === 'focus') {   // two arrows meeting on one mark
    g.fillCircle(x + r * 0.45, y, r * 0.2);
    g.lineBetween(x - r * 0.65, y - r * 0.45, x + r * 0.3, y - r * 0.05).lineBetween(x - r * 0.65, y + r * 0.45, x + r * 0.3, y + r * 0.05);
  } else g.fillCircle(x, y, r * 0.3);
}
