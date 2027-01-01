// The list of the device's notifications (1114 §2), drawn in the frame the shell opens from its mark (a popover; a
// sheet at a phone's width): what needs you (the conditions, each with its own buttons), what is new (the events
// since the list was last opened, under the document each is about), then, quiet, those seen before, the older ones
// folded under Earlier. Opening the list is seeing it. A component gives words and buttons; this draws them.
//
// Sealed (0426): the page's kit and its own files; its classes its own (`notifications-…`) or feature-ui's common ones.
import type { NotificationListed, NotificationsFrame, PageNotificationsService } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

/** Events seen before stay in sight this long; older ones are folded under Earlier. */
export const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

/** A document's events are all shown up to this many; more, and the newest `SHOWN_OF_MANY` with the rest folded under their count. */
export const MANY = 3;
export const SHOWN_OF_MANY = 2;

/** A group's events in two: those shown, and those folded under their count (none where it has few). */
export function folded(g: Group): { shown: NotificationListed[]; rest: NotificationListed[] } {
  if (g.path === null || g.entries.length <= MANY) return { shown: g.entries, rest: [] };
  return { shown: g.entries.slice(0, SHOWN_OF_MANY), rest: g.entries.slice(SHOWN_OF_MANY) };
}

/** Names as a list says them: all of up to three, else the first two and how many more. */
const named = (names: readonly string[]): string =>
  new Intl.ListFormat(undefined, { type: 'conjunction' }).format(names.length > 3 ? [...names.slice(0, 2), S.others(names.length - 2)] : names);

/**
 * A document's many events in one line (*Mateo and Ana commented*), the words their components' (`together`): each
 * thing done once, with everyone who did it, the newest first. Null where it has few, each said in full, or where one
 * has no such words.
 */
export function togetherOf(entries: readonly NotificationListed[]): string | null {
  if (entries.length <= MANY) return null;
  const who = new Map<string, Set<string>>();
  for (const { together } of entries) {
    if (!together) return null;
    who.set(together.said, (who.get(together.said) ?? new Set()).add(together.who));
  }
  return [...who].map(([said, names]) => said.replace('{who}', () => named([...names]))).join(' · ');
}

/** Events about one document (in one workspace), the newest first; `path` null for one about no document, alone. */
export interface Group {
  path: string | null;
  entries: NotificationListed[];
}

/** The list in its parts. */
export interface Parts {
  /** The conditions: those not dismissed first, as the list has them (the most pressing first); then those dismissed. */
  needs: NotificationListed[];
  /** The events that are new. */
  fresh: Group[];
  /** Those seen before, of the last week. */
  seen: Group[];
  /** Older ones. */
  earlier: Group[];
}

/** Events grouped by the document each is about, in the order of each group's newest. */
export function grouped(events: readonly NotificationListed[]): Group[] {
  const out: Group[] = [];
  const by = new Map<string, Group>();
  for (const n of [...events].sort((a, b) => b.at - a.at)) {
    const path = n.about?.path ?? null;
    const id = path === null ? null : `${n.about?.workspace ?? ''}\n${path}`;
    const g = id === null ? undefined : by.get(id);
    if (g) g.entries.push(n);
    else {
      const made: Group = { path, entries: [n] };
      out.push(made);
      if (id !== null) by.set(id, made);
    }
  }
  return out;
}

/** The list in its parts: `fresh`, the keys new since the list was opened (seen as it opened, and shown as new while it is open). */
export function partsOf(list: readonly NotificationListed[], fresh: ReadonlySet<string>, now: number): Parts {
  const conditions = list.filter((n) => n.nature === 'condition');
  const events = list.filter((n) => n.nature === 'event');
  const isNew = (n: NotificationListed) => !!n.unseen || fresh.has(n.key);
  const old = events.filter((n) => !isNew(n));
  return {
    needs: [...conditions.filter((n) => !n.dismissed), ...conditions.filter((n) => n.dismissed)],
    fresh: grouped(events.filter(isNew)),
    seen: grouped(old.filter((n) => n.at >= now - RECENT_MS)),
    earlier: grouped(old.filter((n) => n.at < now - RECENT_MS)),
  };
}

/**
 * The documents something new is about (1114 §5), by their paths: of the open workspace's, as `elsewhere` tells the
 * others apart (the workspace one is of, by its name, where it is not the one open).
 */
export function freshPaths(list: readonly NotificationListed[], elsewhere: (key: string) => string | null): Set<string> {
  const out = new Set<string>();
  for (const n of list) if (n.nature === 'event' && n.unseen && n.about?.path && elsewhere(n.key) === null) out.add(n.about.path);
  return out;
}

/** A document's name, from its path: its file's, without the folders and the ending. */
export function nameOf(path: string): string {
  const file = path.slice(path.lastIndexOf('/') + 1);
  const dot = file.lastIndexOf('.');
  return dot > 0 ? file.slice(0, dot) : file;
}

/** When an event happened, in a word: the time today, else the day. */
export function whenOf(at: number, now: number): string {
  const d = new Date(at);
  const today = new Date(now);
  const same = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
  return same ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Whether a touch that moved this far has swiped a row of this width away: sideways, a third of the row or 120 px. */
export function swipedAway(dx: number, dy: number, width: number): boolean {
  return Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= Math.min(120, width / 3);
}

/**
 * A row swiped away on a touch screen (1114 §6): it follows the finger sideways, and let go far enough it is
 * dismissed; else it goes back. Scrolling the list up and down is the system's (`touch-action: pan-y`).
 */
function swipeAway(row: HTMLElement, done: () => void): void {
  let from: { x: number; y: number; id: number } | null = null;
  let moved = false;
  const back = () => {
    from = null;
    row.style.transform = '';
    row.style.opacity = '';
  };
  row.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    from = { x: e.clientX, y: e.clientY, id: e.pointerId };
    moved = false;
  });
  row.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.id) return;
    const dx = e.clientX - from.x;
    if (!moved && (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - from.y))) return;
    moved = true;
    row.style.transform = `translateX(${dx}px)`;
    row.style.opacity = String(Math.max(0.3, 1 - Math.abs(dx) / Math.max(1, row.offsetWidth)));
  });
  row.addEventListener('pointerup', (e) => {
    if (!from || e.pointerId !== from.id) return;
    const away = moved && swipedAway(e.clientX - from.x, e.clientY - from.y, row.offsetWidth);
    back();
    if (away) done();
  });
  row.addEventListener('pointercancel', back);
  // A swipe is not a press of what it began on.
  row.addEventListener('click', (e) => {
    if (!moved) return;
    moved = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

/** The list drawn in the frame's element, and again as it changes; what is new, seen as it is shown. Returns how to stop. */
export function mountList(el: HTMLElement, frame: NotificationsFrame, service: PageNotificationsService): () => void {
  el.classList.add('notifications-list');
  // The frame's own (a sheet's handle) stays: the list is drawn in an element of its own.
  const box = make('div', 'notifications-items');
  el.append(box);
  /** New since the list was opened: seen at once, and shown as new while it is open. */
  const fresh = new Set<string>();
  let busy = false;
  /** The groups whose rest was unfolded: still so as the list is drawn again (one of them dismissed). */
  const unfolded = new Set<string>();

  const row = (n: NotificationListed, quiet: boolean): HTMLElement => {
    const r = make('div', quiet ? 'notifications-row notifications-quiet' : 'notifications-row');
    r.dataset.testid = 'notification-row';
    r.dataset.key = n.key;
    // What is about a document opens it: its words are the button. Else they are words.
    const words = n.about?.path ? make('button', 'notifications-open') : make('div', 'notifications-words');
    if (words instanceof HTMLButtonElement) {
      words.type = 'button';
      words.addEventListener('click', () => {
        if (service.open(n.key)) frame.close();
      });
    }
    words.append(make('span', 'notifications-title', n.title));
    if (n.body) words.append(make('span', 'notifications-body muted', n.body));
    const where = [service.workspaceOf(n.key), n.nature === 'event' ? whenOf(n.at, Date.now()) : null].filter(Boolean).join(' · ');
    if (where) words.append(make('span', 'notifications-where muted', where));
    r.append(words);
    const buttons = make('span', 'notifications-buttons');
    for (const a of n.actions ?? []) {
      const b = make('button', '', a.label);
      b.type = 'button';
      b.dataset.testid = `notification-act-${a.id}`;
      b.addEventListener('click', () => {
        // One at a time: a second press while the first is answered does nothing.
        if (busy) return;
        busy = true;
        void service.act(n.key, a.id).finally(() => (busy = false));
      });
      buttons.append(b);
    }
    // A condition dismissed stays while it is true (1114 §6), with nothing more to dismiss.
    if (!n.dismissed) {
      const x = make('button', 'notifications-dismiss', S.dismiss);
      x.type = 'button';
      x.dataset.testid = 'notification-dismiss';
      x.addEventListener('click', () => void service.dismiss(n.key));
      buttons.append(x);
      swipeAway(r, () => void service.dismiss(n.key));
    }
    r.append(buttons);
    return r;
  };
  const groups = (gs: readonly Group[], quiet: boolean): HTMLElement[] => gs.flatMap((g) => {
    const { shown, rest } = folded(g);
    const out = [...(g.path === null ? [] : [make('div', 'notifications-about muted', [nameOf(g.path), togetherOf(g.entries)].filter(Boolean).join(': '))]), ...shown.map((n) => row(n, quiet))];
    if (!rest.length) return out;
    // Many about one document (a merge that brought a dozen comments): the newest, the rest under their count.
    const id = `${quiet ? 'seen' : 'new'}\n${g.entries[0]!.about?.workspace ?? ''}\n${g.path}`;
    const d = make('details', 'notifications-more');
    d.dataset.testid = 'notification-more';
    d.open = unfolded.has(id);
    d.addEventListener('toggle', () => void (d.open ? unfolded.add(id) : unfolded.delete(id)));
    d.append(make('summary', 'muted', S.more(rest.length)), ...rest.map((n) => row(n, quiet)));
    return [...out, d];
  });
  const heading = (text: string) => make('h2', 'notifications-heading', text);

  function draw(list: readonly NotificationListed[]) {
    // What is new is seen as it is shown, here and on your other devices; and stays under New while the list is open.
    const unseen = list.filter((n) => n.unseen).map((n) => n.key);
    for (const key of unseen) fresh.add(key);
    if (unseen.length) void service.seen(unseen).catch(() => undefined);
    const p = partsOf(list, fresh, Date.now());
    const had = document.activeElement instanceof HTMLElement && box.contains(document.activeElement) ? document.activeElement.closest<HTMLElement>('[data-key]')?.dataset.key : undefined;
    box.replaceChildren();
    if (p.needs.length) box.append(heading(S.needsYou), ...p.needs.map((n) => row(n, !!n.dismissed)));
    if (p.fresh.length) box.append(heading(S.fresh), ...groups(p.fresh, false));
    // Those seen before, apart from what is above them.
    const before = groups(p.seen, true);
    if (before.length && box.childElementCount) before[0]!.classList.add('notifications-apart');
    box.append(...before);
    if (p.earlier.length) {
      const d = make('details', 'notifications-earlier');
      d.dataset.testid = 'notification-earlier';
      if (box.childElementCount) d.classList.add('notifications-apart');
      d.append(make('summary', 'muted', S.earlier), ...groups(p.earlier, true));
      box.append(d);
    }
    if (!box.childElementCount) {
      const none = make('p', 'empty', S.nothing);
      none.dataset.testid = 'notification-none';
      box.append(none);
    }
    // Focus stays in the list as it is drawn again (one dismissed, one answered): on its row where that is still there.
    if (had !== undefined) (Array.from(box.querySelectorAll<HTMLElement>('[data-key]')).find((r) => r.dataset.key === had)?.querySelector('button') ?? box.querySelector('button') ?? el).focus();
  }

  draw(service.now());
  const stop = service.onChange(draw);
  return () => {
    stop();
    box.remove();
    el.classList.remove('notifications-list');
  };
}
