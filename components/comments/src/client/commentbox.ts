// Comments where the text is (docs/decisions/0082-annotations.md, "Comments
// where the text is"): a card that opens just below a passage, to write a
// comment on it, or to read its thread, reply, and edit or delete your own.
// A popover of the window's (0417): the shell places it below its passage and
// keeps it there as the document scrolls, gives it focus, keeps one open at a
// time, and draws it as a sheet on a phone's width.
//
// A click elsewhere closes it, unless something is typed in it and not yet
// saved (that stays until saved, or Esc). Esc closes it, wherever the focus is. Enter saves,
// Shift+Enter is a new line.
import type { FeatureWindow, WindowClosing } from '@kuraa-writer/page-kit';
import type { ScreenBox } from '@kuraa-writer/annotations/contract';

export interface CardOptions {
  testid: string;
  /** What it is, said to a screen reader. */
  label: string;
  /** Where its passage is on screen now (it opens below it), or null where it cannot be said (it stays where it was). */
  at(): ScreenBox | null;
  /** Its contents: drawn into it, and again whenever asked. */
  draw(card: HTMLElement): void;
  /** Whether something typed in it is not yet saved: a click elsewhere then leaves it open. */
  holding(): boolean;
  /** What opened it (a mark in the margin): a click there is not a click elsewhere (it opens or closes it itself). */
  owner?(): Element | null;
  /** Closed: by a click elsewhere, or another opened (`away`), by Esc (`escape`), or by what it did (`done`). */
  closed(how: Closing): void;
}

export type Closing = 'away' | 'escape' | 'done';

export interface Card {
  close(how?: Closing): void;
  /** Draw its contents again (what it shows changed), keeping the focus in the box it was in. */
  redraw(): void;
  /** Put it again below its passage (the text moved). */
  move(): void;
  element: HTMLElement;
}

/** How the window's closing reads for a card: another opened in its place is as a click elsewhere. */
const closing = (how: WindowClosing): Closing => (how === 'replaced' ? 'away' : how);

/** Open a card, as a popover of the window's. */
export function openCard(win: FeatureWindow, o: CardOptions): Card {
  const pop = win.popover(() => o.at(), (card) => {
    o.draw(card);
    // Told at once, as the card was: what it closed for done before anything else is opened.
    return (how) => o.closed(closing(how));
  }, {
    label: o.label,
    testid: o.testid,
    className: 'annotations-box comments-card',
    // Its box to write in, where it has one, takes focus (`data-autofocus`); else it is left in the text.
    focus: false,
    holding: () => o.holding(),
    ...(o.owner ? { owner: () => o.owner!() } : {}),
  });
  const card = pop.element;
  const redraw = () => {
    if (!pop.open()) return;
    // The focus kept in it: in the box it was in, or (that gone: an edit saved, say) the one it opens with.
    const active = document.activeElement;
    const inside = active instanceof HTMLElement && card.contains(active);
    const had = inside && active instanceof HTMLTextAreaElement ? active.dataset.testid : null;
    card.replaceChildren();
    o.draw(card);
    pop.move();
    if (inside) {
      const box = (had && card.querySelector<HTMLTextAreaElement>(`textarea[data-testid="${had}"]`)) || card.querySelector<HTMLTextAreaElement>('textarea[data-autofocus]');
      if (box) {
        box.focus();
        box.setSelectionRange(box.value.length, box.value.length);
      } else card.focus();
    }
  };
  return { close: (how = 'done') => pop.close(how), redraw, move: () => pop.move(), element: card };
}

export interface ComposerOptions {
  testid: string;
  placeholder: string;
  /** What it starts with (a draft kept, or what is being edited). */
  initial?: string;
  /** Its button's name. */
  action: string;
  /** Focused as it opens. */
  autofocus?: boolean;
  /** What is typed, as it is typed (to keep a draft). */
  input?(text: string): void;
  save(text: string): void;
  cancel?(): void;
}

/** A box to write in, growing as it is written in: Enter saves, Shift+Enter is a new line. */
export function composer(o: ComposerOptions): HTMLElement {
  const box = document.createElement('textarea');
  box.dataset.testid = o.testid;
  if (o.autofocus) box.dataset.autofocus = '';
  box.placeholder = o.placeholder;
  box.rows = 1;
  box.value = o.initial ?? '';
  const grow = () => {
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight + 2, 220)}px`;
  };
  const go = () => {
    const text = box.value.trim();
    if (text) o.save(text);
  };
  box.addEventListener('input', () => {
    grow();
    o.input?.(box.value);
    send.disabled = !box.value.trim();
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      go();
    }
  });
  const send = document.createElement('button');
  send.type = 'button';
  send.className = 'comments-card-send';
  send.textContent = o.action;
  send.dataset.testid = `${o.testid}-save`;
  send.disabled = !box.value.trim();
  send.addEventListener('click', go);
  // Pressed, the focus left in the box (0902): in WebKit (the desktop app) a button pressed takes none, the box's going
  // to the document around it, and a new comment's Cancel was never clicked: the box stayed.
  const keepFocus = (e: MouseEvent) => e.preventDefault();
  send.addEventListener('mousedown', keepFocus);
  const row = document.createElement('div');
  row.className = 'comments-card-actions';
  const hint = document.createElement('span');
  hint.className = 'comments-card-hint';
  hint.textContent = '↵ to save · ⇧↵ new line';
  row.append(hint);
  if (o.cancel) {
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'comments-card-link';
    cancel.textContent = 'Cancel';
    cancel.dataset.testid = `${o.testid}-cancel`;
    cancel.addEventListener('mousedown', keepFocus);
    cancel.addEventListener('click', () => o.cancel!());
    row.append(cancel);
  }
  row.append(send);
  const wrap = document.createElement('div');
  wrap.className = 'comments-card-composer';
  wrap.append(box, row);
  queueMicrotask(grow);
  return wrap;
}
