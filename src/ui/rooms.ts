// The Recruitment room and the Training Yard (hub overhaul H3; reports/plans/guild-hub-design-dec22.md). Recruitment keeps the
// permits and the fixed offer (no reroll, no banners, no rarity); the Training Yard holds what Faith and gear are spent on, as three
// sections of one page. DOM calls only.
import type { QuestView, RecruitCard, TempleItem } from '../core/runManager';
import { dungeonById } from '../core/dungeon';
import { formatCount } from '../core/uiText';
import { heroArtId } from '../game/heroMotion';
import { btn, el, icon } from './dom';
import { heroArt } from './hub';
import type { TempleActions, TempleView } from './temple';

export const kRoomCss = `
.rm-offer { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 9em), 1fr)); max-width: 54em; width: 100%; margin: 0 auto; gap: 0.6em; }
.rm-cand { display: flex; flex-direction: column; overflow: hidden; background: rgba(44, 24, 62, 0.95); border: 2px solid var(--gold);
  border-radius: 6px; box-shadow: 0 0 12px rgba(255, 220, 150, 0.3); }
.rm-pic { width: 100%; height: clamp(100px, 22vh, 300px); object-fit: cover; object-position: 50% 0;
  background: radial-gradient(ellipse at 50% 30%, rgba(190, 140, 255, 0.3), rgba(40, 20, 60, 0.4) 70%); user-select: none; }
.rm-info { display: flex; flex-direction: column; gap: 0.3em; flex: 1; padding: 0.5em 0.7em 0.7em; text-align: center; }
.rm-info b { font-size: 1.25em; font-style: italic; color: #fbf3df; }
.rm-info .rc-btn { margin-top: auto; }
.rm-jump { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 0.2em; }
.rm-quest { display: flex; align-items: center; gap: 0.8em; padding: 0.6em 0.8em; background: rgba(44, 24, 62, 0.92); border: 1px solid var(--gold-dim); border-radius: 4px; }
.rm-quest .t { flex: 1; min-width: 0; } .rm-quest b { color: #fbf3df; font-size: 1.1em; } .rm-quest small { display: block; color: #e8c877; }
.rm-past { padding: 0.4em 0.7em; background: rgba(0, 0, 0, 0.3); border: 1px solid var(--gold-dim); border-radius: 4px; color: #d6cbbd; }
.rm-past b { color: #fbf3df; }
.rm-yard { display: flex; flex-direction: column; gap: clamp(14px, 3vh, 30px); }
`;

const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;
const artId = (c: RecruitCard, v: TempleView): string => heroArtId(c.id, v.heroes.find((h) => h.className === c.id)?.promotion.chosen ?? '');
const hired = (name: string): string => `${name} joined the company! Add them to your party on the Roster.`;

/** One of the drawn candidates: a tall portrait and the button that hires them. */
function candidate(c: RecruitCard, v: TempleView, a: TempleActions): HTMLElement {
  const card = el('div', 'rm-cand');
  const pic = el('img', 'rm-pic');
  pic.src = heroArt(artId(c, v), 'art');
  pic.alt = '';
  pic.draggable = false;
  const info = el('div', 'rm-info');
  const id = `RecruitPick:${c.id}`;
  info.append(el('b', '', c.name), el('span', 'rc-cls', c.classLabel), el('div', 'rc-pas', `${c.passiveName}: ${c.passiveText}`),
    btn(`rc-btn${v.armed === id ? ' armed' : ''}`, () => a.confirm(id, hired(c.name)), v.armed === id ? `Tap again: hire ${c.name}` : `Hire ${c.name}`));
  card.append(pic, info);
  return card;
}

/** One adventurer in the full list: a direct hire, or why not. */
function listCard(c: RecruitCard, v: TempleView, a: TempleActions): HTMLElement {
  const r = v.recruit!;
  const card = el('div', `rc-card ${c.state}`);
  const face = el('span', 'rc-face');
  face.style.background = `url("${heroArt(artId(c, v), 'face')}") center / cover no-repeat, #3a2a4a`;
  face.setAttribute('aria-hidden', 'true');
  const words = el('div', 'rc-words');
  words.append(el('b', '', c.name), el('span', 'rc-cls', c.classLabel), el('div', 'rc-pas', `${c.passiveName}: ${c.passiveText}`));
  card.append(face, words);
  if (c.state === 'owned') { card.appendChild(el('span', 'rc-tag', 'In the company')); return card; }
  if (c.state === 'locked') { card.appendChild(el('span', 'rc-tag', c.lockText || 'Not met yet')); return card; }
  const id = `Recruit:${c.id}`;
  const cost = plural(r.costDirect, 'letter');
  const label = !c.canHire ? (c.hireWhy === 'not enough letters' ? `Direct hire: ${cost}` : c.hireWhy)
    : v.armed === id ? `Tap again: spend ${cost}` : `Direct hire: ${cost}`;
  const b = btn(`rc-btn${v.armed === id ? ' armed' : ''}`, () => { if (c.canHire) a.confirm(id, hired(c.name)); }, label);
  b.disabled = !c.canHire;
  card.appendChild(b);
  return card;
}

/** Recruitment: permits and Renown, the drawn candidates (or the button that draws them), and every adventurer. */
export function recruitRoom(v: TempleView, a: TempleActions): HTMLElement {
  const r = v.recruit;
  const wrap = el('div', 'rc-wrap');
  if (!r?.valid) return wrap;
  const head = el('div', 'rc-head');
  head.append(
    el('div', 'rc-stat', `Letters: ${r.permits}`),
    el('div', 'rc-stat', `Renown: ${r.renown} / ${r.renownNeed} to the next letter`),
    el('div', 'rc-stat', `Company: ${r.owned} of ${r.total} heroes`),
    el('div', 'rc-stat', r.slot4 ? `Party slots: ${r.slots} of ${r.maxSlots}` : `Party slots: ${r.slots} of ${r.maxSlots}. Clear Floor ${r.slotFloor} to open the fourth for good.`),
  );
  wrap.appendChild(head);
  if (!r.trainingDone) {
    wrap.appendChild(el('p', 'tp-empty', 'Recruitment opens once both Trainings are finished (or skipped). Your free recruit comes with it.'));
  } else if (r.offer.length > 0) {
    wrap.appendChild(el('p', 'tp-sub', 'Your candidates: choose one'));
    const offer = el('div', 'rm-offer');
    for (const c of r.offer) offer.appendChild(candidate(c, v, a));
    wrap.appendChild(offer);
  } else {
    const id = 'RecruitDraw';
    const b = btn(`rc-draw${v.armed === id ? ' armed' : ''}`, () => { if (r.canDraw) a.confirm(id, 'Three candidates have arrived. Choose one to hire.'); },
      r.canDraw ? (v.armed === id ? `Tap again: spend ${plural(r.costStandard, 'letter')}` : `Standard recruitment: ${plural(r.costStandard, 'letter')}`)
        : `Standard recruitment: ${r.drawWhy}`);
    b.disabled = !r.canDraw;
    wrap.appendChild(b);
  }
  wrap.appendChild(el('p', 'rc-help', `Expeditions earn Renown for rooms, Elites, floors and new depths; Renown becomes recruitment letters. A standard recruitment costs ${plural(r.costStandard, 'letter')} and shows three candidates: hire one and the others go back to the pool. A direct hire picks exactly who you want for ${plural(r.costDirect, 'letter')}.`));
  wrap.appendChild(el('p', 'tp-sub', 'All adventurers'));
  const all = el('div', 'rc-all');
  // Those who can be hired first, then the ones still to meet, then the company.
  const order: Record<RecruitCard['state'], number> = { available: 0, locked: 1, owned: 2 };
  for (const c of [...r.cards].sort((x, y) => order[x.state] - order[y.state])) all.appendChild(listCard(c, v, a));
  wrap.appendChild(all);
  return wrap;
}

function itemIcon(it: TempleItem): string {
  const l = it.label.toLowerCase();
  if (it.id.startsWith('Stat:')) return 'lock';
  if (it.id.startsWith('Vow:')) return it.locked ? 'lock' : 'flame';
  if (it.id.startsWith('Essence:')) return 'crystal';
  if (it.id.startsWith('Sanctum:')) return 'blessing';
  if (l.includes('weapon')) return 'sword';
  if (l.includes('armor') || l.includes('defense')) return 'shield';
  if (l.includes('health') || l.includes('heal')) return 'heart';
  if (l.includes('attack speed') || l.includes('speed')) return 'speed';
  if (l.includes('damage') || l.includes('crit')) return 'burst';
  if (l.includes('essence')) return 'crystal';
  if (l.includes('guild marks')) return 'faith';
  if (l.includes('spirit')) return 'blessing';
  return 'chest';
}

export function itemCard(it: TempleItem, buy: (id: string) => void): HTMLButtonElement {
  const unlock = it.maxLevel <= 1;
  const b = el('button', `tp-card${it.canBuy ? ' buy' : ''}${it.maxed ? ' max' : ''}${unlock ? ' unlock' : ''}${it.gained ? ' gained' : ''}${it.column === 5 || it.column === 6 ? ' long' : ''}`);
  b.type = 'button';
  const ic = el('span', 'ic');
  ic.appendChild(icon(itemIcon(it)));
  const cost = el('span', 'cost');
  if (it.action !== undefined) cost.textContent = it.action;
  else if (it.on !== undefined) cost.textContent = it.locked ? it.locked : it.on ? 'ON' : 'OFF';
  else if (it.gained) cost.textContent = `+${it.level}`;
  else if (it.maxed) cost.textContent = unlock ? 'Owned' : 'MAX';
  else cost.append(icon('faith'), formatCount(it.cost));
  b.title = `${it.label}: ${it.detail}`;   // the full text when the card cuts it short
  const side = el('span', 'side');
  side.append(el('span', 'lv', it.action !== undefined || unlock || it.gained ? '' : `Lv ${it.level}/${it.maxLevel}`), cost);
  if (it.on) b.classList.add('buy', 'on');
  b.append(ic, el('span', 'nm', it.label), el('span', 'ds', it.detail), side);
  if (it.canBuy) b.addEventListener('click', (ev) => { ev.stopPropagation(); buy(it.id); });
  else b.disabled = true;
  return b;
}

/** Scrolls the panel, and only the panel, to a section (scrollIntoView would also shift the page around it). */
function scrollToSection(section: HTMLElement): void {
  const scroller = section.closest('.tp-scroll');
  scroller?.scrollBy({ top: section.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12, behavior: 'smooth' });
}

/** The Training Yard: gear and sockets, the Sanctum upgrades and the Vows, with a row of buttons that jump to each. */
export function trainingYard(v: TempleView, a: TempleActions): HTMLElement {
  const t = v.snapshot;
  const box = el('div', 'rm-yard');
  const jump = el('div', 'rm-jump');
  box.appendChild(jump);
  const section = (name: string, parts: [string, number][]): void => {
    const grid = el('div', 'tp-grid');
    for (const [title, col] of parts) {
      const rows = t.items.filter((i) => i.column === col);
      if (rows.length === 0) continue;
      grid.appendChild(el('p', 'tp-sub', title));
      for (const it of rows) grid.appendChild(itemCard(it, a.buy));
    }
    if (grid.childElementCount === 0) return;
    jump.appendChild(btn('tp-amt', () => scrollToSection(grid), name));
    box.appendChild(grid);
  };
  section('Equipment', [['Equipment', 0], ['Sockets: a piece at its cap can open one; a Sigil in it works for that hero only', 5], ['Sigils: they gain ranks from rooms cleared while socketed', 6]]);
  section('Sanctum', [['Sanctum: spend Guild Marks on how expeditions begin', 2], ['Stat unlocks: unlocked stats grow with hero level', 1], ['Essences: Epic ones must be unlocked before they can be offered', 3]]);
  section('Vows', [[`Vows: a harder expedition pays more. ${t.vowSummary ?? ''} Vows apply to the next expedition.`, 4]]);
  return box;
}

function questCard(q: QuestView, action: string, run: () => void, enabled: boolean): HTMLElement {
  const card = el('div', 'rm-quest');
  const words = el('div', 't');
  words.append(el('b', '', q.name), el('div', '', q.text),
    el('small', '', `Reward: ${formatCount(q.faith)} Guild Marks and ${q.renown} Renown${q.done > 0 ? ` (done ${q.done === 1 ? 'once' : `${q.done} times`} before)` : ''}`));
  const b = btn('rc-btn', run, action);
  b.disabled = !enabled;
  card.append(words, b);
  return card;
}

/** The Quest Board: the requests taken on, and the ones on offer until the next expedition ends. */
export function questBoard(v: TempleView, a: TempleActions): HTMLElement {
  const q = v.quests;
  const box = el('div', 'rc-wrap');
  if (!q?.valid) {
    box.appendChild(el('p', 'tp-empty', 'The board opens once Training is finished (or skipped).'));
    return box;
  }
  box.appendChild(el('p', 'rc-help', 'Take a request before you set out. It counts on expeditions begun after you accept it, stays until you meet it or drop it, and new requests are posted after each expedition.'));
  box.appendChild(el('p', 'tp-sub', `Accepted (${q.accepted.length} of ${q.max})`));
  if (q.accepted.length === 0) box.appendChild(el('p', 'tp-empty', 'None yet.'));
  for (const x of q.accepted) box.appendChild(questCard(x, 'Drop', () => a.buy(`QuestDrop:${x.id}`), true));
  box.appendChild(el('p', 'tp-sub', 'On the board'));
  if (q.offer.length === 0) box.appendChild(el('p', 'tp-empty', 'Nothing more today. New requests are posted after your next expedition.'));
  const full = q.accepted.length >= q.max;
  for (const x of q.offer) box.appendChild(questCard(x, full ? 'Board full' : 'Accept', () => a.buy(`QuestAccept:${x.id}`), !full));
  return box;
}

/** The Archive's lower half: each dungeon's deepest floor and the past expeditions, newest first. */
export function archiveHistory(v: TempleView): HTMLElement {
  const box = el('div', 'rc-wrap');
  const h = v.archive;
  if (!h) return box;
  if (h.bests.length > 0) {
    box.appendChild(el('p', 'tp-sub', 'Deepest floor'));
    for (const b of h.bests) box.appendChild(el('div', 'tp-row', `${b.name}: Floor ${b.floor}`));
  }
  if (h.entries.length === 0) return box;
  box.appendChild(el('p', 'tp-sub', 'Past expeditions, newest first'));
  for (const e of h.entries) {
    const row = el('div', 'rm-past');
    row.appendChild(el('b', '', `${dungeonById(e.dungeon).name}: ${e.victory ? 'victory' : `ended on Floor ${e.floor}`}`));
    for (const up of e.rankUps) row.appendChild(el('div', '', up));
    if (e.requests.length > 0) row.appendChild(el('div', '', `Requests met: ${e.requests.join(', ')}`));
    box.appendChild(row);
  }
  return box;
}
