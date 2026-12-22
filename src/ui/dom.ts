// Small DOM helpers and the line icons shared by the guild screens. DOM calls only.

// 24x24 line icons.
const kIcon: Record<string, string> = {
  temple: 'M12 1.5v3M10.5 3h3M5 10l7-5.5L19 10M4 10h16v2H4zM6.5 12v7M10 12v7M14 12v7M17.5 12v7M3 19h18v3H3z',
  blessing: 'M12 2l2.4 6.6L21 7l-4.6 5L21 17l-6.6-1.6L12 22l-2.4-6.6L3 17l4.6-5L3 7l6.6 1.6z',
  report: 'M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4',
  heroes: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 11a2.5 2.5 0 100-5.5M17.5 14c2.2.6 3.5 3 3.5 6',
  equipment: 'M3 10h18v10H3zM3 10l2.5-5h13L21 10M10 13h4v3h-4z',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  faith: 'M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3z',
  sword: 'M14.5 3H21v6.5L10 20.5 6.5 17 17.5 6M5 15l4 4M3 21l3-3',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10zM12 9v6M9 12h6',
  burst: 'M12 2l1.6 6.2L19 5l-3.2 5.4L22 12l-6.2 1.6L19 19l-5.4-3.2L12 22l-1.6-6.2L5 19l3.2-5.4L2 12l6.2-1.6L5 5l5.4 3.2z',
  speed: 'M3 16c4-1 8-4 10-10M7 19c4-1.5 9-5 12-12M13 20c3-1.5 6-4 8-8',
  flame: 'M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8 0 4 3 7 7 7z',
  lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 017 0V11M12 15v2',
  crystal: 'M12 2l5 6-5 14-5-14zM7 8h10M12 2v20',
  chest: 'M3 10h18v10H3zM3 10l2.5-5h13L21 10M10 13h4v3h-4z',
  hero: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4.4 3.6-8 8-8s8 3.6 8 8',
  down: 'M6 5l6 6 6-6M6 12l6 6 6-6',
  up: 'M6 19l6-6 6 6M6 12l6-6 6 6',
  swords: 'M4 4l11 11M15 15l-2 3 4 4 2-2-3-3M20 4L9 15M9 15l2 3-4 4-2-2 3-3',
};

export function icon(name: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `ic-${name}`);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', kIcon[name] ?? kIcon.blessing);
  svg.appendChild(p);
  return svg;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function btn(cls: string, onClick: () => void, ...kids: (Node | string)[]): HTMLButtonElement {
  const b = el('button', cls);
  b.type = 'button';
  b.append(...kids);
  b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(); });
  return b;
}
