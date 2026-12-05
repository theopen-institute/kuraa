// Each point's own context, faked (0417 §3, §12): what a drawn or asked contribution is given beside the page part's
// context it closes over. A surface's frame, a navigation view's navigation, the ⋯ menu's foot's document, and an open
// document as an editor plugin has it, with a view over a small document of paragraphs.
import { Schema, type Node } from 'prosemirror-model';
import { EditorState, type Transaction } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import type { Json } from '@kuraa/feature-kit';
import type { DocumentHeader, DocumentVersion, FeatureState, FileMark, NavigationFile, NavigationRegion, SurfaceDocument, SurfaceFrame } from '@kuraa/feature-kit/client';
import type { EditorDocument, EditorParts, EditorPlugins, FooterDocument } from '@kuraa/editor/contract';
import type { ViewNavigation } from '@kuraa/sidebar/contract';
import { FAKE_ME, listeners } from './base.js';

type DocumentType = EditorDocument['type'];
type SourceMap = ReturnType<EditorDocument['sourceMap']>;

/** A document's header in memory: its fields read and set. */
export function fakeHeader(fields: { [key: string]: unknown } = {}): DocumentHeader & { fields: { [key: string]: unknown } } {
  const now = { ...fields };
  return {
    fields: now,
    get: (key) => now[key],
    set: (changes) => {
      for (const [k, v] of Object.entries(changes)) {
        if (v === undefined || v === null) delete now[k];
        else now[k] = v;
      }
    },
  };
}

/** What a fake surface frame is told. */
export interface FakeSurfaceOptions {
  id?: string;
  /** What it was opened with. */
  arg?: Json;
  narrow?: boolean;
  editor?: EditorView | null;
  /** The open document beside it (`fakeSurfaceDocument`): null where unsaid, as in navigation and over an editor. */
  document?: SurfaceDocument | null;
  navigation?: NavigationRegion | null;
}

/** A fake surface frame, and what the test reads of it and does to it. */
export interface FakeSurfaceFrame extends SurfaceFrame {
  /** How many times the surface closed itself. */
  readonly closes: number;
  /** Whether it holds the dialog open now. */
  readonly held: boolean;
  /** Opened again while open (its keys, `ctx.window.open`): told with what. */
  show(arg?: Json): void;
  setNarrow(on: boolean): void;
}

/** A surface's frame (0417 §2): its id and arg, `onShown` driven by the test (`show`), `close` and `hold` recorded. */
export function fakeSurfaceFrame(o: FakeSurfaceOptions = {}): FakeSurfaceFrame {
  let arg = o.arg;
  let narrow = o.narrow ?? false;
  const shown = listeners<[Json | undefined]>();
  const frame = {
    closes: 0,
    held: false,
    id: o.id ?? 'test',
    arg: () => arg,
    onShown: shown.add,
    close: () => void frame.closes++,
    narrow: () => narrow,
    editor: o.editor ?? null,
    document: o.document ?? null,
    hold: (on: boolean) => void (frame.held = on),
    navigation: o.navigation ?? null,
    show: (a?: Json) => shown.tell((arg = a)),
    setNarrow: (on: boolean) => void (narrow = on),
  };
  return frame;
}

/** What a fake open document beside a surface is told. */
export interface FakeSurfaceDocumentOptions {
  path?: string | null;
  view?: EditorView | null;
  state?: FeatureState | null;
  header?: { [key: string]: unknown } | null;
  sync?: { writtenAt: string | null; unsynced: number };
}

/** The open document as a surface beside it has it (`SurfaceFrame.document`), changed by the test (`change`). */
export function fakeSurfaceDocument(o: FakeSurfaceDocumentOptions = {}): SurfaceDocument & { versionsShown: (string | null)[]; change(next: FakeSurfaceDocumentOptions): void } {
  let now = { ...o };
  let header = now.header ? fakeHeader(now.header) : null;
  let version: string | null = null;
  const changed = listeners<[]>();
  return {
    versionsShown: [],
    path: () => now.path ?? null,
    view: () => (version ? null : now.view ?? null),
    state: () => now.state ?? null,
    header: () => header,
    sync: () => (now.path ? { path: now.path, writtenAt: now.sync?.writtenAt ?? null, unsynced: now.sync?.unsynced ?? 0 } : null),
    onChange: changed.add,
    showVersion(v: DocumentVersion | null) {
      this.versionsShown.push((version = v?.id ?? null));
      changed.tell();
    },
    shownVersion: () => version,
    change(next) {
      now = { ...now, ...next };
      if ('header' in next) header = next.header ? fakeHeader(next.header) : null;
      changed.tell();
    },
  };
}

/** What a fake navigation is told. */
export interface FakeNavigationOptions {
  files?: NavigationFile[];
  selected?: string | null;
  workspace?: { name: string; id?: string };
  order?: { [folder: string]: string[] };
  marks?: { [path: string]: FileMark[] };
}

/** A fake navigation, and what the test reads of it and does to it. */
export interface FakeNavigation extends ViewNavigation {
  /** Everything the view asked of navigation that does something, in order: the member and what it was given. */
  readonly calls: { member: string; args: unknown[] }[];
  /** The files changed, or the open file: the view told. */
  setFiles(files: NavigationFile[]): void;
  select(path: string | null): void;
  /** A place to show (a file just made, a folder renamed from `from`): the view told. */
  reveal(path: string, from?: string): void;
}

/**
 * What navigation gives a view of `sidebar.views` (0417 §1), in memory: its files, the open file and folders' order;
 * what the view does to files (open, make, rename, move, show) recorded in `calls`, and done to the list where it
 * changes it.
 */
export function fakeNavigation(o: FakeNavigationOptions = {}): FakeNavigation {
  let files = [...(o.files ?? [])];
  let selected = o.selected ?? null;
  const order = { ...o.order };
  const changed = listeners<[]>();
  const revealed = listeners<[string, string | undefined]>();
  const calls: { member: string; args: unknown[] }[] = [];
  /** A member that does something: recorded, then done. */
  const done = <A extends unknown[], R>(member: string, run: (...a: A) => R) => (...args: A): R => (calls.push({ member, args }), run(...args));
  const moved = (path: string, to: string) => {
    files = files.map((f) => (f.path === path || f.path.startsWith(`${path}/`) ? { ...f, path: to + f.path.slice(path.length) } : f));
    changed.tell();
  };
  return {
    calls,
    workspaceName: () => o.workspace?.name ?? 'Test',
    workspaceId: () => o.workspace?.id ?? '',
    files: () => files,
    folders: () => [],
    selected: () => selected,
    onChange: changed.add,
    onReveal: revealed.add,
    open: done('open', (path: string) => void ((selected = path), changed.tell())),
    openConflicts: done('openConflicts', () => undefined),
    prefetch: () => undefined,
    blank: done('blank', () => void ((selected = null), changed.tell())),
    newFile: done('newFile', async (folder?: string) => {
      const path = `${folder ? `${folder}/` : ''}Untitled.md`;
      files = [...files, { path, type: 'pandoc-markdown', title: null }];
      changed.tell();
      return path;
    }),
    newFolder: done('newFolder', () => undefined),
    addFiles: done('addFiles', async (folder: string, added: File[]) => added.map((f) => (folder ? `${folder}/${f.name}` : f.name))),
    rename: done('rename', () => undefined),
    renameInPlace: done('renameInPlace', async (path: string, name: string) => {
      const to = path.slice(0, path.lastIndexOf('/') + 1) + name;
      moved(path, to);
      return to;
    }),
    remove: done('remove', (path: string) => void ((files = files.filter((f) => f.path !== path && !f.path.startsWith(`${path}/`))), changed.tell())),
    move: done('move', (path: string, folder: string) => moved(path, (folder ? `${folder}/` : '') + path.slice(path.lastIndexOf('/') + 1))),
    order: (folder) => order[folder] ?? null,
    place: done('place', async (path: string, folder: string, names: string[]) => {
      order[folder] = names;
      moved(path, (folder ? `${folder}/` : '') + path.slice(path.lastIndexOf('/') + 1));
      return true;
    }),
    sortByName: done('sortByName', (folder: string) => void delete order[folder]),
    marks: (path) => o.marks?.[path] ?? [],
    fileMenu: done('fileMenu', () => undefined),
    showFolder: done('showFolder', () => true),
    showFiles: done('showFiles', () => true),
    shownFiles: () => null,
    shownFolder: () => null,
    icon: () => undefined,
    setFiles: (f) => void ((files = [...f]), changed.tell()),
    select: (path) => void ((selected = path), changed.tell()),
    reveal: (path, from) => revealed.tell(path, from),
  };
}

// A small document of paragraphs, and its type: what the editor's fakes open where the test gives no type of its own.
const schema = new Schema({ nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'text*' }, text: {} } });
const docOf = (text: string): Node => schema.node('doc', null, text.split(/\n{2,}/).map((p) => schema.node('paragraph', null, p ? [schema.text(p)] : [])));
/** Plain paragraphs, a blank line between: a document type for a fake document, with nothing else of a format's. */
export const PLAIN_PARAGRAPHS: DocumentType = {
  id: 'plain-paragraphs',
  version: 1,
  label: 'Paragraphs',
  match: (path) => path.endsWith('.txt'),
  schema,
  parse: (text) => {
    let at = 0;
    const blocks = text.split(/\n{2,}/).map((p) => ({ from: (at = text.indexOf(p, at)), to: (at += p.length) }));
    return { text, doc: docOf(text), blocks };
  },
  serialize: (doc) => {
    const out: string[] = [];
    doc.forEach((p) => void out.push(p.textContent));
    return out.join('\n\n');
  },
};

/** Places in a document of paragraphs and in its text (two characters between paragraphs, one position). */
function paragraphsMap(doc: Node): SourceMap {
  const blocks: { pos: number; offset: number; size: number }[] = [];
  let offset = 0;
  doc.forEach((p, pos) => {
    blocks.push({ pos: pos + 1, offset, size: p.content.size });
    offset += p.content.size + 2;
  });
  return {
    toText: (pos) => {
      const b = blocks.findLast((x) => x.pos <= pos) ?? blocks[0]!;
      return b.offset + Math.min(Math.max(pos - b.pos, 0), b.size);
    },
    toDoc: (at) => {
      const b = blocks.findLast((x) => x.offset <= at) ?? blocks[0]!;
      return b.pos + Math.min(at - b.offset, b.size);
    },
  };
}

/** A stand-in for the editor's view where the test has no page: its state, and what is dispatched applied to it. */
function standInView(state: EditorState, editable: boolean): EditorView {
  const view = {
    state,
    editable,
    isDestroyed: false,
    composing: false,
    focus: () => undefined,
    hasFocus: () => false,
    dispatch: (tr: Transaction) => void (view.state = view.state.apply(tr)),
    updateState: (s: EditorState) => void (view.state = s),
  };
  return view as unknown as EditorView;
}

/** What a fake open document is told. */
export interface FakeEditorDocumentOptions {
  path?: string;
  /** Its text, paragraphs a blank line apart (PLAIN_PARAGRAPHS), where no `type` is given; else read by `type`. */
  text?: string;
  type?: DocumentType;
  sourceMap?(doc: Node): SourceMap;
  readOnly?: boolean;
  /** The contributing component's state in its room (`fakeRoomState`); null where unsaid. */
  state?: FeatureState | null;
  /** Everyone's own files beside it, by suffix. */
  companions?: { [suffix: string]: { person: string; text: string }[] };
}

/** A fake open document, and what the test reads of it and does to it. */
export interface FakeEditorDocument extends EditorDocument {
  /**
   * Its view: the editor's own (`EditorView`) where the test has a page (a DOM), else a stand-in holding its state and
   * applying what is dispatched. Its plugins are the contributions' opened with `open`.
   */
  readonly view: EditorView;
  /** How many times a contribution asked the editor to draw again. */
  readonly redraws: number;
  /** The links followed from it. */
  readonly followed: string[];
  /** A contribution to `editor.plugins` opened in it, as the editor does: its plugins put in the view. */
  open(contribution: EditorPlugins): EditorParts;
}

/** An open document as `editor.plugins` gives it (0417 §1), with a view over it: a small document of paragraphs by default. */
export function fakeEditorDocument(o: FakeEditorDocumentOptions = {}): FakeEditorDocument {
  const type = o.type ?? PLAIN_PARAGRAPHS;
  const state = EditorState.create({ doc: type.parse(o.text ?? '').doc });
  const page = globalThis.document;
  const view = page ? new EditorView(page.createElement('div'), { state, editable: () => !o.readOnly }) : standInView(state, !o.readOnly);
  const document: FakeEditorDocument = {
    view,
    redraws: 0,
    followed: [],
    path: o.path ?? 'a.txt',
    type,
    schema: type.schema,
    readOnly: o.readOnly ?? false,
    state: o.state ?? null,
    companions: async (suffix) => o.companions?.[suffix] ?? [],
    sourceMap: (doc) => (o.sourceMap ?? (type === PLAIN_PARAGRAPHS ? paragraphsMap : null))?.(doc) ?? { toText: (p) => p, toDoc: (p) => p },
    redraw: () => void (document as { redraws: number }).redraws++,
    openLink: (href) => void document.followed.push(href),
    format: {},
    open(contribution) {
      const parts = contribution.open(document);
      const plugins = [...view.state.plugins, ...(parts.plugins?.() ?? [])];
      view.updateState(view.state.reconfigure({ plugins }));
      return parts;
    },
  };
  return document;
}

/**
 * The contributing component's state in a document's room (`FeatureState`), in memory: your entries and others',
 * observers told of every change. Anchors are positions as given, not moved by typing.
 */
export function fakeRoomState(o: { me?: string; entries?: { [key: string]: Json }; others?: { [person: string]: { [key: string]: Json } } } = {}): FeatureState & { setOthers(person: string, entries: { [key: string]: Json } | null): void } {
  let entries = { ...o.entries };
  const others = { ...o.others };
  const observed = listeners<[]>();
  return {
    me: o.me ?? FAKE_ME,
    entries: () => entries,
    others: () => others,
    update: ({ set, remove }) => {
      entries = { ...entries, ...set };
      for (const k of remove ?? []) delete entries[k];
      observed.tell();
    },
    observe: observed.add,
    anchorAt: (pos, assoc = 1) => ({ pos, assoc }),
    positionOf: (anchor) => (anchor && typeof anchor === 'object' && 'pos' in anchor && typeof anchor.pos === 'number' ? anchor.pos : null),
    setOthers: (person, e) => {
      if (e) others[person] = e;
      else delete others[person];
      observed.tell();
    },
  };
}

/** The open document as the foot of its ⋯ menu is made for it (`editor.footer`): a fake open document's, by default. */
export function fakeFooterDocument(o: { path?: string; type?: DocumentType; source?: boolean; view?: EditorView | null; header?: { [key: string]: unknown } } = {}): FooterDocument {
  const header = fakeHeader(o.header);
  return { path: o.path ?? 'a.txt', type: o.type ?? PLAIN_PARAGRAPHS, source: o.source ?? false, view: () => o.view ?? null, header: () => header };
}
