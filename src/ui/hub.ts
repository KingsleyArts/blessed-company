// The Guild Hall home, the Roster and the hero page (hub overhaul H1 and H2; reports/plans/guild-hub-design-dec22.md). Art is the
// existing hero art: the hall's own pictures and medals are placeholders drawn with CSS. DOM calls only.
import type { HeroSheet } from '../core/heroSheet';
import { heroWaiting, rankGains, sortRoster, waitingList, type HubTab, type RosterSort } from '../core/hubView';
import { kRanks } from '../core/rank';
import { kActiveSlots } from '../core/roster';
import { basicClassLabel, characterById } from '../core/characters';
import { formatCount } from '../core/uiText';
import { heroArtId } from '../game/heroMotion';
import { btn, el, icon } from './dom';
import type { TempleActions, TempleView } from './temple';

export const kHubCss = `
.gh-medal { display: inline-flex; align-items: center; justify-content: center; width: 1.7em; height: 1.7em; border-radius: 50%; flex: none;
  font-weight: 700; font-style: normal; border: 2px solid rgba(0, 0, 0, 0.45); background-image: linear-gradient(145deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0) 45%, rgba(0, 0, 0, 0.3)) !important;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.45), 0 1px 4px rgba(0, 0, 0, 0.6); }
.gh-medal.F { background-color: #9a9a9a; color: #1d1d1d; } .gh-medal.E { background-color: #b08150; color: #2a1a08; } .gh-medal.D { background-color: #c97b4a; color: #2a1208; }
.gh-medal.C { background-color: #d3d6da; color: #1d1d1d; } .gh-medal.B { background-color: #e6b93c; color: #3a2a04; } .gh-medal.A { background-color: #c0392b; color: #fff; }
.gh-medal.S { background-color: #f8f0d4; color: #5a4608; }
.gh-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 1.35em; height: 1.35em; padding: 0 0.25em; border-radius: 999px;
  background: #c0392b; color: #fff; font-size: 0.72em; font-weight: 700; font-style: normal; }
.tp-tab .gh-badge { margin-left: auto; }
.pt-slot .gh-medal { position: absolute; left: 0.2em; top: 0.2em; font-size: 0.75em; }
.pt-slot .gh-badge { position: absolute; right: 0.2em; top: 0.2em; }
.gh-home { display: flex; flex-direction: column; gap: clamp(8px, 1.6vh, 16px); font-size: clamp(12px, 2.3vh, 19px); }
.gh-say { margin: 0; color: #e7d6ae; font-style: italic; }
.gh-h { margin: 0; font-size: 0.9em; font-weight: 400; letter-spacing: 0.06em; color: #d9c9a6; border-bottom: 1px solid var(--gold-dim); padding-bottom: 2px; }
.gh-row, button.gh-row { display: flex; align-items: center; gap: 0.7em; text-align: left; width: 100%; box-sizing: border-box; font-size: 1em; color: #f3ecdf;
  padding: 0.5em 0.7em; background: rgba(0, 0, 0, 0.3); border: 1px solid var(--gold-dim); border-radius: 4px; }
button.gh-row { cursor: pointer; } button.gh-row:hover { border-color: #fbe3a0; filter: brightness(1.15); }
.gh-row svg { width: 1.4em; height: 1.4em; flex: none; } .gh-row .t { flex: 1; min-width: 0; } .gh-row small { display: block; color: #b8a98f; font-size: 0.82em; }
.gh-sites { display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(150px, 14vw, 230px), 1fr)); gap: 0.5em; }
.gh-site { display: flex; flex-direction: column; gap: 0.15em; text-align: left; cursor: pointer; font-size: 1em; color: #f3ecdf; padding: 0.4em 0.6em;
  background: rgba(0, 0, 0, 0.3); border: 1px solid var(--gold-dim); border-radius: 4px; }
.gh-site small { color: #b8a98f; font-size: 0.78em; }
.gh-site:hover:not(:disabled) { border-color: #fbe3a0; }
.gh-site.on { color: #2b1838; background: linear-gradient(180deg, #fbf1d8, #e7d2a6); border-color: var(--gold); } .gh-site.on small { color: #5a4232; }
.gh-site:disabled { opacity: 0.5; cursor: default; border-style: dashed; }
.gh-faces { display: flex; flex-wrap: wrap; gap: 0.7em; }
.gh-face, .gh-tile { position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.25em; color: #f3ecdf; cursor: pointer;
  background: rgba(64, 44, 74, 0.7); border: 1px solid var(--gold-dim); border-radius: 4px; padding: 0.5em 0.3em 0.4em; font-size: 1em; }
.gh-face { width: 6.5em; }
.gh-face:hover, .gh-tile:hover { border-color: #fbe3a0; }
.gh-face .hr-tok, .gh-tile .hr-tok { width: 74%; }
.gh-face .gh-medal, .gh-tile .gh-medal { position: absolute; left: 0.3em; top: 0.3em; font-size: 0.8em; }
.gh-face .gh-badge, .gh-tile .gh-badge { position: absolute; right: 0.3em; top: 0.3em; }
.gh-tile small { color: #b8a98f; font-size: 0.78em; }
.gh-tile.locked .hr-tok { filter: grayscale(1) brightness(0.55); }
.gh-roster { display: flex; flex-direction: column; gap: 0.7em; font-size: clamp(12px, 2.3vh, 19px); }
.gh-sort { display: flex; gap: 6px; justify-content: flex-end; align-items: center; color: #d9c9a6; font-size: 0.85em; }
.gh-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(clamp(90px, 9vw, 150px), 1fr)); gap: 0.6em; }
.gh-head { display: flex; align-items: center; gap: 0.6em; }
.gh-head .gh-medal { font-size: 1.5em; }
.gh-head .t { flex: 1; min-width: 0; }
.gh-back { cursor: pointer; font-size: 0.8em; color: #f3ecdf; background: rgba(50, 28, 70, 0.9); border: 1px solid var(--gold-dim); border-radius: 3px; padding: 0.25em 0.7em; }
.gh-tabs { display: flex; flex-wrap: wrap; gap: 4px; margin: 0.4em 0; }
.gh-tab { cursor: pointer; font-size: 0.85em; color: #f3ecdf; background: rgba(44, 22, 64, 0.9); border: 1px solid var(--gold-dim); border-radius: 3px; padding: 0.3em 0.8em; }
.gh-tab.on { color: #2b1838; background: linear-gradient(180deg, #fbf1d8, #e7d2a6); border-color: var(--gold); }
.gh-state { font-size: 0.75em; border-radius: 999px; padding: 0.1em 0.7em; white-space: nowrap; border: 1px solid var(--gold-dim); }
.gh-state.done { color: #cdeeb8; border-color: #6c9a54; } .gh-state.open { color: #2a1608; background: #ecc672; } .gh-state.locked { color: #9a9086; }
.gh-rank { display: flex; align-items: center; gap: 0.6em; font-size: 0.82em; padding: 0.2em 0; }
.gh-rank.later { opacity: 0.55; } .gh-rank.now { color: #fbf3df; font-weight: 700; }
.gh-line { display: flex; align-items: center; gap: 0.5em; font-size: 0.85em; padding: 0.3em 0.5em; border: 1px solid var(--gold-dim); border-radius: 3px; background: rgba(0, 0, 0, 0.3); }
.gh-line.off { opacity: 0.55; border-style: dashed; }
.gh-line .t { flex: 1; min-width: 0; } .gh-line small { display: block; color: #b8a98f; }
.gh-mini { cursor: pointer; font-size: 0.85em; color: #f3ecdf; background: rgba(50, 28, 70, 0.9); border: 1px solid var(--gold-dim); border-radius: 3px; padding: 0.15em 0.6em; }
.gh-mini:disabled { opacity: 0.35; cursor: default; }
.gh-equip { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; }
`;

export const heroArt = (art: string, part: 'face' | 'art'): string => `${import.meta.env.BASE_URL}assets/heroes/${art.toLowerCase()}_${part}.webp`;
const kHeroTint: Record<string, string> = {
  Warrior: '#b8443c', Mage: '#4a62c9', Assassin: '#3f9a5c', Priest: '#c9ad3e', Barbarian: '#c0702e', Summoner: '#8a4fc0',
};
const kStatIcon: Record<string, string> = {
  Health: 'heart', Damage: 'sword', AttackSpeed: 'speed', DefensePct: 'shield', CritChance: 'burst', CritFactor: 'flame',
};
const kSorts: [RosterSort, string][] = [['rank', 'Rank'], ['level', 'Level'], ['class', 'Class']];
const kTabNames: [HubTab, string][] = [['overview', 'Overview'], ['skills', 'Skills'], ['behaviors', 'Behaviors'], ['equipment', 'Equipment'], ['profile', 'Profile']];

export const medal = (rank: string): HTMLElement => {
  const m = el('span', `gh-medal ${rank}`, rank);
  m.title = `Guild rank ${rank}`;
  return m;
};

function token(h: HeroSheet): HTMLElement {
  const t = el('span', 'hr-tok');
  t.style.background = `url("${heroArt(heroArtId(h.className, h.promotion.chosen), 'face')}") center / cover no-repeat, ${kHeroTint[h.className] ?? '#777'}`;
  t.setAttribute('aria-hidden', 'true');
  return t;
}

function xpBar(h: HeroSheet): HTMLElement {
  const bar = el('div', 'hr-xpbar');
  const fill = el('div', 'hr-xpfill');
  fill.style.width = `${h.xp.capped ? 100 : Math.max(0, Math.min(100, (h.xp.have / Math.max(1, h.xp.need)) * 100))}%`;
  bar.appendChild(fill);
  return bar;
}

/** How many hero choices the home page lists. */
const kShown = 3;
export const lettersOf = (v: TempleView): number => (v.recruit?.valid ? v.recruit.permits : 0);
export const offeredOf = (v: TempleView): number => (v.recruit?.valid ? v.recruit.offer.length : 0);
const xpText = (h: HeroSheet): string => (!h.xp.capped ? `Level ${h.level}: ${h.xp.have} / ${h.xp.need} XP`
  : h.promotion.paths.length > 0 && h.promotion.chosen === '' ? `Level ${h.level}: ready for promotion` : `Level ${h.level} (max)`);
const classLine = (h: HeroSheet): string => {
  const base = basicClassLabel(h.basicClass) || h.role;
  const adv = h.promotion.paths.find((p) => p.id === h.promotion.chosen);
  return adv ? `${adv.name} (${base})` : base;
};

/** A hero's face with its rank and, when something waits for it, a badge. */
function face(h: HeroSheet, a: TempleActions, cls: 'gh-face' | 'gh-tile'): HTMLButtonElement {
  const b = btn(`${cls}${h.owned ? '' : ' locked'}`, () => a.openHero(h.className), medal(h.rank), token(h), el('span', 'nm', h.label));
  if (cls === 'gh-tile') b.appendChild(el('small', '', h.owned ? `${classLine(h)}, level ${h.level}` : h.note));
  if (heroWaiting(h).length > 0) b.appendChild(el('span', 'gh-badge', '!'));
  return b;
}

/** The Guild Hall home: what is waiting, the party, and the last expedition. Begin Expedition stays below the panel. */
export function homeBody(v: TempleView, a: TempleActions): HTMLElement {
  const box = el('div', 'gh-home');
  box.appendChild(el('p', 'gh-say', 'Welcome back to the guild. Here is what needs you.'));
  box.appendChild(el('h3', 'gh-h', 'Waiting for you'));
  const waiting = waitingList(v.heroes, v.party, lettersOf(v), offeredOf(v));
  if (waiting.length === 0) box.appendChild(el('div', 'gh-row', 'Nothing is waiting. Take your party on an expedition.'));
  // Kept short so the party stays in view: the first few choices, always the letters, and the rest behind the Roster.
  const heroes = waiting.filter((w) => w.kind !== 'letter'), shown = [...heroes.slice(0, kShown), ...waiting.filter((w) => w.kind === 'letter')];
  for (const w of shown) {
    const words = el('span', 't', w.text);
    words.appendChild(el('small', '', w.detail));
    box.appendChild(btn('gh-row', () => (w.kind === 'letter' ? a.tab('recruit') : a.openHero(w.hero, w.tab)), el('span', 'gh-badge', '!'), words));
  }
  if (heroes.length > kShown) box.appendChild(btn('gh-row', () => a.tab('roster'), el('span', 't', `${heroes.length - kShown} more waiting: see the Roster`)));
  const q = v.quests;
  if (q?.valid) {
    box.appendChild(el('h3', 'gh-h', 'Quest Board'));
    const words = el('span', 't', q.accepted.length > 0 ? `${q.accepted.length} of ${q.max} requests accepted` : q.offer.length > 0 ? `${q.offer.length} new requests posted` : 'No requests to take right now');
    if (q.accepted.length > 0) words.appendChild(el('small', '', q.accepted.map((x) => x.text).join(' ')));
    box.appendChild(btn('gh-row', () => a.tab('quests'), icon('flame'), words));
  }
  box.appendChild(el('h3', 'gh-h', 'Your party'));
  const faces = el('div', 'gh-faces');
  for (const id of v.party.slice(0, v.recruit?.valid ? v.recruit.maxSlots : kActiveSlots)) {
    const h = v.heroes.find((x) => x.className === id);
    if (h) faces.appendChild(face(h, a, 'gh-face'));
  }
  box.appendChild(faces);
  box.appendChild(btn('gh-row', () => a.tab('roster'), icon('heroes'), el('span', 't', 'Change the party or look after your adventurers')));
  if (v.dungeons && v.recruit?.valid === true && v.recruit.trainingStage === 0) {   // Training is always in the first dungeon
    box.appendChild(el('h3', 'gh-h', 'Next expedition'));
    const sites = el('div', 'gh-sites');
    for (const d of v.dungeons) {
      const b = btn(`gh-site${d.picked ? ' on' : ''}`, () => a.buy(`Dungeon:${d.id}`), el('b', '', d.name),
        el('small', '', !d.open ? `Beat ${d.needs} to open` : `${d.won ? 'Beaten' : d.best > 0 ? `Best floor ${d.best} of ${d.floors}` : 'Not tried yet'}. XP up to level ${d.xpLevelLimit}`));
      b.disabled = !d.open;
      b.setAttribute('aria-pressed', String(d.picked));
      sites.appendChild(b);
    }
    box.appendChild(sites);
  }
  if (v.report) {
    box.appendChild(el('h3', 'gh-h', 'Last expedition'));
    box.appendChild(btn('gh-row', () => a.tab('report'), icon('report'), el('span', 't', v.report.victory ? 'Victory. Read the report.' : 'The run ended. Read the report.')));
  }
  return box;
}

/** The roster: every hero, the ones in the company first, in the chosen order. No rarity. */
export function rosterBody(v: TempleView, a: TempleActions): HTMLElement {
  const box = el('div', 'gh-roster');
  const bar = el('div', 'gh-sort');
  const owned = v.heroes.filter((h) => h.owned).length;
  bar.appendChild(el('span', '', `${owned} of ${v.heroes.length} in the company. Sort by`));
  for (const [id, label] of kSorts) bar.appendChild(btn(`tp-amt${v.rosterSort === id ? ' on' : ''}`, () => a.sortRoster(id), label));
  box.appendChild(bar);
  const grid = el('div', 'gh-grid');
  for (const h of sortRoster(v.heroes, v.rosterSort)) grid.appendChild(face(h, a, 'gh-tile'));
  box.appendChild(grid);
  return box;
}

/** Add to the party, remove, or hire. */
function partyButton(v: TempleView, a: TempleActions, h: HeroSheet): HTMLButtonElement {
  const inParty = v.party.includes(h.className);
  const training = v.recruit?.valid === true && v.recruit.trainingStage === 1;
  const slots = v.recruit?.valid ? v.recruit.slots : kActiveSlots;
  const permits = (n: number): string => `${n} letter${n === 1 ? '' : 's'}`;
  let label = 'Add to Party';
  let ok = true;
  if (!h.owned) { label = h.note; ok = false; }
  else if (training) { label = 'Training party is fixed'; ok = false; }
  else if (inParty) label = 'Remove from Party';
  else if (v.party.length >= slots) { label = `Party is full (${slots} slots)`; ok = false; }
  const recruitable = !h.owned && (h.recruitCost ?? 0) > 0;   // a company recruit not hired yet: a direct hire for permits
  const hireId = `Recruit:${h.className}`;
  if (recruitable) {
    ok = !!h.canRecruit;
    label = !ok ? `Hire: ${permits(h.recruitCost!)} (Recruitment)` : v.armed === hireId ? `Tap again: spend ${permits(h.recruitCost!)}` : `Direct hire: ${permits(h.recruitCost!)}`;
  }
  const act = btn(`hr-act${inParty ? ' rem' : ''}`, () => { if (!ok) return; if (recruitable) a.confirm(hireId, `${h.label} joined the company!`); else a.toggleHero(h.className); }, label);
  act.disabled = !ok;
  return act;
}

type State = 'done' | 'open' | 'locked';
/** One of the four rows every hero has: what it is, where it stands, and a way to it. */
function road(name: string, words: string, state: State, stateText: string, go?: () => void): HTMLElement {
  const t = el('span', 't', name);
  t.appendChild(el('small', '', words));
  const chip = el('span', `gh-state ${state}`, stateText);
  return go ? btn('gh-row', go, t, chip) : (() => { const r = el('div', 'gh-row'); r.append(t, chip); return r; })();
}

function overview(v: TempleView, a: TempleActions, h: HeroSheet, card: HTMLElement): void {
  const pr = h.promotion, sg = h.signatures, bh = h.behaviors;
  const chosen = pr.paths.find((p) => p.id === pr.chosen);
  const sig = sg.options.find((s) => s.id === sg.chosen);
  if (pr.paths.length > 0) {
    card.appendChild(road('Class', chosen ? chosen.name : `Advanced class at level ${pr.atLevel} (B rank)`,
      chosen ? 'done' : pr.canPromote ? 'open' : 'locked', chosen ? 'Done' : pr.canPromote ? 'Open now' : 'Locked'));
    card.appendChild(road('Signature', sig ? sig.name : chosen ? `At level ${sg.atLevel} (A rank)` : 'Needs an advanced class and A rank',
      sig ? 'done' : sg.options.length > 0 ? 'open' : 'locked', sig ? 'Done' : sg.options.length > 0 ? 'Open now' : 'Locked', () => a.heroTab('skills')));
    card.appendChild(road('Mastery', 'Upgrades the signature at S rank. Not in the game yet.', 'locked', 'Locked'));
  }
  if (bh.slots > 0) card.appendChild(road('Behaviors', `${bh.slots} slot${bh.slots === 1 ? '' : 's'}`,
    bh.pending > 0 && bh.options.length > 0 ? 'open' : 'done', bh.pending > 0 && bh.options.length > 0 ? 'Open now' : 'Done', () => a.heroTab('behaviors')));
  if (chosen) card.appendChild(el('div', 'hr-cap', `${chosen.name}: ${chosen.blurb}`));
  if (pr.paths.length > 0 && !chosen) {
    card.appendChild(el('h4', '', 'Promotion'));
    card.appendChild(el('div', 'hr-cap', h.level >= pr.atLevel
      ? `Choose an advanced class${pr.fee > 0 ? ` for ${formatCount(pr.fee)} Guild Marks` : ''}. The choice is for good. This hero earns no more XP until promoted.`
      : `At level ${pr.atLevel} (B rank)${pr.fee > 0 ? `, for ${formatCount(pr.fee)} Guild Marks,` : ''} this hero can become one of these. The choice is for good.`));
    const box = el('div', 'hr-promo');
    for (const p of pr.paths) {
      const b = btn(`hr-br${pr.canPromote ? '' : ' locked'}`, () => { if (pr.canPromote) a.buy(`Promote:${h.className}:${p.id}`); }, el('b', '', p.name), ` ${p.blurb}`);
      b.disabled = !pr.canPromote;
      box.appendChild(b);
    }
    card.appendChild(box);
  }
  card.appendChild(el('h4', '', 'Stats'));
  for (const s of h.stats) {
    const row = el('div', `hr-stat${s.locked ? ' locked' : ''}`);
    row.append(icon(kStatIcon[s.key] ?? 'blessing'), el('span', '', s.label), el('span', 'v', s.value));
    card.appendChild(row);
  }
  card.appendChild(el('h4', '', 'Guild rank'));
  for (const r of kRanks) {
    const line = el('div', `gh-rank${r.id === h.rank ? ' now' : h.level < r.minLevel ? ' later' : ''}`);
    line.append(medal(r.id), el('span', '', `Level ${r.minLevel}: ${rankGains(r).join(', ') || 'no new unlocks'}`));
    card.appendChild(line);
  }
  card.appendChild(partyButton(v, a, h));
}

function skills(a: TempleActions, h: HeroSheet, card: HTMLElement): void {
  for (const sk of h.skills) {
    const row = el('div', 'hr-skill');
    const top = el('div');
    top.append(el('b', '', sk.name), el('span', 'k', sk.kind === 'attack' ? 'Attack' : sk.kind === 'passive' ? 'Passive' : 'Ability'));
    row.append(top, el('div', '', sk.text));
    card.appendChild(row);
  }
  const sg = h.signatures;
  if (h.promotion.paths.length === 0) return;
  card.appendChild(el('h4', '', 'Signature'));
  if (sg.options.length === 0) {
    card.appendChild(el('div', 'hr-cap', h.promotion.chosen === '' ? `An advanced class and A rank (level ${sg.atLevel}) open a signature ability.`
      : h.level >= sg.atLevel ? 'No signature abilities for this class yet.' : `At level ${sg.atLevel} (A rank) this hero can choose a signature ability.`));
    return;
  }
  card.appendChild(el('div', 'hr-cap', 'One signature ability. It fires on its own and takes no behavior slot; you can change it between fights.'));
  const box = el('div', 'hr-promo');
  for (const s of sg.options) box.appendChild(btn(`hr-br${s.id === sg.chosen ? ' chosen' : ''}`, () => a.buy(`Signature:${h.className}:${s.id === sg.chosen ? '' : s.id}`), el('b', '', s.name), ` ${s.text}${s.behavior ? ' Adds a behavior on the Behaviors tab.' : ''}`));
  card.appendChild(box);
}

function behaviors(a: TempleActions, h: HeroSheet, card: HTMLElement): void {
  const bh = h.behaviors;
  if (bh.slots === 0) { card.appendChild(el('div', 'hr-cap', 'Behaviors are not in use.')); return; }
  if (!h.owned) { card.appendChild(el('div', 'hr-cap', 'Recruit this hero to set its behaviors.')); return; }
  card.appendChild(el('div', 'hr-cap', `${bh.slots} slot${bh.slots === 1 ? '' : 's'}: the behaviors at the top are in use, the first one first. Anything under Default is not used.`));
  bh.rows.forEach((r, i) => {
    const line = el('div', `gh-line${r.on ? '' : ' off'}`);
    const t = el('span', 't', r.name);
    t.appendChild(el('small', '', r.text));
    const move = (by: -1 | 1, label: string, ok: boolean): HTMLButtonElement => {
      const b = btn('gh-mini', () => a.moveBehavior(h.className, r.id, by), label);
      b.disabled = !ok;
      b.setAttribute('aria-label', `Move ${r.name} ${by < 0 ? 'up' : 'down'}`);
      return b;
    };
    line.append(t, move(-1, '▲', i > 0), move(1, '▼', i < bh.rows.length - 1));
    if (r.learned) line.appendChild(btn('gh-mini', () => a.forget(h.className, r.id), 'Forget'));
    card.appendChild(line);
  });
  if (bh.pending > 0 && bh.options.length > 0) {
    card.appendChild(el('h4', '', `Learn a behavior (${bh.pending} open)`));
    const box = el('div', 'hr-promo');
    for (const o of bh.options) box.appendChild(btn('hr-br', () => a.learn(h.className, o.id), el('b', '', o.name), ` ${o.text}`));
    card.appendChild(box);
  }
}

function profile(h: HeroSheet, card: HTMLElement): void {
  const c = characterById(h.className);
  const rows: [string, string][] = [['Class', classLine(h)], ['Role', h.role], ['Guild rank', `${h.rank} (level ${h.level})`], ['In the company', h.owned ? 'Yes' : h.note]];
  if (c) rows.splice(1, 0, ['Gender', c.Gender]);
  for (const [k, val] of rows) {
    const row = el('div', 'hr-stat');
    row.append(icon('hero'), el('span', '', k), el('span', 'v', val));
    card.appendChild(row);
  }
}

/** One hero: the large art, then the name, rank and the page's tabs. `items` are this hero's equipment cards. */
export function heroPage(v: TempleView, a: TempleActions, h: HeroSheet, items: HTMLElement[]): HTMLElement {
  const wrap = el('div', 'hr-wrap');
  const art = el('div', 'hr-art');
  const fig = el('img', 'fig');
  fig.src = heroArt(heroArtId(h.className, h.promotion.chosen), 'art');
  fig.alt = h.label;
  fig.draggable = false;
  art.append(fig);
  if (!h.owned) art.classList.add('locked');

  const card = el('div', 'hr-box hr-card');
  const head = el('div', 'gh-head');
  const name = el('div', 't');
  name.append(el('h2', '', h.label), el('div', 'hr-role', classLine(h)), el('div', 'hr-xp', xpText(h)), xpBar(h));
  head.append(medal(h.rank), name, btn('gh-back', a.closeHero, 'All heroes'));
  card.appendChild(head);
  const tabs = el('div', 'gh-tabs');
  for (const [id, label] of kTabNames) tabs.appendChild(btn(`gh-tab${v.heroTab === id ? ' on' : ''}`, () => a.heroTab(id), label));
  card.appendChild(tabs);
  if (v.heroTab === 'overview') overview(v, a, h, card);
  else if (v.heroTab === 'skills') skills(a, h, card);
  else if (v.heroTab === 'behaviors') behaviors(a, h, card);
  else if (v.heroTab === 'profile') profile(h, card);
  else {
    if (items.length === 0) card.appendChild(el('div', 'hr-cap', 'No equipment for this hero yet.'));
    else { const grid = el('div', 'gh-equip'); grid.append(...items); card.appendChild(grid); }
  }
  wrap.append(art, card);
  return wrap;
}
