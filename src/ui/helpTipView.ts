// The first-run tip box (GDD "How-to-play help"): a small dismissible DOM card. It never covers the screen or pauses the game: during a
// run it sits at the bottom of the right column (clear of the Essence pick, the miracle buttons and the portraits); on the party
// screen it sits at the top right, under the header. Which tip shows is decided by core/helpTips.ts.
import { kTips, type TipContext, type TipId, type TipTracker } from '../core/helpTips';

const kCss = `
.bc-tip { position: fixed; z-index: 20; box-sizing: border-box; max-height: 60vh; overflow: auto; padding: 8px 10px; border-radius: 4px;
  background: #241338; border: 2px solid #ffe08a; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.7); color: #f4efe4;
  font-family: system-ui, "Segoe UI", Roboto, Arial, sans-serif; font-size: clamp(11px, 1.9vh, 18px); line-height: 1.25; }
.bc-tip.run { right: 1vw; bottom: 1.5vh; width: 27.5vw; }
.bc-tip.heroes { right: max(12px, env(safe-area-inset-right)); top: calc(clamp(54px, 17vh, 170px) + 8px); width: min(320px, 40vw); }
.bc-tip b { display: block; color: #ffe7a8; margin-bottom: 3px; }
.bc-tip button { display: block; margin: 6px 0 0 auto; font: inherit; color: #2a1608; background: #ecc672; border: 1px solid #fbe3a0;
  border-radius: 3px; padding: 4px 14px; cursor: pointer; touch-action: manipulation; }
`;

export class HelpTipView {
  private node: HTMLElement | undefined;
  private shown = '';

  constructor(private readonly root: HTMLElement, private readonly tracker: TipTracker, private readonly onDismiss: (ids: TipId[]) => void) {
    const s = document.createElement('style');
    s.textContent = kCss;
    document.head.appendChild(s);
  }

  /** Called every frame: the box is rebuilt only when the tip or the screen changes. */
  sync(context: TipContext): void {
    const id = this.tracker.current(context);
    const key = id ? `${id}:${context.screen}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.node?.remove();
    this.node = undefined;
    if (!id) return;
    const box = document.createElement('div');
    box.className = `bc-tip ${context.screen}`;
    box.setAttribute('role', 'note');
    const title = document.createElement('b');
    title.textContent = kTips[id].title;
    const text = document.createElement('div');
    text.textContent = kTips[id].text;
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = 'Got it';
    ok.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.tracker.dismiss(id);
      this.onDismiss(this.tracker.dismissedIds());
    });
    box.append(title, text, ok);
    this.root.appendChild(box);
    this.node = box;
  }
}
