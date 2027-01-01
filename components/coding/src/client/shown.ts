// Coding a file shown as it is (docs/decisions/0511-coding-pdfs.md): a PDF's passages coded, and the PDF as a whole, as a
// document's are, each coding in the person's own file beside it (`paper.pdf.annotations/@<identity ID>.jsonld`), its
// passage named as 0202 names one (its page, its quote with what is around it, its place in the PDF's text).
//
// The file has no room: what is shown is read from everyone's files (the core's companions), and what you do is written
// to yours through the base's `shown` route, one change at a time. Its view (FilePlaces) says what is selected and draws
// the marks; this draws the rest: Code in the bar above a selection (the code box), each code at each passage marked in
// its code's colour, a mark clicked opening what can be done with the codes there, and a row at the PDF's foot with its
// codes as a whole and Code the PDF. In a picture (1157) a place is an area of it, or a spot, chosen as a comment's is
// (1152): a # beside it codes it.
import type { AreaMark, FileArea } from '@kuraa-writer/format-kit';
import type { FeatureMenuItem, FileSelection, Json, PassageMark } from '@kuraa-writer/page-kit';
import { SHOWN, SUFFIX, aboutOf, areaSelector, codeOf, el, findPassage, kindOf, readPage, selectorsFor, whoMade, type AnnotatedFile, type ClientKind, type Item, type ScreenBox } from '@kuraa-writer/annotations/contract';
import { resolveCode, type Code, type Codebook } from '../codebook.js';
import { openCodeBox, openMenu, type MenuItem, type Suggestion } from './codebox.js';
import type { Codes, ShownCode } from './coding.js';

/** What it shares with the rest of the client half (coding.ts), given it, so neither imports the other. */
export interface ShownHelpers {
  /** The workspace's codebook, kept up to date. */
  codes: Codes;
  /** The codes to suggest in the code box. */
  suggestions(book: Codebook): Suggestion[];
  /** Make a code by its name: its id, or null (said why). */
  newCode(label: string): Promise<string | null>;
  /** A new coding of yours, of a code, on a target. */
  newCoding(me: string, code: string, target: Json): Item;
  /** Everything coded with a code, in the Retrieve panel. */
  retrieve(code: string): void;
  /** The Codes panel. */
  openCodebook(): void;
  /** Tell the person something, by its own context: the base's manifest does not say it may (0417 §9). */
  notify(text: string, kind?: 'info' | 'warn'): void;
  /** How a coding's code is shown (0798: one the codebook does not hold, by its name where found elsewhere). */
  shownCode(id: string | null): ShownCode;
  /** What can be done with codings of a code the codebook does not hold (0798): added, or named (`name`). */
  missingItems(s: ShownCode, name?: () => void): MenuItem[];
  /** A code the codebook does not hold named (0798): a new code by that id, or one merged into the code chosen. */
  nameMissing(id: string, choice: { id: string } | { label: string }): Promise<boolean>;
}

/** What it says. */
const T = {
  code: 'Code',
  codeTitle: 'Code the passage selected',
  codeWhole: (picture: boolean) => (picture ? 'Code the picture' : 'Code the PDF'),
  codeWholeTitle: (picture: boolean) => (picture ? 'Code the picture as a whole' : 'Code the PDF as a whole'),
  codeArea: 'Code this place',
  coded: 'Coded',
  codesHere: (n: number) => `${n} codes here`,
  codedBy: (who: string[]) => `Coded by ${who.join(', ')}`,
  codeCodedBy: (label: string, who: string[]) => `${label}: coded by ${who.join(', ')}`,
  whole: (picture: boolean) => (picture ? 'The picture as a whole' : 'The PDF as a whole'),
  area: 'A place in the picture',
  removeYours: (n: number) => (n > 1 ? 'Remove your codings' : 'Remove your coding'),
  removeYoursOf: (label: string) => `Remove your coding “${label}”`,
  everything: (label: string) => `Everything coded “${label}”`,
  codebook: 'The codebook…',
  noIdentity: 'Set your name in Settings first',
  failed: (why: string) => `Not kept: ${why}`,
  you: 'you',
};

/** The layer its marks are drawn in: the component's id. */
const LAYER = 'coding';

interface Held {
  person: string;
  item: Item;
}

/** Where in the file is coded: a passage of its text, or an area of a picture; null, the file as a whole. */
type Place = { from: number; to: number } | { area: FileArea } | null;

/** The coding of a place in a picture to bring into view (1158), chosen in the Retrieve panel; till its picture is there. */
let wanted: { path: string; id: string } | null = null;
const wantedListeners = new Set<() => void>();
export function showPlace(path: string, id: string) {
  wanted = { path, id };
  for (const fn of [...wantedListeners]) fn();
}

/** What a place is told apart by. */
const placeKey = (at: Place) => (!at ? 'file' : 'area' in at ? [at.area.x, at.area.y, at.area.w, at.area.h].join(',') : `${at.from}-${at.to}`);

/** Codings of one code at one place (or of the file as a whole), everyone's: one mark, or one chip. */
interface Group {
  key: string;
  /** The code as it is now (merged codes followed); null: one no longer in the codebook, or never in it. */
  code: Code | null;
  /** How it is shown (0798). */
  shown: ShownCode;
  at: Place;
  list: Held[];
}

export function shownFile(ctx: AnnotatedFile, h: ShownHelpers): ReturnType<NonNullable<ClientKind['shown']>> {
  const places = ctx.places;
  const picture = !!places.areas;
  const codes = h.codes;
  const me = () => ctx.status().me;
  let held: Held[] = [];
  let stopped = false;
  /** What is open over the file (the code box, a menu): one at a time. */
  let closeOpen: (() => void) | null = null;
  const close = () => {
    const c = closeOpen;
    closeOpen = null;
    c?.();
  };

  /** A coding's code as it is now, or null: none, or one deleted (shown as no longer in the codebook). */
  const codeFor = (item: Item): Code | null => {
    const id = codeOf(item);
    const code = id ? resolveCode(codes.book, id) : null;
    return code && !code.deleted ? code : null;
  };
  /** The code a coding counts as, by its id (merged codes followed): what codings of one code are grouped by. */
  const codeKey = (item: Item) => (codeOf(item) ? resolveCode(codes.book, codeOf(item)!)?.id ?? codeOf(item)! : '');
  const whoOf = (a: Held) => (a.person === me() ? T.you : whoMade(ctx, a).name);
  const who = (g: Group) => [...new Set(g.list.map(whoOf))];
  const label = (g: Group) => g.shown.label;

  /** Where a coding is: undefined where its place is not found in the file as it is. */
  const placeOf = (item: Item): Place | undefined => {
    const about = aboutOf(item);
    if (about?.kind === 'document') return null;
    if (about?.kind === 'area') return picture ? { area: about.area } : undefined;
    return (about?.kind === 'passage' ? findPassage(places.text, about) : null) ?? undefined;
  };
  /** In the order of the text, or down the picture. */
  const along = (at: Place): [number, number] => (!at ? [0, 0] : 'area' in at ? [at.area.y, at.area.x] : [at.from, at.to]);

  /** The file's codings, grouped: each code at each place found, in their order; each code on the file as a whole. */
  function groups(): { placed: Group[]; whole: Group[] } {
    const byKey = new Map<string, Group>();
    for (const a of held) {
      if (kindOf(a.item) !== 'coding') continue;
      const at = placeOf(a.item);
      if (at === undefined) continue;
      const key = `${codeKey(a.item)}@${placeKey(at)}`;
      const g = byKey.get(key) ?? { key, code: codeFor(a.item), shown: h.shownCode(codeOf(a.item)), at, list: [] };
      g.list.push(a);
      byKey.set(key, g);
    }
    const all = [...byKey.values()];
    const byName = (a: Group, b: Group) => (a.code ? a.code.label : `￿${a.shown.label}`).localeCompare(b.code ? b.code.label : `￿${b.shown.label}`);
    return {
      placed: all.filter((g) => g.at).sort((a, b) => along(a.at)[0] - along(b.at)[0] || along(a.at)[1] - along(b.at)[1] || byName(a, b)),
      whole: all.filter((g) => !g.at).sort(byName),
    };
  }

  function draw() {
    if (stopped) return;
    const { placed, whole } = groups();
    const marks: PassageMark[] = [];
    const areas: AreaMark[] = [];
    for (const g of placed) {
      const mark = { id: g.key, color: g.shown.color, title: T.codeCodedBy(label(g), who(g)) };
      if (g.at && 'area' in g.at) areas.push({ ...mark, area: g.at.area });
      else if (g.at) marks.push({ ...mark, from: g.at.from, to: g.at.to, kind: 'coding' });
    }
    places.mark(LAYER, marks);
    places.areas?.mark(LAYER, areas);
    drawRow(whole);
    bring();
  }

  /** The place asked for from elsewhere, where it is in this picture. */
  function bring() {
    if (wanted?.path !== ctx.path) return;
    const item = held.find((a) => a.item.id === wanted!.id)?.item;
    const at = item && placeOf(item);
    if (!at || !('area' in at)) return;
    wanted = null;
    places.areas?.reveal(at.area);
    places.areas?.choose(at.area);
  }

  /** A row at the file's foot: its codes as a whole, each a chip in its code's colour, and Code the PDF. */
  const row = el('div', { cls: 'coding-shown-row', testid: 'pdf-codes' });
  const begin = el('button', { cls: 'coding-shown-begin', testid: 'pdf-code-whole', title: T.codeWholeTitle(picture) }, el('span', { cls: 'coding-codebox-hash', text: '#' }), T.codeWhole(picture));
  begin.type = 'button';
  begin.addEventListener('click', () => beginWhole());
  ctx.layer.append(row);
  /** What the row showed as last drawn: drawn again only where that changed. */
  let rowShown = '';
  function drawRow(whole: Group[]) {
    const now = JSON.stringify(whole.map((g) => [g.key, g.shown.label, g.shown.color, who(g)]));
    if (now === rowShown) return;
    rowShown = now;
    row.replaceChildren();
    if (whole.length) row.append(el('span', { cls: 'coding-top-label', text: T.coded }));
    for (const g of whole) {
      const by = who(g);
      const chip = el('button', { cls: 'coding-top-code', testid: 'pdf-whole-code', title: `${label(g)}: ${T.whole(picture).toLowerCase()}, ${T.codedBy(by).toLowerCase()}` }, label(g));
      chip.type = 'button';
      chip.dataset.code = g.code?.id ?? '';
      chip.setAttribute('style', `--kuraa-code: ${g.shown.color}`);
      if (by.length > 1) chip.append(el('span', { cls: 'coding-top-count', text: String(by.length) }));
      chip.addEventListener('click', () => menu([g], chip));
      row.append(chip);
    }
    row.append(begin);
  }

  async function load() {
    const files = await ctx.companions(SUFFIX);
    if (stopped) return;
    held = files.flatMap((f) => readPage(f.text).map((item) => ({ person: f.person, item })));
    draw();
  }

  /** One change to your own file, through the base's route; what is shown then follows what it kept. */
  async function change(body: { put: Item } | { remove: string }): Promise<boolean> {
    const mine = me();
    if (!mine) {
      h.notify(T.noIdentity, 'warn');
      return false;
    }
    try {
      const r = await ctx.route(SHOWN, { body: { path: ctx.path, ...body } });
      if (stopped) return true;
      held = [...held.filter((a) => a.person !== mine), ...r.items.map((item) => ({ person: mine, item }))];
      draw();
      return true;
    } catch (e) {
      h.notify(T.failed(ctx.explain(e).text), 'warn');
      return false;
    }
  }

  /** The file's name, as its own annotations name it (the base names it again from their file). */
  const name = ctx.path.slice(ctx.path.lastIndexOf('/') + 1);
  /** A place's target, as a W3C annotation names it: a passage's page, its quote with what is around it, and its place; an area as a part of the picture; the file itself. */
  const targetOf = (at: Place): Json => {
    if (!at) return name;
    if ('area' in at) return { source: name, selector: [areaSelector(at.area)] };
    const { from, to } = at;
    const page = places.fragment(from);
    return { source: name, selector: [...(page ? [{ type: 'FragmentSelector', conformsTo: page.conformsTo, value: page.value }] : []), ...selectorsFor(places.text, from, to)] };
  };

  /** The passage selected, less the spaces at its ends; null where nothing is left. */
  const passage = (s: FileSelection) => {
    let { from, to } = s;
    while (from < to && /\s/.test(places.text[from]!)) from++;
    while (to > from && /\s/.test(places.text[to - 1]!)) to--;
    return to > from ? { from, to } : null;
  };

  /** Whether you have already given what is coded this code: not given it again. */
  const hadIt = (code: string, at: Place) => {
    const wanted = resolveCode(codes.book, code)?.id ?? code;
    const key = `${wanted}@${placeKey(at)}`;
    return groups()[at ? 'placed' : 'whole'].some((g) => g.key === key && g.list.some((a) => a.person === me()));
  };

  /** The code box, for a passage or an area (`at`) or the file as a whole: the code named there (or made) given it, as a coding of yours. */
  function openBox(where: ScreenBox, at: Place) {
    const mine = me();
    if (!mine) return void h.notify(T.noIdentity, 'warn');
    close();
    const shut = openCodeBox({
      at: where,
      point: false,
      whole: !at,
      codes: () => h.suggestions(codes.book),
      choose: (choice) => {
        if (closeOpen === shut) closeOpen = null;
        void ('id' in choice ? Promise.resolve(choice.id) : h.newCode(choice.label)).then((id) => {
          if (!id || stopped) return;
          if (at) places.clearSelection();
          places.areas?.choose(null);
          if (hadIt(id, at)) return;
          void change({ put: h.newCoding(mine, id, targetOf(at)) });
        });
      },
      cancel: () => {
        if (closeOpen === shut) closeOpen = null;
      },
    });
    closeOpen = shut;
  }

  /** A code the codebook does not hold named in the code box (0798): a new code by its id, or one merged into the code chosen. */
  function nameBox(at: HTMLElement | ScreenBox, id: string | null) {
    if (!id) return;
    const where = at instanceof HTMLElement ? at.getBoundingClientRect() : at;
    close();
    const shut = openCodeBox({
      at: { left: where.left, top: where.top, bottom: where.bottom },
      point: false,
      codes: () => h.suggestions(codes.book),
      choose: (choice) => {
        if (closeOpen === shut) closeOpen = null;
        void h.nameMissing(id, choice);
      },
      cancel: () => {
        if (closeOpen === shut) closeOpen = null;
      },
    });
    closeOpen = shut;
  }

  function beginPassage(s: FileSelection) {
    const p = passage(s);
    if (p) openBox({ left: s.rect.left, top: s.rect.top, bottom: s.rect.bottom }, p);
  }

  function beginWhole() {
    const r = begin.getBoundingClientRect();
    openBox({ left: r.left, top: r.top, bottom: r.bottom }, null);
  }

  /** What can be done with the codes at a place (one chip, or every code over the passage clicked): remove yours, retrieve, the codebook. */
  function menu(gs: Group[], at: HTMLElement | ScreenBox) {
    close();
    const first = gs[0];
    if (!first) return;
    const one = gs.length === 1;
    const spans = gs.flatMap((g) => (g.at && 'from' in g.at ? [g.at] : []));
    const quote = spans.length ? `“${clip(places.text.slice(Math.min(...spans.map((s) => s.from)), Math.max(...spans.map((s) => s.to))))}”` : first.at ? T.area : T.whole(picture);
    const items: MenuItem[] = [];
    for (const g of gs) {
      const mine = g.list.filter((a) => a.person === me());
      if (mine.length) {
        items.push({ label: one ? T.removeYours(mine.length) : T.removeYoursOf(label(g)), testid: 'code-remove', danger: true, run: () => void (async () => {
          for (const a of mine) if (!(await change({ remove: String(a.item.id) }))) return;
        })() });
      }
      if (g.code) items.push({ label: T.everything(g.code.label), testid: 'code-retrieve', run: () => h.retrieve(g.code!.id) });
      // One the codebook does not hold (0798): added from where it is found, or named.
      if (one) items.push(...h.missingItems(g.shown, () => nameBox(at, g.shown.id)));
    }
    items.push({ label: T.codebook, testid: 'code-codebook', run: () => h.openCodebook() });
    closeOpen = openMenu(at, {
      title: one ? label(first) : T.codesHere(gs.length),
      color: one ? first.shown.color : undefined,
      lines: [quote, ...(one ? [T.codedBy(who(first))] : gs.map((g) => T.codeCodedBy(label(g), who(g))))],
      items,
    });
  }

  /** A # to code the area chosen in a picture, beside it, under the one that comments on it (comments' own). */
  let hash: HTMLButtonElement | null = null;
  const hideHash = () => {
    hash?.remove();
    hash = null;
  };
  const showHash = (area: FileArea, rect: DOMRect) => {
    hideHash();
    const at = ctx.layer.getBoundingClientRect();
    const size = 26;
    let left = rect.right + 6 - at.left;
    if (left + size > at.width - 4) left = rect.right - size - 6 - at.left;
    const b = el('button', { cls: 'coding-shown-new', testid: 'picture-code-new', title: T.codeArea, text: '#' });
    b.type = 'button';
    b.setAttribute('aria-label', T.codeArea);
    b.style.left = `${Math.max(4, left)}px`;
    b.style.top = `${Math.max(4, rect.top - at.top - 4) + size + 2}px`;
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      hideHash();
      openBox({ left: rect.left, top: rect.top, bottom: rect.bottom }, { area });
    });
    ctx.layer.append(b);
    hash = b;
  };
  const scroller = ctx.layer.parentElement;
  scroller?.addEventListener('scroll', hideHash, { capture: true, passive: true });

  const stops = [
    () => scroller?.removeEventListener('scroll', hideHash, { capture: true }),
    places.areas?.onChoose((area, rect) => (area && rect && me() ? showHash(area, rect) : hideHash())) ?? (() => undefined),
    // A coded passage clicked: every code over it, as several codes on one passage are drawn over each other.
    places.onMarkClick((layer, id, rect) => {
      if (layer !== LAYER) return;
      const { placed } = groups();
      const at = placed.find((x) => x.key === id)?.at;
      if (!at) return;
      const over = (x: Place) => ('area' in at ? placeKey(x) === placeKey(at) : !!x && 'from' in x && x.from < at.to && at.from < x.to);
      menu(placed.filter((x) => over(x.at)), { left: rect.left, top: rect.top, bottom: rect.bottom });
    }),
    // Others' codings come by git: read again when the host says files changed, not for one file edited alone here
    // (0834: a title typed).
    ctx.files.onChange((file) => {
      if (!file) void load();
    }),
  ];
  // The codebook changed (a code renamed, recoloured, merged): drawn again.
  codes.listeners.add(draw);
  wantedListeners.add(bring);
  void load();
  return {
    selectionActions: (sel: FileSelection): FeatureMenuItem[] => (passage(sel) && me() ? [{ label: T.code, testid: 'pdf-code', title: T.codeTitle, run: () => beginPassage(sel) }] : []),
    stop: () => {
      stopped = true;
      for (const s of stops) s();
      codes.listeners.delete(draw);
      wantedListeners.delete(bring);
      close();
      row.remove();
      hideHash();
      places.mark(LAYER, []);
      places.areas?.mark(LAYER, []);
    },
  };
}

/** A long quote cut short, for a menu's line. */
const clip = (s: string) => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > 90 ? `${one.slice(0, 90)}…` : one;
};
