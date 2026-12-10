// The Training coach (Dec 9): a small DOM panel at the bottom of the room view while the Training expedition runs. It shows the room's
// tip for the moment (placing, fighting, choosing a door) and, after a lost fight, why it was lost with a Try Again button.
// Built with DOM calls only, never innerHTML with game text.
import type { TutorialView } from '../core/runManager';
import type { Area } from './overlay';

const kCss = `
.cv-box { position: fixed; z-index: 7; box-sizing: border-box; pointer-events: none; display: flex; justify-content: center; }
.cv-card { pointer-events: auto; max-width: min(640px, 100%); padding: 0.55em 0.9em; color: #f4efe4; font-family: Georgia, "Times New Roman", serif;
  font-size: clamp(12px, 2.2vh, 18px); line-height: 1.3; background: rgba(28, 14, 44, 0.93); border: 1.5px solid #e8c877; border-radius: 5px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5); }
.cv-card.failed { border-color: #ff9a88; background: rgba(54, 14, 20, 0.95); }
.cv-head { display: flex; justify-content: space-between; gap: 1em; color: #e8c877; font-style: italic; margin-bottom: 0.2em; }
.cv-head button { font: inherit; font-style: normal; font-size: 0.85em; color: #d6cbbd; background: none; border: 0; cursor: pointer; padding: 0; }
.cv-retry { display: block; margin: 0.5em auto 0; font: inherit; font-size: 1.1em; padding: 0.3em 1.2em; cursor: pointer; color: #2a1608;
  background: linear-gradient(180deg, #f6dc94, #d9ae4f); border: 1px solid #fbe3a0; border-radius: 3px; touch-action: manipulation; }
`;

export class CoachView {
  private box: HTMLDivElement | undefined;
  private shownKey = '';
  /** Tips the player hid with "Hide" (a failure is always shown). */
  private hidden = new Set<string>();

  constructor(private readonly root: HTMLElement, private readonly retry: () => void) {
    const s = document.createElement('style');
    s.textContent = kCss;
    document.head.appendChild(s);
  }

  /** Called every frame: shows, updates or hides the panel. Nothing is rebuilt unless the tip changed. */
  sync(v: TutorialView | undefined, blocked: boolean, area: Area): void {
    const key = v ? `${v.room}|${v.phase}|${v.text}` : '';
    if (!v || blocked || (v.phase !== 'failed' && this.hidden.has(key))) { this.drop(); return; }
    if (!this.box) {
      this.box = document.createElement('div');
      this.box.className = 'cv-box';
      this.root.appendChild(this.box);
    }
    const b = this.box;
    b.style.left = `${area.x + 8}px`;
    b.style.width = `${Math.max(0, area.w - 16)}px`;
    b.style.bottom = `${Math.max(8, window.innerHeight - (area.y + area.h) + 8)}px`;
    if (key === this.shownKey) return;
    this.shownKey = key;
    b.replaceChildren();
    const card = document.createElement('div');
    card.className = `cv-card${v.phase === 'failed' ? ' failed' : ''}`;
    const head = document.createElement('div');
    head.className = 'cv-head';
    const title = document.createElement('span');
    title.textContent = v.phase === 'failed' ? `${v.stage === 2 ? 'Training 2' : 'Training'} ${v.room}/${v.rooms}: the party fell` : `${v.stage === 2 ? 'Training 2' : 'Training'} ${v.room}/${v.rooms}: ${v.title}`;
    head.appendChild(title);
    if (v.phase !== 'failed') {
      const hide = document.createElement('button');
      hide.type = 'button';
      hide.textContent = 'Hide';
      hide.addEventListener('click', (ev) => { ev.stopPropagation(); this.hidden.add(key); this.drop(); });
      head.appendChild(hide);
    }
    const text = document.createElement('div');
    text.textContent = v.text;
    card.append(head, text);
    if (v.phase === 'failed') {
      const r = document.createElement('button');
      r.type = 'button';
      r.className = 'cv-retry';
      r.textContent = 'Try Again';
      r.addEventListener('click', (ev) => { ev.stopPropagation(); this.retry(); });
      card.appendChild(r);
    }
    b.appendChild(card);
  }

  private drop(): void {
    this.box?.remove();
    this.box = undefined;
    this.shownKey = '';
  }
}
