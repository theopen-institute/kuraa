// Inline comments (docs/decisions/0133-inline-comments.md): a comment's thread
// shown in the text itself, after its passage's block, as a conversation
// everyone reading the document sees there: each message with who wrote it (a
// colour of their own, the same wherever they write), when, and a box to reply
// in at its foot. Set apart from the text it sits in: another face, smaller,
// on a tint of its own with a rail down its side, never taken for the document.
//
// Drawn with the DOM alone. One element per thread, kept while the thread is
// (the editor's widget gives the same element back each time it draws), and
// drawn again only where what it shows changed, the focus and what is typed
// kept, so a reply arriving does not take a reply being written away.
import { browserStorage } from '@kuraa-writer/page-kit';
import { composer } from './commentbox.js';
import { lineIcon } from '@kuraa-writer/annotations/contract';
import { COMMENT_ICON } from './icons.js';
import { written } from './written.js';

export interface Message {
  id: string;
  person: string;
  /** Their colour (their cursor's, 0129), as #rrggbb: yours as it is now, others' as their annotation kept it; null where none was kept. */
  color: string | null;
  /** Their name ('You' for yours): whose own file it is in, by the name the workspace knows them by (0136). */
  who: string;
  /** Said quietly (a title on the name) where the message names another writer than whose file it is in (0136). */
  named?: string | null;
  mine: boolean;
  /** When, as shown. */
  when: string;
  edited: boolean;
  text: string;
}

export interface Thread {
  /** The passage, where it is not its block as a whole (that is shown just above it); null for none. */
  quote: string | null;
  /** The comment, then its replies, in the order written. None: one being begun. */
  messages: Message[];
  /** Whether you may write here (your annotations are kept here). */
  canWrite: boolean;
  /** Resolved: read from the panel, and offered to be reopened. */
  resolved?: boolean;
}

export interface ThreadOptions {
  /** The comment's id ('new' for one being begun). */
  id: string;
  /** What it shows now: null where it is gone. */
  model(): Thread | null;
  /** Drafts of what is typed, by box, kept as it is drawn again. */
  drafts: Map<string, string>;
  /** Write: the first message of one begun, or a reply. */
  send(text: string): void;
  edit(id: string, text: string): void;
  remove(id: string): void;
  /** Resolve the thread, or reopen it. */
  resolve(resolved: boolean): void;
  /** Shown in the margin instead of in the text (1152), where it can be: offered for a comment of yours. */
  toMargin?(): void;
  /** One being begun, given up. */
  cancel?(): void;
  /** Whether it is one being begun (no message yet): so for the id 'new', unless said. */
  begun?: boolean;
  /** What its head says while it is begun: 'New inline comment', unless said. */
  newTitle?: string;
  /** Its test ids: the thread's, and one begun's ('inline'). */
  testid?: string;
  /** Pointed at, or written in, and then not: to show its passage in the text. */
  hover(on: boolean): void;
  /** Back to the text (Esc). */
  leave(): void;
}

export interface ThreadView {
  element: HTMLElement;
  /** Draw it again where what it shows changed. */
  update(): void;
  /** Put the focus in its box to reply in (or to write the first message). */
  focus(): void;
}

// Folded threads: a convenience of the reader's, in this browser.
const FOLDED_KEY = 'kuraa:inline-folded';
const loadFolded = (): Set<string> => {
  try {
    const v = JSON.parse(browserStorage().local.get(FOLDED_KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
};
const saveFolded = (ids: Set<string>) => browserStorage().local.set(FOLDED_KEY, JSON.stringify([...ids].slice(-500)));

/** Hues far enough apart to tell people by. */
const HUES = 10;
const slotOf = (person: string) => {
  let h = 2166136261;
  for (let i = 0; i < person.length; i++) h = Math.imul(h ^ person.charCodeAt(i), 16777619);
  return (h >>> 0) % HUES;
};

/**
 * Hues for people whose annotations kept no colour of theirs (made before they were kept), in the order they first
 * wrote: each their own, from their identity, so mostly the same for them in every thread; where two would share one,
 * the later takes the next one free.
 */
export function huesFor(people: string[]): Map<string, number> {
  const out = new Map<string, number>();
  const used = new Set<number>();
  for (const p of people) {
    if (out.has(p)) continue;
    let slot = slotOf(p);
    for (let i = 0; i < HUES && used.has(slot); i++) slot = (slot + 1) % HUES;
    used.add(slot);
    out.set(p, 12 + slot * (360 / HUES));
  }
  return out;
}

/**
 * Each person's colour in a thread, where they kept one in what they wrote: the first of theirs that kept one (those
 * with none take a hue, huesFor). A colour is anyone's to write in their annotations, another's among them, so one that
 * someone earlier in the thread has is not taken again (0136): two people in one thread never look alike, whatever
 * their annotations say.
 */
export function ownColours(messages: Pick<Message, 'person' | 'color'>[]): Map<string, string> {
  const own = new Map<string, string>();
  const taken = new Set<string>();
  for (const m of messages) {
    if (!m.color || own.has(m.person) || taken.has(m.color.toLowerCase())) continue;
    own.set(m.person, m.color);
    taken.add(m.color.toLowerCase());
  }
  return own;
}

/** What reads on a colour: dark on a light one (#rrggbb), else white. */
function inkOn(hex: string | undefined): string {
  if (!hex) return '#fff';
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.33 ? '#1d1c1a' : '#fff';
}

const initial = (name: string) => [...(name.trim() || '?')][0]!.toUpperCase();

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string, testid?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (testid) e.dataset.testid = testid;
  return e;
};
const link = (label: string, run: () => void, testid: string, cls = 'comments-card-link') => {
  const b = make('button', cls, label, testid);
  b.type = 'button';
  b.addEventListener('click', run);
  return b;
};

/** A thread, in the text. */
export function threadView(o: ThreadOptions): ThreadView {
  const begun = o.begun ?? o.id === 'new';
  const tid = o.testid ?? 'inline';
  const root = make('aside', 'comments-inline', undefined, begun ? `${tid}-new` : `${tid}-thread`);
  root.contentEditable = 'false';
  root.dataset.annotation = o.id;
  root.setAttribute('role', 'group');
  let editing: string | null = null;
  let shownAs = '';
  const draft = (k: string) => `inline:${o.id}:${k}`;

  // Its keys are its own: not the editor's, not the app's. Esc: out of an edit, else back to the text.
  root.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key !== 'Escape') return;
    e.preventDefault();
    if (editing) {
      o.drafts.delete(draft(`edit:${editing}`));
      editing = null;
      draw();
    } else if (begun) o.cancel?.();
    else o.leave();
  });
  root.addEventListener('mouseenter', () => o.hover(true));
  root.addEventListener('mouseleave', () => {
    if (!root.contains(document.activeElement)) o.hover(false);
  });
  root.addEventListener('focusin', () => o.hover(true));
  root.addEventListener('focusout', (e) => {
    if (!(e.relatedTarget instanceof globalThis.Node && root.contains(e.relatedTarget)) && !root.matches(':hover')) o.hover(false);
  });

  const sign = (t: Thread | null) => JSON.stringify([editing, loadFolded().has(o.id), t]);

  function draw() {
    const t = o.model();
    shownAs = sign(t);
    // The focus kept: in the box it was in, where it was.
    const active = document.activeElement;
    const had = active instanceof HTMLTextAreaElement && root.contains(active) ? { testid: active.dataset.testid, at: active.selectionStart, to: active.selectionEnd } : null;
    root.replaceChildren();
    if (!t) return;
    const folded = !begun && loadFolded().has(o.id);
    const people = [...new Map(t.messages.map((m) => [m.person, m])).values()];
    const own = ownColours(t.messages);
    const hues = huesFor(t.messages.map((m) => m.person).filter((p) => !own.has(p)));
    const colour = (person: string) => own.get(person) ?? `hsl(${hues.get(person) ?? 160} 45% 42%)`;
    const paint = (e: HTMLElement, person: string) => {
      e.style.setProperty('--who-color', colour(person));
      e.style.setProperty('--who-ink', inkOn(own.get(person)));
    };
    root.classList.toggle('comments-inline-folded', folded);
    root.setAttribute('aria-label', begun ? (o.newTitle ?? 'A new inline comment') : `A discussion of ${t.messages.length} ${t.messages.length === 1 ? 'message' : 'messages'}`);

    // Its head: what it is, who is in it, resolving it, and folding it away.
    const head = make('div', 'comments-inline-head');
    head.append(lineIcon(COMMENT_ICON, 'comments-inline-icon'));
    if (begun) head.append(make('span', 'comments-inline-title', o.newTitle ?? 'New inline comment'));
    else {
      head.append(make('span', 'comments-inline-title', `${t.messages.length} ${t.messages.length === 1 ? 'message' : 'messages'}`));
      const faces = make('span', 'comments-inline-faces');
      for (const m of people.slice(0, 6)) {
        const f = make('span', 'comments-inline-face', initial(m.who));
        paint(f, m.person);
        f.title = m.who;
        faces.append(f);
      }
      head.append(faces);
      if (folded) head.append(make('span', 'comments-inline-who', people.map((m) => m.who).join(', ')));
      if (t.canWrite) head.append(link(t.resolved ? 'Reopen' : 'Resolve', () => o.resolve(!t.resolved), 'inline-resolve', 'comments-card-link comments-inline-resolve'));
      const fold = link(folded ? 'Show' : 'Fold', () => {
        const ids = loadFolded();
        if (ids.has(o.id)) ids.delete(o.id);
        else ids.add(o.id);
        saveFolded(ids);
        draw();
      }, 'inline-fold', 'comments-card-link comments-inline-fold');
      fold.setAttribute('aria-expanded', String(!folded));
      head.append(fold);
    }
    root.append(head);
    if (folded) return;

    if (t.quote) root.append(make('div', 'comments-inline-quote', `“${t.quote.length > 160 ? `${t.quote.slice(0, 160)}…` : t.quote}”`));

    const list = make('ol', 'comments-inline-messages');
    for (const m of t.messages) {
      const row = make('li', 'comments-inline-message', undefined, m === t.messages[0] ? 'inline-comment' : 'inline-reply');
      paint(row, m.person);
      const face = make('span', 'comments-inline-face', initial(m.who));
      face.setAttribute('aria-hidden', 'true');
      const body = make('div', 'comments-inline-body');
      const meta = make('div', 'comments-inline-meta');
      const name = make('span', 'comments-inline-name', m.who);
      if (m.named) name.title = m.named;
      meta.append(name, make('span', 'annotations-meta', ` · ${m.when}${m.edited ? ' · edited' : ''}`));
      body.append(meta);
      // Yours to edit or delete: beside who and when, shown as the message is pointed at.
      if (m.mine && t.canWrite && editing !== m.id) {
        const tools = make('span', 'comments-inline-tools');
        if (o.toMargin && m === t.messages[0] && !t.resolved) tools.append(link('Show in the margin', () => o.toMargin!(), 'inline-to-margin'));
        tools.append(link('Edit', () => {
          editing = m.id;
          draw();
          root.querySelector<HTMLTextAreaElement>('textarea[data-testid="inline-edit"]')?.focus();
        }, 'inline-edit-button'), link(m === t.messages[0] && t.messages.length > 1 ? 'Delete (its replies stay)' : 'Delete', () => o.remove(m.id), 'inline-delete', 'comments-card-link danger'));
        meta.append(tools);
      }
      if (editing === m.id && m.mine && t.canWrite) {
        const k = draft(`edit:${m.id}`);
        body.append(composer({
          testid: 'inline-edit',
          placeholder: 'Your comment',
          action: 'Save',
          autofocus: true,
          initial: o.drafts.get(k) ?? m.text,
          input: (v) => o.drafts.set(k, v),
          save: (text) => {
            o.drafts.delete(k);
            editing = null;
            o.edit(m.id, text);
            draw();
          },
          cancel: () => {
            o.drafts.delete(k);
            editing = null;
            draw();
          },
        }));
      } else {
        const text = make('div', 'comments-inline-text');
        text.append(...written(m.text));
        body.append(text);
      }
      row.append(face, body);
      list.append(row);
    }
    if (t.messages.length) root.append(list);

    if (t.canWrite && editing === null) {
      const k = draft('send');
      root.append(composer({
        testid: begun ? `${tid}-new-text` : `${tid}-reply-text`,
        placeholder: begun ? 'Start the discussion' : 'Reply',
        action: begun ? 'Comment' : 'Reply',
        autofocus: begun,
        initial: o.drafts.get(k) ?? '',
        input: (v) => o.drafts.set(k, v),
        save: (text) => {
          o.drafts.delete(k);
          o.send(text);
        },
        ...(begun ? { cancel: () => o.cancel?.() } : {}),
      }));
    }

    if (had) {
      const box = (had.testid && root.querySelector<HTMLTextAreaElement>(`textarea[data-testid="${had.testid}"]`)) || root.querySelector<HTMLTextAreaElement>('textarea');
      if (box) {
        box.focus();
        const n = box.value.length;
        box.setSelectionRange(Math.min(had.at ?? n, n), Math.min(had.to ?? n, n));
      }
    }
  }

  draw();
  return {
    element: root,
    update: () => {
      if (sign(o.model()) !== shownAs) draw();
    },
    focus: () => {
      const ids = loadFolded();
      if (ids.delete(o.id)) {
        saveFolded(ids);
        draw();
      }
      const box = root.querySelector<HTMLTextAreaElement>(`textarea[data-testid="${tid}-reply-text"], textarea[data-testid="${tid}-new-text"]`);
      box?.focus();
    },
  };
}
